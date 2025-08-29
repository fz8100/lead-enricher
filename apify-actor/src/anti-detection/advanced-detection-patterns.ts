/**
 * Advanced Detection Patterns System
 * Enhanced bot detection, CAPTCHA recognition, and geo-blocking detection
 */

import { Log } from '@apify/log';

const log = new Log();

export interface DetectionPattern {
  id: string;
  name: string;
  type:
    | 'captcha'
    | 'rate_limit'
    | 'geo_block'
    | 'bot_detection'
    | 'security_check'
    | 'maintenance';
  pattern: RegExp | string;
  confidence: number; // 0-1
  severity: 'low' | 'medium' | 'high' | 'critical';
  action:
    | 'retry'
    | 'switch_proxy'
    | 'delay'
    | 'escalate_proxy'
    | 'abort'
    | 'solve_captcha';
  retryAfter?: number; // milliseconds
  metadata?: Record<string, unknown>;
  platforms?: ('google' | 'yelp' | 'all')[];
  description: string;
}

export interface DetectionResult {
  detected: boolean;
  pattern?: DetectionPattern;
  confidence: number;
  extractedData?: Record<string, unknown>;
  recommendedAction: string;
  retryAfter?: number;
  metadata?: Record<string, unknown>;
}

export interface CaptchaChallenge {
  type:
    | 'recaptcha_v2'
    | 'recaptcha_v3'
    | 'hcaptcha'
    | 'cloudflare'
    | 'funcaptcha'
    | 'image_captcha';
  siteKey?: string;
  action?: string;
  threshold?: number;
  imageUrl?: string;
  challenge?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedSolveTime: number; // seconds
}

export interface GeoBlockInfo {
  blockedCountries: string[];
  allowedCountries?: string[];
  message?: string;
  bypassMethods: string[];
  confidence: number;
}

export interface RateLimitInfo {
  type:
    | 'requests_per_second'
    | 'requests_per_minute'
    | 'requests_per_hour'
    | 'concurrent_limit';
  limit: number;
  resetTime?: number;
  retryAfter: number;
  backoffFactor?: number;
}

export interface BotDetectionSignal {
  signal:
    | 'browser_automation'
    | 'headless_chrome'
    | 'selenium'
    | 'puppeteer'
    | 'user_agent'
    | 'fingerprint'
    | 'behavior';
  confidence: number;
  description: string;
  mitigation: string[];
}

export class AdvancedDetectionPatterns {
  private patterns: Map<string, DetectionPattern> = new Map();
  private detectionHistory: Map<string, DetectionResult[]> = new Map();
  private captchaStats: Map<
    string,
    { count: number; successRate: number; avgTime: number }
  > = new Map();
  private geoBlockCache: Map<string, GeoBlockInfo> = new Map();
  private rateLimitTracking: Map<
    string,
    { hits: number[]; limits: RateLimitInfo[] }
  > = new Map();

  constructor() {
    this.initializeDetectionPatterns();
    this.startCleanupInterval();

    log.info(
      'AdvancedDetectionPatterns: Initialized with comprehensive detection patterns'
    );
  }

