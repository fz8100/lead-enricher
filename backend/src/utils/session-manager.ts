/**
 * Session Management System
 * Manages cookie persistence, session rotation, and browser simulation
 */

import { CookieJar, Cookie } from 'tough-cookie';
import { logger } from './logger';
import { UserAgentInfo, UserAgentManager } from './user-agent-manager';

export interface SessionConfig {
  sessionDuration: number;      // Session duration in milliseconds
  maxRequestsPerSession: number; // Maximum requests per session
  cookieTimeout: number;        // Cookie expiration time
  rotationStrategy: 'time' | 'requests' | 'hybrid';
  sessionCooldown: number;      // Cooldown between sessions
  persistCookies: boolean;      // Whether to persist cookies
  simulateHumanBehavior: boolean; // Add realistic browsing patterns
}

export interface SessionInfo {
  id: string;
  startTime: number;
  requestCount: number;
  userAgent: UserAgentInfo;
  cookieCount: number;
  isExpired: boolean;
  lastActivity: number;
  domain: string;
}

export interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  averageSessionDuration: number;
  averageRequestsPerSession: number;
  totalCookiesSaved: number;
  sessionRotations: number;
}

export class SessionManager {
  private config: SessionConfig;
  private sessions: Map<string, SessionInfo> = new Map();
  private cookieJars: Map<string, CookieJar> = new Map();
  private currentSessionId: string | null = null;
  private userAgentManager: UserAgentManager;
  private stats: SessionStats;
  private lastRotationTime = 0;

  constructor(userAgentManager: UserAgentManager, config?: Partial<SessionConfig>) {
    this.userAgentManager = userAgentManager;
    this.config = {
      sessionDuration: 15 * 60 * 1000,    // 15 minutes
      maxRequestsPerSession: 50,           // 50 requests per session
      cookieTimeout: 24 * 60 * 60 * 1000, // 24 hours
      rotationStrategy: 'hybrid',          // Use both time and request limits
      sessionCooldown: 30 * 1000,         // 30 seconds cooldown
      persistCookies: true,
      simulateHumanBehavior: true,
      ...config
    };

    this.stats = {
      totalSessions: 0,
      activeSessions: 0,
      averageSessionDuration: 0,
      averageRequestsPerSession: 0,
      totalCookiesSaved: 0,
      sessionRotations: 0
    };

    logger.info('SessionManager: Initialized', {
      config: this.config
    });
  }

  /**
   * Get current session, creating one if needed
   */
  public async getCurrentSession(domain = 'default'): Promise<{
    sessionInfo: SessionInfo;
    cookieJar: CookieJar;
    userAgent: UserAgentInfo;
  }> {
    // Check if current session needs rotation
    if (this.shouldRotateSession()) {
      await this.rotateSession(domain);
    }

    // Create session if none exists
    if (!this.currentSessionId) {
      await this.createNewSession(domain);
    }

    const sessionInfo = this.sessions.get(this.currentSessionId!);
    const cookieJar = this.cookieJars.get(this.currentSessionId!);

    if (!sessionInfo || !cookieJar) {
      throw new Error('Session state inconsistent');
    }

    // Update last activity
    sessionInfo.lastActivity = Date.now();
    
    return {
      sessionInfo,
      cookieJar,
      userAgent: sessionInfo.userAgent
    };
  }

  /**
   * Create a new session
   */
  private async createNewSession(domain: string): Promise<string> {
    const sessionId = this.generateSessionId();
    const userAgent = this.userAgentManager.getUserAgent('session');
    const cookieJar = new CookieJar();

    const sessionInfo: SessionInfo = {
      id: sessionId,
      startTime: Date.now(),
      requestCount: 0,
      userAgent,
      cookieCount: 0,
      isExpired: false,
      lastActivity: Date.now(),
      domain
    };

    this.sessions.set(sessionId, sessionInfo);
    this.cookieJars.set(sessionId, cookieJar);
    this.currentSessionId = sessionId;

    // Apply session cooldown from previous session
    if (this.config.sessionCooldown > 0 && this.lastRotationTime > 0) {
      const timeSinceLastRotation = Date.now() - this.lastRotationTime;
      if (timeSinceLastRotation < this.config.sessionCooldown) {
        const remainingCooldown = this.config.sessionCooldown - timeSinceLastRotation;
        logger.info('SessionManager: Applying session cooldown', {
          remainingCooldown
        });
        await this.sleep(remainingCooldown);
      }
    }

    this.stats.totalSessions++;
    this.stats.activeSessions++;

    logger.info('SessionManager: Created new session', {
      sessionId,
      domain,
      browser: userAgent.browser,
      platform: userAgent.platform,
      totalSessions: this.stats.totalSessions
    });

    return sessionId;
  }

