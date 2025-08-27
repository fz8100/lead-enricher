/**
 * Request Header Randomization System
 * Creates realistic, browser-matched HTTP headers with randomization
 */

import { logger } from './logger';
import { UserAgentInfo } from './user-agent-manager';

export interface RandomizedHeaders {
  'User-Agent': string;
  'Accept': string;
  'Accept-Language': string;
  'Accept-Encoding': string;
  'Connection': string;
  'Upgrade-Insecure-Requests'?: string;
  'Sec-Fetch-Dest'?: string;
  'Sec-Fetch-Mode'?: string;
  'Sec-Fetch-Site'?: string;
  'Sec-Fetch-User'?: string;
  'Cache-Control'?: string;
  'DNT'?: string;
  'Referer'?: string;
  'sec-ch-ua'?: string;
  'sec-ch-ua-mobile'?: string;
  'sec-ch-ua-platform'?: string;
  'sec-ch-ua-platform-version'?: string;
  'X-Requested-With'?: string;
  'Pragma'?: string;
  'Priority'?: string;
}

export interface HeaderRandomizationConfig {
  includeSecFetchHeaders: boolean;
  includeClientHints: boolean;
  includeDNT: boolean;
  includeReferer: boolean;
  randomizeOrder: boolean;
  healthcareOptimizations: boolean;
}

export class HeaderRandomizer {
  private config: HeaderRandomizationConfig;
  private refererChain: string[] = [];
  private acceptLanguagePool: string[] = [];
  private acceptEncodingPool: string[] = [];

  constructor(config?: Partial<HeaderRandomizationConfig>) {
    this.config = {
      includeSecFetchHeaders: true,
      includeClientHints: true,
      includeDNT: true,
      includeReferer: true,
      randomizeOrder: false,
      healthcareOptimizations: true,
      ...config
    };

    this.initializeHeaderPools();
    
    logger.info('HeaderRandomizer: Initialized', {
      config: this.config
    });
  }

  /**
   * Generate randomized headers for a user agent
   */
  public generateHeaders(
    userAgent: UserAgentInfo,
    options?: {
      referer?: string;
      isHealthcareRequest?: boolean;
      requestType?: 'search' | 'detail' | 'navigation';
      priority?: 'low' | 'medium' | 'high';
    }
  ): RandomizedHeaders {
    const headers: RandomizedHeaders = {
      'User-Agent': userAgent.userAgent,
      'Accept': this.getAcceptHeader(userAgent.browser, options?.requestType),
      'Accept-Language': this.getRandomAcceptLanguage(),
      'Accept-Encoding': this.getRandomAcceptEncoding(),
      'Connection': 'keep-alive'
    };

    // Add browser-specific headers
    this.addBrowserSpecificHeaders(headers, userAgent, options);

    // Add optional headers based on configuration
    this.addOptionalHeaders(headers, userAgent, options);

    // Add healthcare-specific optimizations
    if (this.config.healthcareOptimizations && options?.isHealthcareRequest) {
      this.applyHealthcareOptimizations(headers, options);
    }

    // Randomize header order if configured
    if (this.config.randomizeOrder) {
      return this.randomizeHeaderOrder(headers);
    }

    logger.debug('HeaderRandomizer: Generated headers', {
      browser: userAgent.browser,
      platform: userAgent.platform,
      headerCount: Object.keys(headers).length,
      isHealthcare: options?.isHealthcareRequest
    });

    return headers;
  }

