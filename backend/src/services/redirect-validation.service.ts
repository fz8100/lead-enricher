/**
 * Website Domain Redirect Validation Service
 * Handles website redirect following with rate limiting and domain verification
 */

import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { Agent as HttpAgent } from 'http';
import { Agent as HttpsAgent } from 'https';
import NodeCache from 'node-cache';
import { logger } from '../utils/logger';

export interface RedirectValidationConfig {
  timeout: number;
  maxRedirects: number;
  maxConcurrentRequests: number;
  rateLimitPerMinute: number;
  cacheTTL: number;
  userAgent: string;
  connectTimeout: number;
  retryAttempts: number;
  retryDelay: number;
}

export interface RedirectValidationResult {
  originalUrl: string;
  finalUrl: string;
  redirectChain: string[];
  isRedirect: boolean;
  redirectCount: number;
  domainChanged: boolean;
  originalDomain: string;
  finalDomain: string;
  responseTime: number;
  statusCode: number;
  error?: {
    type: 'timeout' | 'network' | 'too_many_redirects' | 'blocked' | 'invalid_url';
    message: string;
  };
}

interface RateLimitState {
  requests: number[];
  lastCleanup: number;
}

export class RedirectValidationService {
  private httpClient: AxiosInstance;
  private cache: NodeCache;
  private config: RedirectValidationConfig;
  private rateLimitState: RateLimitState;
  private activeRequests = 0;

  constructor(config: Partial<RedirectValidationConfig> = {}) {
    this.config = {
      timeout: 10000,
      maxRedirects: 10,
      maxConcurrentRequests: 5,
      rateLimitPerMinute: 30,
      cacheTTL: 24 * 60 * 60, // 24 hours
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      connectTimeout: 5000,
      retryAttempts: 2,
      retryDelay: 1000,
      ...config
    };

    // Create HTTP client with connection pooling
    this.httpClient = axios.create({
      timeout: this.config.timeout,
      maxRedirects: 0, // Handle redirects manually
      validateStatus: (status) => status < 400 || status === 404, // Don't throw on 3xx or 404
      httpAgent: new HttpAgent({
        keepAlive: true,
        maxSockets: this.config.maxConcurrentRequests,
        timeout: this.config.connectTimeout
      }),
      httpsAgent: new HttpsAgent({
        keepAlive: true,
        maxSockets: this.config.maxConcurrentRequests,
        timeout: this.config.connectTimeout,
        rejectUnauthorized: false // Handle self-signed certificates
      }),
      headers: {
        'User-Agent': this.config.userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      }
    });

    this.cache = new NodeCache({
      stdTTL: this.config.cacheTTL,
      deleteOnExpire: true,
      checkperiod: 600
    });

    this.rateLimitState = {
      requests: [],
      lastCleanup: Date.now()
    };

    logger.info('RedirectValidationService: Initialized with configuration', {
      maxRedirects: this.config.maxRedirects,
      rateLimitPerMinute: this.config.rateLimitPerMinute,
      cacheTTL: this.config.cacheTTL
    });
  }

  /**
   * Validate and follow redirects for a website URL
   */
  async validateRedirects(url: string): Promise<RedirectValidationResult> {
    const startTime = Date.now();
    const normalizedUrl = this.normalizeUrl(url);
    
    if (!normalizedUrl) {
      return this.createErrorResult(url, url, 'invalid_url', 'Invalid URL format', startTime);
    }

    const cacheKey = `redirect:${normalizedUrl}`;

    // Check cache first
    const cachedResult = this.cache.get<RedirectValidationResult>(cacheKey);
    if (cachedResult) {
      logger.debug('RedirectValidationService: Cache hit for URL', { url: normalizedUrl });
      return cachedResult;
    }

    try {
      // Apply rate limiting and concurrency control
      await this.enforceRateLimit();
      await this.enforceMaxConcurrency();

      const result = await this.followRedirects(normalizedUrl);
      
      // Cache successful results
      if (!result.error) {
        this.cache.set(cacheKey, result);
      }

      logger.debug('RedirectValidationService: Validation completed', {
        originalUrl: normalizedUrl,
        finalUrl: result.finalUrl,
        redirectCount: result.redirectCount,
        responseTime: result.responseTime
      });

      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('RedirectValidationService: Validation failed', {
        url: normalizedUrl,
        error: errorMessage
      });

      return this.createErrorResult(
        normalizedUrl,
        normalizedUrl,
        'network',
        errorMessage,
        startTime
      );
    } finally {
      this.activeRequests--;
    }
  }