  /**
   * Rotate to a new session
   */
  public async rotateSession(domain = 'default'): Promise<void> {
    if (this.currentSessionId) {
      await this.endSession(this.currentSessionId);
    }

    // Force new user agent for the new session
    this.userAgentManager.forceNewSession();
    
    await this.createNewSession(domain);
    this.stats.sessionRotations++;
    this.lastRotationTime = Date.now();

    logger.info('SessionManager: Rotated session', {
      newSessionId: this.currentSessionId,
      totalRotations: this.stats.sessionRotations
    });
  }

  /**
   * End a session
   */
  private async endSession(sessionId: string): Promise<void> {
    const sessionInfo = this.sessions.get(sessionId);
    if (!sessionInfo) return;

    const sessionDuration = Date.now() - sessionInfo.startTime;
    
    // Update statistics
    this.updateSessionStats(sessionInfo, sessionDuration);

    // Mark session as expired
    sessionInfo.isExpired = true;
    
    // Optionally persist cookies for future use
    if (this.config.persistCookies) {
      await this.persistSessionCookies(sessionId);
    }

    this.stats.activeSessions--;

    logger.info('SessionManager: Ended session', {
      sessionId,
      duration: sessionDuration,
      requestCount: sessionInfo.requestCount,
      cookieCount: sessionInfo.cookieCount
    });
  }

  /**
   * Increment request count for current session
   */
  public incrementRequestCount(): void {
    if (!this.currentSessionId) return;

    const sessionInfo = this.sessions.get(this.currentSessionId);
    if (sessionInfo) {
      sessionInfo.requestCount++;
      sessionInfo.lastActivity = Date.now();
    }
  }

  /**
   * Add cookies to current session
   */
  public async addCookies(cookies: string[], domain = 'google.com'): Promise<void> {
    if (!this.currentSessionId) return;

    const cookieJar = this.cookieJars.get(this.currentSessionId);
    const sessionInfo = this.sessions.get(this.currentSessionId);
    
    if (!cookieJar || !sessionInfo) return;

    try {
      for (const cookieString of cookies) {
        const cookie = Cookie.parse(cookieString);
        if (cookie) {
          await cookieJar.setCookie(cookie, `https://${domain}`);
          sessionInfo.cookieCount++;
          this.stats.totalCookiesSaved++;
        }
      }

      logger.debug('SessionManager: Added cookies to session', {
        sessionId: this.currentSessionId,
        cookieCount: cookies.length,
        totalCookies: sessionInfo.cookieCount
      });
    } catch (error) {
      logger.error('SessionManager: Failed to add cookies', {
        error: error instanceof Error ? error.message : String(error),
        sessionId: this.currentSessionId
      });
    }
  }

  /**
   * Get cookies for current session
   */
  public async getCookies(domain = 'google.com'): Promise<string[]> {
    if (!this.currentSessionId) return [];

    const cookieJar = this.cookieJars.get(this.currentSessionId);
    if (!cookieJar) return [];

    try {
      const cookieString = await cookieJar.getCookieString(`https://${domain}`);
      return cookieString ? [cookieString] : [];
    } catch (error) {
      logger.error('SessionManager: Failed to get cookies', {
        error: error instanceof Error ? error.message : String(error),
        sessionId: this.currentSessionId
      });
      return [];
    }
  }

  /**
   * Check if session should be rotated
   */
  public shouldRotateSession(): boolean {
    if (!this.currentSessionId) return true;

    const sessionInfo = this.sessions.get(this.currentSessionId);
    if (!sessionInfo) return true;

    const now = Date.now();
    const sessionAge = now - sessionInfo.startTime;
    const inactiveTime = now - sessionInfo.lastActivity;

    let shouldRotate = false;

    switch (this.config.rotationStrategy) {
      case 'time':
        shouldRotate = sessionAge >= this.config.sessionDuration;
        break;
      
      case 'requests':
        shouldRotate = sessionInfo.requestCount >= this.config.maxRequestsPerSession;
        break;
      
      case 'hybrid':
        shouldRotate = sessionAge >= this.config.sessionDuration || 
                     sessionInfo.requestCount >= this.config.maxRequestsPerSession;
        break;
    }

    // Also rotate if session has been inactive too long
    const maxInactiveTime = 5 * 60 * 1000; // 5 minutes
    if (inactiveTime > maxInactiveTime) {
      shouldRotate = true;
    }

    if (shouldRotate) {
      logger.debug('SessionManager: Session rotation needed', {
        sessionId: this.currentSessionId,
        sessionAge,
        requestCount: sessionInfo.requestCount,
        inactiveTime,
        rotationStrategy: this.config.rotationStrategy
      });
    }

    return shouldRotate;
  }

