/**
 * Advanced Anti-Detection & Proxy Optimization System
 * Main orchestrator bringing together all anti-detection components
 */

import { Log } from '@apify/log';

const log = new Log();
import {
  FingerprintRandomizer,
  BrowserFingerprint,
  FingerprintSession,
} from './fingerprint-randomizer';
import {
  BehavioralSimulator,
  BehaviorSession,
  MouseMovement,
  TypingPattern,
  ScrollBehavior,
} from './behavioral-simulator';
import { ProxyOptimizer, ProxyOptimizationResult } from './proxy-optimizer';
import {
  AdvancedDetectionPatterns,
  DetectionResult,
  DetectionPattern,
} from './advanced-detection-patterns';

export interface AntiDetectionConfig {
  // Budget and cost control
  totalBudget: number; // USD
  useFreDatacenterFirst: boolean;

  // Fingerprinting
  enableFingerprintRandomization: boolean;
  fingerprintRotationInterval: number; // minutes

  // Behavioral simulation
  enableBehavioralSimulation: boolean;
  behaviorProfileAdaptation: boolean;

  // Detection patterns
  enableAdvancedDetection: boolean;
  customDetectionPatterns: DetectionPattern[];

  // Platform-specific settings
  platformSettings: {
    google: {
      maxRetries: number;
      retryDelay: number;
      respectRateLimit: boolean;
    };
    yelp: {
      maxRetries: number;
      retryDelay: number;
      respectRateLimit: boolean;
    };
  };

  // Advanced features
  enableCaptchaSolving: boolean;
  enableGeoBypass: boolean;
  enableSessionPersistence: boolean;
}

export interface AntiDetectionSession {
  id: string;
  platform: 'google' | 'yelp' | 'general';
  proxyHash: string;
  fingerprint: BrowserFingerprint;
  behaviorSession: BehaviorSession;
  proxyOptimization: ProxyOptimizationResult;
  createdAt: Date;
  lastUsed: Date;
  requestCount: number;
  successCount: number;
  detectionCount: number;
  isHealthy: boolean;
}

export interface AntiDetectionResult {
  success: boolean;
  sessionId: string;
  fingerprint: BrowserFingerprint;
  proxyInfo: ProxyOptimizationResult;
  behaviorDelays: {
    initialDelay: number;
    readingPause: number;
    betweenInteractions: number;
  };
  detectionResult?: DetectionResult;
  mouseMovements?: MouseMovement[];
  typingPatterns?: TypingPattern[];
  scrollBehavior?: ScrollBehavior;
  metadata: {
    requestDuration: number;
    humanLikenessScore: number;
    costUSD: number;
    recommendedNextAction: string;
  };
  error?: {
    type: 'proxy' | 'detection' | 'fingerprint' | 'behavior' | 'budget';
    message: string;
    retryable: boolean;
    retryAfter?: number;
  };
}

export interface AntiDetectionStats {
  sessions: {
    active: number;
    total: number;
    avgDuration: number;
    avgSuccessRate: number;
  };
  budget: {
    total: number;
    used: number;
    remaining: number;
    efficiency: number; // successful requests per dollar
  };
  fingerprints: {
    activeFingerprints: number;
    rotationRate: number;
    diversityScore: number;
  };
  behavior: {
    profileDistribution: Record<string, number>;
    avgHumanLikeness: number;
    interactionPatterns: Record<string, number>;
  };
  detection: {
    totalDetections: number;
    detectionRate: number;
    topPatterns: Array<{ pattern: string; count: number }>;
  };
  proxy: {
    groupDistribution: Record<string, number>;
    avgResponseTime: number;
    escalationRate: number;
  };
}

