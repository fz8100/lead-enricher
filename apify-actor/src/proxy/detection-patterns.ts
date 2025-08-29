/**
 * Detection Patterns for Anti-Detection System
 * Identifies and handles various blocking detection patterns
 */

import { Log } from '@apify/log';

const log = new Log();
import { AntiDetectionPattern } from '../types/actor.types';

export interface DetectionResult {
  detected: boolean;
  pattern: AntiDetectionPattern | null;
  confidence: number; // 0-1 scale
  recommendedAction:
    | 'retry'
    | 'switch_proxy'
    | 'delay'
    | 'abort'
    | 'escalate_proxy';
  retryAfter?: number; // milliseconds
}

export interface DetectionStats {
  totalChecks: number;
  detectionsFound: number;
  patternCounts: Record<string, number>;
  falsePositives: number;
  actionsTaken: Record<string, number>;
}

export class DetectionPatterns {
  private patterns: AntiDetectionPattern[] = [];
  private stats: DetectionStats;
  private customPatterns: Map<string, AntiDetectionPattern> = new Map();

  constructor() {
    this.stats = {
      totalChecks: 0,
      detectionsFound: 0,
      patternCounts: {},
      falsePositives: 0,
      actionsTaken: {},
    };

    this.initializeDefaultPatterns();
  }

  /**
   * Initialize default detection patterns for common blocking scenarios
   */
  private initializeDefaultPatterns(): void {
    const defaultPatterns: AntiDetectionPattern[] = [
      // Rate limiting patterns
      {
        name: 'rate_limit_429',
        pattern: /429|too many requests|rate limit/i,
        action: 'delay',
        severity: 'high',
        description: 'HTTP 429 Too Many Requests or rate limiting detected',
      },
      {
        name: 'rate_limit_generic',
        pattern: /rate.?limit|throttle|slow.?down/i,
        action: 'delay',
        severity: 'medium',
        description: 'Generic rate limiting message detected',
      },

      // CAPTCHA detection
      {
        name: 'captcha_challenge',
        pattern: /captcha|recaptcha|verify.?human|security.?check/i,
        action: 'switch_proxy',
        severity: 'critical',
        description: 'CAPTCHA or human verification challenge detected',
      },
      {
        name: 'cloudflare_challenge',
        pattern: /cloudflare|cf-ray|checking.?browser|ddos.?protection/i,
        action: 'switch_proxy',
        severity: 'critical',
        description: 'Cloudflare protection or DDoS guard detected',
      },

      // IP blocking patterns
      {
        name: 'ip_blocked',
        pattern: /blocked|banned|blacklist|access.?denied/i,
        action: 'switch_proxy',
        severity: 'critical',
        description: 'IP address blocked or banned',
      },
      {
        name: 'geo_blocked',
        pattern:
          /geo.?block|region.?restrict|country.?block|location.?unavailable/i,
        action: 'switch_proxy',
        severity: 'high',
        description: 'Geographic blocking detected',
      },

      // Bot detection patterns
      {
        name: 'bot_detection',
        pattern: /bot.?detect|suspicious.?activity|automated.?traffic/i,
        action: 'switch_proxy',
        severity: 'critical',
        description: 'Bot or automated traffic detection',
      },
      {
        name: 'unusual_traffic',
        pattern: /unusual.?traffic|abnormal.?behavior|suspicious.?pattern/i,
        action: 'delay',
        severity: 'medium',
        description: 'Unusual traffic pattern detected',
      },

      // Google-specific patterns
      {
        name: 'google_business_suspended',
        pattern:
          /business.?suspended|listing.?removed|temporarily.?unavailable/i,
        action: 'abort',
        severity: 'low',
        description: 'Google business listing suspended or removed',
      },
      {
        name: 'google_quota_exceeded',
        pattern: /quota.?exceeded|api.?limit|daily.?limit/i,
        action: 'delay',
        severity: 'high',
        description: 'Google API quota exceeded',
      },
      {
        name: 'google_places_error',
        pattern: /places.?api.?error|invalid.?request|zero.?results/i,
        action: 'retry',
        severity: 'low',
        description: 'Google Places API error or no results',
      },

      // Yelp-specific patterns
      {
        name: 'yelp_business_closed',
        pattern: /business.?closed|permanently.?closed|no.?longer.?available/i,
        action: 'abort',
        severity: 'low',
        description: 'Yelp business permanently closed',
      },
      {
        name: 'yelp_search_limit',
        pattern: /search.?limit|too.?many.?searches|daily.?search.?limit/i,
        action: 'delay',
        severity: 'high',
        description: 'Yelp search limit exceeded',
      },

      // Network and connection issues
      {
        name: 'connection_timeout',
        pattern: /timeout|timed.?out|connection.?failed|network.?error/i,
        action: 'retry',
        severity: 'medium',
        description: 'Connection timeout or network error',
      },
      {
        name: 'proxy_error',
        pattern: /proxy.?error|tunnel.?failed|connection.?refused/i,
        action: 'switch_proxy',
        severity: 'high',
        description: 'Proxy connection error',
      },

      // Server errors that might indicate blocking
      {
        name: 'server_error_blocking',
        pattern: /403|forbidden|access.?forbidden/i,
        action: 'switch_proxy',
        severity: 'high',
        description: 'HTTP 403 Forbidden - possible IP blocking',
      },
      {
        name: 'service_unavailable',
        pattern: /503|service.?unavailable|temporarily.?unavailable/i,
        action: 'delay',
        severity: 'medium',
        description: 'Service temporarily unavailable',
      },

      // Content-based detection
      {
        name: 'empty_response',
        pattern: /^$|^\s*$/,
        action: 'retry',
        severity: 'low',
        description: 'Empty response received',
      },
      {
        name: 'javascript_required',
        pattern: /javascript.?required|enable.?javascript|js.?disabled/i,
        action: 'switch_proxy',
        severity: 'medium',
        description: 'JavaScript required message detected',
      },

      // Healthcare-specific patterns
      {
        name: 'healthcare_compliance',
        pattern: /hipaa|healthcare.?privacy|medical.?information.?protected/i,
        action: 'abort',
        severity: 'critical',
        description: 'Healthcare privacy compliance warning',
      },
      {
        name: 'medical_verification',
        pattern: /medical.?license|healthcare.?provider|verify.?credentials/i,
        action: 'abort',
        severity: 'high',
        description: 'Medical verification required',
      },
    ];

    this.patterns = defaultPatterns;

    log.info('DetectionPatterns: Initialized with default patterns', {
      totalPatterns: this.patterns.length,
      severityBreakdown: this.getSeverityBreakdown(),
    });
  }

