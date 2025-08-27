/**
 * Intelligent Request Timing System
 * Implements randomized delays, exponential backoff, and healthcare-appropriate timing
 */

import { logger } from './logger';

export interface RequestTimingConfig {
  baseDelay: number;           // Base delay in milliseconds
  minDelay: number;            // Minimum delay in milliseconds  
  maxDelay: number;            // Maximum delay in milliseconds
  jitterPercent: number;       // Jitter percentage (0.0 to 1.0)
  backoffMultiplier: number;   // Exponential backoff multiplier
  maxBackoffDelay: number;     // Maximum backoff delay
  healthcareSlowdown: number;  // Healthcare-specific slowdown multiplier
  peakHoursMultiplier: number; // Additional delay during peak hours
}

export interface TimingStats {
  totalRequests: number;
  averageDelay: number;
  totalDelayTime: number;
  backoffApplied: number;
  peakHourRequests: number;
  healthcareRequests: number;
}

export class RequestTimingManager {
  private config: RequestTimingConfig;
  private stats: TimingStats;
  private lastRequestTime = 0;
  private consecutiveFailures = 0;
  private readonly maxConsecutiveFailures = 5;

  constructor(config?: Partial<RequestTimingConfig>) {
    this.config = {
      baseDelay: 3000,              // 3 seconds base
      minDelay: 2000,               // 2 seconds minimum
      maxDelay: 8000,               // 8 seconds maximum
      jitterPercent: 0.3,           // ±30% jitter
      backoffMultiplier: 1.5,       // 1.5x backoff multiplier
      maxBackoffDelay: 30000,       // 30 seconds max backoff
      healthcareSlowdown: 1.2,      // 20% slower for healthcare
      peakHoursMultiplier: 1.4,     // 40% slower during peak hours
      ...config
    };

    this.stats = {
      totalRequests: 0,
      averageDelay: 0,
      totalDelayTime: 0,
      backoffApplied: 0,
      peakHourRequests: 0,
      healthcareRequests: 0
    };

    logger.info('RequestTimingManager: Initialized', {
      config: this.config
    });
  }

  /**
   * Apply standard request delay with jitter
   */
  public async applyRequestDelay(options?: {
    isHealthcare?: boolean;
    priority?: 'low' | 'medium' | 'high';
    respectPeakHours?: boolean;
  }): Promise<number> {
    const startTime = Date.now();
    const timeSinceLastRequest = startTime - this.lastRequestTime;
    
    // Calculate base delay
    let delay = this.calculateBaseDelay(options);
    
    // Apply jitter
    delay = this.applyJitter(delay);
    
    // Ensure minimum time between requests
    const minimumInterval = this.config.minDelay;
    const remainingInterval = minimumInterval - timeSinceLastRequest;
    if (remainingInterval > 0) {
      delay = Math.max(delay, remainingInterval);
    }
    
    // Apply the delay
    await this.sleep(delay);
    
    // Update statistics
    this.updateStats(delay, options);
    this.lastRequestTime = Date.now();
    
    logger.debug('RequestTimingManager: Applied request delay', {
      delay,
      isHealthcare: options?.isHealthcare,
      priority: options?.priority,
      timeSinceLastRequest
    });

    return delay;
  }

  /**
   * Apply exponential backoff delay for failed requests
   */
  public async applyBackoffDelay(retryAttempt: number, error?: {
    type: 'rate_limit' | 'blocked' | 'timeout' | 'server_error';
    retryAfter?: number;
  }): Promise<number> {
    // Use server-suggested delay if available
    if (error?.retryAfter) {
      const serverDelay = error.retryAfter * 1000;
      await this.sleep(serverDelay);
      this.stats.backoffApplied++;
      
      logger.info('RequestTimingManager: Applied server-suggested backoff', {
        delay: serverDelay,
        retryAttempt,
        errorType: error.type
      });
      
      return serverDelay;
    }

    // Calculate exponential backoff
    const baseBackoff = this.config.baseDelay * Math.pow(this.config.backoffMultiplier, retryAttempt);
    let backoffDelay = Math.min(baseBackoff, this.config.maxBackoffDelay);
    
    // Add extra delay for different error types
    switch (error?.type) {
      case 'rate_limit':
        backoffDelay *= 2;  // Double delay for rate limiting
        break;
      case 'blocked':
        backoffDelay *= 3;  // Triple delay for blocking
        break;
      case 'timeout':
        backoffDelay *= 1.5; // 50% more for timeouts
        break;
    }

    // Apply jitter to backoff
    backoffDelay = this.applyJitter(backoffDelay);
    
    await this.sleep(backoffDelay);
    
    // Update consecutive failures
    this.consecutiveFailures++;
    this.stats.backoffApplied++;
    
    logger.warn('RequestTimingManager: Applied exponential backoff', {
      delay: backoffDelay,
      retryAttempt,
      consecutiveFailures: this.consecutiveFailures,
      errorType: error?.type || 'unknown'
    });

    return backoffDelay;
  }

