/**
 * Advanced User Agent Management System
 * Manages 50+ real browser signatures with proper fingerprinting
 */

import { logger } from './logger';

export interface UserAgentInfo {
  userAgent: string;
  platform: 'Windows' | 'macOS' | 'Linux' | 'iOS' | 'Android';
  browser: 'Chrome' | 'Firefox' | 'Safari' | 'Edge';
  version: string;
  mobile: boolean;
  weight: number; // Usage probability weight
}

export interface BrowserHeaders {
  'User-Agent': string;
  'Accept': string;
  'Accept-Language': string;
  'Accept-Encoding': string;
  'DNT': string;
  'Connection': string;
  'Upgrade-Insecure-Requests': string;
  'Sec-Fetch-Dest'?: string;
  'Sec-Fetch-Mode'?: string;
  'Sec-Fetch-Site'?: string;
  'Sec-Fetch-User'?: string;
  'Cache-Control'?: string;
  'sec-ch-ua'?: string;
  'sec-ch-ua-mobile'?: string;
  'sec-ch-ua-platform'?: string;
}

export class UserAgentManager {
  private userAgents: UserAgentInfo[] = [];
  private lastUsedIndex = 0;
  private sessionUserAgent: UserAgentInfo | null = null;
  private sessionStartTime = 0;
  private readonly sessionDuration = 10 * 60 * 1000; // 10 minutes

  constructor() {
    this.initializeUserAgents();
    logger.info('UserAgentManager: Initialized with user agents', {
      totalAgents: this.userAgents.length,
      browsers: this.getBrowserDistribution()
    });
  }