  /**
   * Check if blocking or detection patterns are present in response
   */
  public analyzeResponse(
    content: string,
    statusCode?: number,
    headers?: Record<string, string>,
    url?: string
  ): DetectionResult {
    this.stats.totalChecks++;

    // Quick checks for common status codes
    const statusResult = this.checkStatusCode(statusCode);
    if (statusResult.detected) {
      this.recordDetection(statusResult);
      return statusResult;
    }

    // Header-based detection
    const headerResult = this.checkHeaders(headers);
    if (headerResult.detected) {
      this.recordDetection(headerResult);
      return headerResult;
    }

    // Content-based pattern matching
    const contentResult = this.checkContentPatterns(content, url);
    if (contentResult.detected) {
      this.recordDetection(contentResult);
      return contentResult;
    }

    // No detection patterns found
    return {
      detected: false,
      pattern: null,
      confidence: 0,
      recommendedAction: 'retry',
    };
  }

  /**
   * Simple blocking detection for quick checks
   */
  public isBlockingDetected(error: string): boolean {
    const result = this.analyzeResponse(error);
    return result.detected && result.pattern?.severity !== 'low';
  }

  /**
   * Check HTTP status codes for blocking indicators
   */
  private checkStatusCode(statusCode?: number): DetectionResult {
    if (!statusCode) {
      return {
        detected: false,
        pattern: null,
        confidence: 0,
        recommendedAction: 'retry',
      };
    }

    // High confidence blocking status codes
    if (statusCode === 403) {
      return {
        detected: true,
        pattern:
          this.patterns.find(p => p.name === 'server_error_blocking') || null,
        confidence: 0.9,
        recommendedAction: 'switch_proxy',
      };
    }

    if (statusCode === 429) {
      return {
        detected: true,
        pattern: this.patterns.find(p => p.name === 'rate_limit_429') || null,
        confidence: 1.0,
        recommendedAction: 'delay',
        retryAfter: 60000, // 1 minute
      };
    }

    if (statusCode === 503) {
      return {
        detected: true,
        pattern:
          this.patterns.find(p => p.name === 'service_unavailable') || null,
        confidence: 0.7,
        recommendedAction: 'delay',
        retryAfter: 30000, // 30 seconds
      };
    }

    return {
      detected: false,
      pattern: null,
      confidence: 0,
      recommendedAction: 'retry',
    };
  }