export class AdvancedAntiDetectionSystem {
  private config: AntiDetectionConfig;
  private fingerprintRandomizer: FingerprintRandomizer;
  private behavioralSimulator: BehavioralSimulator;
  private proxyOptimizer: ProxyOptimizer;
  private detectionPatterns: AdvancedDetectionPatterns;
  private sessions: Map<string, AntiDetectionSession> = new Map();
  private sessionCleanupInterval?: NodeJS.Timeout;
  private fingerprintRotationInterval?: NodeJS.Timeout;
  private totalRequests: number = 0;
  private successfulRequests: number = 0;

  constructor(config: AntiDetectionConfig) {
    this.config = config;

    // Initialize components
    this.fingerprintRandomizer = new FingerprintRandomizer();
    this.behavioralSimulator = new BehavioralSimulator();
    this.proxyOptimizer = new ProxyOptimizer({
      totalBudget: config.totalBudget,
      rotationConfig: {
        rotationInterval: 15,
        maxSessionAge: 60,
        failureThreshold: 3,
        blockingThreshold: 0.3,
        healthCheckInterval: 30,
        retryDelay: 2000,
      },
    });
    this.detectionPatterns = new AdvancedDetectionPatterns();

    // Add custom detection patterns if provided
    if (config.customDetectionPatterns.length > 0) {
      for (const pattern of config.customDetectionPatterns) {
        this.detectionPatterns.addCustomPattern(pattern);
      }
    }

    this.startMaintenance();

    log.info(
      'AdvancedAntiDetectionSystem: Initialized with comprehensive protection',
      {
        budget: config.totalBudget,
        fingerprintRandomization: config.enableFingerprintRandomization,
        behavioralSimulation: config.enableBehavioralSimulation,
        advancedDetection: config.enableAdvancedDetection,
        customPatterns: config.customDetectionPatterns.length,
      }
    );
  }

