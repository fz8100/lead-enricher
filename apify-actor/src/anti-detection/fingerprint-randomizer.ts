/**
 * Advanced Browser Fingerprint Randomization System
 * Implements sophisticated anti-detection through dynamic fingerprint manipulation
 */

import { Log } from '@apify/log';

const log = new Log();
import * as crypto from 'crypto';

export interface BrowserFingerprint {
  userAgent: string;
  viewport: {
    width: number;
    height: number;
  };
  screen: {
    width: number;
    height: number;
    colorDepth: number;
    pixelRatio: number;
  };
  timezone: string;
  language: string;
  languages: string[];
  platform: string;
  hardwareConcurrency: number;
  deviceMemory: number;
  webglVendor: string;
  webglRenderer: string;
  canvas: {
    fingerprint: string;
    noise: number[];
  };
  audio: {
    fingerprint: string;
    oscillatorType: string;
  };
  plugins: PluginInfo[];
  fonts: string[];
  cookieEnabled: boolean;
  doNotTrack: string;
}

export interface PluginInfo {
  name: string;
  filename: string;
  description: string;
  version: string;
  length: number;
}

export interface FingerprintSession {
  id: string;
  fingerprint: BrowserFingerprint;
  createdAt: Date;
  lastUsed: Date;
  usageCount: number;
  platform: 'google' | 'yelp' | 'general';
  proxyHash: string;
  isStable: boolean;
}

export class FingerprintRandomizer {
  private sessions: Map<string, FingerprintSession> = new Map();
  private userAgents: {
    chrome: string[];
    firefox: string[];
    safari: string[];
    edge: string[];
  } = { chrome: [], firefox: [], safari: [], edge: [] };
  private timezones: string[] = [];
  private languages: { code: string; name: string }[] = [];
  private fonts: string[] = [];
  private webglVendors: { vendor: string; renderer: string[] }[] = [];
  private maxSessionAge: number = 4 * 60 * 60 * 1000; // 4 hours
  private maxSessionUsage: number = 50; // Maximum uses per session

  constructor() {
    this.initializeStaticData();
    this.startCleanupInterval();

    log.info(
      'FingerprintRandomizer: Initialized with comprehensive fingerprinting database'
    );
  }

