/**
 * Circuit Breaker Pattern for Anti-Detection
 * Prevents overwhelming targets and handles blocking gracefully
 */

import { logger } from './logger';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerConfig {
  failureThreshold: number;      // Number of failures to open circuit
  successThreshold: number;      // Number of successes to close circuit from half-open
  timeout: number;               // Time to wait before trying half-open (ms)
  monitoringPeriod: number;      // Period to monitor for failures (ms)
  healthCheckInterval: number;   // Interval for health checks in open state (ms)
}

export interface CircuitBreakerStats {
  state: CircuitBreakerState;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  timeouts: number;
  circuitOpenedCount: number;
  lastFailureTime: number;
  lastSuccessTime: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  uptime: number;
}

export interface FailureType {
  type: 'rate_limit' | 'blocked' | 'timeout' | 'server_error' | 'network_error' | 'captcha';
  severity: 'low' | 'medium' | 'high' | 'critical';
  retryable: boolean;
  backoffMultiplier: number;
}

export class CircuitBreaker {
  private config: CircuitBreakerConfig;
  private state: CircuitBreakerState = 'CLOSED';
  private stats: CircuitBreakerStats;
  private failures: Array<{ time: number; type: FailureType }> = [];
  private healthCheckTimer: ReturnType<typeof setInterval> | null = null;
  private readonly startTime = Date.now();

  constructor(
    private name: string,
    config?: Partial<CircuitBreakerConfig>
  ) {
    this.config = {
      failureThreshold: 5,          // Open after 5 failures
      successThreshold: 3,          // Close after 3 successes
      timeout: 60000,               // 60 seconds timeout
      monitoringPeriod: 300000,     // 5 minutes monitoring window
      healthCheckInterval: 30000,   // 30 seconds health check
      ...config
    };

    this.stats = {
      state: this.state,
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      timeouts: 0,
      circuitOpenedCount: 0,
      lastFailureTime: 0,
      lastSuccessTime: 0,
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      uptime: 0
    };

    logger.info('CircuitBreaker: Initialized', {
      name: this.name,
      config: this.config
    });
  }

  /**
   * Execute a function with circuit breaker protection
   */
  public async execute<T>(
    fn: () => Promise<T>,
    context?: {
      operation: string;
      priority: 'low' | 'medium' | 'high';
      timeout?: number;
    }
  ): Promise<T> {
    // Check if circuit is open
    if (this.state === 'OPEN') {
      const error = new Error(`Circuit breaker is OPEN for ${this.name}`);
      logger.warn('CircuitBreaker: Request blocked - circuit is open', {
        name: this.name,
        operation: context?.operation,
        timeInOpenState: Date.now() - this.stats.lastFailureTime
      });
      throw error;
    }

    const startTime = Date.now();
    this.stats.totalRequests++;

    try {
      // Execute with timeout if configured
      const timeout = context?.timeout || 30000; // 30 second default
      const result = await this.executeWithTimeout(fn, timeout);
      
      // Record success
      this.onSuccess(Date.now() - startTime);
      
      logger.debug('CircuitBreaker: Request succeeded', {
        name: this.name,
        operation: context?.operation,
        executionTime: Date.now() - startTime,
        state: this.state
      });
      
      return result;
    } catch (error) {
      // Classify the failure
      const failureType = this.classifyFailure(error);
      
      // Record failure
      this.onFailure(failureType, Date.now() - startTime);
      
      logger.error('CircuitBreaker: Request failed', {
        name: this.name,
        operation: context?.operation,
        error: error instanceof Error ? error.message : String(error),
        failureType,
        consecutiveFailures: this.stats.consecutiveFailures,
        state: this.state
      });
      
      throw error;
    }
  }

  /**
   * Check if circuit breaker allows requests
   */
  public canExecute(): boolean {
    this.updateState();
    return this.state !== 'OPEN';
  }

  /**
   * Get current circuit breaker state
   */
  public getState(): CircuitBreakerState {
    this.updateState();
    return this.state;
  }

  /**
   * Force circuit to open (manual override)
   */
  public forceOpen(reason: string): void {
    this.state = 'OPEN';
    this.stats.circuitOpenedCount++;
    this.stats.lastFailureTime = Date.now();
    
    logger.warn('CircuitBreaker: Manually forced open', {
      name: this.name,
      reason
    });
    
    this.startHealthCheck();
  }