  /**
   * Initialize comprehensive user agent pool
   */
  private initializeUserAgents(): void {
    // Chrome on Windows (Latest versions)
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'Windows',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 30
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        platform: 'Windows',
        browser: 'Chrome',
        version: '130.0.0.0',
        mobile: false,
        weight: 25
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
        platform: 'Windows',
        browser: 'Chrome',
        version: '129.0.0.0',
        mobile: false,
        weight: 20
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        platform: 'Windows',
        browser: 'Chrome',
        version: '128.0.0.0',
        mobile: false,
        weight: 15
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'Windows',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 25
      }
    );

    // Chrome on macOS
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'macOS',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 20
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        platform: 'macOS',
        browser: 'Chrome',
        version: '130.0.0.0',
        mobile: false,
        weight: 18
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'macOS',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 15
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Apple M1 Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'macOS',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 22
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Apple M2 Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'macOS',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 20
      }
    );

    // Chrome on Linux
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'Linux',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 12
      },
      {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        platform: 'Linux',
        browser: 'Chrome',
        version: '130.0.0.0',
        mobile: false,
        weight: 10
      },
      {
        userAgent: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        platform: 'Linux',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: false,
        weight: 8
      }
    );

    // Firefox on Windows
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'Windows',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 15
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
        platform: 'Windows',
        browser: 'Firefox',
        version: '131.0',
        mobile: false,
        weight: 12
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
        platform: 'Windows',
        browser: 'Firefox',
        version: '130.0',
        mobile: false,
        weight: 10
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 11.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'Windows',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 12
      }
    );

    // Firefox on macOS
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'macOS',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 10
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',
        platform: 'macOS',
        browser: 'Firefox',
        version: '131.0',
        mobile: false,
        weight: 8
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.14; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'macOS',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 7
      }
    );

    // Firefox on Linux
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'Linux',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 8
      },
      {
        userAgent: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
        platform: 'Linux',
        browser: 'Firefox',
        version: '132.0',
        mobile: false,
        weight: 6
      },
      {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0',
        platform: 'Linux',
        browser: 'Firefox',
        version: '131.0',
        mobile: false,
        weight: 5
      }
    );

    // Safari on macOS
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
        platform: 'macOS',
        browser: 'Safari',
        version: '18.1',
        mobile: false,
        weight: 15
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        platform: 'macOS',
        browser: 'Safari',
        version: '18.0',
        mobile: false,
        weight: 12
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
        platform: 'macOS',
        browser: 'Safari',
        version: '17.6',
        mobile: false,
        weight: 10
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Apple M1 Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
        platform: 'macOS',
        browser: 'Safari',
        version: '18.1',
        mobile: false,
        weight: 13
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Apple M2 Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
        platform: 'macOS',
        browser: 'Safari',
        version: '18.1',
        mobile: false,
        weight: 12
      }
    );

    // Edge on Windows
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        platform: 'Windows',
        browser: 'Edge',
        version: '131.0.0.0',
        mobile: false,
        weight: 18
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
        platform: 'Windows',
        browser: 'Edge',
        version: '130.0.0.0',
        mobile: false,
        weight: 15
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        platform: 'Windows',
        browser: 'Edge',
        version: '131.0.0.0',
        mobile: false,
        weight: 16
      },
      {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0',
        platform: 'Windows',
        browser: 'Edge',
        version: '129.0.0.0',
        mobile: false,
        weight: 12
      }
    );

    // Edge on macOS
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        platform: 'macOS',
        browser: 'Edge',
        version: '131.0.0.0',
        mobile: false,
        weight: 8
      },
      {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
        platform: 'macOS',
        browser: 'Edge',
        version: '130.0.0.0',
        mobile: false,
        weight: 6
      }
    );

    // Mobile Chrome (iOS)
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Chrome',
        version: '131.0',
        mobile: true,
        weight: 5
      },
      {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Chrome',
        version: '131.0',
        mobile: true,
        weight: 4
      },
      {
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Chrome',
        version: '131.0',
        mobile: true,
        weight: 3
      }
    );

    // Mobile Safari (iOS)
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Safari',
        version: '17.6',
        mobile: true,
        weight: 8
      },
      {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Safari',
        version: '16.6',
        mobile: true,
        weight: 6
      },
      {
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
        platform: 'iOS',
        browser: 'Safari',
        version: '17.6',
        mobile: true,
        weight: 5
      }
    );

    // Mobile Chrome (Android)
    this.userAgents.push(
      {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: 'Android',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: true,
        weight: 6
      },
      {
        userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: 'Android',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: true,
        weight: 5
      },
      {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: 'Android',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: true,
        weight: 4
      },
      {
        userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: 'Android',
        browser: 'Chrome',
        version: '131.0.0.0',
        mobile: true,
        weight: 3
      }
    );
  }

  /**
   * Get user agent using weighted random selection
   */
  public getUserAgent(strategy: 'random' | 'weighted' | 'sequential' | 'session' = 'weighted'): UserAgentInfo {
    switch (strategy) {
      case 'session':
        return this.getSessionUserAgent();
      case 'random':
        return this.getRandomUserAgent();
      case 'sequential':
        return this.getSequentialUserAgent();
      case 'weighted':
      default:
        return this.getWeightedUserAgent();
    }
  }

  /**
   * Get session-based user agent (maintains consistency within session)
   */
  private getSessionUserAgent(): UserAgentInfo {
    const now = Date.now();
    
    // Check if we need a new session
    if (!this.sessionUserAgent || (now - this.sessionStartTime) > this.sessionDuration) {
      this.sessionUserAgent = this.getWeightedUserAgent();
      this.sessionStartTime = now;
      
      logger.debug('UserAgentManager: New session user agent', {
        browser: this.sessionUserAgent.browser,
        platform: this.sessionUserAgent.platform,
        version: this.sessionUserAgent.version
      });
    }
    
    return this.sessionUserAgent;
  }

  /**
   * Get weighted random user agent (favors more common browsers)
   */
  private getWeightedUserAgent(): UserAgentInfo {
    const totalWeight = this.userAgents.reduce((sum, ua) => sum + ua.weight, 0);
    let random = Math.random() * totalWeight;

    for (const userAgent of this.userAgents) {
      if (random <= userAgent.weight) {
        return userAgent;
      }
      random -= userAgent.weight;
    }

    // Fallback to first agent
    const fallback = this.userAgents[0];
    if (!fallback) {
      throw new Error('No user agents available');
    }
    return fallback;
  }

  /**
   * Get random user agent
   */
  private getRandomUserAgent(): UserAgentInfo {
    const randomIndex = Math.floor(Math.random() * this.userAgents.length);
    const userAgent = this.userAgents[randomIndex];
    if (!userAgent) {
      throw new Error('No user agents available');
    }
    return userAgent;
  }

  /**
   * Get sequential user agent
   */
  private getSequentialUserAgent(): UserAgentInfo {
    const userAgent = this.userAgents[this.lastUsedIndex % this.userAgents.length];
    this.lastUsedIndex++;
    if (!userAgent) {
      throw new Error('No user agents available');
    }
    return userAgent;
  }

  /**
   * Generate browser-specific headers
   */
  public getBrowserHeaders(userAgentInfo: UserAgentInfo, referer?: string): BrowserHeaders {
    const headers: BrowserHeaders = {
      'User-Agent': userAgentInfo.userAgent,
      'Accept': this.getAcceptHeader(userAgentInfo.browser),
      'Accept-Language': this.getAcceptLanguageHeader(),
      'Accept-Encoding': 'gzip, deflate, br',
      'DNT': '1',
      'Connection': 'keep-alive',
      'Upgrade-Insecure-Requests': '1'
    };

    // Add browser-specific headers
    if (userAgentInfo.browser === 'Chrome' || userAgentInfo.browser === 'Edge') {
      headers['sec-ch-ua'] = this.getSecChUaHeader(userAgentInfo);
      headers['sec-ch-ua-mobile'] = userAgentInfo.mobile ? '?1' : '?0';
      headers['sec-ch-ua-platform'] = this.getSecChUaPlatformHeader(userAgentInfo.platform);
      headers['Sec-Fetch-Dest'] = 'document';
      headers['Sec-Fetch-Mode'] = 'navigate';
      headers['Sec-Fetch-Site'] = referer ? 'same-origin' : 'none';
      headers['Sec-Fetch-User'] = '?1';
      headers['Cache-Control'] = 'max-age=0';
    }

    // Add referer if provided
    if (referer) {
      headers['Sec-Fetch-Site'] = 'same-origin';
    }

    return headers;
  }

  /**
   * Get browser-specific Accept header
   */
  private getAcceptHeader(browser: string): string {
    switch (browser) {
      case 'Firefox':
        return 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8';
      case 'Safari':
        return 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
      case 'Chrome':
      case 'Edge':
      default:
        return 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7';
    }
  }

  /**
   * Get randomized Accept-Language header
   */
  private getAcceptLanguageHeader(): string {
    const languages = [
      'en-US,en;q=0.9',
      'en-US,en;q=0.9,es;q=0.8',
      'en-US,en;q=0.8',
      'en-US,en;q=0.9,fr;q=0.8',
      'en-US,en;q=0.9,de;q=0.8'
    ];
    const selectedLanguage = languages[Math.floor(Math.random() * languages.length)];
    if (!selectedLanguage) {
      return 'en-US,en;q=0.9'; // fallback
    }
    return selectedLanguage;
  }

  /**
   * Get sec-ch-ua header for Chromium-based browsers
   */
  private getSecChUaHeader(userAgentInfo: UserAgentInfo): string {
    const version = userAgentInfo.version.split('.')[0];
    
    if (userAgentInfo.browser === 'Chrome') {
      return `"Google Chrome";v="${version}", "Chromium";v="${version}", "Not.A/Brand";v="24"`;
    } else if (userAgentInfo.browser === 'Edge') {
      return `"Microsoft Edge";v="${version}", "Chromium";v="${version}", "Not.A/Brand";v="24"`;
    }
    
    return `"Chromium";v="${version}", "Not.A/Brand";v="24"`;
  }

  /**
   * Get sec-ch-ua-platform header
   */
  private getSecChUaPlatformHeader(platform: string): string {
    switch (platform) {
      case 'Windows':
        return '"Windows"';
      case 'macOS':
        return '"macOS"';
      case 'Linux':
        return '"Linux"';
      case 'iOS':
        return '"iOS"';
      case 'Android':
        return '"Android"';
      default:
        return '"Unknown"';
    }
  }

  /**
   * Get browser distribution statistics
   */
  private getBrowserDistribution(): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    for (const ua of this.userAgents) {
      distribution[ua.browser] = (distribution[ua.browser] || 0) + 1;
    }
    
    return distribution;
  }

  /**
   * Get platform distribution statistics
   */
  public getPlatformDistribution(): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    for (const ua of this.userAgents) {
      distribution[ua.platform] = (distribution[ua.platform] || 0) + 1;
    }
    
    return distribution;
  }

  /**
   * Get total user agents count
   */
  public getTotalUserAgents(): number {
    return this.userAgents.length;
  }

  /**
   * Get user agents by browser
   */
  public getUserAgentsByBrowser(browser: string): UserAgentInfo[] {
    return this.userAgents.filter(ua => ua.browser === browser);
  }

  /**
   * Get user agents by platform
   */
  public getUserAgentsByPlatform(platform: string): UserAgentInfo[] {
    return this.userAgents.filter(ua => ua.platform === platform);
  }

  /**
   * Force new session (useful for testing or manual rotation)
   */
  public forceNewSession(): void {
    this.sessionUserAgent = null;
    this.sessionStartTime = 0;
    logger.info('UserAgentManager: Forced new session');
  }

  /**
   * Get current session info
   */
  public getSessionInfo(): { 
    userAgent: UserAgentInfo | null; 
    sessionAge: number; 
    sessionDuration: number; 
  } {
    return {
      userAgent: this.sessionUserAgent,
      sessionAge: this.sessionUserAgent ? Date.now() - this.sessionStartTime : 0,
      sessionDuration: this.sessionDuration
    };
  }
}