  /**
   * Initialize comprehensive detection patterns
   */
  private initializeDetectionPatterns(): void {
    // CAPTCHA Detection Patterns
    this.addPattern({
      id: 'recaptcha_v2',
      name: 'Google reCAPTCHA v2',
      type: 'captcha',
      pattern: /<div[^>]*class="[^"]*g-recaptcha[^"]*"/i,
      confidence: 0.95,
      severity: 'high',
      action: 'solve_captcha',
      retryAfter: 5000,
      platforms: ['google', 'yelp'],
      description: 'Google reCAPTCHA v2 checkbox challenge detected',
      metadata: { captchaType: 'recaptcha_v2' },
    });

    this.addPattern({
      id: 'recaptcha_v3',
      name: 'Google reCAPTCHA v3',
      type: 'captcha',
      pattern: /grecaptcha\.execute|data-sitekey/i,
      confidence: 0.85,
      severity: 'medium',
      action: 'solve_captcha',
      retryAfter: 3000,
      platforms: ['google', 'yelp'],
      description: 'Google reCAPTCHA v3 invisible challenge detected',
    });

    this.addPattern({
      id: 'hcaptcha',
      name: 'hCaptcha Challenge',
      type: 'captcha',
      pattern: /<div[^>]*data-sitekey[^>]*hcaptcha/i,
      confidence: 0.9,
      severity: 'high',
      action: 'solve_captcha',
      retryAfter: 8000,
      platforms: ['all'],
      description: 'hCaptcha challenge detected',
    });

    this.addPattern({
      id: 'cloudflare_captcha',
      name: 'Cloudflare CAPTCHA',
      type: 'captcha',
      pattern: /cf-captcha-container|cloudflare.*challenge/i,
      confidence: 0.92,
      severity: 'high',
      action: 'solve_captcha',
      retryAfter: 10000,
      platforms: ['all'],
      description: 'Cloudflare CAPTCHA challenge detected',
    });

    // Rate Limiting Patterns
    this.addPattern({
      id: 'rate_limit_429',
      name: 'HTTP 429 Too Many Requests',
      type: 'rate_limit',
      pattern: /429|too many requests|rate limit exceeded/i,
      confidence: 1.0,
      severity: 'medium',
      action: 'delay',
      retryAfter: 60000,
      platforms: ['all'],
      description: 'Standard HTTP 429 rate limiting detected',
    });

    this.addPattern({
      id: 'google_rate_limit',
      name: 'Google Search Rate Limit',
      type: 'rate_limit',
      pattern: /unusual traffic|automated queries|try again later/i,
      confidence: 0.88,
      severity: 'high',
      action: 'escalate_proxy',
      retryAfter: 300000, // 5 minutes
      platforms: ['google'],
      description: 'Google search rate limiting detected',
    });

    this.addPattern({
      id: 'yelp_rate_limit',
      name: 'Yelp API Rate Limit',
      type: 'rate_limit',
      pattern: /rate limited|quota exceeded|requests per/i,
      confidence: 0.85,
      severity: 'medium',
      action: 'delay',
      retryAfter: 120000, // 2 minutes
      platforms: ['yelp'],
      description: 'Yelp API rate limiting detected',
    });

    // Bot Detection Patterns
    this.addPattern({
      id: 'bot_detection_generic',
      name: 'Generic Bot Detection',
      type: 'bot_detection',
      pattern: /bot.*detected|automated.*traffic|suspicious.*activity/i,
      confidence: 0.75,
      severity: 'high',
      action: 'switch_proxy',
      retryAfter: 180000, // 3 minutes
      platforms: ['all'],
      description: 'Generic bot detection pattern found',
    });

    this.addPattern({
      id: 'headless_chrome_detection',
      name: 'Headless Chrome Detection',
      type: 'bot_detection',
      pattern: /headless.*chrome|webdriver|chrome.*automation/i,
      confidence: 0.9,
      severity: 'critical',
      action: 'abort',
      platforms: ['all'],
      description: 'Headless Chrome detection pattern found',
    });

    this.addPattern({
      id: 'selenium_detection',
      name: 'Selenium WebDriver Detection',
      type: 'bot_detection',
      pattern: /selenium|webdriver|automated.*browser/i,
      confidence: 0.85,
      severity: 'critical',
      action: 'abort',
      platforms: ['all'],
      description: 'Selenium WebDriver detection pattern found',
    });

    // Geo-blocking Patterns
    this.addPattern({
      id: 'geo_block_generic',
      name: 'Generic Geo-blocking',
      type: 'geo_block',
      pattern:
        /not available.*country|region.*restricted|geographic.*restriction/i,
      confidence: 0.8,
      severity: 'medium',
      action: 'switch_proxy',
      platforms: ['all'],
      description: 'Geographic restriction detected',
    });

    this.addPattern({
      id: 'cloudflare_geo_block',
      name: 'Cloudflare Geo-blocking',
      type: 'geo_block',
      pattern: /cloudflare.*blocked|access.*denied.*country/i,
      confidence: 0.9,
      severity: 'high',
      action: 'escalate_proxy',
      platforms: ['all'],
      description: 'Cloudflare geographic blocking detected',
    });

    // Security Check Patterns
    this.addPattern({
      id: 'security_check_generic',
      name: 'Generic Security Check',
      type: 'security_check',
      pattern: /security.*check|verify.*human|protection.*mode/i,
      confidence: 0.7,
      severity: 'medium',
      action: 'delay',
      retryAfter: 30000,
      platforms: ['all'],
      description: 'Generic security check detected',
    });

    this.addPattern({
      id: 'ddos_protection',
      name: 'DDoS Protection',
      type: 'security_check',
      pattern: /ddos.*protection|checking.*browser|please.*wait/i,
      confidence: 0.85,
      severity: 'medium',
      action: 'delay',
      retryAfter: 15000,
      platforms: ['all'],
      description: 'DDoS protection mechanism detected',
    });

    // Maintenance Patterns
    this.addPattern({
      id: 'maintenance_mode',
      name: 'Maintenance Mode',
      type: 'maintenance',
      pattern:
        /maintenance.*mode|temporarily.*unavailable|scheduled.*maintenance/i,
      confidence: 0.95,
      severity: 'low',
      action: 'delay',
      retryAfter: 900000, // 15 minutes
      platforms: ['all'],
      description: 'Website maintenance mode detected',
    });

    log.debug('AdvancedDetectionPatterns: Initialized patterns', {
      totalPatterns: this.patterns.size,
      captchaPatterns: Array.from(this.patterns.values()).filter(
        p => p.type === 'captcha'
      ).length,
      rateLimitPatterns: Array.from(this.patterns.values()).filter(
        p => p.type === 'rate_limit'
      ).length,
      botDetectionPatterns: Array.from(this.patterns.values()).filter(
        p => p.type === 'bot_detection'
      ).length,
    });
  }