  /**
   * Force circuit to close (manual override)
   */
  public forceClose(reason: string): void {
    this.state = 'CLOSED';
    this.stats.consecutiveFailures = 0;
    this.stats.consecutiveSuccesses = 0;
    this.stopHealthCheck();
    
    logger.info('CircuitBreaker: Manually forced closed', {
      name: this.name,
      reason
    });
  }

  /**
   * Reset circuit breaker statistics
   */
  public reset(): void {
    this.state = 'CLOSED';
    this.failures = [];
    this.stats = {
      state: this.state,
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      timeouts: 0,
      circuitOpenedCount: 0,
      lastFailureTime: 0,
      lastSuccessTime: 0,
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      uptime: 0
    };
    
    this.stopHealthCheck();
    
    logger.info('CircuitBreaker: Reset', {
      name: this.name
    });
  }

  /**
   * Get circuit breaker statistics
   */
  public getStats(): CircuitBreakerStats & {
    failureRate: number;
    recentFailures: number;
    name: string;
  } {
    const now = Date.now();
    const recentFailures = this.failures.filter(
      failure => (now - failure.time) < this.config.monitoringPeriod
    ).length;
    
    const failureRate = this.stats.totalRequests > 0 ? 
      this.stats.failedRequests / this.stats.totalRequests : 0;

    return {
      ...this.stats,
      state: this.state,
      uptime: now - this.startTime,
      failureRate,
      recentFailures,
      name: this.name
    };
  }

  /**
   * Get health status
   */
  public getHealthStatus(): {
    healthy: boolean;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    // Check failure rate
    const stats = this.getStats();
    if (stats.failureRate > 0.5) {
      issues.push('High failure rate (>50%)');
      recommendations.push('Review request patterns and target health');
    }
    
    // Check consecutive failures
    if (this.stats.consecutiveFailures > 3) {
      issues.push(`${this.stats.consecutiveFailures} consecutive failures`);
      recommendations.push('Consider longer delays between requests');
    }
    
    // Check if circuit is frequently opening
    if (this.stats.circuitOpenedCount > 10) {
      issues.push('Circuit opens frequently');
      recommendations.push('Adjust failure threshold or implement better error handling');
    }
    
    // Check recent failure patterns
    if (stats.recentFailures > this.config.failureThreshold) {
      issues.push('High recent failure count');
      recommendations.push('Implement adaptive backoff strategies');
    }
    
    return {
      healthy: issues.length === 0 && this.state !== 'OPEN',
      issues,
      recommendations
    };
  }