  /**
   * Add browser-specific headers
   */
  private addBrowserSpecificHeaders(
    headers: RandomizedHeaders,
    userAgent: UserAgentInfo,
    options?: {
      referer?: string;
      requestType?: 'search' | 'detail' | 'navigation';
      priority?: 'low' | 'medium' | 'high';
    }
  ): void {
    // Chrome and Edge specific headers
    if (userAgent.browser === 'Chrome' || userAgent.browser === 'Edge') {
      headers['Upgrade-Insecure-Requests'] = '1';

      if (this.config.includeSecFetchHeaders) {
        this.addSecFetchHeaders(headers, options);
      }

      if (this.config.includeClientHints) {
        this.addClientHintHeaders(headers, userAgent);
      }

      // Priority hints for Chrome
      if (options?.priority) {
        headers['Priority'] = this.getPriorityHeader(options.priority);
      }
    }

    // Firefox specific headers
    if (userAgent.browser === 'Firefox') {
      headers['Upgrade-Insecure-Requests'] = '1';
      // Firefox doesn't typically send sec-ch-* headers
      if (Math.random() < 0.2) { // 20% chance to include DNT
        headers['DNT'] = '1';
      }
      
      // Firefox specific cache control
      if (Math.random() < 0.3) { // 30% chance
        headers['Cache-Control'] = 'max-age=0';
      }
    }

    // Safari specific headers
    if (userAgent.browser === 'Safari') {
      // Safari typically doesn't send Upgrade-Insecure-Requests
      if (Math.random() < 0.7) { // 70% chance
        headers['Upgrade-Insecure-Requests'] = '1';
      }

      // Safari specific accept header adjustments
      if (userAgent.mobile) {
        headers['Accept'] = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
      }
    }
  }

  /**
   * Add Sec-Fetch headers for Chromium browsers
   */
  private addSecFetchHeaders(
    headers: RandomizedHeaders,
    options?: {
      referer?: string;
      requestType?: 'search' | 'detail' | 'navigation';
    }
  ): void {
    // Sec-Fetch-Dest
    switch (options?.requestType) {
      case 'search':
        headers['Sec-Fetch-Dest'] = 'document';
        break;
      case 'detail':
        headers['Sec-Fetch-Dest'] = 'document';
        break;
      case 'navigation':
      default:
        headers['Sec-Fetch-Dest'] = 'document';
        break;
    }

    // Sec-Fetch-Mode
    headers['Sec-Fetch-Mode'] = 'navigate';

    // Sec-Fetch-Site
    if (options?.referer) {
      headers['Sec-Fetch-Site'] = 'same-origin';
    } else {
      headers['Sec-Fetch-Site'] = 'none';
    }

    // Sec-Fetch-User (only for user-initiated requests)
    if (!options?.referer || Math.random() < 0.8) {
      headers['Sec-Fetch-User'] = '?1';
    }
  }

  /**
   * Add Client Hint headers
   */
  private addClientHintHeaders(headers: RandomizedHeaders, userAgent: UserAgentInfo): void {
    const version = userAgent.version.split('.')[0];

    if (userAgent.browser === 'Chrome') {
      headers['sec-ch-ua'] = `"Google Chrome";v="${version}", "Chromium";v="${version}", "Not.A/Brand";v="24"`;
    } else if (userAgent.browser === 'Edge') {
      headers['sec-ch-ua'] = `"Microsoft Edge";v="${version}", "Chromium";v="${version}", "Not.A/Brand";v="24"`;
    }

    headers['sec-ch-ua-mobile'] = userAgent.mobile ? '?1' : '?0';
    headers['sec-ch-ua-platform'] = this.getSecChUaPlatform(userAgent.platform);

    // Occasionally include platform version
    if (Math.random() < 0.3) {
      headers['sec-ch-ua-platform-version'] = this.getSecChUaPlatformVersion(userAgent.platform);
    }
  }