  /**
   * Check if two domains redirect to each other
   */
  async checkDomainRedirection(domain1: string, domain2: string): Promise<{
    domain1RedirectsToDomain2: boolean;
    domain2RedirectsToDomain1: boolean;
    mutualRedirection: boolean;
    results: {
      domain1: RedirectValidationResult;
      domain2: RedirectValidationResult;
    };
  }> {
    const url1 = this.ensureHttpProtocol(domain1);
    const url2 = this.ensureHttpProtocol(domain2);

    const [result1, result2] = await Promise.all([
      this.validateRedirects(url1),
      this.validateRedirects(url2)
    ]);

    const domain1Final = this.extractDomain(result1.finalUrl);
    const domain2Final = this.extractDomain(result2.finalUrl);

    const domain1RedirectsToDomain2 = domain1Final === this.extractDomain(url2);
    const domain2RedirectsToDomain1 = domain2Final === this.extractDomain(url1);

    return {
      domain1RedirectsToDomain2,
      domain2RedirectsToDomain1,
      mutualRedirection: domain1RedirectsToDomain2 && domain2RedirectsToDomain1,
      results: {
        domain1: result1,
        domain2: result2
      }
    };
  }

  /**
   * Get service statistics
   */
  getStats(): {
    cacheStats: {
      keys: number;
      hits: number;
      misses: number;
      hitRate: number;
    };
    rateLimitStats: {
      requestsInLastMinute: number;
      currentConcurrency: number;
      maxConcurrency: number;
    };
    healthStatus: 'healthy' | 'degraded' | 'overloaded';
  } {
    const cacheStats = this.cache.getStats();
    const totalRequests = cacheStats.hits + cacheStats.misses;

    this.cleanupRateLimitState();

    return {
      cacheStats: {
        keys: cacheStats.keys,
        hits: cacheStats.hits,
        misses: cacheStats.misses,
        hitRate: totalRequests > 0 ? cacheStats.hits / totalRequests : 0
      },
      rateLimitStats: {
        requestsInLastMinute: this.rateLimitState.requests.length,
        currentConcurrency: this.activeRequests,
        maxConcurrency: this.config.maxConcurrentRequests
      },
      healthStatus: this.determineHealthStatus()
    };
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.flushAll();
    logger.info('RedirectValidationService: Cache cleared');
  }

  /**
   * Private helper methods
   */
  private async followRedirects(url: string): Promise<RedirectValidationResult> {
    const startTime = Date.now();
    const redirectChain: string[] = [url];
    let currentUrl = url;
    let redirectCount = 0;

    const originalDomain = this.extractDomain(url);

    for (let i = 0; i < this.config.maxRedirects; i++) {
      try {
        const response = await this.makeRequest(currentUrl);
        
        // Check if this is a redirect
        if (response.status >= 300 && response.status < 400 && response.headers.location) {
          redirectCount++;
          const redirectUrl = this.resolveRedirectUrl(currentUrl, response.headers.location);
          
          if (!redirectUrl) {
            break;
          }

          currentUrl = redirectUrl;
          redirectChain.push(currentUrl);
          
          // Prevent infinite loops
          if (redirectChain.slice(0, -1).includes(currentUrl)) {
            logger.warn('RedirectValidationService: Redirect loop detected', {
              url,
              currentUrl,
              redirectCount
            });
            break;
          }
        } else {
          // Final response
          break;
        }
      } catch (error) {
        logger.debug('RedirectValidationService: Request failed during redirect follow', {
          url: currentUrl,
          redirectCount,
          error: error instanceof Error ? error.message : String(error)
        });
        break;
      }
    }

    const finalDomain = this.extractDomain(currentUrl);
    const responseTime = Date.now() - startTime;

    return {
      originalUrl: url,
      finalUrl: currentUrl,
      redirectChain,
      isRedirect: redirectCount > 0,
      redirectCount,
      domainChanged: originalDomain !== finalDomain,
      originalDomain,
      finalDomain,
      responseTime,
      statusCode: 200 // Simplified for successful completion
    };
  }

