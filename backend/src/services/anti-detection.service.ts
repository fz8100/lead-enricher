/**
 * Comprehensive Anti-Detection Service Orchestrator
 * Integrates all anti-detection components for seamless scraping
 */

import { CookieJar } from 'tough-cookie';
import { logger } from '../utils/logger';
import { UserAgentManager, UserAgentInfo } from '../utils/user-agent-manager';
import { RequestTimingManager } from '../utils/request-timing';
import { SessionManager } from '../utils/session-manager';
import { HeaderRandomizer, RandomizedHeaders } from '../utils/header-randomizer';
import { CircuitBreaker } from '../utils/circuit-breaker';
import { RateLimitMiddleware } from '../middleware/rate-limit-middleware';
import { ConnectionPoolService, PooledRequest } from './connection-pool.service';

export interface AntiDetectionConfig {
  // User agent configuration
  userAgentStrategy: 'random' | 'weighted' | 'sequential' | 'session';
  
  // Session configuration
  sessionDuration: number;
  maxRequestsPerSession: number;
  sessionRotationStrategy: 'time' | 'requests' | 'hybrid';
  
  // Timing configuration
  baseDelay: number;
  minDelay: number;
  maxDelay: number;
  healthcareSlowdown: number;
  respectPeakHours: boolean;
  
  // Rate limiting
  maxRequestsPerMinute: number;
  burstAllowance: number;
  adaptiveRateLimiting: boolean;
  
  // Circuit breaker
  failureThreshold: number;
  recoveryTimeout: number;
  
  // Header randomization
  randomizeHeaders: boolean;
  includeReferer: boolean;
  healthcareOptimizations: boolean;
  
  // Platform-specific settings
  platformSettings: {
    google: {
      maxRequestsPerMinute: number;
      respectRobotsTxt: boolean;
      preferBusinessHours: boolean;
    };
    yelp: {
      maxRequestsPerMinute: number;
      respectRobotsTxt: boolean;
      preferBusinessHours: boolean;
    };
  };
}

export interface ScrapingContext {
  platform: 'google' | 'yelp';
  operation: 'search' | 'detail' | 'navigation';
  businessName: string;
  isHealthcare: boolean;
  priority: 'low' | 'medium' | 'high';
  retryAttempt: number;
  sessionId?: string;
}

export interface ScrapingRequest {
  url: string;
  context: ScrapingContext;
  customHeaders?: Record<string, string>;
  timeout?: number;
}

export interface ScrapingResponse {
  success: boolean;
  data?: string;
  headers?: Record<string, string>;
  cookies?: string[];
  statusCode?: number;
  responseTime: number;
  error?: {
    type: 'rate_limit' | 'blocked' | 'timeout' | 'network' | 'circuit_open';
    message: string;
    retryable: boolean;
    retryAfter?: number;
  };
}

export interface AntiDetectionStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  circuitBreakerActivations: number;
  sessionRotations: number;
  rateLimitHits: number;
  platformStats: {
    google: PlatformStats;
    yelp: PlatformStats;
  };
  userAgentStats: {
    totalAgents: number;
    currentAgent: UserAgentInfo | null;
    rotationCount: number;
  };
  healthStatus: 'healthy' | 'degraded' | 'critical';
  recommendations: string[];
}

interface PlatformStats {
  requests: number;
  successes: number;
  failures: number;
  averageResponseTime: number;
  lastRequestTime: number;
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
}

export class AntiDetectionService {
  private config: AntiDetectionConfig;
  private userAgentManager!: UserAgentManager;
  private requestTimingManager!: RequestTimingManager;
  private sessionManager!: SessionManager;
  private headerRandomizer!: HeaderRandomizer;
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private rateLimitMiddleware!: RateLimitMiddleware;
  private connectionPoolService!: ConnectionPoolService;
  private stats!: AntiDetectionStats;
  private startTime = Date.now();