  /**
   * Initialize static data pools for randomization
   */
  private initializeStaticData(): void {
    this.userAgents = {
      chrome: [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      ],
      firefox: [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0',
        'Mozilla/5.0 (X11; Linux x86_64; rv:123.0) Gecko/20100101 Firefox/123.0',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0',
      ],
      safari: [
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2.1 Safari/605.1.15',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      ],
      edge: [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0',
      ],
    };

    this.timezones = [
      'America/New_York',
      'America/Los_Angeles',
      'America/Chicago',
      'America/Denver',
      'America/Phoenix',
      'America/Anchorage',
      'Pacific/Honolulu',
      'America/Toronto',
      'America/Vancouver',
      'Europe/London',
      'Europe/Paris',
      'Europe/Berlin',
      'Europe/Rome',
      'Europe/Madrid',
      'Asia/Tokyo',
      'Australia/Sydney',
    ];

    this.languages = [
      { code: 'en-US', name: 'English (United States)' },
      { code: 'en-GB', name: 'English (United Kingdom)' },
      { code: 'en-CA', name: 'English (Canada)' },
      { code: 'en-AU', name: 'English (Australia)' },
      { code: 'es-US', name: 'Spanish (United States)' },
      { code: 'fr-CA', name: 'French (Canada)' },
      { code: 'de-DE', name: 'German (Germany)' },
      { code: 'fr-FR', name: 'French (France)' },
    ];

    this.fonts = [
      'Arial',
      'Times New Roman',
      'Courier New',
      'Helvetica',
      'Times',
      'Georgia',
      'Verdana',
      'Comic Sans MS',
      'Trebuchet MS',
      'Arial Black',
      'Impact',
      'Palatino Linotype',
      'Tahoma',
      'Century',
      'Lucida Console',
      'Lucida Sans Unicode',
      'MS Sans Serif',
      'MS Serif',
      'Calibri',
      'Cambria',
      'Candara',
      'Consolas',
      'Constantia',
      'Corbel',
      'Franklin Gothic Medium',
      'Gabriola',
      'Segoe UI',
      'Symbol',
      'Webdings',
      'Wingdings',
      'Wingdings 2',
      'Wingdings 3',
    ];

    this.webglVendors = [
      {
        vendor: 'Google Inc. (Intel)',
        renderer: [
          'ANGLE (Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0)',
          'ANGLE (Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)',
          'ANGLE (Intel(R) Iris(R) Plus Graphics 640 Direct3D11 vs_5_0 ps_5_0)',
        ],
      },
      {
        vendor: 'Google Inc. (NVIDIA)',
        renderer: [
          'ANGLE (NVIDIA GeForce GTX 1060 Direct3D11 vs_5_0 ps_5_0)',
          'ANGLE (NVIDIA GeForce RTX 2070 Direct3D11 vs_5_0 ps_5_0)',
          'ANGLE (NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0)',
        ],
      },
      {
        vendor: 'Google Inc. (AMD)',
        renderer: [
          'ANGLE (AMD Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0)',
          'ANGLE (AMD Radeon RX 570 Series Direct3D11 vs_5_0 ps_5_0)',
        ],
      },
    ];
  }

  /**
   * Generate a new stable fingerprint for a session
   */
  public generateFingerprint(
    platform: 'google' | 'yelp' | 'general',
    proxyHash: string,
    forceNew: boolean = false
  ): BrowserFingerprint {
    const sessionKey = `${platform}_${proxyHash}`;

    // Check for existing stable session
    if (!forceNew) {
      const existingSession = this.sessions.get(sessionKey);
      if (existingSession && this.isSessionValid(existingSession)) {
        existingSession.lastUsed = new Date();
        existingSession.usageCount++;

        log.debug('FingerprintRandomizer: Using existing stable fingerprint', {
          sessionId: existingSession.id,
          usageCount: existingSession.usageCount,
          platform,
        });

        return existingSession.fingerprint;
      }
    }

    // Generate new fingerprint
    const fingerprint = this.createRandomFingerprint(platform);
    const session: FingerprintSession = {
      id: this.generateSessionId(),
      fingerprint,
      createdAt: new Date(),
      lastUsed: new Date(),
      usageCount: 1,
      platform,
      proxyHash,
      isStable: true,
    };

    this.sessions.set(sessionKey, session);

    log.info('FingerprintRandomizer: Generated new stable fingerprint', {
      sessionId: session.id,
      platform,
      userAgent: fingerprint.userAgent.substring(0, 50) + '...',
      viewport: fingerprint.viewport,
      timezone: fingerprint.timezone,
    });

    return fingerprint;
  }

  /**
   * Create a completely randomized browser fingerprint
   */
  private createRandomFingerprint(
    platform: 'google' | 'yelp' | 'general'
  ): BrowserFingerprint {
    const browserType = this.selectBrowserType();
    const userAgent = this.selectUserAgent(browserType);
    const viewport = this.generateViewport();
    const screen = this.generateScreen(viewport);
    const timezone = this.selectTimezone();
    const language = this.selectLanguage();
    const webgl = this.selectWebGL();

    return {
      userAgent,
      viewport,
      screen,
      timezone,
      language: language.code,
      languages: this.generateLanguageList(language),
      platform: this.generatePlatform(userAgent),
      hardwareConcurrency: this.generateHardwareConcurrency(),
      deviceMemory: this.generateDeviceMemory(),
      webglVendor: webgl.vendor,
      webglRenderer: webgl.renderer,
      canvas: this.generateCanvasFingerprint(),
      audio: this.generateAudioFingerprint(),
      plugins: this.generatePlugins(browserType),
      fonts: this.selectFonts(),
      cookieEnabled: true,
      doNotTrack: Math.random() > 0.8 ? '1' : 'unspecified',
    };
  }

  /**
   * Select browser type with realistic distribution
   */
  private selectBrowserType(): 'chrome' | 'firefox' | 'safari' | 'edge' {
    const random = Math.random();
    if (random < 0.65) return 'chrome'; // 65% Chrome
    if (random < 0.8) return 'firefox'; // 15% Firefox
    if (random < 0.9) return 'safari'; // 10% Safari
    return 'edge'; // 10% Edge
  }

  /**
   * Select user agent from pool
   */
  private selectUserAgent(
    browserType: 'chrome' | 'firefox' | 'safari' | 'edge'
  ): string {
    const agents = this.userAgents[browserType];
    return agents[Math.floor(Math.random() * agents.length)];
  }

  /**
   * Generate realistic viewport dimensions
   */
  private generateViewport(): { width: number; height: number } {
    const commonViewports = [
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1536, height: 864 },
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 2560, height: 1440 },
    ];

    const selected =
      commonViewports[Math.floor(Math.random() * commonViewports.length)];