  /**
   * Check response headers for blocking indicators
   */
  private checkHeaders(headers?: Record<string, string>): DetectionResult {
    if (!headers) {
      return {
        detected: false,
        pattern: null,
        confidence: 0,
        recommendedAction: 'retry',
      };
    }

    // Check for common blocking headers
    const blockingHeaders = [
      'cf-ray', // Cloudflare
      'x-blocked-by', // Generic blocking
      'x-rate-limit-remaining', // Rate limiting
      'retry-after', // Rate limiting
    ];

    for (const [headerName, headerValue] of Object.entries(headers)) {
      const lowerHeaderName = headerName.toLowerCase();

      // Cloudflare detection
      if (
        lowerHeaderName.includes('cloudflare') ||
        lowerHeaderName === 'cf-ray'
      ) {
        return {
          detected: true,
          pattern:
            this.patterns.find(p => p.name === 'cloudflare_challenge') || null,
          confidence: 0.8,
          recommendedAction: 'switch_proxy',
        };
      }

      // Rate limiting detection
      if (lowerHeaderName === 'retry-after') {
        const retryAfter = parseInt(headerValue) * 1000 || 60000; // Convert to milliseconds
        return {
          detected: true,
          pattern: this.patterns.find(p => p.name === 'rate_limit_429') || null,
          confidence: 0.9,
          recommendedAction: 'delay',
          retryAfter,
        };
      }

      // Generic blocking detection
      if (blockingHeaders.some(bh => lowerHeaderName.includes(bh))) {
        return {
          detected: true,
          pattern: this.patterns.find(p => p.name === 'ip_blocked') || null,
          confidence: 0.7,
          recommendedAction: 'switch_proxy',
        };
      }
    }

    return {
      detected: false,
      pattern: null,
      confidence: 0,
      recommendedAction: 'retry',
    };
  }

  /**
   * Check content for pattern matches
   */
  private checkContentPatterns(content: string, url?: string): DetectionResult {
    if (!content) {
      return {
        detected: false,
        pattern: null,
        confidence: 0,
        recommendedAction: 'retry',
      };
    }

    // Check each pattern
    for (const pattern of this.patterns) {
      let matches = false;

      if (pattern.pattern instanceof RegExp) {
        matches = pattern.pattern.test(content);
      } else {
        matches = content.toLowerCase().includes(pattern.pattern.toLowerCase());
      }

      if (matches) {
        // Calculate confidence based on pattern specificity and context
        let confidence = this.calculatePatternConfidence(pattern, content, url);

        // Adjust confidence based on pattern severity
        if (pattern.severity === 'critical')
          confidence = Math.min(confidence * 1.2, 1.0);
        if (pattern.severity === 'low')
          confidence = Math.max(confidence * 0.8, 0.3);

        return {
          detected: true,
          pattern,
          confidence,
          recommendedAction: this.mapActionToRecommendation(
            pattern.action,
            pattern.severity
          ),
          retryAfter: this.getRetryDelay(pattern),
        };
      }
    }

    return {
      detected: false,
      pattern: null,
      confidence: 0,
      recommendedAction: 'retry',
    };
  }

  /**
   * Calculate pattern confidence based on context
   */
  private calculatePatternConfidence(
    pattern: AntiDetectionPattern,
    content: string,
    url?: string
  ): number {
    let confidence = 0.7; // Base confidence

    // Increase confidence for specific patterns in relevant contexts
    if (url?.includes('google.com') && pattern.name.includes('google')) {
      confidence += 0.2;
    }
    if (url?.includes('yelp.com') && pattern.name.includes('yelp')) {
      confidence += 0.2;
    }

    // Decrease confidence for patterns that might be false positives
    if (
      pattern.pattern instanceof RegExp &&
      pattern.pattern.source.length < 10
    ) {
      confidence -= 0.1; // Short patterns are less reliable
    }

    // Content length context
    if (content.length < 100) {
      confidence += 0.1; // Short responses are more likely to be blocking pages
    }

    return Math.max(0.1, Math.min(1.0, confidence));
  }