  /**
   * Force session rotation
   */
  public async forceRotateSession(domain = 'default'): Promise<void> {
    await this.rotateSession(domain);
  }

  /**
   * Simulate human browsing behavior
   */
  public async simulateHumanBehavior(): Promise<void> {
    if (!this.config.simulateHumanBehavior) return;

    // Random micro-delays to simulate human reading time
    const readingDelay = Math.random() * 2000 + 500; // 0.5-2.5 seconds
    await this.sleep(readingDelay);

    // Occasionally simulate longer pauses (thinking time)
    if (Math.random() < 0.1) { // 10% chance
      const thinkingDelay = Math.random() * 5000 + 2000; // 2-7 seconds
      logger.debug('SessionManager: Simulating thinking pause', {
        delay: thinkingDelay
      });
      await this.sleep(thinkingDelay);
    }
  }

  /**
   * Clean up expired sessions
   */
  public async cleanupExpiredSessions(): Promise<void> {
    const now = Date.now();
    const expiredSessionIds: string[] = [];

    for (const [sessionId, sessionInfo] of this.sessions) {
      const sessionAge = now - sessionInfo.startTime;
      const inactiveTime = now - sessionInfo.lastActivity;
      
      // Mark as expired if old or inactive
      if (sessionAge > this.config.cookieTimeout || inactiveTime > 30 * 60 * 1000) { // 30 minutes inactive
        expiredSessionIds.push(sessionId);
      }
    }

    for (const sessionId of expiredSessionIds) {
      await this.endSession(sessionId);
      this.sessions.delete(sessionId);
      this.cookieJars.delete(sessionId);
    }

    if (expiredSessionIds.length > 0) {
      logger.info('SessionManager: Cleaned up expired sessions', {
        expiredCount: expiredSessionIds.length,
        remainingCount: this.sessions.size
      });
    }
  }

  /**
   * Get session statistics
   */
  public getStats(): SessionStats & {
    currentSessionInfo: SessionInfo | null;
    sessionCount: number;
  } {
    const currentSessionInfo = this.currentSessionId ? 
      this.sessions.get(this.currentSessionId) || null : null;

    return {
      ...this.stats,
      currentSessionInfo,
      sessionCount: this.sessions.size
    };
  }

  /**
   * Get all session information
   */
  public getAllSessions(): SessionInfo[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<SessionConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    logger.info('SessionManager: Configuration updated', {
      oldConfig,
      newConfig: this.config
    });
  }

  /**
   * Reset statistics
   */
  public resetStats(): void {
    this.stats = {
      totalSessions: 0,
      activeSessions: this.sessions.size,
      averageSessionDuration: 0,
      averageRequestsPerSession: 0,
      totalCookiesSaved: 0,
      sessionRotations: 0
    };

    logger.info('SessionManager: Statistics reset');
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substr(2, 9);
    return `session_${timestamp}_${random}`;
  }

  /**
   * Persist session cookies for future use
   */
  private async persistSessionCookies(sessionId: string): Promise<void> {
    const cookieJar = this.cookieJars.get(sessionId);
    if (!cookieJar) return;

    // In a production environment, you might want to save to database or file
    // For now, we'll just log the cookies
    try {
      const store = cookieJar.store as { getAllCookies?: () => Promise<unknown[]> };
      if (store && store.getAllCookies) {
        const cookies = await store.getAllCookies();
        logger.debug('SessionManager: Persisted session cookies', {
          sessionId,
          cookieCount: cookies.length
        });
      }
    } catch (error) {
      logger.error('SessionManager: Failed to persist cookies', {
        error: error instanceof Error ? error.message : String(error),
        sessionId
      });
    }
  }

  /**
   * Update session statistics
   */
  private updateSessionStats(sessionInfo: SessionInfo, sessionDuration: number): void {
    // Update average session duration
    const totalDuration = this.stats.averageSessionDuration * (this.stats.totalSessions - 1) + sessionDuration;
    this.stats.averageSessionDuration = totalDuration / this.stats.totalSessions;

    // Update average requests per session
    const totalRequests = this.stats.averageRequestsPerSession * (this.stats.totalSessions - 1) + sessionInfo.requestCount;
    this.stats.averageRequestsPerSession = totalRequests / this.stats.totalSessions;
  }

  /**
   * Sleep utility
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get current session ID
   */
  public getCurrentSessionId(): string | null {
    return this.currentSessionId;
  }

  /**
   * Check if session manager is ready
   */
  public isReady(): boolean {
    return this.currentSessionId !== null && this.sessions.has(this.currentSessionId);
  }
}