  constructor(config?: Partial<AntiDetectionConfig>) {
    this.config = {
      // Performance optimized configuration
      userAgentStrategy: 'session',
      sessionDuration: 12 * 60 * 1000,     // 12 minutes (faster rotation)
      maxRequestsPerSession: 75,            // Higher requests per session
      sessionRotationStrategy: 'hybrid',
      baseDelay: 1200,                      // Reduced base delay for performance
      minDelay: 800,                        // Reduced minimum delay
      maxDelay: 3000,                       // Reduced maximum delay
      healthcareSlowdown: 0.8,              // Healthcare gets faster processing
      respectPeakHours: true,
      maxRequestsPerMinute: 40,             // Increased rate limit
      burstAllowance: 1.5,                  // Higher burst allowance
      adaptiveRateLimiting: true,
      failureThreshold: 7,                  // More tolerant of failures
      recoveryTimeout: 45000,               // Faster recovery
      randomizeHeaders: true,
      includeReferer: true,
      healthcareOptimizations: true,
      platformSettings: {
        google: {
          maxRequestsPerMinute: 35,         // Increased Google rate limit
          respectRobotsTxt: true,
          preferBusinessHours: false
        },
        yelp: {
          maxRequestsPerMinute: 30,         // Increased Yelp rate limit
          respectRobotsTxt: true,
          preferBusinessHours: false
        }
      },
      ...config
    };

    // Initialize components
    this.initializeComponents();

    logger.info('AntiDetectionService: Initialized with advanced anti-detection measures and connection pooling', {
      config: this.config,
      components: {
        userAgents: this.userAgentManager.getTotalUserAgents(),
        platforms: Object.keys(this.config.platformSettings).length,
        circuitBreakers: this.circuitBreakers.size,
        connectionPooling: true
      }
    });
  }

  /**
   * Execute a scraping request with full anti-detection measures
   */
  public async executeRequest(request: ScrapingRequest): Promise<ScrapingResponse> {
    const startTime = Date.now();
    const { context } = request;

    try {
      // Pre-flight checks
      await this.preFlightChecks(context);

      // Apply rate limiting
      await this.applyRateLimiting(context);

      // Get current session and user agent
      const { sessionInfo: _sessionInfo, cookieJar, userAgent } = await this.sessionManager.getCurrentSession(context.platform);

      // Generate randomized headers
      const headers = this.generateHeaders(userAgent, context, request.customHeaders);

      // Apply request timing
      await this.applyRequestTiming(context);

      // Execute the request through circuit breaker
      const response = await this.executeWithCircuitBreaker(request, headers, cookieJar);

      // Post-processing
      await this.postProcessRequest(context, response, Date.now() - startTime);

      return response;

    } catch (error) {
      const errorResponse = this.handleError(error, context, Date.now() - startTime);
      await this.postProcessRequest(context, errorResponse, Date.now() - startTime);
      return errorResponse;
    }
  }

  /**
   * Get comprehensive anti-detection statistics
   */
  public getStats(): AntiDetectionStats & {
    connectionPool: ReturnType<ConnectionPoolService['getStats']>;
  } {
    this.updateStats();
    return { 
      ...this.stats,
      connectionPool: this.connectionPoolService.getStats()
    };
  }

  /**
   * Get health status and recommendations
   */
  public getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'critical';
    issues: string[];
    recommendations: string[];
    componentHealth: {
      rateLimiting: boolean;
      circuitBreakers: boolean;
      sessionManagement: boolean;
      timing: boolean;
    };
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    const componentHealth = {
      rateLimiting: true,
      circuitBreakers: true,
      sessionManagement: true,
      timing: true
    };

    // Check circuit breakers
    for (const [platform, breaker] of this.circuitBreakers) {
      const health = breaker.getHealthStatus();
      if (!health.healthy) {
        issues.push(`Circuit breaker for ${platform} is unhealthy: ${health.issues.join(', ')}`);
        recommendations.push(...health.recommendations);
        componentHealth.circuitBreakers = false;
      }
    }

    // Check rate limiting
    const rateLimitStats = this.rateLimitMiddleware.getStats();
    for (const [platform, stats] of Object.entries(rateLimitStats.platforms)) {
      if (stats.consecutiveFailures > 3) {
        issues.push(`High failure rate for ${platform} platform`);
        recommendations.push(`Consider reducing request rate for ${platform}`);
        componentHealth.rateLimiting = false;
      }
    }

    // Check session management
    const sessionStats = this.sessionManager.getStats();
    if (!sessionStats.currentSessionInfo || sessionStats.sessionCount === 0) {
      issues.push('Session management issues detected');
      recommendations.push('Review session configuration and rotation strategy');
      componentHealth.sessionManagement = false;
    }

