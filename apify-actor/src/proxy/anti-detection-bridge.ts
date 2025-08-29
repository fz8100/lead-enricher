/**
 * Anti-Detection Bridge for Apify Actor
 * Integrates Apify proxy system with existing AntiDetectionService patterns
 */

import { Log } from '@apify/log';
const log = new Log();
import { ProxyManager } from './proxy-manager';
import { DetectionPatterns } from './detection-patterns';
import { SessionManager } from './session-manager';
import { CostTracker } from './cost-tracker';

// Local type definitions (extracted from backend to avoid cross-directory imports)
export interface ScrapingContext {
  platform: 'google' | 'yelp';
  operation: string;
  businessName: string;
  isHealthcare: boolean;
  priority: 'low' | 'medium' | 'high';
  retryAttempt: number;
}

export interface ScrapingRequest {
  url: string;
  context: ScrapingContext;
  headers?: Record<string, string>;
  cookies?: string[];
}

export interface ScrapingResponse {
  success: boolean;
  data?: string;
  headers?: Record<string, string>;
  cookies?: string[];
  statusCode?: number;
  error?: {
    type:
      | 'rate_limit'
      | 'blocked'
      | 'captcha'
      | 'timeout'
      | 'network'
      | 'circuit_open'
      | 'proxy_error';
    message: string;
    retryable: boolean;
    retryAfter?: number;
  };
}

export interface AntiDetectionConfig {
  timingConfig: {
    baseDelay: number;
    minDelay: number;
    maxDelay: number;
    healthcareSlowdown: number;
    respectPeakHours: boolean;
  };
  rateLimitConfig: {
    maxRequestsPerMinute: number;
    burstAllowance: number;
    adaptiveRateLimiting: boolean;
  };
  proxyConfig: {
    useDatacenterFirst: boolean;
    escalateToResidential: boolean;
    maxCostThreshold: number;
    sessionPersistence: boolean;
    groups?: string[];
    country?: string;
  };
  detectionConfig: {
    enableCustomPatterns: boolean;
    strictModeEnabled: boolean;
    healthcareCompliance: boolean;
  };
}

export interface ApifyAntiDetectionConfig {
  // Proxy configuration
  proxyConfig: {
    useDatacenterFirst: boolean;
    escalateToResidential: boolean;
    maxCostThreshold: number;
    sessionPersistence: boolean;
    groups?: string[];
    country?: string;
  };

  // Detection and timing
  detectionConfig: {
    enableCustomPatterns: boolean;
    strictModeEnabled: boolean;
    healthcareCompliance: boolean;
  };

  // Request timing (inherited from backend)
  timingConfig: {
    baseDelay: number;
    minDelay: number;
    maxDelay: number;
    healthcareSlowdown: number;
    respectPeakHours: boolean;
  };

  // Rate limiting (inherited from backend)
  rateLimitConfig: {
    maxRequestsPerMinute: number;
    burstAllowance: number;
    adaptiveRateLimiting: boolean;
  };
}

export interface ApifyScrapingResult {
  success: boolean;
  data?: string;
  headers?: Record<string, string>;
  cookies?: string[];
  statusCode?: number;
  responseTime: number;
  proxyInfo: {
    type: 'datacenter' | 'residential';
    url: string;
    sessionId: string;
    costUSD: number;
  };
  detectionResult?: {
    patternsDetected: string[];
    confidence: number;
    recommendedAction: string;
  };
  error?: {
    type:
      | 'rate_limit'
      | 'blocked'
      | 'captcha'
      | 'timeout'
      | 'network'
      | 'circuit_open'
      | 'proxy_error';
    message: string;
    retryable: boolean;
    retryAfter?: number;
  };
}

export class AntiDetectionBridge {
  private proxyManager: ProxyManager;
  private detectionPatterns: DetectionPatterns;
  private sessionManager: SessionManager;
  private costTracker: CostTracker;
  private config: ApifyAntiDetectionConfig;
  private requestCount = 0;
  private lastRequestTime = 0;

  constructor(config: ApifyAntiDetectionConfig) {
    this.config = config;

    // Initialize components
    this.proxyManager = new ProxyManager(config.proxyConfig);
    this.detectionPatterns = new DetectionPatterns();
    this.costTracker = new CostTracker(config.proxyConfig.maxCostThreshold);
    this.sessionManager = new SessionManager({
      maxSessions: 5,
      sessionDuration: 10 * 60 * 1000, // 10 minutes
      enableCookiePersistence: config.proxyConfig.sessionPersistence,
    });

    // Add healthcare-specific patterns if enabled
    if (config.detectionConfig.healthcareCompliance) {
      this.addHealthcarePatterns();
    }

    log.info('AntiDetectionBridge: Initialized for Apify Actor', {
      proxyGroups: config.proxyConfig.groups,
      maxCost: config.proxyConfig.maxCostThreshold,
      sessionPersistence: config.proxyConfig.sessionPersistence,
      healthcareCompliance: config.detectionConfig.healthcareCompliance,
    });
  }

