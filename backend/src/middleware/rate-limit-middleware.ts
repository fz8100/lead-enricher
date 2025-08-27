/**
 * Rate Limiting Middleware with Healthcare-Appropriate Timing
 * Implements intelligent rate limiting for scraping operations
 */

import { logger } from '../utils/logger';
import { RequestTimingManager } from '../utils/request-timing';

export interface RateLimitConfig {
  windowMs: number;                    // Time window in milliseconds
  maxRequests: number;                 // Maximum requests per window
  skipOnSuccess: boolean;              // Skip rate limiting on successful requests
  healthcareMultiplier: number;        // Slowdown for healthcare requests
  platformLimits: Record<string, {     // Platform-specific limits
    maxRequests: number;
    windowMs: number;
  }>;
  adaptiveScaling: boolean;            // Adjust limits based on success rate
  burstAllowance: number;             // Allow bursts up to this multiplier
  peakHourAdjustment: number;         // Additional slowdown during peak hours
}

export interface RateLimitState {
  requests: Array<{
    timestamp: number;
    platform: string;
    success: boolean;
    isHealthcare: boolean;
  }>;
  currentWindowStart: number;
  successRate: number;
  consecutiveFailures: number;
  isInBurst: boolean;
  peakHourActive: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number;                 // Milliseconds to wait
  reason?: string;
  currentRate: number;                 // Requests per second
  recommendedDelay: number;            // Suggested delay for next request
}

export class RateLimitMiddleware {
  private config: RateLimitConfig;
  private state: RateLimitState;
  private timingManager: RequestTimingManager;
  private platformStates: Map<string, RateLimitState> = new Map();

  constructor(
    timingManager: RequestTimingManager,
    config?: Partial<RateLimitConfig>
  ) {
    this.timingManager = timingManager;
    this.config = {
      windowMs: 60000,                    // 1 minute window
      maxRequests: 30,                    // 30 requests per minute default
      skipOnSuccess: false,
      healthcareMultiplier: 0.8,          // 20% slower for healthcare
      platformLimits: {
        'google': {
          maxRequests: 20,                // More conservative for Google
          windowMs: 60000
        },
        'yelp': {
          maxRequests: 25,                // Slightly more permissive for Yelp
          windowMs: 60000
        }
      },
      adaptiveScaling: true,
      burstAllowance: 1.5,                // Allow 50% burst
      peakHourAdjustment: 0.7,            // 30% slower during peak hours
      ...config
    };

    this.state = this.initializeState();

    logger.info('RateLimitMiddleware: Initialized', {
      config: this.config
    });
  }

  /**
   * Check if request is allowed under current rate limits
   */
  public async checkRateLimit(request: {
    platform: 'google' | 'yelp' | 'general';
    isHealthcare?: boolean;
    priority?: 'low' | 'medium' | 'high';
    operation?: string;
  }): Promise<RateLimitResult> {
    const now = Date.now();
    
    // Get platform-specific state
    const platformState = this.getPlatformState(request.platform);
    
    // Clean old requests from window
    this.cleanOldRequests(platformState, now);
    
    // Calculate current limits
    const limits = this.calculateCurrentLimits(request, platformState);
    
    // Check if request is allowed
    const currentRequests = platformState.requests.length;
    const allowed = this.isRequestAllowed(currentRequests, limits, platformState);
    
    if (!allowed) {
      const retryAfter = this.calculateRetryAfter(limits, platformState);
      
      logger.warn('RateLimitMiddleware: Request rate limited', {
        platform: request.platform,
        currentRequests,
        maxAllowed: limits.maxRequests,
        retryAfter,
        operation: request.operation
      });
      
      return {
        allowed: false,
        retryAfter,
        reason: 'Rate limit exceeded',
        currentRate: this.calculateCurrentRate(platformState),
        recommendedDelay: retryAfter
      };
    }

    // Calculate recommended delay for next request
    const recommendedDelay = await this.calculateRecommendedDelay(request, platformState);

    logger.debug('RateLimitMiddleware: Request allowed', {
      platform: request.platform,
      currentRequests,
      maxAllowed: limits.maxRequests,
      recommendedDelay,
      operation: request.operation
    });

    return {
      allowed: true,
      currentRate: this.calculateCurrentRate(platformState),
      recommendedDelay
    };
  }

  /**
   * Record a request (call after making the request)
   */
  public recordRequest(request: {
    platform: 'google' | 'yelp' | 'general';
    isHealthcare?: boolean;
    success: boolean;
    responseTime?: number;
  }): void {
    const platformState = this.getPlatformState(request.platform);
    
    // Add request to tracking
    platformState.requests.push({
      timestamp: Date.now(),
      platform: request.platform,
      success: request.success,
      isHealthcare: request.isHealthcare || false
    });

    // Update success rate
    this.updateSuccessRate(platformState);

    // Update consecutive failures
    if (request.success) {
      platformState.consecutiveFailures = 0;
    } else {
      platformState.consecutiveFailures++;
    }

    logger.debug('RateLimitMiddleware: Request recorded', {
      platform: request.platform,
      success: request.success,
      successRate: platformState.successRate,
      consecutiveFailures: platformState.consecutiveFailures
    });
  }