  /**
   * Map pattern action to recommended action
   */
  private mapActionToRecommendation(
    action: 'retry' | 'switch_proxy' | 'delay' | 'abort',
    severity: 'low' | 'medium' | 'high' | 'critical'
  ): 'retry' | 'switch_proxy' | 'delay' | 'abort' | 'escalate_proxy' {
    // Escalate to residential proxy for critical geo-blocking
    if (action === 'switch_proxy' && severity === 'critical') {
      return 'escalate_proxy';
    }

    return action as
      | 'retry'
      | 'switch_proxy'
      | 'delay'
      | 'abort'
      | 'escalate_proxy';
  }

  /**
   * Get retry delay based on pattern
   */
  private getRetryDelay(pattern: AntiDetectionPattern): number | undefined {
    switch (pattern.action) {
      case 'delay':
        if (pattern.severity === 'critical') return 300000; // 5 minutes
        if (pattern.severity === 'high') return 120000; // 2 minutes
        if (pattern.severity === 'medium') return 60000; // 1 minute
        return 30000; // 30 seconds
      default:
        return undefined;
    }
  }

  /**
   * Record detection for statistics
   */
  private recordDetection(result: DetectionResult): void {
    if (result.pattern) {
      this.stats.detectionsFound++;

      const patternName = result.pattern.name;
      this.stats.patternCounts[patternName] =
        (this.stats.patternCounts[patternName] || 0) + 1;

      const action = result.recommendedAction;
      this.stats.actionsTaken[action] =
        (this.stats.actionsTaken[action] || 0) + 1;

      log.debug('DetectionPatterns: Pattern detected', {
        pattern: patternName,
        severity: result.pattern.severity,
        confidence: result.confidence,
        action: result.recommendedAction,
      });
    }
  }

  /**
   * Add custom detection pattern
   */
  public addCustomPattern(pattern: AntiDetectionPattern): void {
    this.customPatterns.set(pattern.name, pattern);
    this.patterns.push(pattern);

    log.info('DetectionPatterns: Added custom pattern', {
      name: pattern.name,
      severity: pattern.severity,
      action: pattern.action,
    });
  }

  /**
   * Remove custom pattern
   */
  public removeCustomPattern(name: string): boolean {
    if (this.customPatterns.has(name)) {
      this.customPatterns.delete(name);
      this.patterns = this.patterns.filter(p => p.name !== name);

      log.info('DetectionPatterns: Removed custom pattern', { name });
      return true;
    }
    return false;
  }

  /**
   * Get detection statistics
   */
  public getStats(): DetectionStats {
    return { ...this.stats };
  }

  /**
   * Get severity breakdown of patterns
   */
  public getSeverityBreakdown(): Record<string, number> {
    const breakdown: Record<string, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    for (const pattern of this.patterns) {
      breakdown[pattern.severity]++;
    }

    return breakdown;
  }

  /**
   * Get most detected patterns
   */
  public getMostDetectedPatterns(
    limit = 5
  ): Array<{ name: string; count: number; severity: string }> {
    return Object.entries(this.stats.patternCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([name, count]) => {
        const pattern = this.patterns.find(p => p.name === name);
        return {
          name,
          count,
          severity: pattern?.severity || 'unknown',
        };
      });
  }

  /**
   * Reset statistics
   */
  public resetStats(): void {
    this.stats = {
      totalChecks: 0,
      detectionsFound: 0,
      patternCounts: {},
      falsePositives: 0,
      actionsTaken: {},
    };

    log.info('DetectionPatterns: Statistics reset');
  }

  /**
   * Get pattern by name
   */
  public getPattern(name: string): AntiDetectionPattern | undefined {
    return this.patterns.find(p => p.name === name);
  }

  /**
   * List all pattern names
   */
  public getPatternNames(): string[] {
    return this.patterns.map(p => p.name);
  }
}