  /**
   * Execute function with timeout
   */
  private async executeWithTimeout<T>(fn: () => Promise<T>, timeout: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.stats.timeouts++;
        reject(new Error('Circuit breaker timeout'));
      }, timeout);

      fn()
        .then(result => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch(error => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }

  /**
   * Handle successful execution
   */
  private onSuccess(_executionTime: number): void {
    this.stats.successfulRequests++;
    this.stats.lastSuccessTime = Date.now();
    this.stats.consecutiveFailures = 0;
    
    if (this.state === 'HALF_OPEN') {
      this.stats.consecutiveSuccesses++;
      
      // Close circuit if we have enough successes
      if (this.stats.consecutiveSuccesses >= this.config.successThreshold) {
        this.state = 'CLOSED';
        this.stats.consecutiveSuccesses = 0;
        this.stopHealthCheck();
        
        logger.info('CircuitBreaker: Circuit closed after successful recovery', {
          name: this.name,
          consecutiveSuccesses: this.stats.consecutiveSuccesses
        });
      }
    }
  }

  /**
   * Handle failed execution
   */
  private onFailure(failureType: FailureType, _executionTime: number): void {
    this.stats.failedRequests++;
    this.stats.lastFailureTime = Date.now();
    this.stats.consecutiveFailures++;
    this.stats.consecutiveSuccesses = 0;
    
    // Add failure to tracking
    this.failures.push({
      time: Date.now(),
      type: failureType
    });
    
    // Clean old failures outside monitoring period
    const cutoff = Date.now() - this.config.monitoringPeriod;
    this.failures = this.failures.filter(failure => failure.time > cutoff);
    
    // Check if we should open the circuit
    if (this.shouldOpenCircuit(failureType)) {
      this.openCircuit();
    }
  }

  /**
   * Check if circuit should be opened
   */
  private shouldOpenCircuit(failureType: FailureType): boolean {
    // Immediate open for critical failures
    if (failureType.severity === 'critical') {
      return true;
    }
    
    // Open based on consecutive failures
    if (this.stats.consecutiveFailures >= this.config.failureThreshold) {
      return true;
    }
    
    // Open based on recent failure rate
    const recentFailures = this.failures.length;
    const recentCriticalFailures = this.failures.filter(
      f => f.type.severity === 'high' || f.type.severity === 'critical'
    ).length;
    
    // Open if too many critical failures recently
    if (recentCriticalFailures >= 3) {
      return true;
    }
    
    // Open if failure rate is too high
    if (recentFailures >= this.config.failureThreshold * 2) {
      return true;
    }
    
    return false;
  }

  /**
   * Open the circuit
   */
  private openCircuit(): void {
    this.state = 'OPEN';
    this.stats.circuitOpenedCount++;
    
    logger.warn('CircuitBreaker: Circuit opened due to failures', {
      name: this.name,
      consecutiveFailures: this.stats.consecutiveFailures,
      recentFailures: this.failures.length,
      openCount: this.stats.circuitOpenedCount
    });
    
    this.startHealthCheck();
  }

  /**
   * Update circuit state based on time and conditions
   */
  private updateState(): void {
    if (this.state === 'OPEN') {
      const timeSinceLastFailure = Date.now() - this.stats.lastFailureTime;
      
      if (timeSinceLastFailure >= this.config.timeout) {
        this.state = 'HALF_OPEN';
        this.stats.consecutiveSuccesses = 0;
        
        logger.info('CircuitBreaker: Circuit moved to HALF_OPEN', {
          name: this.name,
          timeSinceLastFailure
        });
      }
    }
    
    this.stats.state = this.state;
    this.stats.uptime = Date.now() - this.startTime;
  }

  /**
   * Classify failure type and severity
   */
  private classifyFailure(error: unknown): FailureType {
    const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    
    // Rate limiting
    if (errorMessage.includes('rate limit') || errorMessage.includes('too many requests')) {
      return {
        type: 'rate_limit',
        severity: 'high',
        retryable: true,
        backoffMultiplier: 2.0
      };
    }
    
    // Blocked or captcha
    if (errorMessage.includes('blocked') || errorMessage.includes('captcha') || errorMessage.includes('forbidden')) {
      return {
        type: 'blocked',
        severity: 'critical',
        retryable: false,
        backoffMultiplier: 3.0
      };
    }
    
    // Timeout
    if (errorMessage.includes('timeout') || errorMessage.includes('timed out')) {
      return {
        type: 'timeout',
        severity: 'medium',
        retryable: true,
        backoffMultiplier: 1.5
      };
    }
    
    // Server errors
    if (errorMessage.includes('server error') || errorMessage.includes('internal server error')) {
      return {
        type: 'server_error',
        severity: 'medium',
        retryable: true,
        backoffMultiplier: 1.8
      };
    }
    
    // CAPTCHA detection
    if (errorMessage.includes('captcha') || errorMessage.includes('i\'m not a robot')) {
      return {
        type: 'captcha',
        severity: 'critical',
        retryable: false,
        backoffMultiplier: 5.0
      };
    }
    
    // Default network error
    return {
      type: 'network_error',
      severity: 'low',
      retryable: true,
      backoffMultiplier: 1.2
    };
  }

  /**
   * Start health check monitoring
   */
  private startHealthCheck(): void {
    this.stopHealthCheck();
    
    this.healthCheckTimer = setInterval(() => {
      this.updateState();
      
      // Log health status
      const stats = this.getStats();
      logger.debug('CircuitBreaker: Health check', {
        name: this.name,
        state: this.state,
        uptime: stats.uptime,
        failureRate: stats.failureRate
      });
      
    }, this.config.healthCheckInterval);
  }

  /**
   * Stop health check monitoring
   */
  private stopHealthCheck(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }

  /**
   * Calculate recommended backoff time based on current state
   */
  public getRecommendedBackoff(): number {
    const baseBackoff = 1000; // 1 second base
    
    switch (this.state) {
      case 'OPEN':
        return this.config.timeout;
      
      case 'HALF_OPEN':
        return baseBackoff * 2;
      
      case 'CLOSED':
      default:
        // Progressive backoff based on consecutive failures
        return Math.min(
          baseBackoff * Math.pow(1.5, this.stats.consecutiveFailures),
          30000 // Max 30 seconds
        );
    }
  }

  /**
   * Cleanup resources
   */
  public destroy(): void {
    this.stopHealthCheck();
    logger.info('CircuitBreaker: Destroyed', {
      name: this.name
    });
  }
}