/**
 * HTTP Connection Pool Service
 * Provides efficient HTTP connection pooling for scraping operations
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { Agent as HttpAgent } from 'http';
import { Agent as HttpsAgent } from 'https';
import { CookieJar } from 'tough-cookie';
import { wrapper as axiosCookieJarSupport } from 'axios-cookiejar-support';
import NodeCache from 'node-cache';
import { logger } from '../utils/logger';

// Extend the Axios request config to include metadata
declare module 'axios' {
  export interface InternalAxiosRequestConfig {
    metadata?: {
      requestStartTime?: number;
    };
  }
}

export interface ConnectionPoolConfig {
  maxSockets: number;
  maxFreeSockets: number;
  timeout: number;
  keepAlive: boolean;
  keepAliveMsecs: number;
  maxRequests: number;
  maxRequestsPerHost: number;
  scheduling: 'fifo' | 'lifo';
  cache: {
    enabled: boolean;
    ttl: number;
    maxSize: number;
  };
  retries: {
    attempts: number;
    delay: number;
    factor: number;
  };
}

export interface PooledRequest {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD';
  headers?: Record<string, string>;
  data?: any;
  params?: Record<string, any>;
  timeout?: number;
  cookieJar?: CookieJar;
  cacheKey?: string;
  priority?: 'low' | 'medium' | 'high';
}

export interface PooledResponse {
  data: any;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  responseTime: number;
  fromCache: boolean;
  connectionReused: boolean;
  error?: {
    type: 'timeout' | 'network' | 'http' | 'cancelled';
    message: string;
    code?: string;
  };
}

interface ConnectionStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  cacheHits: number;
  cacheMisses: number;
  connectionReuses: number;
  averageResponseTime: number;
  activeConnections: number;
  queuedRequests: number;
}

interface RequestQueueItem {
  request: PooledRequest;
  resolve: (response: PooledResponse) => void;
  reject: (error: Error) => void;
  timestamp: number;
  priority: number;
}

export class ConnectionPoolService {
  private httpAgent: HttpAgent;
  private httpsAgent: HttpsAgent;
  private axiosInstances: Map<string, AxiosInstance> = new Map();
  private cache: NodeCache;
  private config: ConnectionPoolConfig;
  private stats: ConnectionStats;
  private requestQueue: RequestQueueItem[] = [];
  private activeRequests = 0;
  private destroyed = false;

  constructor(config: Partial<ConnectionPoolConfig> = {}) {
    this.config = {
      maxSockets: 20,
      maxFreeSockets: 10,
      timeout: 30000,
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxRequests: 100,
      maxRequestsPerHost: 10,
      scheduling: 'fifo',
      cache: {
        enabled: true,
        ttl: 300, // 5 minutes
        maxSize: 1000
      },
      retries: {
        attempts: 3,
        delay: 1000,
        factor: 2
      },
      ...config
    };

    // Create HTTP agents with connection pooling
    this.httpAgent = new HttpAgent({
      keepAlive: this.config.keepAlive,
      keepAliveMsecs: this.config.keepAliveMsecs,
      maxSockets: this.config.maxSockets,
      maxFreeSockets: this.config.maxFreeSockets,
      timeout: this.config.timeout,
      scheduling: this.config.scheduling
    });

    this.httpsAgent = new HttpsAgent({
      keepAlive: this.config.keepAlive,
      keepAliveMsecs: this.config.keepAliveMsecs,
      maxSockets: this.config.maxSockets,
      maxFreeSockets: this.config.maxFreeSockets,
      timeout: this.config.timeout,
      scheduling: this.config.scheduling,
      rejectUnauthorized: false // Handle self-signed certificates
    });

    // Initialize cache
    this.cache = new NodeCache({
      stdTTL: this.config.cache.ttl,
      maxKeys: this.config.cache.maxSize,
      deleteOnExpire: true,
      checkperiod: 60
    });

    // Initialize stats
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      cacheHits: 0,
      cacheMisses: 0,
      connectionReuses: 0,
      averageResponseTime: 0,
      activeConnections: 0,
      queuedRequests: 0
    };

    // Start queue processing
    this.processQueue();

    logger.info('ConnectionPoolService: Initialized with configuration', {
      maxSockets: this.config.maxSockets,
      keepAlive: this.config.keepAlive,
      cacheEnabled: this.config.cache.enabled,
      retryAttempts: this.config.retries.attempts
    });
  }

  /**
   * Make a pooled HTTP request
   */
  async request(request: PooledRequest): Promise<PooledResponse> {
    if (this.destroyed) {
      throw new Error('ConnectionPoolService has been destroyed');
    }

    const startTime = Date.now();
    this.stats.totalRequests++;

    try {
      // Check cache first
      if (this.config.cache.enabled && request.cacheKey) {
        const cachedResponse = this.cache.get<PooledResponse>(request.cacheKey);
        if (cachedResponse) {
          this.stats.cacheHits++;
          logger.debug('ConnectionPoolService: Cache hit', { 
            url: request.url,
            cacheKey: request.cacheKey 
          });
          return {
            ...cachedResponse,
            fromCache: true,
            responseTime: Date.now() - startTime
          };
        }
        this.stats.cacheMisses++;
      }

      // Queue request if at capacity
      if (this.activeRequests >= this.config.maxRequests) {
        logger.debug('ConnectionPoolService: Request queued due to capacity limit', {
          url: request.url,
          activeRequests: this.activeRequests,
          maxRequests: this.config.maxRequests
        });

        return new Promise((resolve, reject) => {
          const priority = this.getPriorityValue(request.priority || 'medium');
          this.requestQueue.push({
            request,
            resolve,
            reject,
            timestamp: Date.now(),
            priority
          });
          this.stats.queuedRequests++;
        });
      }

      return await this.executeRequest(request, startTime);

    } catch (error) {
      this.stats.failedRequests++;
      logger.error('ConnectionPoolService: Request failed', {
        url: request.url,
        error: error instanceof Error ? error.message : String(error),
        responseTime: Date.now() - startTime
      });
      throw error;
    }
  }

  /**
   * Get service statistics
   */
  getStats(): ConnectionStats & {
    cacheStats: {
      keys: number;
      hits: number;
      misses: number;
      hitRate: number;
    };
    agentStats: {
      http: {
        sockets: number;
        freeSockets: number;
        requests: number;
      };
      https: {
        sockets: number;
        freeSockets: number;
        requests: number;
      };
    };
  } {
    const cacheStats = this.cache.getStats();
    const totalCacheRequests = cacheStats.hits + cacheStats.misses;

    return {
      ...this.stats,
      cacheStats: {
        keys: cacheStats.keys,
        hits: cacheStats.hits,
        misses: cacheStats.misses,
        hitRate: totalCacheRequests > 0 ? cacheStats.hits / totalCacheRequests : 0
      },
      agentStats: {
        http: {
          sockets: Object.keys(this.httpAgent.sockets).length,
          freeSockets: Object.keys(this.httpAgent.freeSockets).length,
          requests: Object.keys(this.httpAgent.requests).length
        },
        https: {
          sockets: Object.keys(this.httpsAgent.sockets).length,
          freeSockets: Object.keys(this.httpsAgent.freeSockets).length,
          requests: Object.keys(this.httpsAgent.requests).length
        }
      }
    };
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.flushAll();
    logger.info('ConnectionPoolService: Cache cleared');
  }

  /**
   * Get health status
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'overloaded';
    metrics: {
      successRate: number;
      averageResponseTime: number;
      cacheHitRate: number;
      queueLength: number;
      activeConnections: number;
    };
    issues: string[];
  } {
    const stats = this.getStats();
    const successRate = this.stats.totalRequests > 0 ? 
      this.stats.successfulRequests / this.stats.totalRequests : 1;
    
    const issues: string[] = [];
    let status: 'healthy' | 'degraded' | 'overloaded' = 'healthy';

    // Check success rate
    if (successRate < 0.8) {
      issues.push('Low success rate detected');
      status = 'degraded';
    }

    // Check queue length
    if (this.requestQueue.length > 50) {
      issues.push('High request queue length');
      status = this.requestQueue.length > 100 ? 'overloaded' : 'degraded';
    }

    // Check active connections
    const totalActiveSockets = stats.agentStats.http.sockets + stats.agentStats.https.sockets;
    if (totalActiveSockets > this.config.maxSockets * 0.9) {
      issues.push('High connection utilization');
      status = totalActiveSockets >= this.config.maxSockets ? 'overloaded' : 'degraded';
    }

    return {
      status,
      metrics: {
        successRate,
        averageResponseTime: this.stats.averageResponseTime,
        cacheHitRate: stats.cacheStats.hitRate,
        queueLength: this.requestQueue.length,
        activeConnections: totalActiveSockets
      },
      issues
    };
  }

  /**
   * Private methods
   */
  private async executeRequest(request: PooledRequest, startTime: number): Promise<PooledResponse> {
    this.activeRequests++;
    this.stats.activeConnections = this.activeRequests;

    try {
      const axiosInstance = this.getAxiosInstance(request);
      const config = this.buildAxiosConfig(request);

      let lastError: Error | null = null;
      let attempt = 0;

      while (attempt < this.config.retries.attempts) {
        attempt++;

        try {
          const response = await axiosInstance.request(config);
          const responseTime = Date.now() - startTime;
          
          this.stats.successfulRequests++;
          this.updateAverageResponseTime(responseTime);

          // Check if connection was reused
          const connectionReused = this.isConnectionReused(response);
          if (connectionReused) {
            this.stats.connectionReuses++;
          }

          const pooledResponse: PooledResponse = {
            data: response.data,
            status: response.status,
            statusText: response.statusText,
            headers: response.headers as Record<string, string>,
            responseTime,
            fromCache: false,
            connectionReused
          };

          // Cache response if enabled
          if (this.config.cache.enabled && request.cacheKey && response.status === 200) {
            this.cache.set(request.cacheKey, pooledResponse);
          }

          return pooledResponse;

        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          
          if (attempt < this.config.retries.attempts) {
            const delay = this.config.retries.delay * Math.pow(this.config.retries.factor, attempt - 1);
            logger.debug('ConnectionPoolService: Request failed, retrying', {
              url: request.url,
              attempt,
              maxAttempts: this.config.retries.attempts,
              delay
            });
            await this.sleep(delay);
          }
        }
      }

      // All retries failed
      throw lastError || new Error('Request failed after all retries');

    } finally {
      this.activeRequests--;
      this.stats.activeConnections = this.activeRequests;
    }
  }

  private getAxiosInstance(request: PooledRequest): AxiosInstance {
    const url = new URL(request.url);
    const baseURL = `${url.protocol}//${url.host}`;
    
    if (!this.axiosInstances.has(baseURL)) {
      const instance = axios.create({
        baseURL,
        httpAgent: this.httpAgent,
        httpsAgent: this.httpsAgent,
        timeout: request.timeout || this.config.timeout,
        maxRedirects: 5
      });

      // Add cookie jar support if provided
      if (request.cookieJar) {
        axiosCookieJarSupport(instance);
        instance.defaults.jar = request.cookieJar;
      }

      this.axiosInstances.set(baseURL, instance);
    }

    return this.axiosInstances.get(baseURL)!;
  }

  private buildAxiosConfig(request: PooledRequest): AxiosRequestConfig {
    return {
      url: request.url,
      method: request.method || 'GET',
      headers: request.headers || {},
      data: request.data,
      params: request.params,
      timeout: request.timeout || this.config.timeout
    };
  }

  private isConnectionReused(response: AxiosResponse): boolean {
    // Check if the connection was reused based on response timing
    // This is a heuristic approach since axios doesn't provide direct connection info
    const responseTime = response.config.metadata?.requestStartTime ? 
      Date.now() - response.config.metadata.requestStartTime : 0;
    
    // If response time is very fast, likely connection was reused
    return responseTime < 100;
  }

  private updateAverageResponseTime(responseTime: number): void {
    const totalRequests = this.stats.successfulRequests;
    this.stats.averageResponseTime = (
      (this.stats.averageResponseTime * (totalRequests - 1)) + responseTime
    ) / totalRequests;
  }

  private getPriorityValue(priority: 'low' | 'medium' | 'high'): number {
    switch (priority) {
      case 'high': return 3;
      case 'medium': return 2;
      case 'low': return 1;
      default: return 2;
    }
  }

  private async processQueue(): Promise<void> {
    if (this.destroyed) {
      return;
    }

    try {
      // Process queue every 100ms
      while (!this.destroyed) {
        await this.sleep(100);

        if (this.requestQueue.length > 0 && this.activeRequests < this.config.maxRequests) {
          // Sort queue by priority and timestamp
          this.requestQueue.sort((a, b) => {
            if (a.priority !== b.priority) {
              return b.priority - a.priority; // Higher priority first
            }
            return a.timestamp - b.timestamp; // FIFO for same priority
          });

          const queueItem = this.requestQueue.shift();
          if (queueItem) {
            this.stats.queuedRequests--;
            
            // Execute queued request
            this.executeRequest(queueItem.request, queueItem.timestamp)
              .then(queueItem.resolve)
              .catch(queueItem.reject);
          }
        }
      }
    } catch (error) {
      logger.error('ConnectionPoolService: Queue processing error', {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup and destroy the service
   */
  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;

    // Clear queue
    this.requestQueue.forEach(item => {
      item.reject(new Error('ConnectionPoolService destroyed'));
    });
    this.requestQueue = [];

    // Destroy agents
    this.httpAgent.destroy();
    this.httpsAgent.destroy();

    // Clear cache
    this.cache.flushAll();
    this.cache.close();

    // Clear axios instances
    this.axiosInstances.clear();

    logger.info('ConnectionPoolService: Destroyed and cleaned up resources');
  }
}