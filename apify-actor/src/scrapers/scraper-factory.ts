/**
 * Scraper Factory with Strategy Pattern
 * Creates and manages Google and Yelp scrapers with consistent configuration
 * Implements factory pattern for scalable scraper instantiation
 */

import { Page, Browser } from 'puppeteer';
import Apify from 'apify';
import { Log } from '@apify/log';
import { BaseScraper } from './base-scraper';
import { GooglePlacesScraperService } from './google-places-scraper';
import { YelpBusinessScraperService } from './yelp-business-scraper';
import {
  AntiDetectionConfig,
  ScraperConfiguration,
} from '../types/scraping.types';
import { ProcessingLead } from '../types/actor.types';

const log = new Log();

export type ScraperPlatform = 'google' | 'yelp';

// Helper function to convert Platform to ScraperPlatform
function platformToScraperPlatform(platform: import('../types/shared.types').Platform): ScraperPlatform {
  switch (platform) {
    case 'GOOGLE':
      return 'google';
    case 'YELP':
      return 'yelp';
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
}

// Helper function to convert ScraperPlatform to Platform
function scraperPlatformToPlatform(platform: ScraperPlatform): import('../types/shared.types').Platform {
  switch (platform) {
    case 'google':
      return 'GOOGLE';
    case 'yelp':
      return 'YELP';
    default:
      throw new Error(`Unsupported scraper platform: ${platform}`);
  }
}

export interface ScraperOptions {
  browser: Browser;
  page: Page;
  platform: ScraperPlatform;
  antiDetectionConfig?: AntiDetectionConfig;
  configuration?: ScraperConfiguration;
}

export interface ScraperStats {
  platform: ScraperPlatform;
  sessionId: string;
  requestCount: number;
  successCount: number;
  errorCount: number;
  successRate: number;
  sessionAge: number;
}

export interface ScraperHealthStatus {
  platform: ScraperPlatform;
  isHealthy: boolean;
  lastError?: string;
  consecutiveErrors: number;
  circuitBreakerOpen: boolean;
  rateLimited: boolean;
}

/**
 * Factory class for creating and managing scrapers
 */
export class ScraperFactory {
  private static scrapers: Map<string, BaseScraper> = new Map();
  private static defaultAntiDetectionConfig: AntiDetectionConfig = {
    userAgentRotation: true,
    viewportRandomization: true,
    requestDelayRange: [2000, 8000],
    mouseMovementSimulation: false,
    javascriptEnabled: true,
    resourceBlocking: {
      images: true,
      stylesheets: false,
      fonts: true,
      media: true,
    },
  };

  /**
   * Create a new scraper instance
   */
  public static async createScraper(
    options: ScraperOptions
  ): Promise<BaseScraper> {
    const { browser, page, platform, antiDetectionConfig, configuration } =
      options;

    // Use provided config or defaults
    const finalAntiDetectionConfig =
      antiDetectionConfig || this.defaultAntiDetectionConfig;

    let scraper: BaseScraper;

    switch (platform) {
      case 'google':
        scraper = new GooglePlacesScraperService(
          browser,
          page,
          finalAntiDetectionConfig
        );
        break;

      case 'yelp':
        scraper = new YelpBusinessScraperService(
          browser,
          page,
          finalAntiDetectionConfig
        );
        break;

      default:
        throw new Error(`Unsupported scraper platform: ${platform}`);
    }

    // Store scraper instance for management
    const scraperId = `${platform}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.scrapers.set(scraperId, scraper);

    log.info('ScraperFactory: Created new scraper instance', {
      platform,
      scraperId,
      totalScrapers: this.scrapers.size,
    });

    return scraper;
  }

  /**
   * Create scraper based on lead data analysis
   */
  public static async createOptimalScraper(
    lead: ProcessingLead,
    browser: Browser
  ): Promise<BaseScraper[]> {
    const scrapers: BaseScraper[] = [];

    try {
      // Determine which platforms to use based on lead characteristics
      const platforms = this.determinePlatforms(lead);

      for (const platform of platforms) {
        const page = await browser.newPage();
        const scraper = await this.createScraper({
          browser,
          page,
          platform,
          antiDetectionConfig: this.getOptimalAntiDetectionConfig(platform),
        });
        scrapers.push(scraper);
      }

      log.info('ScraperFactory: Created optimal scrapers for lead', {
        leadName: lead.organization_name,
        platforms,
        scraperCount: scrapers.length,
      });

      return scrapers;
    } catch (error) {
      // Cleanup any created scrapers on error
      await Promise.all(scrapers.map(scraper => scraper.cleanup()));
      throw error;
    }
  }

  /**
   * Determine optimal platforms for a given lead
   */
  private static determinePlatforms(lead: ProcessingLead): ScraperPlatform[] {
    const platforms: ScraperPlatform[] = [];

    // Always try Google first for comprehensive coverage
    platforms.push('google');

    // Add Yelp for businesses that are likely to have reviews
    if (this.isYelpRelevant(lead)) {
      platforms.push('yelp');
    }

    return platforms;
  }

  /**
   * Check if Yelp is relevant for the lead
   */
  private static isYelpRelevant(lead: ProcessingLead): boolean {
    const businessName = lead.organization_name.toLowerCase();
    const industry = (lead.industry || '').toLowerCase();

    // Healthcare businesses often have Yelp presence
    const healthcareKeywords = [
      'medical',
      'dental',
      'doctor',
      'clinic',
      'hospital',
      'healthcare',
      'physician',
      'dentist',
      'practice',
      'urgent care',
      'health',
    ];

    // Service businesses that commonly use Yelp
    const serviceKeywords = [
      'restaurant',
      'salon',
      'spa',
      'auto',
      'repair',
      'service',
      'retail',
      'store',
      'shop',
      'fitness',
      'gym',
    ];

    const allKeywords = [...healthcareKeywords, ...serviceKeywords];

    return allKeywords.some(
      keyword => businessName.includes(keyword) || industry.includes(keyword)
    );
  }

  /**
   * Get optimal anti-detection configuration for platform
   */
  private static getOptimalAntiDetectionConfig(
    platform: ScraperPlatform
  ): AntiDetectionConfig {
    const baseConfig = { ...this.defaultAntiDetectionConfig };

    switch (platform) {
      case 'google':
        return {
          ...baseConfig,
          requestDelayRange: [3000, 8000], // More conservative for Google
          resourceBlocking: {
            ...baseConfig.resourceBlocking,
            images: true, // Block images for faster loading
            stylesheets: false, // Keep stylesheets for proper rendering detection
          },
        };

      case 'yelp':
        return {
          ...baseConfig,
          requestDelayRange: [3500, 10000], // Even more conservative for Yelp
          resourceBlocking: {
            ...baseConfig.resourceBlocking,
            images: true,
            stylesheets: true, // Yelp can work without full styling
          },
        };

      default:
        return baseConfig;
    }
  }

  /**
   * Execute scraping across multiple platforms in parallel
   */
  public static async executeParallelScraping(
    lead: ProcessingLead,
    browser: Browser,
    options: {
      maxConcurrency?: number;
      timeoutMs?: number;
    } = {}
  ) {
    const { maxConcurrency = 2, timeoutMs = 60000 } = options;

    try {
      // Create optimal scrapers
      const scrapers = await this.createOptimalScraper(lead, browser);

      // Execute scraping with concurrency control
      const scrapingPromises = scrapers.map(async scraper => {
        try {
          const result = await Promise.race([
            scraper.searchBusiness(lead),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Scraping timeout')), timeoutMs)
            ),
          ]);

          return {
            platform: scraper.platform,
            result,
            success: true,
          };
        } catch (error) {
          log.warning(`Scraping failed for ${scraper.platform}`, {
            error: error instanceof Error ? error.message : String(error),
            leadName: lead.organization_name,
          });

          return {
            platform: scraper.platform,
            result: null,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      });

      // Wait for all scraping to complete
      const results = await Promise.all(scrapingPromises);

      // Cleanup scrapers
      await Promise.all(scrapers.map(scraper => scraper.cleanup()));

      log.info('ScraperFactory: Completed parallel scraping', {
        leadName: lead.organization_name,
        totalResults: results.length,
        successfulResults: results.filter(r => r.success).length,
      });

      return results;
    } catch (error) {
      log.error('ScraperFactory: Parallel scraping failed', {
        error: error instanceof Error ? error.message : String(error),
        leadName: lead.organization_name,
      });
      throw error;
    }
  }

  /**
   * Get statistics for all active scrapers
   */
  public static getScraperStats(): ScraperStats[] {
    const stats: ScraperStats[] = [];

    for (const [scraperId, scraper] of this.scrapers.entries()) {
      const scraperStats = scraper.getSessionStats();
      stats.push({
        platform: platformToScraperPlatform(scraper.platform),
        sessionId: scraperStats.sessionId,
        requestCount: scraperStats.requestCount,
        successCount: scraperStats.successCount,
        errorCount: scraperStats.errorCount,
        successRate: scraperStats.successRate,
        sessionAge: scraperStats.sessionAge,
      });
    }

    return stats;
  }

  /**
   * Get health status for all active scrapers
   */
  public static getScraperHealth(): ScraperHealthStatus[] {
    const healthStatuses: ScraperHealthStatus[] = [];

    for (const [scraperId, scraper] of this.scrapers.entries()) {
      const stats = scraper.getSessionStats();

      // Simple health check logic
      const isHealthy = stats.errorCount < 5 && stats.successRate > 0.5;
      const rateLimited = stats.errorCount > 3 && stats.successRate < 0.3;
      const circuitBreakerOpen = stats.errorCount > 10;

      healthStatuses.push({
        platform: platformToScraperPlatform(scraper.platform),
        isHealthy,
        consecutiveErrors: stats.errorCount,
        circuitBreakerOpen,
        rateLimited,
      });
    }

    return healthStatuses;
  }

  /**
   * Cleanup specific scraper
   */
  public static async cleanupScraper(scraperId: string): Promise<void> {
    const scraper = this.scrapers.get(scraperId);
    if (scraper) {
      await scraper.cleanup();
      this.scrapers.delete(scraperId);

      log.info('ScraperFactory: Cleaned up scraper', {
        scraperId,
        platform: scraper.platform,
        remainingScrapers: this.scrapers.size,
      });
    }
  }

  /**
   * Cleanup all scrapers
   */
  public static async cleanupAllScrapers(): Promise<void> {
    const cleanupPromises = Array.from(this.scrapers.entries()).map(
      async ([scraperId, scraper]) => {
        try {
          await scraper.cleanup();
        } catch (error) {
          log.warning(`Failed to cleanup scraper ${scraperId}`, {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    );

    await Promise.all(cleanupPromises);
    this.scrapers.clear();

    log.info('ScraperFactory: Cleaned up all scrapers');
  }

  /**
   * Rotate scrapers based on health metrics
   */
  public static async rotateSickScrapers(browser: Browser): Promise<void> {
    const healthStatuses = this.getScraperHealth();

    for (const status of healthStatuses) {
      if (!status.isHealthy || status.circuitBreakerOpen) {
        // Find and replace sick scrapers
        const sickScrapers = Array.from(this.scrapers.entries()).filter(
          ([_, scraper]) => platformToScraperPlatform(scraper.platform) === status.platform
        );

        for (const [scraperId, scraper] of sickScrapers) {
          log.info('ScraperFactory: Rotating sick scraper', {
            platform: status.platform,
            scraperId,
            consecutiveErrors: status.consecutiveErrors,
          });

          // Create new page for replacement scraper
          const newPage = await browser.newPage();
          const newScraper = await this.createScraper({
            browser,
            page: newPage,
            platform: platformToScraperPlatform(scraper.platform),
            antiDetectionConfig: this.getOptimalAntiDetectionConfig(
              platformToScraperPlatform(scraper.platform)
            ),
          });

          // Cleanup old scraper
          await this.cleanupScraper(scraperId);
        }
      }
    }
  }

  /**
   * Get configuration for specific platform
   */
  public static getDefaultConfiguration(): ScraperConfiguration {
    return {
      maxRetries: 3,
      timeoutMs: 30000,
      confidenceThreshold: 70,
      antiDetection: this.defaultAntiDetectionConfig,
      proxy: {
        datacenterFirst: true,
        escalateToResidential: true,
        maxCostThreshold: 0.1, // $0.10 per request max
      },
      performance: {
        maxConcurrency: 2,
        requestDelay: [3000, 8000],
        sessionRotation: 50, // requests
      },
    };
  }
}
