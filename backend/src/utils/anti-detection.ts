/**
 * Anti-Detection Utilities
 * Implements user agent rotation, session management, and request randomization
 */

import { logger } from './logger';
import { 
  AntiDetectionConfig, 
  UserAgentPool, 
  DelayConfig,
  SessionConfig 
} from '../types/scraping.types';

export class AntiDetectionManager {
  private config: AntiDetectionConfig;
  private userAgentIndex = 0;
  private sessionRequests = 0;
  private sessionStartTime = Date.now();
  private cookies: Map<string, string[]> = new Map();

  constructor(config: AntiDetectionConfig) {
    this.config = config;
    this.initializeUserAgents();
  }

  private initializeUserAgents(): void {
    // Real browser user agents updated for 2024
    const defaultUserAgents = [
      // Chrome on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
      
      // Chrome on macOS
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      
      // Firefox on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:119.0) Gecko/20100101 Firefox/119.0',
      
      // Firefox on macOS
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:120.0) Gecko/20100101 Firefox/120.0',
      
      // Safari on macOS
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      
      // Edge on Windows
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0'
    ];

    if (!this.config.userAgents.agents.length) {
      this.config.userAgents.agents = defaultUserAgents;
    }

    logger.info('AntiDetection: Initialized with user agents', {
      count: this.config.userAgents.agents.length,
      rotationStrategy: this.config.userAgents.rotationStrategy
    });
  }

  /**
   * Get next user agent based on rotation strategy
   */
  public getUserAgent(): string {
    const agents = this.config.userAgents.agents;
    let userAgent: string;

    switch (this.config.userAgents.rotationStrategy) {
      case 'sequential':
        userAgent = agents[this.userAgentIndex % agents.length];
        this.userAgentIndex++;
        break;
      
      case 'random':
        userAgent = agents[Math.floor(Math.random() * agents.length)];
        break;
      
      case 'weighted':
        // Favor Chrome agents (more common)
        const weights = agents.map(agent => 
          agent.includes('Chrome') && !agent.includes('Edg') ? 3 :
          agent.includes('Firefox') ? 2 : 1
        );
        userAgent = this.weightedRandomSelect(agents, weights);
        break;
      
      default:
        userAgent = agents[0];
    }

    logger.debug('AntiDetection: Selected user agent', { 
      userAgent: userAgent.substring(0, 50) + '...' 
    });
    return userAgent;
  }

  /**
   * Calculate delay between requests with jitter
   */
  public async applyRequestDelay(): Promise<void> {
    const delayConfig = this.config.requestDelays;
    let delay: number;

    if (delayConfig.jitter) {
      // Add random jitter between min and max
      delay = Math.floor(
        Math.random() * (delayConfig.maxDelay - delayConfig.minDelay) + delayConfig.minDelay
      );
    } else {
      delay = delayConfig.baseDelay;
    }

    logger.debug('AntiDetection: Applying request delay', { delay });
    await this.sleep(delay);
  }

  /**
   * Calculate backoff delay for retries
   */
  public async applyBackoffDelay(retryAttempt: number): Promise<void> {
    const delayConfig = this.config.requestDelays;
    const backoffDelay = delayConfig.baseDelay * Math.pow(delayConfig.backoffMultiplier, retryAttempt);
    const maxBackoff = delayConfig.maxDelay * 2; // Cap the backoff
    const delay = Math.min(backoffDelay, maxBackoff);

    logger.info('AntiDetection: Applying backoff delay', { 
      retryAttempt, 
      delay,
      baseDelay: delayConfig.baseDelay
    });
    await this.sleep(delay);
  }

  /**
   * Get browser-like headers for requests
   */
  public getBrowserHeaders(referer?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'DNT': '1',
      'Connection': 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Cache-Control': 'max-age=0',
    };

    if (referer) {
      headers['Referer'] = referer;
      headers['Sec-Fetch-Site'] = 'same-origin';
    }

    return headers;
  }

  /**
   * Manage session cookies for persistence
   */
  public setCookies(domain: string, cookies: string[]): void {
    if (this.config.sessionManagement.cookiePersistence) {
      this.cookies.set(domain, cookies);
      logger.debug('AntiDetection: Set cookies for domain', { 
        domain, 
        cookieCount: cookies.length 
      });
    }
  }

  /**
   * Get stored cookies for domain
   */
  public getCookies(domain: string): string[] {
    return this.cookies.get(domain) || [];
  }

  /**
   * Check if session should be refreshed
   */
  public shouldRefreshSession(): boolean {
    const sessionConfig = this.config.sessionManagement;
    const sessionAge = Date.now() - this.sessionStartTime;
    const sessionTimeoutMs = sessionConfig.sessionTimeout * 60 * 1000;
    
    const shouldRefresh = 
      this.sessionRequests >= sessionConfig.maxRequestsPerSession ||
      sessionAge >= sessionTimeoutMs;

    if (shouldRefresh) {
      logger.info('AntiDetection: Session refresh required', {
        requestCount: this.sessionRequests,
        sessionAge: sessionAge / 1000,
        maxRequests: sessionConfig.maxRequestsPerSession,
        maxSessionTime: sessionConfig.sessionTimeout
      });
    }

    return shouldRefresh;
  }

  /**
   * Reset session counters and clear cookies
   */
  public refreshSession(): void {
    this.sessionRequests = 0;
    this.sessionStartTime = Date.now();
    this.cookies.clear();
    
    logger.info('AntiDetection: Session refreshed');
  }

  /**
   * Increment request counter for current session
   */
  public incrementRequestCount(): void {
    this.sessionRequests++;
  }

  /**
   * Generate realistic search behavior patterns
   */
  public generateSearchVariations(businessName: string, city: string, state: string): string[] {
    const variations = [
      `${businessName} ${city} ${state}`,
      `${businessName} ${city}`,
      `${businessName}`,
      `"${businessName}" ${city} ${state}`,
      `${businessName} near ${city} ${state}`,
      `${businessName} in ${city}`,
    ];

    // Add healthcare-specific variations
    if (businessName.includes('Dr.') || businessName.includes('Doctor')) {
      const nameWithoutTitle = businessName.replace(/Dr\.\s*|Doctor\s*/gi, '').trim();
      variations.push(
        `Dr ${nameWithoutTitle} ${city} ${state}`,
        `Doctor ${nameWithoutTitle} ${city}`,
        `${nameWithoutTitle} MD ${city}`,
        `${nameWithoutTitle} doctor ${city} ${state}`
      );
    }

    return variations;
  }

  /**
   * Sleep for specified milliseconds
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Weighted random selection from array
   */
  private weightedRandomSelect<T>(items: T[], weights: number[]): T {
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    let random = Math.random() * totalWeight;

    for (let i = 0; i < items.length; i++) {
      if (random < weights[i]) {
        return items[i];
      }
      random -= weights[i];
    }

    return items[items.length - 1];
  }

  /**
   * Get current session stats
   */
  public getSessionStats(): {
    requestCount: number;
    sessionAge: number;
    cookieCount: number;
  } {
    return {
      requestCount: this.sessionRequests,
      sessionAge: Date.now() - this.sessionStartTime,
      cookieCount: Array.from(this.cookies.values()).reduce((sum, cookies) => sum + cookies.length, 0)
    };
  }
}