  /**
   * Execute a fully protected scraping request
   */
  public async executeProtectedRequest(
    url: string,
    platform: 'google' | 'yelp',
    options?: {
      country?: string;
      sessionId?: string;
      searchQuery?: string;
      forceNewFingerprint?: boolean;
      priority?: 'low' | 'medium' | 'high';
    }
  ): Promise<AntiDetectionResult> {
    const startTime = Date.now();
    this.totalRequests++;

    try {
      // 1. Get or create anti-detection session
      const session = await this.getOrCreateSession(
        platform,
        options?.sessionId,
        options?.forceNewFingerprint
      );

      // 2. Get optimized proxy configuration
      const proxyOptimization = await this.proxyOptimizer.getOptimizedProxy(
        platform,
        options?.country,
        session.id
      );

      // 3. Apply behavioral delays before request
      const behaviorDelays =
        await this.behavioralSimulator.getPageInteractionDelays(
          session.behaviorSession.id
        );

      // Apply initial delay
      await this.sleep(behaviorDelays.initialDelay);

      // 4. Simulate human-like interactions if search query provided
      let mouseMovements: MouseMovement[] | undefined;
      let typingPatterns: TypingPattern[] | undefined;
      let scrollBehavior: ScrollBehavior | undefined;

      if (options?.searchQuery && this.config.enableBehavioralSimulation) {
        // Simulate typing the search query
        typingPatterns = await this.behavioralSimulator.simulateTyping(
          session.behaviorSession.id,
          options.searchQuery
        );

        // Simulate mouse movement to search button (example coordinates)
        mouseMovements = await this.behavioralSimulator.simulateMouseMovement(
          session.behaviorSession.id,
          { x: 500, y: 300 }
        );

        // Simulate scrolling behavior
        scrollBehavior = await this.behavioralSimulator.simulateScrolling(
          session.behaviorSession.id
        );

        // Apply reading pause
        await this.sleep(behaviorDelays.readingPause);
      }

      // 5. Execute the HTTP request (simulated in this implementation)
      const httpResult = await this.executeHttpRequest(
        url,
        session.fingerprint,
        proxyOptimization,
        platform
      );

      // 6. Analyze response for detection patterns
      let detectionResult: DetectionResult | undefined;
      if (this.config.enableAdvancedDetection && httpResult.content) {
        detectionResult = this.detectionPatterns.analyzeResponse(
          httpResult.content,
          httpResult.statusCode,
          httpResult.headers,
          url
        );

        if (detectionResult.detected) {
          session.detectionCount++;
          await this.handleDetection(
            session,
            detectionResult,
            proxyOptimization
          );
        }
      }

      // 7. Record proxy result for optimization
      await this.proxyOptimizer.recordProxyResult(
        proxyOptimization.recommendedProxy.groupName,
        proxyOptimization.recommendedProxy.sessionId || 'unknown',
        httpResult.success,
        httpResult.responseTime,
        httpResult.error?.type,
        options?.country
      );

      // 8. Update session statistics
      session.requestCount++;
      if (httpResult.success) {
        session.successCount++;
        this.successfulRequests++;
      }
      session.lastUsed = new Date();
      session.isHealthy = session.successCount / session.requestCount > 0.7;

      // 9. Get behavior session stats for human-likeness score
      const behaviorStats = this.behavioralSimulator.getSessionStats(
        session.behaviorSession.id
      );
      const humanLikenessScore = behaviorStats?.estimatedHumanLikeness || 0.8;

      // 10. Calculate cost
      const costUSD = proxyOptimization.costImpact.estimatedCostPerRequest;

      const requestDuration = Date.now() - startTime;

      const result: AntiDetectionResult = {
        success: httpResult.success,
        sessionId: session.id,
        fingerprint: session.fingerprint,
        proxyInfo: proxyOptimization,
        behaviorDelays,
        detectionResult,
        mouseMovements,
        typingPatterns,
        scrollBehavior,
        metadata: {
          requestDuration,
          humanLikenessScore,
          costUSD,
          recommendedNextAction: this.getRecommendedNextAction(
            session,
            detectionResult
          ),
        },
        error: httpResult.error
          ? {
              type: 'proxy' as const,
              message: httpResult.error.message,
              retryable: true,
              retryAfter: 5000,
            }
          : undefined,
      };

      log.info('AdvancedAntiDetectionSystem: Protected request completed', {
        sessionId: session.id,
        success: httpResult.success,
        platform,
        duration: requestDuration,
        humanLikeness: humanLikenessScore.toFixed(3),
        costUSD: costUSD.toFixed(6),
        detectionFound: !!detectionResult?.detected,
      });

      return result;
    } catch (error) {
      const requestDuration = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      log.error('AdvancedAntiDetectionSystem: Protected request failed', {
        url: url.substring(0, 100),
        platform,
        error: errorMessage,
        duration: requestDuration,
      });

      return {
        success: false,
        sessionId: 'unknown',
        fingerprint: {} as BrowserFingerprint,
        proxyInfo: {} as ProxyOptimizationResult,
        behaviorDelays: {
          initialDelay: 0,
          readingPause: 0,
          betweenInteractions: 0,
        },
        metadata: {
          requestDuration,
          humanLikenessScore: 0,
          costUSD: 0,
          recommendedNextAction: 'retry',
        },
        error: {
          type: 'proxy',
          message: errorMessage,
          retryable: true,
          retryAfter: 5000,
        },
      };
    }
  }