  /**
   * Reset consecutive failure count (call on successful request)
   */
  public resetFailureCount(): void {
    if (this.consecutiveFailures > 0) {
      logger.info('RequestTimingManager: Reset failure count', {
        previousFailures: this.consecutiveFailures
      });
      this.consecutiveFailures = 0;
    }
  }

  /**
   * Check if we should implement circuit breaker pattern
   */
  public shouldCircuitBreak(): boolean {
    const shouldBreak = this.consecutiveFailures >= this.maxConsecutiveFailures;
    
    if (shouldBreak) {
      logger.error('RequestTimingManager: Circuit breaker activated', {
        consecutiveFailures: this.consecutiveFailures,
        maxFailures: this.maxConsecutiveFailures
      });
    }
    
    return shouldBreak;
  }

  /**
   * Get circuit breaker cooldown delay
   */
  public async applyCircuitBreakerDelay(): Promise<number> {
    const cooldownDelay = this.config.maxBackoffDelay * 2; // Extended cooldown
    
    logger.warn('RequestTimingManager: Applying circuit breaker cooldown', {
      delay: cooldownDelay,
      consecutiveFailures: this.consecutiveFailures
    });
    
    await this.sleep(cooldownDelay);
    
    // Reset failure count after cooldown
    this.consecutiveFailures = 0;
    
    return cooldownDelay;
  }

  /**
   * Calculate adaptive delay based on success rate
   */
  public calculateAdaptiveDelay(successRate: number): number {
    // Slow down more when success rate is low
    const adaptiveMultiplier = successRate < 0.5 ? 2.0 :
                               successRate < 0.7 ? 1.5 :
                               successRate < 0.9 ? 1.2 : 1.0;
    
    const adaptiveDelay = this.config.baseDelay * adaptiveMultiplier;
    
    logger.debug('RequestTimingManager: Calculated adaptive delay', {
      successRate,
      adaptiveMultiplier,
      adaptiveDelay
    });
    
    return Math.min(adaptiveDelay, this.config.maxDelay);
  }

  /**
   * Get intelligent delay for distributed requests
   */
  public getDistributedDelay(requestIndex: number, totalRequests: number): number {
    // Distribute requests over time to avoid bursts
    const distributionWindow = Math.min(totalRequests * this.config.baseDelay, 300000); // Max 5 minutes
    const baseDelay = (distributionWindow / totalRequests);
    const randomOffset = (Math.random() - 0.5) * baseDelay * 0.5; // ±25% randomization
    
    const distributedDelay = Math.max(
      this.config.minDelay,
      Math.min(baseDelay + randomOffset, this.config.maxDelay)
    );
    
    logger.debug('RequestTimingManager: Calculated distributed delay', {
      requestIndex,
      totalRequests,
      distributionWindow,
      distributedDelay
    });
    
    return distributedDelay;
  }

  /**
   * Check if current time is during peak hours (healthcare business hours)
   */
  private isPeakHours(): boolean {
    const now = new Date();
    const hour = now.getHours();
    const dayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
    
    // Business hours: Monday-Friday 8 AM - 6 PM
    const isBusinessDay = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isBusinessHour = hour >= 8 && hour < 18;
    
    return isBusinessDay && isBusinessHour;
  }