  /**
   * Add a detection pattern
   */
  private addPattern(pattern: DetectionPattern): void {
    this.patterns.set(pattern.id, pattern);
  }

  /**
   * Analyze response for detection patterns
   */
  public analyzeResponse(
    content: string,
    statusCode?: number,
    headers?: Record<string, string>,
    url?: string
  ): DetectionResult {
    const detectedPatterns: Array<{
      pattern: DetectionPattern;
      confidence: number;
      metadata?: Record<string, unknown>;
    }> = [];

    // Analyze content against all patterns
    for (const pattern of this.patterns.values()) {
      const match = this.testPattern(
        pattern,
        content,
        statusCode,
        headers,
        url
      );
      if (match.detected) {
        detectedPatterns.push({
          pattern,
          confidence: match.confidence,
          metadata: match.metadata,
        });
      }
    }

    // If no patterns detected, return negative result
    if (detectedPatterns.length === 0) {
      return {
        detected: false,
        confidence: 0,
        recommendedAction: 'continue',
      };
    }

    // Sort by confidence and severity
    detectedPatterns.sort((a, b) => {
      const severityScore = { critical: 4, high: 3, medium: 2, low: 1 };
      const aScore = severityScore[a.pattern.severity] * a.confidence;
      const bScore = severityScore[b.pattern.severity] * b.confidence;
      return bScore - aScore;
    });

    const bestMatch = detectedPatterns[0];
    const result: DetectionResult = {
      detected: true,
      pattern: bestMatch.pattern,
      confidence: bestMatch.confidence,
      extractedData: bestMatch.metadata,
      recommendedAction: bestMatch.pattern.action,
      retryAfter: bestMatch.pattern.retryAfter,
      metadata: {
        allDetections: detectedPatterns.map(d => ({
          id: d.pattern.id,
          confidence: d.confidence,
          severity: d.pattern.severity,
        })),
        analysisTimestamp: new Date().toISOString(),
      },
    };

    // Record detection for statistics
    this.recordDetection(url || 'unknown', result);

    log.warning('AdvancedDetectionPatterns: Pattern detected', {
      patternId: bestMatch.pattern.id,
      patternName: bestMatch.pattern.name,
      confidence: bestMatch.confidence,
      action: bestMatch.pattern.action,
      url: url?.substring(0, 100),
    });

    return result;
  }