/**
 * Default anti-detection configuration
 */
export const DEFAULT_ANTI_DETECTION_CONFIG: AntiDetectionConfig = {
  userAgents: {
    agents: [], // Will be populated by AntiDetectionManager
    rotationStrategy: 'random',
    refreshInterval: 30, // 30 minutes
  },
  requestDelays: {
    minDelay: 2000, // 2 seconds
    maxDelay: 8000, // 8 seconds
    baseDelay: 3000, // 3 seconds
    backoffMultiplier: 1.5,
    jitter: true,
  },
  sessionManagement: {
    cookiePersistence: true,
    sessionTimeout: 60, // 1 hour
    maxRequestsPerSession: 100,
    browserHeaders: true,
  },
};

/**
 * Utility functions for data normalization and cleaning
 */
export class DataNormalizer {
  /**
   * Normalize phone number to consistent format
   */
  public static normalizePhoneNumber(phone: string): string {
    if (!phone) return '';
    
    // Remove all non-digits
    const digits = phone.replace(/\D/g, '');
    
    // Handle US phone numbers
    if (digits.length === 10) {
      return `+1${digits}`;
    } else if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    }
    
    return phone; // Return original if not standard US format
  }

  /**
   * Normalize business name for matching
   */
  public static normalizeBusinessName(name: string): string {
    if (!name) return '';
    
    return name
      .toLowerCase()
      .replace(/\s+/g, ' ') // Multiple spaces to single
      .replace(/[.,\-_]/g, ' ') // Replace punctuation with spaces
      .replace(/\b(inc|llc|corp|corporation|company|co|ltd|limited|pllc|pc|pa|associates|assoc)\b/g, '') // Remove business suffixes
      .replace(/\b(dr|doctor|prof|professor)\b\.?/g, '') // Remove titles
      .trim();
  }

  /**
   * Extract domain from email address
   */
  public static extractDomain(email: string): string | null {
    if (!email) return null;
    
    const match = email.match(/@([^@]+)$/);
    return match ? match[1].toLowerCase() : null;
  }

  /**
   * Calculate string similarity using Jaro-Winkler algorithm
   */
  public static calculateSimilarity(str1: string, str2: string): number {
    if (!str1 || !str2) return 0;
    if (str1 === str2) return 1;

    const s1 = str1.toLowerCase();
    const s2 = str2.toLowerCase();

    // Simple Levenshtein distance approximation
    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;

    if (longer.length === 0) return 1;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  /**
   * Calculate Levenshtein distance between two strings
   */
  private static levenshteinDistance(str1: string, str2: string): number {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }
}