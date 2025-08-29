/**
 * Session Manager for Proxy and Cookie Persistence
 * Manages scraping sessions with intelligent rotation and cookie persistence
 */

import { Log } from '@apify/log';

const log = new Log();
import { ScrapingSession } from '../types/actor.types';
import * as crypto from 'crypto';

export interface SessionConfig {
  maxSessions: number;
  sessionDuration: number; // milliseconds
  enableCookiePersistence: boolean;
  cookieExpiryTime?: number; // milliseconds
  rotationStrategy?: 'time' | 'usage' | 'hybrid';
  maxRequestsPerSession?: number;
}

export interface CookieData {
  name: string;
  value: string;
  domain: string;
  path?: string;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
}

export interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  expiredSessions: number;
  blockedSessions: number;
  avgRequestsPerSession: number;
  avgSessionDuration: number;
  cookiesPersisted: number;
  sessionRotations: number;
  currentSessionInfo: {
    sessionId: string;
    platform: string;
    status: string;
    requestCount: number;
    successRate: number;
    userAgent: string;
    createdAt: string;
    lastActivity: string;
  } | null;
}

export class SessionManager {
  private config: SessionConfig;
  private sessions: Map<string, ScrapingSession> = new Map();
  private platformSessions: Map<string, string> = new Map(); // platform -> sessionId
  private cookieStore: Map<string, CookieData[]> = new Map(); // sessionId -> cookies
  private userAgents: string[] = [];
  private sessionRotationCount = 0;
  private cleanupInterval?: NodeJS.Timeout;

  constructor(config: SessionConfig) {
    this.config = {
      cookieExpiryTime: 24 * 60 * 60 * 1000, // 24 hours default
      rotationStrategy: 'hybrid',
      maxRequestsPerSession: 100,
      ...config,
    };

    this.initializeUserAgents();
    this.startCleanupScheduler();

    log.info('SessionManager: Initialized', {
      maxSessions: this.config.maxSessions,
      sessionDuration: this.config.sessionDuration / 1000 / 60, // minutes
      cookiePersistence: this.config.enableCookiePersistence,
      rotationStrategy: this.config.rotationStrategy,
    });
  }