  /**
   * Test individual pattern against content
   */
  private testPattern(
    pattern: DetectionPattern,
    content: string,
    statusCode?: number,
    headers?: Record<string, string>,
    url?: string
  ): {
    detected: boolean;
    confidence: number;
    metadata?: Record<string, unknown>;
  } {
    let detected = false;
    let confidence = 0;
    let metadata: Record<string, unknown> = {};

    // Test against content
    if (typeof pattern.pattern === 'string') {
      detected = content.toLowerCase().includes(pattern.pattern.toLowerCase());
    } else {
      const match = content.match(pattern.pattern);
      detected = !!match;
      if (match && match.groups) {
        metadata.extractedGroups = match.groups;
      }
    }

    // Additional context-based detection
    if (!detected && statusCode) {
      switch (pattern.type) {
        case 'rate_limit':
          detected = statusCode === 429 || statusCode === 503;
          break;
        case 'geo_block':
          detected = statusCode === 403 && !!headers?.['cf-ray']; // Cloudflare geo-block
          break;
        case 'captcha':
          detected = statusCode === 403 && content.includes('captcha');
          break;
      }
    }

    // Adjust confidence based on context
    if (detected) {
      confidence = pattern.confidence;

      // Boost confidence for specific indicators
      if (statusCode === 429 && pattern.type === 'rate_limit') {
        confidence = Math.min(1.0, confidence + 0.1);
      }

      if (headers?.['cf-ray'] && pattern.id.includes('cloudflare')) {
        confidence = Math.min(1.0, confidence + 0.05);
      }

      // Contextual metadata extraction
      if (pattern.type === 'captcha') {
        metadata.captchaInfo = this.extractCaptchaInfo(content);
      } else if (pattern.type === 'geo_block') {
        metadata.geoBlockInfo = this.extractGeoBlockInfo(content, headers);
      } else if (pattern.type === 'rate_limit') {
        metadata.rateLimitInfo = this.extractRateLimitInfo(content, headers);
      }
    }

    return { detected, confidence, metadata };
  }

  /**
   * Extract CAPTCHA information from content
   */
  private extractCaptchaInfo(content: string): CaptchaChallenge {
    const captchaInfo: Partial<CaptchaChallenge> = {
      difficulty: 'medium',
      estimatedSolveTime: 15,
    };

    // Detect reCAPTCHA
    const recaptchaMatch = content.match(/data-sitekey="([^"]+)"/i);
    if (recaptchaMatch) {
      captchaInfo.type = content.includes('grecaptcha.execute')
        ? 'recaptcha_v3'
        : 'recaptcha_v2';
      captchaInfo.siteKey = recaptchaMatch[1];
      captchaInfo.estimatedSolveTime =
        captchaInfo.type === 'recaptcha_v3' ? 5 : 15;
    }

    // Detect hCaptcha
    if (content.includes('hcaptcha')) {
      captchaInfo.type = 'hcaptcha';
      captchaInfo.estimatedSolveTime = 20;
    }

    // Detect Cloudflare
    if (content.includes('cf-captcha')) {
      captchaInfo.type = 'cloudflare';
      captchaInfo.difficulty = 'hard';
      captchaInfo.estimatedSolveTime = 30;
    }