  /**
   * Get current rate limiting statistics
   */
  public getStats(): {
    global: RateLimitState & { currentRate: number; };
    platforms: Record<string, RateLimitState & { currentRate: number; }>;
  } {
    const globalStats = {
      ...this.state,
      currentRate: this.calculateCurrentRate(this.state)
    };

    const platformStats: Record<string, RateLimitState & { currentRate: number; }> = {};
    for (const [platform, state] of this.platformStates) {
      platformStats[platform] = {
        ...state,
        currentRate: this.calculateCurrentRate(state)
      };
    }

    return {
      global: globalStats,
      platforms: platformStats
    };
  }

  /**
   * Adjust rate limits based on performance
   */
  public adjustLimits(platform: string, adjustment: {
    successRate?: number;
    responseTime?: number;
    errorRate?: number;
  }): void {
    if (!this.config.adaptiveScaling) return;

    // const platformState = this.getPlatformState(platform);
    const platformConfig = this.config.platformLimits[platform];
    
    if (!platformConfig) return;

    let multiplier = 1.0;

    // Adjust based on success rate
    if (adjustment.successRate !== undefined) {
      if (adjustment.successRate < 0.5) {
        multiplier *= 0.5; // Halve the rate for low success
      } else if (adjustment.successRate < 0.7) {
        multiplier *= 0.7; // Reduce rate for moderate success
      } else if (adjustment.successRate > 0.95) {
        multiplier *= 1.2; // Increase rate for high success
      }
    }

    // Adjust based on response time
    if (adjustment.responseTime !== undefined) {
      if (adjustment.responseTime > 10000) { // > 10 seconds
        multiplier *= 0.6;
      } else if (adjustment.responseTime > 5000) { // > 5 seconds
        multiplier *= 0.8;
      }
    }

    // Apply adjustment
    const newMaxRequests = Math.round(platformConfig.maxRequests * multiplier);
    const adjustedMax = Math.max(5, Math.min(50, newMaxRequests)); // Keep between 5-50

    if (adjustedMax !== platformConfig.maxRequests) {
      platformConfig.maxRequests = adjustedMax;
      
      logger.info('RateLimitMiddleware: Adjusted rate limits', {
        platform,
        oldMax: platformConfig.maxRequests,
        newMax: adjustedMax,
        multiplier,
        adjustment
      });
    }
  }

  /**
   * Check if we're currently in peak hours
   */
  private isPeakHours(): boolean {
    const now = new Date();
    const hour = now.getHours();
    const dayOfWeek = now.getDay();
    
    // Business hours: Monday-Friday 8 AM - 6 PM
    const isBusinessDay = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isBusinessHour = hour >= 8 && hour < 18;
    
    return isBusinessDay && isBusinessHour;
  }

  /**
   * Initialize rate limit state
   */
  private initializeState(): RateLimitState {
    return {
      requests: [],
      currentWindowStart: Date.now(),
      successRate: 1.0,
      consecutiveFailures: 0,
      isInBurst: false,
      peakHourActive: this.isPeakHours()
    };
  }

  /**
   * Get platform-specific state
   */
  private getPlatformState(platform: string): RateLimitState {
    if (!this.platformStates.has(platform)) {
      this.platformStates.set(platform, this.initializeState());
    }
    return this.platformStates.get(platform)!;
  }

  /**
   * Clean old requests outside the current window
   */
  private cleanOldRequests(state: RateLimitState, now: number): void {
    const windowStart = now - this.config.windowMs;
    state.requests = state.requests.filter(req => req.timestamp > windowStart);
    
    if (state.requests.length === 0) {
      state.currentWindowStart = now;
    }
  }

  /**
   * Calculate current effective limits
   */
  private calculateCurrentLimits(
    request: {
      platform: 'google' | 'yelp' | 'general';
      isHealthcare?: boolean;
      priority?: 'low' | 'medium' | 'high';
    },
    state: RateLimitState
  ): { maxRequests: number; windowMs: number; } {
    // Start with platform-specific or default limits
    const platformConfig = this.config.platformLimits[request.platform];
    let maxRequests = platformConfig?.maxRequests || this.config.maxRequests;
    const windowMs = platformConfig?.windowMs || this.config.windowMs;

    // Apply healthcare adjustment
    if (request.isHealthcare) {
      maxRequests = Math.round(maxRequests * this.config.healthcareMultiplier);
    }

    // Apply peak hours adjustment
    if (this.isPeakHours()) {
      maxRequests = Math.round(maxRequests * this.config.peakHourAdjustment);
      state.peakHourActive = true;
    } else {
      state.peakHourActive = false;
    }

    // Apply adaptive scaling based on success rate
    if (this.config.adaptiveScaling) {
      const successMultiplier = state.successRate < 0.5 ? 0.5 :
                               state.successRate < 0.7 ? 0.7 :
                               state.successRate > 0.95 ? 1.2 : 1.0;
      maxRequests = Math.round(maxRequests * successMultiplier);
    }

    // Apply priority adjustments
    if (request.priority === 'high') {
      maxRequests = Math.round(maxRequests * 1.3); // 30% higher for high priority
    } else if (request.priority === 'low') {
      maxRequests = Math.round(maxRequests * 0.7); // 30% lower for low priority
    }

    // Apply consecutive failure penalty
    if (state.consecutiveFailures > 3) {
      const failurePenalty = 1 - (state.consecutiveFailures * 0.1); // 10% reduction per failure
      maxRequests = Math.round(maxRequests * Math.max(0.3, failurePenalty)); // Minimum 30%
    }

    return {
      maxRequests: Math.max(1, maxRequests), // At least 1 request allowed
      windowMs
    };
  }