  /**
   * Initialize realistic user agents for sessions
   */
  private initializeUserAgents(): void {
    this.userAgents = [
      // Chrome on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',

      // Firefox on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:119.0) Gecko/20100101 Firefox/119.0',

      // Chrome on macOS
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',

      // Safari on macOS
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',

      // Edge on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    ];
  }

  /**
   * Get or create session for platform
   */
  public async getSession(
    platform: 'google' | 'yelp',
    forceNew = false
  ): Promise<ScrapingSession> {
    const existingSessionId = this.platformSessions.get(platform);

    if (!forceNew && existingSessionId) {
      const existingSession = this.sessions.get(existingSessionId);
      if (existingSession && this.isSessionValid(existingSession)) {
        // Update last activity
        existingSession.lastActivity = new Date().toISOString();
        return existingSession;
      } else {
        // Clean up invalid session
        if (existingSession) {
          this.invalidateSession(existingSession.id);
        }
        this.platformSessions.delete(platform);
      }
    }

    // Create new session
    return await this.createSession(platform);
  }

  /**
   * Create a new scraping session
   */
  private async createSession(
    platform: 'google' | 'yelp'
  ): Promise<ScrapingSession> {
    // Clean up old sessions if we've reached the limit
    await this.cleanupExpiredSessions();

    if (this.sessions.size >= this.config.maxSessions) {
      await this.rotateOldestSession();
    }

    const sessionId = this.generateSessionId();
    const userAgent = this.getRandomUserAgent();
    const proxyUrl = await this.generateProxyUrl(sessionId);

    const session: ScrapingSession = {
      id: sessionId,
      platform,
      proxyUrl,
      userAgent,
      cookies: {},
      requestCount: 0,
      successRate: 1.0,
      lastActivity: new Date().toISOString(),
      status: 'active',
    };

    this.sessions.set(sessionId, session);
    this.platformSessions.set(platform, sessionId);

    // Initialize cookie storage for this session
    if (this.config.enableCookiePersistence) {
      this.cookieStore.set(sessionId, []);
    }

    log.info('SessionManager: Created new session', {
      sessionId,
      platform,
      userAgent: this.maskUserAgent(userAgent),
      proxyUrl: this.maskProxyUrl(proxyUrl),
    });

    return session;
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    return `session_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * Generate proxy URL for session
   */
  private async generateProxyUrl(sessionId: string): Promise<string> {
    // This will be set by the ProxyManager
    return `session-${sessionId}`;
  }

  /**
   * Get random user agent
   */
  private getRandomUserAgent(): string {
    return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
  }

  /**
   * Check if session is still valid
   */
  private isSessionValid(session: ScrapingSession): boolean {
    const now = Date.now();
    const sessionAge = now - new Date(session.lastActivity).getTime();

    // Check expiration
    if (sessionAge > this.config.sessionDuration) {
      return false;
    }

    // Check if session is blocked
    if (session.status === 'blocked' || session.status === 'expired') {
      return false;
    }

    // Check request count limits
    if (
      this.config.maxRequestsPerSession &&
      session.requestCount >= this.config.maxRequestsPerSession
    ) {
      return false;
    }

    // Check success rate
    if (session.requestCount > 5 && session.successRate < 0.3) {
      return false;
    }

    return true;
  }

  /**
   * Update session after request
   */
  public updateSession(
    sessionId: string,
    success: boolean,
    responseTime?: number
  ): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      log.warning('SessionManager: Attempted to update non-existent session', {
        sessionId,
      });
      return;
    }

    session.requestCount++;
    session.lastActivity = new Date().toISOString();

    // Update success rate using exponential moving average
    const alpha = 0.1; // Smoothing factor
    session.successRate =
      alpha * (success ? 1 : 0) + (1 - alpha) * session.successRate;

    // Mark session as cooling down if success rate is too low
    if (session.successRate < 0.3 && session.requestCount > 10) {
      session.status = 'cooling_down';

      log.warning('SessionManager: Session marked for cooling down', {
        sessionId,
        successRate: session.successRate,
        requestCount: session.requestCount,
      });

      // Schedule session rotation
      setTimeout(() => this.invalidateSession(sessionId), 60000); // 1 minute cooldown
    }

    log.debug('SessionManager: Session updated', {
      sessionId,
      requestCount: session.requestCount,
      successRate: session.successRate.toFixed(2),
      status: session.status,
    });
  }

  /**
   * Add cookies to session
   */
  public async addCookies(
    sessionId: string,
    cookies: CookieData[],
    domain?: string
  ): Promise<void> {
    if (!this.config.enableCookiePersistence) {
      return;
    }

    const existingCookies = this.cookieStore.get(sessionId) || [];
    const updatedCookies: CookieData[] = [...existingCookies];

    for (const cookie of cookies) {
      // Set domain if not provided
      if (domain && !cookie.domain) {
        cookie.domain = domain;
      }

      // Remove existing cookie with same name and domain
      const existingIndex = updatedCookies.findIndex(
        c => c.name === cookie.name && c.domain === cookie.domain
      );

      if (existingIndex >= 0) {
        updatedCookies[existingIndex] = cookie;
      } else {
        updatedCookies.push(cookie);
      }
    }

    this.cookieStore.set(sessionId, updatedCookies);

    log.debug('SessionManager: Cookies added to session', {
      sessionId,
      cookieCount: cookies.length,
      totalCookies: updatedCookies.length,
      domain,
    });
  }

  /**
   * Get cookies for session and domain
   */
  public getCookies(sessionId: string, domain?: string): CookieData[] {
    if (!this.config.enableCookiePersistence) {
      return [];
    }

    const cookies = this.cookieStore.get(sessionId) || [];

    if (!domain) {
      return cookies.filter(cookie => !this.isCookieExpired(cookie));
    }

    return cookies.filter(
      cookie =>
        this.isDomainMatch(cookie.domain, domain) &&
        !this.isCookieExpired(cookie)
    );
  }

  /**
   * Check if cookie is expired
   */
  private isCookieExpired(cookie: CookieData): boolean {
    if (cookie.expires && cookie.expires < new Date()) {
      return true;
    }

    // Use default expiry if not set
    if (!cookie.expires && this.config.cookieExpiryTime) {
      const maxAge = this.config.cookieExpiryTime;
      const cookieAge = Date.now() - new Date().getTime(); // This would need creation time tracking
      return cookieAge > maxAge;
    }

    return false;
  }

  /**
   * Check if domain matches cookie domain
   */
  private isDomainMatch(cookieDomain: string, requestDomain: string): boolean {
    if (cookieDomain === requestDomain) {
      return true;
    }

    // Handle subdomain matching
    if (cookieDomain.startsWith('.')) {
      return requestDomain.endsWith(cookieDomain);
    }

    return false;
  }

  /**
   * Invalidate session
   */
  public invalidateSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.status = 'expired';

      // Remove from platform mapping
      for (const [platform, sId] of this.platformSessions.entries()) {
        if (sId === sessionId) {
          this.platformSessions.delete(platform);
          break;
        }
      }

      // Clean up session data
      this.sessions.delete(sessionId);
      this.cookieStore.delete(sessionId);

      log.info('SessionManager: Session invalidated', {
        sessionId,
        platform: session.platform,
        finalRequestCount: session.requestCount,
        finalSuccessRate: session.successRate.toFixed(2),
      });
    }
  }

  /**
   * Rotate all sessions
   */
  public async rotateAllSessions(): Promise<void> {
    const sessionIds = Array.from(this.sessions.keys());

    for (const sessionId of sessionIds) {
      this.invalidateSession(sessionId);
    }

    this.platformSessions.clear();
    this.sessionRotationCount++;

    log.info('SessionManager: All sessions rotated', {
      rotatedCount: sessionIds.length,
      totalRotations: this.sessionRotationCount,
    });
  }

  /**
   * Rotate oldest session
   */
  private async rotateOldestSession(): Promise<void> {
    let oldestSession: ScrapingSession | null = null;
    let oldestTime = Date.now();

    for (const session of this.sessions.values()) {
      const sessionTime = new Date(session.lastActivity).getTime();
      if (sessionTime < oldestTime) {
        oldestTime = sessionTime;
        oldestSession = session;
      }
    }

    if (oldestSession) {
      this.invalidateSession(oldestSession.id);
    }
  }

  /**
   * Clean up expired sessions
   */
  private async cleanupExpiredSessions(): Promise<void> {
    const expiredSessions: string[] = [];

    for (const [sessionId, session] of this.sessions.entries()) {
      if (!this.isSessionValid(session)) {
        expiredSessions.push(sessionId);
      }
    }

    for (const sessionId of expiredSessions) {
      this.invalidateSession(sessionId);
    }

    if (expiredSessions.length > 0) {
      log.debug('SessionManager: Cleaned up expired sessions', {
        cleanedCount: expiredSessions.length,
      });
    }
  }

  /**
   * Start cleanup scheduler
   */
  private startCleanupScheduler(): void {
    const cleanupInterval = Math.min(this.config.sessionDuration / 4, 300000); // Max 5 minutes

    this.cleanupInterval = setInterval(async () => {
      await this.cleanupExpiredSessions();
      this.cleanupExpiredCookies();
    }, cleanupInterval);
  }

  /**
   * Clean up expired cookies
   */
  private cleanupExpiredCookies(): void {
    if (!this.config.enableCookiePersistence) {
      return;
    }

    let totalRemoved = 0;

    for (const [sessionId, cookies] of this.cookieStore.entries()) {
      const validCookies = cookies.filter(
        cookie => !this.isCookieExpired(cookie)
      );
      const removedCount = cookies.length - validCookies.length;

      if (removedCount > 0) {
        this.cookieStore.set(sessionId, validCookies);
        totalRemoved += removedCount;
      }
    }

    if (totalRemoved > 0) {
      log.debug('SessionManager: Cleaned up expired cookies', {
        removedCount: totalRemoved,
      });
    }
  }

  /**
   * Get session statistics
   */
  public getStats(): SessionStats {
    const sessions = Array.from(this.sessions.values());
    const activeSessions = sessions.filter(s => s.status === 'active');
    const blockedSessions = sessions.filter(s => s.status === 'blocked');
    const expiredSessions = sessions.filter(s => s.status === 'expired');

    const totalRequests = sessions.reduce((sum, s) => sum + s.requestCount, 0);
    const avgRequestsPerSession =
      sessions.length > 0 ? totalRequests / sessions.length : 0;

    const totalDuration = sessions.reduce((sum, s) => {
      const duration = Date.now() - new Date(s.lastActivity).getTime();
      return sum + duration;
    }, 0);
    const avgSessionDuration =
      sessions.length > 0 ? totalDuration / sessions.length : 0;

    const totalCookies = Array.from(this.cookieStore.values()).reduce(
      (sum, cookies) => sum + cookies.length,
      0
    );

    // Get current session info
    let currentSessionInfo = null;
    if (sessions.length > 0) {
      const currentSession = sessions[0]; // Most recent
      currentSessionInfo = {
        sessionId: currentSession.id,
        platform: currentSession.platform,
        status: currentSession.status,
        requestCount: currentSession.requestCount,
        successRate: currentSession.successRate,
        userAgent: this.maskUserAgent(currentSession.userAgent),
        createdAt: currentSession.lastActivity, // Using lastActivity as creation time
        lastActivity: currentSession.lastActivity,
      };
    }

    return {
      totalSessions: sessions.length,
      activeSessions: activeSessions.length,
      expiredSessions: expiredSessions.length,
      blockedSessions: blockedSessions.length,
      avgRequestsPerSession,
      avgSessionDuration: avgSessionDuration / 1000, // Convert to seconds
      cookiesPersisted: totalCookies,
      sessionRotations: this.sessionRotationCount,
      currentSessionInfo,
    };
  }

  /**
   * Mask user agent for logging
   */
  private maskUserAgent(userAgent: string): string {
    return userAgent.substring(0, 50) + '...';
  }

  /**
   * Mask proxy URL for logging
   */
  private maskProxyUrl(proxyUrl: string): string {
    return proxyUrl.includes('://') ? 'proxy://**masked**' : proxyUrl;
  }

  /**
   * Get session by ID
   */
  public getSessionById(sessionId: string): ScrapingSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Get all active sessions
   */
  public getActiveSessions(): ScrapingSession[] {
    return Array.from(this.sessions.values()).filter(
      s => s.status === 'active'
    );
  }

  /**
   * Export session data for persistence
   */
  public exportSessionData(): {
    sessions: ScrapingSession[];
    cookies: Record<string, CookieData[]>;
    platformMappings: Record<string, string>;
  } {
    return {
      sessions: Array.from(this.sessions.values()),
      cookies: Object.fromEntries(this.cookieStore.entries()),
      platformMappings: Object.fromEntries(this.platformSessions.entries()),
    };
  }

  /**
   * Import session data from persistence
   */
  public importSessionData(data: {
    sessions: ScrapingSession[];
    cookies: Record<string, CookieData[]>;
    platformMappings: Record<string, string>;
  }): void {
    // Clear existing data
    this.sessions.clear();
    this.cookieStore.clear();
    this.platformSessions.clear();

    // Import sessions
    for (const session of data.sessions) {
      if (this.isSessionValid(session)) {
        this.sessions.set(session.id, session);
      }
    }

    // Import cookies
    for (const [sessionId, cookies] of Object.entries(data.cookies)) {
      if (this.sessions.has(sessionId)) {
        this.cookieStore.set(sessionId, cookies);
      }
    }

    // Import platform mappings
    for (const [platform, sessionId] of Object.entries(data.platformMappings)) {
      if (this.sessions.has(sessionId)) {
        this.platformSessions.set(platform, sessionId);
      }
    }

    log.info('SessionManager: Session data imported', {
      importedSessions: this.sessions.size,
      importedCookies: this.cookieStore.size,
      importedMappings: this.platformSessions.size,
    });
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    this.sessions.clear();
    this.cookieStore.clear();
    this.platformSessions.clear();

    log.info('SessionManager: Destroyed and cleaned up resources');
  }
}