  private async makeRequest(url: string): Promise<any> {
    const config: AxiosRequestConfig = {
      method: 'HEAD', // Use HEAD to minimize data transfer
      url,
      timeout: this.config.timeout
    };

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        return await this.httpClient.request(config);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < this.config.retryAttempts) {
          await this.sleep(this.config.retryDelay * attempt);
        }
      }
    }

    throw lastError;
  }

  private async enforceRateLimit(): Promise<void> {
    this.cleanupRateLimitState();

    if (this.rateLimitState.requests.length >= this.config.rateLimitPerMinute) {
      const oldestRequest = this.rateLimitState.requests[0];
      const waitTime = 60000 - (Date.now() - oldestRequest);
      
      if (waitTime > 0) {
        logger.debug('RedirectValidationService: Rate limit reached, waiting', { waitTime });
        await this.sleep(waitTime);
        this.cleanupRateLimitState();
      }
    }

    this.rateLimitState.requests.push(Date.now());
  }

  private async enforceMaxConcurrency(): Promise<void> {
    while (this.activeRequests >= this.config.maxConcurrentRequests) {
      await this.sleep(100); // Wait 100ms before checking again
    }
    
    this.activeRequests++;
  }

  private cleanupRateLimitState(): void {
    const now = Date.now();
    const cutoff = now - 60000; // 1 minute ago

    if (now - this.rateLimitState.lastCleanup > 10000) { // Cleanup every 10 seconds
      this.rateLimitState.requests = this.rateLimitState.requests.filter(
        timestamp => timestamp > cutoff
      );
      this.rateLimitState.lastCleanup = now;
    }
  }

  private determineHealthStatus(): 'healthy' | 'degraded' | 'overloaded' {
    const concurrencyRatio = this.activeRequests / this.config.maxConcurrentRequests;
    const rateUsage = this.rateLimitState.requests.length / this.config.rateLimitPerMinute;

    if (concurrencyRatio > 0.9 || rateUsage > 0.9) {
      return 'overloaded';
    } else if (concurrencyRatio > 0.7 || rateUsage > 0.7) {
      return 'degraded';
    } else {
      return 'healthy';
    }
  }

  private normalizeUrl(url: string): string | null {
    try {
      if (!url || typeof url !== 'string') {
        return null;
      }

      let normalizedUrl = url.trim();
      
      // Add protocol if missing
      if (!normalizedUrl.match(/^https?:\/\//)) {
        normalizedUrl = `https://${normalizedUrl}`;
      }

      // Validate URL format
      new URL(normalizedUrl);
      
      return normalizedUrl;
    } catch (error) {
      return null;
    }
  }

  private ensureHttpProtocol(domain: string): string {
    if (domain.match(/^https?:\/\//)) {
      return domain;
    }
    return `https://${domain}`;
  }

  private extractDomain(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch (error) {
      return '';
    }
  }

  private resolveRedirectUrl(baseUrl: string, location: string): string | null {
    try {
      if (location.match(/^https?:\/\//)) {
        return location;
      }
      
      const base = new URL(baseUrl);
      
      if (location.startsWith('/')) {
        return `${base.protocol}//${base.host}${location}`;
      } else {
        return new URL(location, baseUrl).href;
      }
    } catch (error) {
      logger.warn('RedirectValidationService: Failed to resolve redirect URL', {
        baseUrl,
        location,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  private createErrorResult(
    originalUrl: string,
    finalUrl: string,
    errorType: 'timeout' | 'network' | 'too_many_redirects' | 'blocked' | 'invalid_url',
    errorMessage: string,
    startTime: number
  ): RedirectValidationResult {
    return {
      originalUrl,
      finalUrl,
      redirectChain: [originalUrl],
      isRedirect: false,
      redirectCount: 0,
      domainChanged: false,
      originalDomain: this.extractDomain(originalUrl),
      finalDomain: this.extractDomain(finalUrl),
      responseTime: Date.now() - startTime,
      statusCode: 0,
      error: {
        type: errorType,
        message: errorMessage
      }
    };
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.cache.flushAll();
    this.cache.close();
    logger.info('RedirectValidationService: Destroyed and cleaned up resources');
  }
}