  /**
   * Execute scraping request with full anti-detection measures
   * Compatible with backend AntiDetectionService interface
   */
  public async executeRequest(
    url: string,
    platform: 'google' | 'yelp',
    context?: {
      businessName?: string;
      isHealthcare?: boolean;
      priority?: 'low' | 'medium' | 'high';
      retryAttempt?: number;
    }
  ): Promise<ApifyScrapingResult> {
    const startTime = Date.now();
    const scrapingContext: ScrapingContext = {
      platform,
      operation: 'search',
      businessName: context?.businessName || 'Unknown',
      isHealthcare: context?.isHealthcare || false,
      priority: context?.priority || 'medium',
      retryAttempt: context?.retryAttempt || 0,
    };

    try {
      // Apply rate limiting
      await this.applyRateLimit(scrapingContext);

      // Get proxy with intelligent selection
      const proxyInfo = await this.proxyManager.getProxy(platform);

      // Apply timing delays
      await this.applyRequestTiming(scrapingContext);

      // Get session for cookie persistence
      const session = await this.sessionManager.getSession(platform);

      // Execute HTTP request with proxy
      const response = await this.executeHttpRequest(url, proxyInfo as any, session);

      // Analyze response for detection patterns
      const detectionResult = this.detectionPatterns.analyzeResponse(
        response.data || '',
        response.statusCode,
        response.headers,
        url
      );

      // Handle detection patterns
      if (detectionResult.detected) {
        await this.handleDetectionPattern(
          detectionResult as any,
          proxyInfo.url,
          platform
        );
      }

      // Record proxy performance and cost
      const responseTime = Date.now() - startTime;
      const proxyType = proxyInfo.url.includes('residential')
        ? 'residential'
        : 'datacenter';

      await this.proxyManager.reportRequestResult(
        proxyInfo.url,
        response.success,
        responseTime,
        response.error?.message
      );

      await this.costTracker.recordRequest(
        proxyType,
        response.success,
        platform,
        responseTime
      );

      // Update session
      this.sessionManager.updateSession(
        session.id,
        response.success,
        responseTime
      );

      return {
        success: response.success,
        data: response.data,
        headers: response.headers,
        cookies: response.cookies,
        statusCode: response.statusCode,
        responseTime,
        proxyInfo: {
          type: proxyType,
          url: this.maskProxyUrl(proxyInfo.url),
          sessionId: session.id,
          costUSD: this.costTracker.getCostPerRequest(proxyType),
        },
        detectionResult: detectionResult.detected
          ? {
              patternsDetected: [detectionResult.pattern?.name || 'unknown'],
              confidence: detectionResult.confidence,
              recommendedAction: detectionResult.recommendedAction,
            }
          : undefined,
        error: response.error as any,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      log.error('AntiDetectionBridge: Request failed', {
        url,
        platform,
        error: errorMessage,
        responseTime,
      });

      return {
        success: false,
        responseTime,
        proxyInfo: {
          type: 'datacenter', // Default for failed requests
          url: 'unknown',
          sessionId: 'unknown',
          costUSD: 0,
        },
        error: {
          type: 'network',
          message: errorMessage,
          retryable: true,
        },
      };
    }
  }

  /**
   * Apply rate limiting similar to backend AntiDetectionService
   */
  private async applyRateLimit(context: ScrapingContext): Promise<void> {
    const timeSinceLastRequest = Date.now() - this.lastRequestTime;
    const minInterval =
      60000 / this.config.rateLimitConfig.maxRequestsPerMinute; // ms between requests

    // Apply healthcare slowdown
    const adjustedInterval = context.isHealthcare
      ? minInterval * this.config.timingConfig.healthcareSlowdown
      : minInterval;

    if (timeSinceLastRequest < adjustedInterval) {
      const delay = adjustedInterval - timeSinceLastRequest;
      log.debug('AntiDetectionBridge: Applying rate limit delay', { delay });
      await this.sleep(delay);
    }

    this.lastRequestTime = Date.now();
    this.requestCount++;
  }

  /**
   * Apply request timing delays
   */
  private async applyRequestTiming(context: ScrapingContext): Promise<void> {
    let delay = this.config.timingConfig.baseDelay;

    // Randomize delay
    const randomFactor = 0.5 + Math.random(); // 0.5 to 1.5
    delay = Math.floor(delay * randomFactor);

    // Apply bounds
    delay = Math.max(this.config.timingConfig.minDelay, delay);
    delay = Math.min(this.config.timingConfig.maxDelay, delay);

    // Healthcare slowdown
    if (context.isHealthcare) {
      delay = Math.floor(delay * this.config.timingConfig.healthcareSlowdown);
    }

    // Priority adjustments
    if (context.priority === 'high') {
      delay = Math.floor(delay * 0.7); // 30% faster
    } else if (context.priority === 'low') {
      delay = Math.floor(delay * 1.3); // 30% slower
    }

    // Peak hours consideration
    if (this.config.timingConfig.respectPeakHours && this.isPeakHours()) {
      delay = Math.floor(delay * 1.5); // 50% slower during peak hours
    }

    log.debug('AntiDetectionBridge: Applying timing delay', { delay, context });
    await this.sleep(delay);
  }

  /**
   * Execute HTTP request with proxy (simulated for Apify environment)
   */
  private async executeHttpRequest(
    url: string,
    _proxyInfo: Record<string, unknown>,
    _session: any
  ): Promise<{
    success: boolean;
    data?: string;
    headers?: Record<string, string>;
    cookies?: string[];
    statusCode?: number;
    error?: { type: string; message: string; retryable: boolean };
  }> {
    // In a real Apify environment, this would use Apify's request libraries
    // For now, we'll simulate the response structure

    try {
      // Simulate request execution
      const simulatedDelay = 1000 + Math.random() * 2000; // 1-3 seconds
      await this.sleep(simulatedDelay);

      // Simulate success/failure based on proxy health
      const healthStatus = this.proxyManager.getHealthStatus();
      const successProbability = healthStatus.avgSuccessRate || 0.8;
      const isSuccess = Math.random() < successProbability;

      if (isSuccess) {
        return {
          success: true,
          data: `<html><body>Simulated response for ${url}</body></html>`,
          headers: {
            'content-type': 'text/html',
            server: 'nginx/1.18.0',
            'set-cookie': 'session=abc123; HttpOnly',
          },
          cookies: ['session=abc123'],
          statusCode: 200,
        };
      } else {
        // Simulate various error types
        const errorTypes = ['rate_limit', 'blocked', 'timeout', 'network'];
        const errorType =
          errorTypes[Math.floor(Math.random() * errorTypes.length)];

        return {
          success: false,
          statusCode: errorType === 'rate_limit' ? 429 : 503,
          error: {
            type: errorType as any,
            message: `Simulated ${errorType} error`,
            retryable: errorType !== 'blocked',
          },
        };
      }
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'network',
          message: error instanceof Error ? error.message : 'Network error',
          retryable: true,
        },
      };
    }
  }

  /**
   * Handle detection patterns with appropriate actions
   */
  private async handleDetectionPattern(
    detectionResult: Record<string, unknown>,
    proxyUrl: string,
    _platform: 'google' | 'yelp'
  ): Promise<void> {
    log.warning('AntiDetectionBridge: Detection pattern found', {
      pattern: (detectionResult.pattern as any)?.name,
      action: detectionResult.recommendedAction,
      confidence: detectionResult.confidence,
    });

    switch (detectionResult.recommendedAction) {
      case 'switch_proxy':
        await this.proxyManager.reportRequestResult(
          proxyUrl,
          false,
          0,
          'Blocked detected'
        );
        break;

      case 'escalate_proxy':
        // This will be handled automatically by the ProxyManager
        log.info('AntiDetectionBridge: Proxy escalation will be triggered');
        break;

      case 'delay':
        if (detectionResult.retryAfter) {
          await this.sleep(detectionResult.retryAfter as number);
        }
        break;

      case 'abort':
        log.error(
          'AntiDetectionBridge: Request aborted due to critical detection',
          {
            pattern: (detectionResult.pattern as any)?.name,
          }
        );
        throw new Error(
          `Request aborted: ${(detectionResult.pattern as any)?.description}`
        );
    }
  }

  /**
   * Add healthcare-specific detection patterns
   */
  private addHealthcarePatterns(): void {
    this.detectionPatterns.addCustomPattern({
      name: 'hipaa_compliance_warning',
      pattern: /hipaa|protected.health.information|phi/i,
      action: 'abort',
      severity: 'critical',
      description: 'HIPAA compliance warning detected',
    });

    this.detectionPatterns.addCustomPattern({
      name: 'medical_license_required',
      pattern: /medical.license|healthcare.provider.verification/i,
      action: 'abort',
      severity: 'high',
      description: 'Medical license verification required',
    });

    log.info('AntiDetectionBridge: Healthcare patterns added');
  }

  /**
   * Check if current time is during peak hours
   */
  private isPeakHours(): boolean {
    const now = new Date();
    const hour = now.getHours();
    const dayOfWeek = now.getDay();

    // Monday to Friday, 9 AM to 5 PM
    return dayOfWeek >= 1 && dayOfWeek <= 5 && hour >= 9 && hour < 17;
  }

  /**
   * Mask proxy URL for logging
   */
  private maskProxyUrl(proxyUrl: string): string {
    try {
      const url = new URL(proxyUrl);
      return `${url.protocol}//*:*@${url.hostname}:${url.port}`;
    } catch {
      return 'invalid-proxy-url';
    }
  }

  /**
   * Sleep utility
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get comprehensive statistics combining all components
   */
  public getComprehensiveStats(): {
    proxy: ReturnType<typeof this.proxyManager.getHealthStatus>;
    cost: ReturnType<typeof this.costTracker.getCostMetrics>;
    session: ReturnType<typeof this.sessionManager.getStats>;
    detection: ReturnType<typeof this.detectionPatterns.getStats>;
    bridge: {
      totalRequests: number;
      avgRequestsPerMinute: number;
      lastRequestTime: Date;
      currentConfiguration: ApifyAntiDetectionConfig;
    };
  } {
    const runtimeMinutes =
      (Date.now() - (this.lastRequestTime || Date.now())) / 60000;

    return {
      proxy: this.proxyManager.getHealthStatus(),
      cost: this.costTracker.getCostMetrics(),
      session: this.sessionManager.getStats(),
      detection: this.detectionPatterns.getStats(),
      bridge: {
        totalRequests: this.requestCount,
        avgRequestsPerMinute:
          runtimeMinutes > 0 ? this.requestCount / runtimeMinutes : 0,
        lastRequestTime: new Date(this.lastRequestTime),
        currentConfiguration: this.config,
      },
    };
  }

  /**
   * Update configuration at runtime
   */
  public updateConfiguration(
    newConfig: Partial<ApifyAntiDetectionConfig>
  ): void {
    this.config = { ...this.config, ...newConfig };

    log.info('AntiDetectionBridge: Configuration updated', {
      updatedFields: Object.keys(newConfig),
    });
  }

  /**
   * Manual proxy rotation
   */
  public async rotateProxies(): Promise<void> {
    await this.proxyManager.rotateAllProxies();
    await this.sessionManager.rotateAllSessions();

    log.info('AntiDetectionBridge: Manual rotation completed');
  }

  /**
   * Get health status for monitoring
   */
  public getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'critical';
    components: {
      proxy: 'healthy' | 'degraded' | 'critical';
      cost: 'healthy' | 'warning' | 'critical';
      sessions: 'healthy' | 'degraded' | 'critical';
      detection: 'healthy' | 'active' | 'critical';
    };
    recommendations: string[];
  } {
    const proxyHealth = this.proxyManager.getHealthStatus();
    const costMetrics = this.costTracker.getCostMetrics();
    const sessionStats = this.sessionManager.getStats();
    const detectionStats = this.detectionPatterns.getStats();

    const components = {
      proxy: proxyHealth.status,
      cost: costMetrics.isNearThreshold
        ? 'warning'
        : ('healthy' as 'healthy' | 'warning' | 'critical'),
      sessions:
        sessionStats.activeSessions > 0
          ? 'healthy'
          : ('degraded' as 'healthy' | 'degraded' | 'critical'),
      detection:
        detectionStats.detectionsFound > 0
          ? 'active'
          : ('healthy' as 'healthy' | 'active' | 'critical'),
    };

    // Determine overall status
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
    if (Object.values(components).includes('critical')) {
      status = 'critical';
    } else if (
      Object.values(components).includes('degraded') ||
      Object.values(components).includes('warning')
    ) {
      status = 'degraded';
    }

    const recommendations: string[] = [];
    if (components.cost === 'warning') {
      recommendations.push(
        'Monitor proxy costs closely - approaching budget limit'
      );
    }
    if (components.proxy === 'degraded') {
      recommendations.push(
        'Consider rotating proxies or reducing request rate'
      );
    }
    if (components.sessions === 'degraded') {
      recommendations.push(
        'Session management issues detected - review configuration'
      );
    }

    return {
      status,
      components,
      recommendations,
    };
  }

  /**
   * Clean up all resources
   */
  public destroy(): void {
    this.proxyManager.destroy();
    this.sessionManager.destroy();
    this.costTracker.destroy();

    log.info('AntiDetectionBridge: All components destroyed and cleaned up');
  }
}