  /**
   * Add optional headers
   */
  private addOptionalHeaders(
    headers: RandomizedHeaders,
    userAgent: UserAgentInfo,
    options?: {
      referer?: string;
      isHealthcareRequest?: boolean;
    }
  ): void {
    // DNT (Do Not Track)
    if (this.config.includeDNT && Math.random() < 0.6) { // 60% chance
      headers['DNT'] = Math.random() < 0.8 ? '1' : '0'; // 80% prefer not to track
    }

    // Cache-Control
    if (Math.random() < 0.4) { // 40% chance
      const cacheControls = ['no-cache', 'max-age=0', 'no-store, no-cache, must-revalidate'];
      headers['Cache-Control'] = cacheControls[Math.floor(Math.random() * cacheControls.length)];
    }

    // Pragma (legacy)
    if (Math.random() < 0.1) { // 10% chance for older compatibility
      headers['Pragma'] = 'no-cache';
    }

    // X-Requested-With (sometimes added by frameworks)
    if (Math.random() < 0.05) { // 5% chance
      headers['X-Requested-With'] = 'XMLHttpRequest';
    }

    // Add referer if provided
    if (this.config.includeReferer && options?.referer) {
      headers['Referer'] = options.referer;
      this.updateRefererChain(options.referer);
    }
  }

  /**
   * Apply healthcare-specific header optimizations
   */
  private applyHealthcareOptimizations(
    headers: RandomizedHeaders,
    options?: {
      isHealthcareRequest?: boolean;
      requestType?: 'search' | 'detail' | 'navigation';
    }
  ): void {
    // Healthcare requests often prefer more conservative caching
    headers['Cache-Control'] = 'no-cache, must-revalidate';

    // Higher DNT preference for healthcare privacy
    if (this.config.includeDNT) {
      headers['DNT'] = '1';
    }

    // More conservative accept language for healthcare
    if (Math.random() < 0.8) {
      headers['Accept-Language'] = 'en-US,en;q=0.9';
    }

    logger.debug('HeaderRandomizer: Applied healthcare optimizations', {
      requestType: options?.requestType
    });
  }

  /**
   * Get Accept header based on browser and request type
   */
  private getAcceptHeader(browser: string, requestType?: 'search' | 'detail' | 'navigation'): string {
    const baseAccepts: Record<string, string> = {
      Chrome: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      Firefox: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      Safari: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      Edge: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8'
    };

    let accept = baseAccepts[browser] || baseAccepts.Chrome;

    // Modify based on request type
    if (requestType === 'search') {
      // Search pages might prefer different priorities
      accept = accept.replace('*/*;q=0.8', '*/*;q=0.9');
    }

    return accept;
  }

  /**
   * Get random Accept-Language header
   */
  private getRandomAcceptLanguage(): string {
    return this.acceptLanguagePool[Math.floor(Math.random() * this.acceptLanguagePool.length)];
  }

  /**
   * Get random Accept-Encoding header
   */
  private getRandomAcceptEncoding(): string {
    return this.acceptEncodingPool[Math.floor(Math.random() * this.acceptEncodingPool.length)];
  }

  /**
   * Get Priority header value
   */
  private getPriorityHeader(priority: 'low' | 'medium' | 'high'): string {
    const priorities = {
      low: 'u=4, i',
      medium: 'u=1, i',
      high: 'u=0, i'
    };
    
    return priorities[priority];
  }

  /**
   * Get sec-ch-ua-platform value
   */
  private getSecChUaPlatform(platform: string): string {
    const platforms: Record<string, string> = {
      Windows: '"Windows"',
      macOS: '"macOS"',
      Linux: '"Linux"',
      iOS: '"iOS"',
      Android: '"Android"'
    };

    return platforms[platform] || '"Unknown"';
  }

  /**
   * Get sec-ch-ua-platform-version value
   */
  private getSecChUaPlatformVersion(platform: string): string {
    const versions: Record<string, string[]> = {
      Windows: ['"10.0.0"', '"11.0.0"', '"10.0.19041"', '"10.0.22000"'],
      macOS: ['"13.0.0"', '"14.0.0"', '"12.6.0"', '"13.5.0"'],
      Linux: ['"5.4.0"', '"6.0.0"', '"5.15.0"'],
      iOS: ['"17.0.0"', '"16.7.0"', '"17.1.0"'],
      Android: ['"13.0.0"', '"14.0.0"', '"12.0.0"']
    };

    const platformVersions = versions[platform] || ['"0.0.0"'];
    return platformVersions[Math.floor(Math.random() * platformVersions.length)];
  }