    // Add small random variations
    return {
      width: selected.width + (Math.floor(Math.random() * 21) - 10), // ±10px
      height: selected.height + (Math.floor(Math.random() * 21) - 10),
    };
  }

  /**
   * Generate screen dimensions based on viewport
   */
  private generateScreen(viewport: { width: number; height: number }): {
    width: number;
    height: number;
    colorDepth: number;
    pixelRatio: number;
  } {
    const colorDepths = [24, 32];
    const pixelRatios = [1, 1.25, 1.5, 2];

    return {
      width: viewport.width,
      height: viewport.height + Math.floor(Math.random() * 100) + 50, // Add taskbar/browser chrome
      colorDepth: colorDepths[Math.floor(Math.random() * colorDepths.length)],
      pixelRatio: pixelRatios[Math.floor(Math.random() * pixelRatios.length)],
    };
  }

  /**
   * Select timezone
   */
  private selectTimezone(): string {
    return this.timezones[Math.floor(Math.random() * this.timezones.length)];
  }

  /**
   * Select primary language
   */
  private selectLanguage(): { code: string; name: string } {
    return this.languages[Math.floor(Math.random() * this.languages.length)];
  }

  /**
   * Generate language preference list
   */
  private generateLanguageList(primary: {
    code: string;
    name: string;
  }): string[] {
    const languages = [primary.code];

    // Add additional languages with decreasing probability
    const otherLanguages = this.languages.filter(l => l.code !== primary.code);

    if (Math.random() < 0.3) {
      const additional =
        otherLanguages[Math.floor(Math.random() * otherLanguages.length)];
      languages.push(additional.code);
    }

    return languages;
  }

  /**
   * Generate platform string based on user agent
   */
  private generatePlatform(userAgent: string): string {
    if (userAgent.includes('Windows')) return 'Win32';
    if (userAgent.includes('Mac')) return 'MacIntel';
    if (userAgent.includes('Linux')) return 'Linux x86_64';
    return 'Win32'; // Default fallback
  }

  /**
   * Generate hardware concurrency (CPU cores)
   */
  private generateHardwareConcurrency(): number {
    const commonCores = [2, 4, 6, 8, 12, 16];
    return commonCores[Math.floor(Math.random() * commonCores.length)];
  }

  /**
   * Generate device memory
   */
  private generateDeviceMemory(): number {
    const commonMemory = [2, 4, 8, 16, 32];
    return commonMemory[Math.floor(Math.random() * commonMemory.length)];
  }

  /**
   * Select WebGL vendor and renderer
   */
  private selectWebGL(): { vendor: string; renderer: string } {
    const vendorData =
      this.webglVendors[Math.floor(Math.random() * this.webglVendors.length)];
    const renderer =
      vendorData.renderer[
        Math.floor(Math.random() * vendorData.renderer.length)
      ];

    return {
      vendor: vendorData.vendor,
      renderer,
    };
  }

  /**
   * Generate canvas fingerprint with noise
   */
  private generateCanvasFingerprint(): {
    fingerprint: string;
    noise: number[];
  } {
    const baseText = 'BrowserFingerprinting123!@#';
    const noise = Array.from(
      { length: 10 },
      () => Math.random() * 0.001 - 0.0005
    );

    // Create a pseudo-unique fingerprint
    const hash = crypto
      .createHash('md5')
      .update(baseText + noise.join(''))
      .digest('hex')
      .substring(0, 16);

    return {
      fingerprint: hash,
      noise,
    };
  }

  /**
   * Generate audio fingerprint
   */
  private generateAudioFingerprint(): {
    fingerprint: string;
    oscillatorType: string;
  } {
    const oscillatorTypes = ['sine', 'square', 'sawtooth', 'triangle'];
    const oscillatorType =
      oscillatorTypes[Math.floor(Math.random() * oscillatorTypes.length)];

    // Generate pseudo-unique audio fingerprint
    const baseFreq = 440 + Math.random() * 100; // 440-540 Hz
    const fingerprint = crypto
      .createHash('md5')
      .update(`audio_${oscillatorType}_${baseFreq.toFixed(2)}`)
      .digest('hex')
      .substring(0, 12);

    return {
      fingerprint,
      oscillatorType,
    };
  }

  /**
   * Generate realistic plugin list
   */
  private generatePlugins(
    browserType: 'chrome' | 'firefox' | 'safari' | 'edge'
  ): PluginInfo[] {
    const commonPlugins: PluginInfo[] = [
      {
        name: 'PDF Viewer',
        filename: 'internal-pdf-viewer',
        description: 'Portable Document Format',
        version: '1.0.0.0',
        length: 1,
      },
      {
        name: 'Chrome PDF Plugin',
        filename: 'internal-pdf-plugin',
        description: 'Portable Document Format',
        version: '1.0.0.0',
        length: 1,
      },
      {
        name: 'Native Client',
        filename: 'internal-nacl-plugin',
        description: '',
        version: '1.0.0.0',
        length: 2,
      },
    ];

    // Filter based on browser type
    let plugins = [...commonPlugins];

    if (browserType === 'chrome' || browserType === 'edge') {
      plugins = plugins.filter(
        p => p.name.includes('Chrome') || p.name.includes('PDF')
      );
    }

    // Randomize plugin presence
    return plugins.filter(() => Math.random() > 0.2); // 80% chance each plugin is present
  }

  /**
   * Select available fonts
   */
  private selectFonts(): string[] {
    // Select 15-25 fonts randomly
    const fontCount = Math.floor(Math.random() * 11) + 15; // 15-25 fonts
    const shuffled = [...this.fonts].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, fontCount);
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    return crypto.randomBytes(8).toString('hex');
  }

  /**
   * Check if session is still valid
   */
  private isSessionValid(session: FingerprintSession): boolean {
    const age = Date.now() - session.createdAt.getTime();
    return (
      age < this.maxSessionAge && session.usageCount < this.maxSessionUsage
    );
  }

  /**
   * Start cleanup interval for expired sessions
   */
  private startCleanupInterval(): void {
    setInterval(
      () => {
        this.cleanupExpiredSessions();
      },
      30 * 60 * 1000
    ); // Clean up every 30 minutes
  }

  /**
   * Clean up expired fingerprint sessions
   */
  private cleanupExpiredSessions(): void {
    let cleanedCount = 0;
    const now = Date.now();

    for (const [key, session] of this.sessions.entries()) {
      if (!this.isSessionValid(session)) {
        this.sessions.delete(key);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      log.debug('FingerprintRandomizer: Cleaned up expired sessions', {
        cleanedSessions: cleanedCount,
        activeSessions: this.sessions.size,
      });
    }
  }

  /**
   * Force rotation of all fingerprints
   */
  public rotateAllFingerprints(): void {
    const sessionCount = this.sessions.size;
    this.sessions.clear();

    log.info('FingerprintRandomizer: Forced rotation of all fingerprints', {
      rotatedSessions: sessionCount,
    });
  }

  /**
   * Get fingerprint statistics
   */
  public getStats(): {
    activeSessions: number;
    totalGeneratedSessions: number;
    averageSessionUsage: number;
    browserDistribution: Record<string, number>;
    platformDistribution: Record<string, number>;
  } {
    const sessions = Array.from(this.sessions.values());
    const totalSessions = sessions.length;
    const avgUsage =
      totalSessions > 0
        ? sessions.reduce((sum, s) => sum + s.usageCount, 0) / totalSessions
        : 0;

    // Analyze browser distribution
    const browserDistribution: Record<string, number> = {};
    const platformDistribution: Record<string, number> = {};

    sessions.forEach(session => {
      // Extract browser from user agent
      const ua = session.fingerprint.userAgent.toLowerCase();
      let browser = 'unknown';
      if (ua.includes('chrome')) browser = 'chrome';
      else if (ua.includes('firefox')) browser = 'firefox';
      else if (ua.includes('safari')) browser = 'safari';
      else if (ua.includes('edge')) browser = 'edge';

      browserDistribution[browser] = (browserDistribution[browser] || 0) + 1;
      platformDistribution[session.platform] =
        (platformDistribution[session.platform] || 0) + 1;
    });

    return {
      activeSessions: totalSessions,
      totalGeneratedSessions: totalSessions, // This could be tracked separately
      averageSessionUsage: avgUsage,
      browserDistribution,
      platformDistribution,
    };
  }

  /**
   * Get specific fingerprint session details
   */
  public getSessionDetails(
    platform: 'google' | 'yelp' | 'general',
    proxyHash: string
  ): FingerprintSession | undefined {
    const sessionKey = `${platform}_${proxyHash}`;
    return this.sessions.get(sessionKey);
  }

  /**
   * Destroy and cleanup
   */
  public destroy(): void {
    this.sessions.clear();
    log.info('FingerprintRandomizer: Destroyed and cleaned up all sessions');
  }
}