    // Check timing
    const timingStats = this.requestTimingManager.getStats();
    if (timingStats.successRate < 0.7) {
      issues.push('Low request success rate detected');
      recommendations.push('Increase delays between requests');
      componentHealth.timing = false;
    }

    // Check connection pool health
    const poolHealth = this.connectionPoolService.getHealthStatus();
    if (poolHealth.status === 'overloaded') {
      issues.push('Connection pool is overloaded');
      recommendations.push('Increase connection pool size or reduce request rate');
    } else if (poolHealth.status === 'degraded') {
      issues.push('Connection pool performance degraded');
      recommendations.push('Monitor connection pool metrics and consider optimization');
    }

    // Determine overall health status
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
    if (issues.length > 0) {
      const criticalIssues = issues.filter(issue => 
        issue.includes('circuit breaker') || issue.includes('blocked') || issue.includes('critical')
      );
      status = criticalIssues.length > 0 ? 'critical' : 'degraded';
    }

    return {
      status,
      issues,
      recommendations,
      componentHealth
    };
  }

  /**
   * Manually rotate session (useful for recovery)
   */
  public async rotateSession(platform?: string): Promise<void> {
    await this.sessionManager.forceRotateSession(platform);
    this.stats.sessionRotations++;
    
    logger.info('AntiDetectionService: Manually rotated session', {
      platform,
      totalRotations: this.stats.sessionRotations
    });
  }

  /**
   * Reset circuit breaker for platform
   */
  public resetCircuitBreaker(platform: string): void {
    const circuitBreaker = this.circuitBreakers.get(platform);
    if (circuitBreaker) {
      circuitBreaker.forceClose('Manual reset');
      logger.info('AntiDetectionService: Reset circuit breaker', { platform });
    }
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<AntiDetectionConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };

    // Update component configurations
    this.requestTimingManager.updateConfig({
      baseDelay: this.config.baseDelay,
      minDelay: this.config.minDelay,
      maxDelay: this.config.maxDelay,
      healthcareSlowdown: this.config.healthcareSlowdown
    });

    this.sessionManager.updateConfig({
      sessionDuration: this.config.sessionDuration,
      maxRequestsPerSession: this.config.maxRequestsPerSession,
      rotationStrategy: this.config.sessionRotationStrategy
    });

    this.rateLimitMiddleware.updateConfig({
      maxRequests: this.config.maxRequestsPerMinute,
      burstAllowance: this.config.burstAllowance,
      adaptiveScaling: this.config.adaptiveRateLimiting
    });

    logger.info('AntiDetectionService: Configuration updated', {
      oldConfig,
      newConfig: this.config
    });
  }

  /**
   * Initialize all anti-detection components
   */
  private initializeComponents(): void {
    // Initialize user agent manager
    this.userAgentManager = new UserAgentManager();

    // Initialize request timing manager
    this.requestTimingManager = new RequestTimingManager({
      baseDelay: this.config.baseDelay,
      minDelay: this.config.minDelay,
      maxDelay: this.config.maxDelay,
      healthcareSlowdown: this.config.healthcareSlowdown
    });

    // Initialize session manager
    this.sessionManager = new SessionManager(this.userAgentManager, {
      sessionDuration: this.config.sessionDuration,
      maxRequestsPerSession: this.config.maxRequestsPerSession,
      rotationStrategy: this.config.sessionRotationStrategy
    });

    // Initialize header randomizer
    this.headerRandomizer = new HeaderRandomizer({
      includeReferer: this.config.includeReferer,
      healthcareOptimizations: this.config.healthcareOptimizations
    });

    // Initialize circuit breakers for each platform
    for (const platform of ['google', 'yelp']) {
      const circuitBreaker = new CircuitBreaker(platform, {
        failureThreshold: this.config.failureThreshold,
        timeout: this.config.recoveryTimeout
      });
      this.circuitBreakers.set(platform, circuitBreaker);
    }

    // Initialize rate limiting middleware
    this.rateLimitMiddleware = new RateLimitMiddleware(this.requestTimingManager, {
      maxRequests: this.config.maxRequestsPerMinute,
      burstAllowance: this.config.burstAllowance,
      adaptiveScaling: this.config.adaptiveRateLimiting,
      healthcareMultiplier: 1 / this.config.healthcareSlowdown, // Inverse for rate limiting
      platformLimits: {
        google: {
          maxRequests: this.config.platformSettings.google.maxRequestsPerMinute,
          windowMs: 60000
        },
        yelp: {
          maxRequests: this.config.platformSettings.yelp.maxRequestsPerMinute,
          windowMs: 60000
        }
      }
    });

    // Initialize connection pool service
    this.connectionPoolService = new ConnectionPoolService({
      maxSockets: this.config.maxRequestsPerMinute * 2, // Allow more sockets than rate limit
      maxFreeSockets: Math.floor(this.config.maxRequestsPerMinute / 2),
      timeout: 30000,
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxRequests: this.config.maxRequestsPerMinute,
      maxRequestsPerHost: Math.floor(this.config.maxRequestsPerMinute / 2),
      cache: {
        enabled: true,
        ttl: 300, // 5 minutes cache for responses
        maxSize: 500
      },
      retries: {
        attempts: 2,
        delay: this.config.baseDelay,
        factor: 1.5
      }
    });

    // Initialize statistics
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0,
      circuitBreakerActivations: 0,
      sessionRotations: 0,
      rateLimitHits: 0,
      platformStats: {
        google: this.initializePlatformStats(),
        yelp: this.initializePlatformStats()
      },
      userAgentStats: {
        totalAgents: this.userAgentManager.getTotalUserAgents(),
        currentAgent: null,
        rotationCount: 0
      },
      healthStatus: 'healthy',
      recommendations: []
    };
  }

  /**
   * Pre-flight checks before making request
   */
  private async preFlightChecks(context: ScrapingContext): Promise<void> {
    // Check if circuit breaker allows requests
    const circuitBreaker = this.circuitBreakers.get(context.platform);
    if (circuitBreaker && !circuitBreaker.canExecute()) {
      throw new Error(`Circuit breaker is open for ${context.platform}`);
    }

    // Respect business hours preference
    const platformSettings = this.config.platformSettings[context.platform];
    if (platformSettings.preferBusinessHours && this.isOutsideBusinessHours()) {
      logger.debug('AntiDetectionService: Outside preferred business hours', {
        platform: context.platform
      });
    }

    // Healthcare-specific checks
    if (context.isHealthcare && this.config.healthcareOptimizations) {
      // Additional healthcare compliance checks could go here
      logger.debug('AntiDetectionService: Healthcare request detected, applying optimizations');
    }
  }

  /**
   * Apply rate limiting
   */
  private async applyRateLimiting(context: ScrapingContext): Promise<void> {
    const rateLimitResult = await this.rateLimitMiddleware.checkRateLimit({
      platform: context.platform,
      isHealthcare: context.isHealthcare,
      priority: context.priority,
      operation: context.operation
    });

    if (!rateLimitResult.allowed) {
      this.stats.rateLimitHits++;
      
      if (rateLimitResult.retryAfter) {
        await this.sleep(rateLimitResult.retryAfter);
      }

      throw new Error(`Rate limit exceeded for ${context.platform}. Retry after: ${rateLimitResult.retryAfter}ms`);
    }
  }

  /**
   * Generate headers for request
   */
  private generateHeaders(
    userAgent: UserAgentInfo,
    context: ScrapingContext,
    customHeaders?: Record<string, string>
  ): RandomizedHeaders {
    let headers: RandomizedHeaders;

    if (this.config.randomizeHeaders) {
      headers = this.headerRandomizer.generateScenarioHeaders(
        userAgent,
        this.getScenarioForContext(context)
      );
    } else {
      headers = this.headerRandomizer.generateHeaders(userAgent, {
        isHealthcareRequest: context.isHealthcare,
        requestType: context.operation
      });
    }

    // Merge custom headers
    if (customHeaders) {
      Object.assign(headers, customHeaders);
    }

    return headers;
  }

  /**
   * Apply request timing
   */
  private async applyRequestTiming(context: ScrapingContext): Promise<void> {
    await this.requestTimingManager.applyRequestDelay({
      isHealthcare: context.isHealthcare,
      priority: context.priority,
      respectPeakHours: this.config.respectPeakHours
    });

    // Additional delay for retries
    if (context.retryAttempt > 0) {
      await this.requestTimingManager.applyBackoffDelay(context.retryAttempt, {
        type: 'server_error'
      });
    }
  }

  /**
   * Execute request with circuit breaker protection
   */
  private async executeWithCircuitBreaker(
    request: ScrapingRequest,
    headers: RandomizedHeaders,
    cookieJar: CookieJar
  ): Promise<ScrapingResponse> {
    const circuitBreaker = this.circuitBreakers.get(request.context.platform)!;

    return await circuitBreaker.execute(async () => {
      // Here you would implement the actual HTTP request
      // For now, we'll simulate it
      return await this.simulateHttpRequest(request, headers, cookieJar);
    }, {
      operation: request.context.operation,
      priority: request.context.priority,
      timeout: request.timeout
    });
  }

  /**
   * Execute HTTP request using connection pool
   */
  private async simulateHttpRequest(
    request: ScrapingRequest,
    headers: RandomizedHeaders,
    cookieJar: CookieJar
  ): Promise<ScrapingResponse> {
    try {
      // Create cache key for GET requests
      const cacheKey = request.url.includes('?') || request.customHeaders ? 
        undefined : `scrape:${request.url}`;

      // Prepare pooled request
      const pooledRequest: PooledRequest = {
        url: request.url,
        method: 'GET',
        headers: {
          ...headers,
          ...(request.customHeaders || {})
        },
        timeout: request.timeout || this.config.baseDelay * 3,
        cookieJar,
        cacheKey,
        priority: this.getPriorityFromContext(request.context)
      };

      // Execute request through connection pool
      const pooledResponse = await this.connectionPoolService.request(pooledRequest);

      // Extract cookies from response headers
      const cookies: string[] = [];
      const setCookieHeader = pooledResponse.headers['set-cookie'];
      if (setCookieHeader) {
        if (Array.isArray(setCookieHeader)) {
          cookies.push(...setCookieHeader);
        } else {
          cookies.push(setCookieHeader);
        }
      }

      return {
        success: true,
        data: pooledResponse.data,
        headers: pooledResponse.headers,
        cookies,
        statusCode: pooledResponse.status,
        responseTime: pooledResponse.responseTime
      };

    } catch (error) {
      // Handle connection pool errors
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      if (errorMessage.includes('timeout')) {
        throw new Error('Request timeout');
      } else if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
        throw new Error('Network error');
      } else if (errorMessage.includes('429') || errorMessage.includes('rate limit')) {
        throw new Error('Rate limit exceeded');
      } else {
        throw new Error(`Request failed: ${errorMessage}`);
      }
    }
  }

  /**
   * Get priority from scraping context
   */
  private getPriorityFromContext(context: ScrapingContext): 'low' | 'medium' | 'high' {
    if (context.priority === 'high' || context.isHealthcare) {
      return 'high';
    } else if (context.operation === 'detail' || context.priority === 'medium') {
      return 'medium';
    } else {
      return 'low';
    }
  }

  /**
   * Post-process request and update statistics
   */
  private async postProcessRequest(
    context: ScrapingContext,
    response: ScrapingResponse,
    executionTime: number
  ): Promise<void> {
    // Update session request count
    this.sessionManager.incrementRequestCount();

    // Record with rate limit middleware
    this.rateLimitMiddleware.recordRequest({
      platform: context.platform,
      isHealthcare: context.isHealthcare,
      success: response.success,
      responseTime: response.responseTime
    });

    // Update timing manager
    if (response.success) {
      this.requestTimingManager.resetFailureCount();
    }

    // Update statistics
    this.updateRequestStats(context, response, executionTime);

    // Add cookies to session if available
    if (response.cookies && response.cookies.length > 0) {
      await this.sessionManager.addCookies(response.cookies, this.getDomainFromPlatform(context.platform));
    }
  }

  /**
   * Handle errors and create error response
   */
  private handleError(error: unknown, context: ScrapingContext, executionTime: number): ScrapingResponse {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    let errorType: 'rate_limit' | 'blocked' | 'timeout' | 'network' | 'circuit_open' = 'network';
    let retryable = true;
    let retryAfter: number | undefined;

    // Classify error
    if (errorMessage.includes('rate limit')) {
      errorType = 'rate_limit';
      retryAfter = 60000; // 1 minute
    } else if (errorMessage.includes('blocked') || errorMessage.includes('captcha')) {
      errorType = 'blocked';
      retryable = false;
    } else if (errorMessage.includes('timeout')) {
      errorType = 'timeout';
    } else if (errorMessage.includes('circuit breaker')) {
      errorType = 'circuit_open';
      retryAfter = this.circuitBreakers.get(context.platform)?.getRecommendedBackoff();
    }

    logger.error('AntiDetectionService: Request failed', {
      context,
      error: errorMessage,
      errorType,
      executionTime
    });

    return {
      success: false,
      responseTime: executionTime,
      error: {
        type: errorType,
        message: errorMessage,
        retryable,
        retryAfter
      }
    };
  }

  /**
   * Update request statistics
   */
  private updateRequestStats(
    context: ScrapingContext,
    response: ScrapingResponse,
    executionTime: number
  ): void {
    this.stats.totalRequests++;
    
    if (response.success) {
      this.stats.successfulRequests++;
    } else {
      this.stats.failedRequests++;
    }

    // Update average response time
    this.stats.averageResponseTime = (
      (this.stats.averageResponseTime * (this.stats.totalRequests - 1)) + executionTime
    ) / this.stats.totalRequests;

    // Update platform statistics
    const platformStats = this.stats.platformStats[context.platform];
    platformStats.requests++;
    platformStats.lastRequestTime = Date.now();
    
    if (response.success) {
      platformStats.successes++;
    } else {
      platformStats.failures++;
    }

    platformStats.averageResponseTime = (
      (platformStats.averageResponseTime * (platformStats.requests - 1)) + executionTime
    ) / platformStats.requests;

    // Update circuit breaker state
    const circuitBreaker = this.circuitBreakers.get(context.platform);
    if (circuitBreaker) {
      platformStats.circuitState = circuitBreaker.getState();
      
      if (platformStats.circuitState === 'OPEN') {
        this.stats.circuitBreakerActivations++;
      }
    }
  }

  /**
   * Update overall statistics
   */
  private updateStats(): void {
    // Update user agent stats
    const sessionStats = this.sessionManager.getStats();
    this.stats.userAgentStats.currentAgent = sessionStats.currentSessionInfo?.userAgent || null;

    // Update health status
    const healthStatus = this.getHealthStatus();
    this.stats.healthStatus = healthStatus.status;
    this.stats.recommendations = healthStatus.recommendations;
  }

  /**
   * Helper methods
   */
  private initializePlatformStats(): PlatformStats {
    return {
      requests: 0,
      successes: 0,
      failures: 0,
      averageResponseTime: 0,
      lastRequestTime: 0,
      circuitState: 'CLOSED'
    };
  }

  private getScenarioForContext(context: ScrapingContext): 'google_search' | 'yelp_search' | 'direct_navigation' | 'follow_link' {
    if (context.platform === 'google') {
      return context.operation === 'search' ? 'google_search' : 'follow_link';
    } else {
      return context.operation === 'search' ? 'yelp_search' : 'follow_link';
    }
  }

  private getDomainFromPlatform(platform: string): string {
    return platform === 'google' ? 'google.com' : 'yelp.com';
  }

  private isOutsideBusinessHours(): boolean {
    const now = new Date();
    const hour = now.getHours();
    const dayOfWeek = now.getDay();
    
    const isBusinessDay = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isBusinessHour = hour >= 8 && hour < 18;
    
    return !isBusinessDay || !isBusinessHour;
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Clear connection pool cache
   */
  public clearCache(): void {
    this.connectionPoolService.clearCache();
    logger.info('AntiDetectionService: Connection pool cache cleared');
  }

  /**
   * Get connection pool health status
   */
  public getConnectionPoolHealth(): ReturnType<typeof this.connectionPoolService.getHealthStatus> {
    return this.connectionPoolService.getHealthStatus();
  }

  /**
   * Cleanup resources
   */
  public destroy(): void {
    for (const circuitBreaker of this.circuitBreakers.values()) {
      circuitBreaker.destroy();
    }
    
    this.connectionPoolService.destroy();
    
    logger.info('AntiDetectionService: Destroyed and cleaned up resources');
  }
}