  /**
   * Check if request is allowed
   */
  private isRequestAllowed(
    currentRequests: number,
    limits: { maxRequests: number; windowMs: number; },
    state: RateLimitState
  ): boolean {
    // Check normal limit
    if (currentRequests < limits.maxRequests) {
      return true;
    }

    // Check burst allowance
    const burstLimit = Math.round(limits.maxRequests * this.config.burstAllowance);
    if (currentRequests < burstLimit && !state.isInBurst) {
      state.isInBurst = true;
      logger.debug('RateLimitMiddleware: Entering burst mode', {
        currentRequests,
        normalLimit: limits.maxRequests,
        burstLimit
      });
      return true;
    }

    return false;
  }

  /**
   * Calculate retry after time
   */
  private calculateRetryAfter(
    limits: { maxRequests: number; windowMs: number; },
    state: RateLimitState
  ): number {
    if (state.requests.length === 0) {
      return 1000; // 1 second default
    }

    // Find oldest request in current window
    const oldestRequest = state.requests[0];
    const timeToExpire = (oldestRequest.timestamp + limits.windowMs) - Date.now();
    
    // Add buffer time
    const bufferTime = 5000; // 5 seconds buffer
    
    return Math.max(1000, timeToExpire + bufferTime);
  }

  /**
   * Calculate recommended delay for next request
   */
  private async calculateRecommendedDelay(
    request: {
      platform: 'google' | 'yelp' | 'general';
      isHealthcare?: boolean;
      priority?: 'low' | 'medium' | 'high';
    },
    state: RateLimitState
  ): Promise<number> {
    // Base delay from timing manager
    const baseDelay = await this.timingManager.applyRequestDelay({
      isHealthcare: request.isHealthcare,
      priority: request.priority,
      respectPeakHours: true
    });

    // Additional delay based on current rate
    const currentRate = this.calculateCurrentRate(state);
    const targetRate = this.config.maxRequests / (this.config.windowMs / 1000); // requests per second
    
    if (currentRate > targetRate) {
      const ratePenalty = (currentRate / targetRate) * 2000; // Up to 2 seconds penalty
      return baseDelay + ratePenalty;
    }

    return baseDelay;
  }

  /**
   * Calculate current request rate (requests per second)
   */
  private calculateCurrentRate(state: RateLimitState): number {
    if (state.requests.length < 2) return 0;

    const now = Date.now();
    const windowStart = now - this.config.windowMs;
    const recentRequests = state.requests.filter(req => req.timestamp > windowStart);
    
    return recentRequests.length / (this.config.windowMs / 1000);
  }

  /**
   * Update success rate for adaptive scaling
   */
  private updateSuccessRate(state: RateLimitState): void {
    if (state.requests.length === 0) return;

    const recentRequests = state.requests.slice(-20); // Last 20 requests
    const successfulRequests = recentRequests.filter(req => req.success).length;
    
    state.successRate = successfulRequests / recentRequests.length;
  }

  /**
   * Reset rate limiting state
   */
  public reset(platform?: string): void {
    if (platform) {
      this.platformStates.set(platform, this.initializeState());
      logger.info('RateLimitMiddleware: Reset platform state', { platform });
    } else {
      this.state = this.initializeState();
      this.platformStates.clear();
      logger.info('RateLimitMiddleware: Reset all state');
    }
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<RateLimitConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    logger.info('RateLimitMiddleware: Configuration updated', {
      oldConfig,
      newConfig: this.config
    });
  }

  /**
   * Get current configuration
   */
  public getConfig(): RateLimitConfig {
    return { ...this.config };
  }

  /**
   * Check if platform is currently rate limited
   */
  public isPlatformLimited(platform: string): boolean {
    const platformState = this.getPlatformState(platform);
    this.cleanOldRequests(platformState, Date.now());
    
    const limits = this.calculateCurrentLimits(
      { platform: platform as 'google' | 'yelp' | 'general', isHealthcare: true },
      platformState
    );
    
    return platformState.requests.length >= limits.maxRequests;
  }

  /**
   * Get time until platform is no longer rate limited
   */
  public getTimeUntilAvailable(platform: string): number {
    if (!this.isPlatformLimited(platform)) return 0;
    
    const platformState = this.getPlatformState(platform);
    const limits = this.calculateCurrentLimits(
      { platform: platform as 'google' | 'yelp' | 'general', isHealthcare: true },
      platformState
    );
    
    return this.calculateRetryAfter(limits, platformState);
  }
}