  /**
   * Calculate base delay with all modifiers
   */
  private calculateBaseDelay(options?: {
    isHealthcare?: boolean;
    priority?: 'low' | 'medium' | 'high';
    respectPeakHours?: boolean;
  }): number {
    let delay = this.config.baseDelay;
    
    // Apply healthcare slowdown
    if (options?.isHealthcare) {
      delay *= this.config.healthcareSlowdown;
    }
    
    // Apply priority modifications
    switch (options?.priority) {
      case 'high':
        delay *= 0.8; // 20% faster for high priority
        break;
      case 'low':
        delay *= 1.3; // 30% slower for low priority
        break;
      case 'medium':
      default:
        // No modification
        break;
    }
    
    // Apply peak hours slowdown
    if (options?.respectPeakHours !== false && this.isPeakHours()) {
      delay *= this.config.peakHoursMultiplier;
    }
    
    // Apply consecutive failures penalty
    if (this.consecutiveFailures > 0) {
      const failurePenalty = 1 + (this.consecutiveFailures * 0.2); // 20% per failure
      delay *= failurePenalty;
    }
    
    return Math.min(delay, this.config.maxDelay);
  }

  /**
   * Apply jitter to delay
   */
  private applyJitter(delay: number): number {
    const jitterAmount = delay * this.config.jitterPercent;
    const jitter = (Math.random() - 0.5) * 2 * jitterAmount; // ±jitterPercent
    return Math.max(this.config.minDelay, delay + jitter);
  }

  /**
   * Sleep for specified milliseconds
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, Math.round(ms)));
  }

  /**
   * Update statistics
   */
  private updateStats(delay: number, options?: {
    isHealthcare?: boolean;
    priority?: 'low' | 'medium' | 'high';
    respectPeakHours?: boolean;
  }): void {
    this.stats.totalRequests++;
    this.stats.totalDelayTime += delay;
    this.stats.averageDelay = this.stats.totalDelayTime / this.stats.totalRequests;
    
    if (options?.isHealthcare) {
      this.stats.healthcareRequests++;
    }
    
    if (options?.respectPeakHours !== false && this.isPeakHours()) {
      this.stats.peakHourRequests++;
    }
  }

  /**
   * Get timing statistics
   */
  public getStats(): TimingStats & {
    consecutiveFailures: number;
    successRate: number;
    isCircuitBreakActive: boolean;
  } {
    const successfulRequests = this.stats.totalRequests - this.stats.backoffApplied;
    const successRate = this.stats.totalRequests > 0 ? 
      successfulRequests / this.stats.totalRequests : 1;
    
    return {
      ...this.stats,
      consecutiveFailures: this.consecutiveFailures,
      successRate,
      isCircuitBreakActive: this.shouldCircuitBreak()
    };
  }

  /**
   * Reset statistics
   */
  public resetStats(): void {
    this.stats = {
      totalRequests: 0,
      averageDelay: 0,
      totalDelayTime: 0,
      backoffApplied: 0,
      peakHourRequests: 0,
      healthcareRequests: 0
    };
    
    logger.info('RequestTimingManager: Statistics reset');
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<RequestTimingConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    logger.info('RequestTimingManager: Configuration updated', {
      oldConfig,
      newConfig: this.config
    });
  }

  /**
   * Get current configuration
   */
  public getConfig(): RequestTimingConfig {
    return { ...this.config };
  }

  /**
   * Estimate time for batch processing
   */
  public estimateBatchTime(requestCount: number, options?: {
    isHealthcare?: boolean;
    respectPeakHours?: boolean;
    includeFailureBuffer?: boolean;
  }): {
    estimatedTime: number;
    minTime: number;
    maxTime: number;
  } {
    const baseDelay = this.calculateBaseDelay(options);
    const averageDelay = this.applyJitter(baseDelay);
    
    // Add buffer for potential failures and retries
    const failureBuffer = options?.includeFailureBuffer ? 1.3 : 1.0;
    
    const estimatedTime = requestCount * averageDelay * failureBuffer;
    const minTime = requestCount * this.config.minDelay;
    const maxTime = requestCount * this.config.maxDelay * failureBuffer;
    
    logger.debug('RequestTimingManager: Estimated batch time', {
      requestCount,
      averageDelay,
      failureBuffer,
      estimatedTime,
      minTime,
      maxTime
    });
    
    return {
      estimatedTime: Math.round(estimatedTime),
      minTime: Math.round(minTime),
      maxTime: Math.round(maxTime)
    };
  }
}