  /**
   * Get or create anti-detection session
   */
  private async getOrCreateSession(
    platform: 'google' | 'yelp',
    sessionId?: string,
    forceNewFingerprint?: boolean
  ): Promise<AntiDetectionSession> {
    // If specific session requested, try to find it
    if (sessionId) {
      const existingSession = this.sessions.get(sessionId);
      if (existingSession && this.isSessionHealthy(existingSession)) {
        return existingSession;
      }
    }

    // Create new session
    const newSessionId =
      sessionId ||
      `session_${platform}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const proxyHash = `proxy_${platform}_${Date.now()}`;

    // Generate fingerprint
    const fingerprint = this.config.enableFingerprintRandomization
      ? this.fingerprintRandomizer.generateFingerprint(
          platform,
          proxyHash,
          forceNewFingerprint
        )
      : this.getDefaultFingerprint();

    // Start behavior session
    const behaviorSession = this.behavioralSimulator.startSession(
      platform,
      proxyHash
    );

    // Get initial proxy optimization (placeholder)
    const proxyOptimization =
      await this.proxyOptimizer.getOptimizedProxy(platform);

    const session: AntiDetectionSession = {
      id: newSessionId,
      platform,
      proxyHash,
      fingerprint,
      behaviorSession,
      proxyOptimization,
      createdAt: new Date(),
      lastUsed: new Date(),
      requestCount: 0,
      successCount: 0,
      detectionCount: 0,
      isHealthy: true,
    };

    this.sessions.set(newSessionId, session);

    log.debug('AdvancedAntiDetectionSystem: Created new session', {
      sessionId: newSessionId,
      platform,
      fingerprintEnabled: this.config.enableFingerprintRandomization,
      behaviorEnabled: this.config.enableBehavioralSimulation,
    });

    return session;
  }

  /**
   * Check if session is healthy and should continue to be used
   */
  private isSessionHealthy(session: AntiDetectionSession): boolean {
    const sessionAge = Date.now() - session.createdAt.getTime();
    const maxAge = 60 * 60 * 1000; // 1 hour
    const successRate =
      session.requestCount > 0
        ? session.successCount / session.requestCount
        : 1;
    const detectionRate =
      session.requestCount > 0
        ? session.detectionCount / session.requestCount
        : 0;

    return (
      sessionAge < maxAge &&
      successRate > 0.5 &&
      detectionRate < 0.3 &&
      session.isHealthy
    );
  }

  /**
   * Execute HTTP request with all protections applied
   */
  private async executeHttpRequest(
    url: string,
    fingerprint: BrowserFingerprint,
    proxyInfo: ProxyOptimizationResult,
    platform: 'google' | 'yelp'
  ): Promise<{
    success: boolean;
    content?: string;
    statusCode?: number;
    headers?: Record<string, string>;
    responseTime: number;
    error?: {
      type: 'timeout' | 'blocked' | 'network' | 'rate_limit';
      message: string;
    };
  }> {
    const startTime = Date.now();

    // In a real implementation, this would use the Apify HTTP client with:
    // - Proxy configuration from proxyInfo
    // - Headers from fingerprint (User-Agent, etc.)
    // - Cookies and session management
    // - Timeout handling
    // - Error detection and classification

    // For now, we'll simulate the request
    try {
      await this.sleep(1000 + Math.random() * 2000); // Simulate network delay

      const responseTime = Date.now() - startTime;

      // Simulate success/failure based on platform and proxy health
      const proxyHealth = this.proxyOptimizer.getOptimizationStats();
      const baseSuccessRate = platform === 'google' ? 0.85 : 0.9;
      const proxySuccessRate =
        proxyHealth.performance.totalRequests > 0
          ? proxyHealth.performance.successfulRequests /
            proxyHealth.performance.totalRequests
          : baseSuccessRate;

      const combinedSuccessRate = (baseSuccessRate + proxySuccessRate) / 2;
      const isSuccess = Math.random() < combinedSuccessRate;

      if (isSuccess) {
        return {
          success: true,
          content: `<html><head><title>Search Results</title></head><body><div class="results">Sample business listing for ${platform}</div></body></html>`,
          statusCode: 200,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            server: platform === 'google' ? 'gws' : 'nginx',
            'set-cookie': 'session=abc123; HttpOnly; Secure',
          },
          responseTime,
        };
      } else {
        // Simulate various error types
        const errorTypes = [
          'timeout',
          'blocked',
          'network',
          'rate_limit',
        ] as const;
        const errorType =
          errorTypes[Math.floor(Math.random() * errorTypes.length)];

        let content = '';
        let statusCode = 500;

        if (errorType === 'blocked') {
          content = 'Access denied. Unusual traffic detected.';
          statusCode = 403;
        } else if (errorType === 'rate_limit') {
          content = 'Rate limit exceeded. Please try again later.';
          statusCode = 429;
        }

        return {
          success: false,
          content,
          statusCode,
          responseTime,
          error: {
            type: errorType,
            message: `Simulated ${errorType} error`,
          },
        };
      }
    } catch (error) {
      return {
        success: false,
        responseTime: Date.now() - startTime,
        error: {
          type: 'network',
          message: error instanceof Error ? error.message : 'Network error',
        },
      };
    }
  }

  /**
   * Handle detected bot/blocking patterns
   */
  private async handleDetection(
    session: AntiDetectionSession,
    detectionResult: DetectionResult,
    proxyInfo: ProxyOptimizationResult
  ): Promise<void> {
    log.warning('AdvancedAntiDetectionSystem: Handling detection', {
      sessionId: session.id,
      pattern: detectionResult.pattern?.name,
      action: detectionResult.recommendedAction,
      confidence: detectionResult.confidence,
    });

    switch (detectionResult.recommendedAction) {
      case 'switch_proxy':
        // Mark current proxy as unhealthy
        session.isHealthy = false;
        break;

      case 'escalate_proxy':
        // This will be handled automatically by ProxyOptimizer
        break;

      case 'delay':
        if (detectionResult.retryAfter) {
          await this.sleep(detectionResult.retryAfter);
        }
        break;

      case 'solve_captcha':
        if (this.config.enableCaptchaSolving) {
          // In a real implementation, integrate with CAPTCHA solving service
          log.info(
            'AdvancedAntiDetectionSystem: CAPTCHA solving would be initiated'
          );
        }
        break;

      case 'abort':
        session.isHealthy = false;
        log.error(
          'AdvancedAntiDetectionSystem: Session aborted due to critical detection'
        );
        break;
    }
  }

  /**
   * Get recommended next action for session
   */
  private getRecommendedNextAction(
    session: AntiDetectionSession,
    detectionResult?: DetectionResult
  ): string {
    if (detectionResult?.detected) {
      return detectionResult.recommendedAction;
    }

    const successRate =
      session.requestCount > 0
        ? session.successCount / session.requestCount
        : 1;
    const detectionRate =
      session.requestCount > 0
        ? session.detectionCount / session.requestCount
        : 0;

    if (successRate < 0.5) {
      return 'rotate_proxy';
    }

    if (detectionRate > 0.3) {
      return 'regenerate_fingerprint';
    }

    // Check if session should be aged out
    const sessionAge = Date.now() - session.createdAt.getTime();
    if (sessionAge > 60 * 60 * 1000) {
      // 1 hour
      return 'create_new_session';
    }

    return 'continue';
  }

  /**
   * Get default fingerprint when randomization is disabled
   */
  private getDefaultFingerprint(): BrowserFingerprint {
    return {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      viewport: { width: 1920, height: 1080 },
      screen: { width: 1920, height: 1080, colorDepth: 24, pixelRatio: 1 },
      timezone: 'America/New_York',
      language: 'en-US',
      languages: ['en-US', 'en'],
      platform: 'Win32',
      hardwareConcurrency: 8,
      deviceMemory: 8,
      webglVendor: 'Google Inc. (Intel)',
      webglRenderer:
        'ANGLE (Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0)',
      canvas: { fingerprint: 'default_canvas_fp', noise: [0.1, 0.2, 0.3] },
      audio: { fingerprint: 'default_audio_fp', oscillatorType: 'sine' },
      plugins: [],
      fonts: ['Arial', 'Times New Roman', 'Helvetica'],
      cookieEnabled: true,
      doNotTrack: 'unspecified',
    };
  }

  /**
   * Sleep utility
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Start maintenance routines
   */
  private startMaintenance(): void {
    // Session cleanup every 10 minutes
    this.sessionCleanupInterval = setInterval(
      () => {
        this.cleanupSessions();
      },
      10 * 60 * 1000
    );

    // Fingerprint rotation if enabled
    if (
      this.config.enableFingerprintRandomization &&
      this.config.fingerprintRotationInterval > 0
    ) {
      this.fingerprintRotationInterval = setInterval(
        () => {
          this.rotateFingerprints();
        },
        this.config.fingerprintRotationInterval * 60 * 1000
      );
    }
  }

  /**
   * Clean up expired and unhealthy sessions
   */
  private cleanupSessions(): void {
    let cleanedCount = 0;
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      const sessionAge = now - session.createdAt.getTime();
      const inactiveTime = now - session.lastUsed.getTime();

      // Remove sessions that are too old, inactive, or unhealthy
      if (
        sessionAge > 2 * 60 * 60 * 1000 || // 2 hours old
        inactiveTime > 30 * 60 * 1000 || // 30 minutes inactive
        !this.isSessionHealthy(session)
      ) {
        this.behavioralSimulator.endSession(session.behaviorSession.id);
        this.sessions.delete(sessionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      log.debug('AdvancedAntiDetectionSystem: Cleaned up sessions', {
        cleanedCount,
        activeSessions: this.sessions.size,
      });
    }
  }

  /**
   * Rotate all fingerprints
   */
  private rotateFingerprints(): void {
    this.fingerprintRandomizer.rotateAllFingerprints();

    // Update existing sessions with new fingerprints
    let rotatedCount = 0;
    for (const session of this.sessions.values()) {
      const newFingerprint = this.fingerprintRandomizer.generateFingerprint(
        session.platform,
        session.proxyHash,
        true // Force new
      );
      session.fingerprint = newFingerprint;
      rotatedCount++;
    }

    log.info('AdvancedAntiDetectionSystem: Rotated fingerprints', {
      rotatedSessions: rotatedCount,
    });
  }

  /**
   * Force rotation of all sessions
   */
  public async forceSessionRotation(): Promise<void> {
    // End all current sessions
    for (const session of this.sessions.values()) {
      this.behavioralSimulator.endSession(session.behaviorSession.id);
    }

    this.sessions.clear();

    // Force proxy rotation
    await this.proxyOptimizer.forceRotation();

    // Force fingerprint rotation
    this.fingerprintRandomizer.rotateAllFingerprints();

    log.info('AdvancedAntiDetectionSystem: Forced rotation of all sessions');
  }

  /**
   * Get comprehensive system statistics
   */
  public getSystemStats(): AntiDetectionStats {
    const sessions = Array.from(this.sessions.values());
    const activeSessions = sessions.filter(s =>
      this.isSessionHealthy(s)
    ).length;
    const avgDuration =
      sessions.length > 0
        ? sessions.reduce(
            (sum, s) => sum + (Date.now() - s.createdAt.getTime()),
            0
          ) / sessions.length
        : 0;
    const avgSuccessRate =
      sessions.length > 0
        ? sessions.reduce(
            (sum, s) =>
              sum + (s.requestCount > 0 ? s.successCount / s.requestCount : 1),
            0
          ) / sessions.length
        : 0;

    const proxyStats = this.proxyOptimizer.getOptimizationStats();
    const fingerprintStats = this.fingerprintRandomizer.getStats();
    const behaviorStats = this.behavioralSimulator.getOverallStats();
    const detectionStats = this.detectionPatterns.getStats();

    return {
      sessions: {
        active: activeSessions,
        total: sessions.length,
        avgDuration,
        avgSuccessRate,
      },
      budget: {
        total: proxyStats.budget.total,
        used: proxyStats.budget.used,
        remaining: proxyStats.budget.remaining,
        efficiency:
          this.successfulRequests > 0 && proxyStats.budget.used > 0
            ? this.successfulRequests / proxyStats.budget.used
            : 0,
      },
      fingerprints: {
        activeFingerprints: fingerprintStats.activeSessions,
        rotationRate: 0, // Would be calculated from rotation events
        diversityScore:
          Object.keys(fingerprintStats.browserDistribution).length / 10, // Simplified
      },
      behavior: {
        profileDistribution: behaviorStats.profileDistribution,
        avgHumanLikeness: 0.8, // Would be calculated from all sessions
        interactionPatterns: {}, // Would track interaction types
      },
      detection: {
        totalDetections: detectionStats.totalDetections,
        detectionRate:
          this.totalRequests > 0
            ? detectionStats.totalDetections / this.totalRequests
            : 0,
        topPatterns: Object.entries(detectionStats.detectionsByPattern)
          .map(([pattern, count]) => ({ pattern, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5),
      },
      proxy: {
        groupDistribution: proxyStats.groups.reduce(
          (acc, group) => {
            acc[group.name] = group.totalProxies;
            return acc;
          },
          {} as Record<string, number>
        ),
        avgResponseTime: proxyStats.performance.avgResponseTime,
        escalationRate: 0, // Would be tracked from escalation events
      },
    };
  }

  /**
   * Update system configuration
   */
  public updateConfiguration(newConfig: Partial<AntiDetectionConfig>): void {
    this.config = { ...this.config, ...newConfig };

    log.info('AdvancedAntiDetectionSystem: Configuration updated', {
      updatedFields: Object.keys(newConfig),
    });
  }

  /**
   * Get session details
   */
  public getSessionDetails(
    sessionId: string
  ): AntiDetectionSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * End specific session
   */
  public endSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.behavioralSimulator.endSession(session.behaviorSession.id);
      this.sessions.delete(sessionId);
      return true;
    }
    return false;
  }

  /**
   * Add custom detection pattern
   */
  public addDetectionPattern(pattern: Omit<DetectionPattern, 'id'>): void {
    this.detectionPatterns.addCustomPattern(pattern);
  }

  /**
   * Get detection recommendations for URL
   */
  public getDetectionRecommendations(url: string): string[] {
    return this.detectionPatterns.getRecommendations(url);
  }

  /**
   * Export system configuration and patterns
   */
  public exportConfiguration(): {
    config: AntiDetectionConfig;
    patterns: DetectionPattern[];
    stats: AntiDetectionStats;
  } {
    return {
      config: this.config,
      patterns: this.detectionPatterns.exportPatterns(),
      stats: this.getSystemStats(),
    };
  }

  /**
   * Destroy system and cleanup all resources
   */
  public destroy(): void {
    // Clean up intervals
    if (this.sessionCleanupInterval) {
      clearInterval(this.sessionCleanupInterval);
    }
    if (this.fingerprintRotationInterval) {
      clearInterval(this.fingerprintRotationInterval);
    }

    // End all sessions
    for (const session of this.sessions.values()) {
      this.behavioralSimulator.endSession(session.behaviorSession.id);
    }
    this.sessions.clear();

    // Destroy components
    this.fingerprintRandomizer.destroy();
    this.behavioralSimulator.destroy();
    this.proxyOptimizer.destroy();
    this.detectionPatterns.destroy();

    log.info(
      'AdvancedAntiDetectionSystem: Destroyed and cleaned up all resources'
    );
  }
}

// Export all types and classes
export {
  FingerprintRandomizer,
  BehavioralSimulator,
  ProxyOptimizer,
  AdvancedDetectionPatterns,
};

export type {
  BrowserFingerprint,
  FingerprintSession,
} from './fingerprint-randomizer';

export type {
  BehaviorSession,
  MouseMovement,
  TypingPattern,
  ScrollBehavior,
} from './behavioral-simulator';

export type {
  ProxyOptimizationResult,
} from './proxy-optimizer';

export type {
  DetectionResult,
  DetectionPattern,
} from './advanced-detection-patterns';

// Export default factory function
export function createAntiDetectionSystem(
  config: AntiDetectionConfig
): AdvancedAntiDetectionSystem {
  return new AdvancedAntiDetectionSystem(config);
}