    return captchaInfo as CaptchaChallenge;
  }

  /**
   * Extract geo-blocking information
   */
  private extractGeoBlockInfo(
    content: string,
    headers?: Record<string, string>
  ): GeoBlockInfo {
    const geoBlockInfo: GeoBlockInfo = {
      blockedCountries: [],
      bypassMethods: ['proxy', 'vpn'],
      confidence: 0.7,
    };

    // Extract country codes from content
    const countryMatch = content.match(/country.*?([A-Z]{2})/gi);
    if (countryMatch) {
      geoBlockInfo.blockedCountries = countryMatch
        .map(match => match.match(/([A-Z]{2})/)?.[1])
        .filter(Boolean) as string[];
    }

    // Check Cloudflare headers
    if (headers?.['cf-ray']) {
      geoBlockInfo.confidence = 0.9;
      geoBlockInfo.bypassMethods.push('residential_proxy');
    }

    // Extract message
    const messageMatch = content.match(
      /<p[^>]*>([^<]*(?:not available|restricted|blocked)[^<]*)<\/p>/i
    );
    if (messageMatch) {
      geoBlockInfo.message = messageMatch[1].trim();
    }

    return geoBlockInfo;
  }

  /**
   * Extract rate limit information
   */
  private extractRateLimitInfo(
    content: string,
    headers?: Record<string, string>
  ): RateLimitInfo {
    const rateLimitInfo: RateLimitInfo = {
      type: 'requests_per_minute',
      limit: 60,
      retryAfter: 60000,
    };

    // Check rate limit headers
    if (headers?.['retry-after']) {
      rateLimitInfo.retryAfter = parseInt(headers['retry-after']) * 1000;
    }

    if (headers?.['x-ratelimit-limit']) {
      rateLimitInfo.limit = parseInt(headers['x-ratelimit-limit']);
    }

    if (headers?.['x-ratelimit-reset']) {
      rateLimitInfo.resetTime = parseInt(headers['x-ratelimit-reset']);
    }

    // Extract from content
    const limitMatch = content.match(
      /(\d+)\s*requests?\s*per\s*(second|minute|hour)/i
    );
    if (limitMatch) {
      rateLimitInfo.limit = parseInt(limitMatch[1]);
      rateLimitInfo.type =
        `requests_per_${limitMatch[2].toLowerCase()}` as RateLimitInfo['type'];
    }

    return rateLimitInfo;
  }

  /**
   * Record detection for statistics
   */
  private recordDetection(url: string, result: DetectionResult): void {
    const urlKey = this.sanitizeUrl(url);
    const history = this.detectionHistory.get(urlKey) || [];

    history.push({
      ...result,
      metadata: {
        ...result.metadata,
        timestamp: Date.now(),
      },
    });

    // Keep only last 10 detections per URL
    if (history.length > 10) {
      history.shift();
    }

    this.detectionHistory.set(urlKey, history);

    // Update CAPTCHA stats if applicable
    if (result.pattern?.type === 'captcha') {
      this.updateCaptchaStats(result.pattern.id, result);
    }
  }

  /**
   * Update CAPTCHA solving statistics
   */
  private updateCaptchaStats(captchaId: string, result: DetectionResult): void {
    const stats = this.captchaStats.get(captchaId) || {
      count: 0,
      successRate: 0,
      avgTime: 0,
    };

    stats.count++;
    // This would be updated when CAPTCHA solving is completed
    // For now, we just track detection count

    this.captchaStats.set(captchaId, stats);
  }

  /**
   * Sanitize URL for storage
   */
  private sanitizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return `${urlObj.hostname}${urlObj.pathname}`;
    } catch {
      return url.substring(0, 100);
    }
  }

  /**
   * Check if specific detection pattern is blocked
   */
  public isBlockingDetected(content: string, statusCode?: number): boolean {
    const blockingTypes = [
      'captcha',
      'rate_limit',
      'bot_detection',
      'geo_block',
    ];

    for (const pattern of this.patterns.values()) {
      if (blockingTypes.includes(pattern.type)) {
        const match = this.testPattern(pattern, content, statusCode);
        if (match.detected && match.confidence > 0.7) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Get recommendations for detected patterns
   */
  public getRecommendations(url: string): string[] {
    const urlKey = this.sanitizeUrl(url);
    const history = this.detectionHistory.get(urlKey) || [];

    if (history.length === 0) {
      return ['Continue normal operation'];
    }

    const recommendations: string[] = [];
    const recentDetections = history.slice(-3); // Last 3 detections

    // Analyze patterns in recent detections
    const patternCounts = new Map<string, number>();
    for (const detection of recentDetections) {
      if (detection.pattern) {
        const count = patternCounts.get(detection.pattern.type) || 0;
        patternCounts.set(detection.pattern.type, count + 1);
      }
    }

    // Generate recommendations based on patterns
    for (const [patternType, count] of patternCounts.entries()) {
      switch (patternType) {
        case 'captcha':
          if (count >= 2) {
            recommendations.push(
              'Consider implementing CAPTCHA solving service'
            );
            recommendations.push(
              'Switch to residential proxies for better success rate'
            );
          }
          break;
        case 'rate_limit':
          if (count >= 2) {
            recommendations.push('Implement exponential backoff strategy');
            recommendations.push(
              'Distribute requests across multiple proxy groups'
            );
          }
          break;
        case 'bot_detection':
          recommendations.push('Review and improve browser fingerprinting');
          recommendations.push('Implement more human-like behavioral patterns');
          break;
        case 'geo_block':
          recommendations.push('Switch to proxies from allowed countries');
          recommendations.push(
            'Use residential proxies to bypass geo-restrictions'
          );
          break;
      }
    }

    if (recommendations.length === 0) {
      recommendations.push(
        'Monitor for patterns and adjust strategy as needed'
      );
    }

    return recommendations;
  }

  /**
   * Get detection statistics
   */
  public getStats(): {
    totalDetections: number;
    detectionsByType: Record<string, number>;
    detectionsByPattern: Record<string, number>;
    detectionsFound: number;
    recentDetections: Array<{
      url: string;
      pattern: string;
      timestamp: number;
      confidence: number;
    }>;
    captchaStats: Record<
      string,
      { count: number; successRate: number; avgTime: number }
    >;
  } {
    const allDetections = Array.from(this.detectionHistory.values()).flat();
    const totalDetections = allDetections.length;

    // Group by type and pattern
    const detectionsByType: Record<string, number> = {};
    const detectionsByPattern: Record<string, number> = {};

    for (const detection of allDetections) {
      if (detection.pattern) {
        detectionsByType[detection.pattern.type] =
          (detectionsByType[detection.pattern.type] || 0) + 1;
        detectionsByPattern[detection.pattern.id] =
          (detectionsByPattern[detection.pattern.id] || 0) + 1;
      }
    }

    // Recent detections (last 24 hours)
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recentDetections = allDetections
      .filter(
        d =>
          d.metadata?.timestamp &&
          typeof d.metadata.timestamp === 'number' &&
          d.metadata.timestamp > dayAgo
      )
      .map(d => ({
        url: 'sanitized', // Don't expose full URLs
        pattern: d.pattern?.name || 'unknown',
        timestamp:
          typeof d.metadata?.timestamp === 'number'
            ? d.metadata.timestamp
            : Date.now(),
        confidence: d.confidence,
      }))
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 20); // Last 20 recent detections

    return {
      totalDetections,
      detectionsByType,
      detectionsByPattern,
      detectionsFound: Object.keys(detectionsByType).length,
      recentDetections,
      captchaStats: Object.fromEntries(this.captchaStats),
    };
  }

  /**
   * Add custom detection pattern
   */
  public addCustomPattern(pattern: Omit<DetectionPattern, 'id'>): void {
    const id = `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.addPattern({ ...pattern, id });

    log.info('AdvancedDetectionPatterns: Added custom pattern', {
      id,
      name: pattern.name,
      type: pattern.type,
      severity: pattern.severity,
    });
  }

  /**
   * Remove detection pattern
   */
  public removePattern(patternId: string): boolean {
    const removed = this.patterns.delete(patternId);

    if (removed) {
      log.info('AdvancedDetectionPatterns: Removed pattern', { patternId });
    }

    return removed;
  }

  /**
   * Get pattern by ID
   */
  public getPattern(patternId: string): DetectionPattern | undefined {
    return this.patterns.get(patternId);
  }

  /**
   * List all patterns
   */
  public listPatterns(): DetectionPattern[] {
    return Array.from(this.patterns.values());
  }

  /**
   * Clear detection history
   */
  public clearHistory(): void {
    this.detectionHistory.clear();
    this.captchaStats.clear();

    log.info('AdvancedDetectionPatterns: Cleared detection history');
  }

  /**
   * Start cleanup interval for old data
   */
  private startCleanupInterval(): void {
    setInterval(
      () => {
        this.cleanupOldData();
      },
      60 * 60 * 1000
    ); // Every hour
  }

  /**
   * Cleanup old detection data
   */
  private cleanupOldData(): void {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let cleanedUrls = 0;
    let cleanedDetections = 0;

    // Clean up old detection history
    for (const [url, history] of this.detectionHistory.entries()) {
      const recentHistory = history.filter(
        (d: DetectionResult) =>
          d.metadata?.timestamp &&
          typeof d.metadata.timestamp === 'number' &&
          d.metadata.timestamp > weekAgo
      );

      if (recentHistory.length === 0) {
        this.detectionHistory.delete(url);
        cleanedUrls++;
      } else if (recentHistory.length < history.length) {
        this.detectionHistory.set(url, recentHistory);
        cleanedDetections += history.length - recentHistory.length;
      }
    }

    if (cleanedUrls > 0 || cleanedDetections > 0) {
      log.debug('AdvancedDetectionPatterns: Cleaned up old data', {
        cleanedUrls,
        cleanedDetections,
        remainingUrls: this.detectionHistory.size,
      });
    }
  }

  /**
   * Export detection patterns for backup
   */
  public exportPatterns(): DetectionPattern[] {
    return Array.from(this.patterns.values());
  }

  /**
   * Import detection patterns from backup
   */
  public importPatterns(patterns: DetectionPattern[]): void {
    for (const pattern of patterns) {
      this.patterns.set(pattern.id, pattern);
    }

    log.info('AdvancedDetectionPatterns: Imported patterns', {
      importedCount: patterns.length,
      totalPatterns: this.patterns.size,
    });
  }

  /**
   * Destroy and cleanup
   */
  public destroy(): void {
    this.patterns.clear();
    this.detectionHistory.clear();
    this.captchaStats.clear();
    this.geoBlockCache.clear();
    this.rateLimitTracking.clear();

    log.info('AdvancedDetectionPatterns: Destroyed and cleaned up all data');
  }
}