  /**
   * Randomize header order
   */
  private randomizeHeaderOrder(headers: RandomizedHeaders): RandomizedHeaders {
    const entries = Object.entries(headers);
    const shuffled = this.shuffleArray(entries);
    
    return Object.fromEntries(shuffled) as RandomizedHeaders;
  }

  /**
   * Update referer chain for realistic navigation
   */
  private updateRefererChain(referer: string): void {
    this.refererChain.push(referer);
    
    // Keep only last 5 referers
    if (this.refererChain.length > 5) {
      this.refererChain = this.refererChain.slice(-5);
    }
  }

  /**
   * Get a realistic referer from chain
   */
  public getRealisticReferer(domain: string): string | undefined {
    if (this.refererChain.length === 0) {
      return undefined;
    }

    // 70% chance to use Google search as referer
    if (Math.random() < 0.7) {
      const searchQueries = [
        `https://www.google.com/search?q=healthcare+providers+${domain}`,
        `https://www.google.com/search?q=medical+clinic+${domain}`,
        `https://www.google.com/search?q=doctor+office+${domain}`,
        'https://www.google.com/search?q=healthcare+directory',
        'https://www.google.com/'
      ];
      
      return searchQueries[Math.floor(Math.random() * searchQueries.length)];
    }

    // Use from referer chain
    return this.refererChain[this.refererChain.length - 1];
  }

  /**
   * Initialize header value pools
   */
  private initializeHeaderPools(): void {
    this.acceptLanguagePool = [
      'en-US,en;q=0.9',
      'en-US,en;q=0.9,es;q=0.8',
      'en-US,en;q=0.8',
      'en-US,en;q=0.9,fr;q=0.8',
      'en-US,en;q=0.9,de;q=0.8',
      'en-US,en;q=0.9,it;q=0.8',
      'en-US,en;q=0.7',
      'en-US,en;q=0.9,pt;q=0.8',
      'en-US,en;q=0.9,nl;q=0.8',
      'en-US,en;q=0.9,ja;q=0.8'
    ];

    this.acceptEncodingPool = [
      'gzip, deflate, br',
      'gzip, deflate, br, zstd',
      'gzip, deflate',
      'gzip, br',
      'deflate, br',
      'gzip, deflate, br, identity',
      'br, gzip, deflate'
    ];
  }

  /**
   * Shuffle array utility
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<HeaderRandomizationConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    logger.info('HeaderRandomizer: Configuration updated', {
      oldConfig,
      newConfig: this.config
    });
  }

  /**
   * Get current configuration
   */
  public getConfig(): HeaderRandomizationConfig {
    return { ...this.config };
  }

  /**
   * Get referer chain
   */
  public getRefererChain(): string[] {
    return [...this.refererChain];
  }

  /**
   * Clear referer chain
   */
  public clearRefererChain(): void {
    this.refererChain = [];
    logger.debug('HeaderRandomizer: Cleared referer chain');
  }

  /**
   * Generate headers for specific scenarios
   */
  public generateScenarioHeaders(
    userAgent: UserAgentInfo,
    scenario: 'google_search' | 'yelp_search' | 'direct_navigation' | 'follow_link'
  ): RandomizedHeaders {
    const scenarioConfigs = {
      google_search: {
        referer: 'https://www.google.com/',
        isHealthcareRequest: true,
        requestType: 'search' as const,
        priority: 'high' as const
      },
      yelp_search: {
        referer: 'https://www.yelp.com/',
        isHealthcareRequest: true,
        requestType: 'search' as const,
        priority: 'medium' as const
      },
      direct_navigation: {
        isHealthcareRequest: true,
        requestType: 'navigation' as const,
        priority: 'high' as const
      },
      follow_link: {
        referer: this.getRealisticReferer('healthcare'),
        isHealthcareRequest: true,
        requestType: 'detail' as const,
        priority: 'medium' as const
      }
    };

    const config = scenarioConfigs[scenario];
    return this.generateHeaders(userAgent, config);
  }
}