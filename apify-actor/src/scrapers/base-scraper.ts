/**
 * Base Scraper Abstract Class
 * Common functionality for Google and Yelp scrapers with Apify+Puppeteer
 * Maintains all business logic from original backend services
 */

import { Page, Browser, ElementHandle } from 'puppeteer';
import { Actor } from 'apify';
import { Log } from '@apify/log';

const log = new Log();
import { Platform } from '../types/shared.types';
import {
  ScrapingResult,
  ScrapingMetadata,
  ValidationResult,
  ScrapingError,
  ScrapingErrorCode,
  AntiDetectionConfig,
} from '../types/scraping.types';
import {
  ProcessingLead,
  BusinessData,
  MatchFactors,
} from '../types/actor.types';

// Interface definitions matching backend types
export interface SearchQuery {
  businessName: string;
  city?: string;
  state?: string;
  phoneNumber?: string;
  category?: string;
  zipCode?: string;
}

export interface ConfidenceAnalysis {
  overallScore: number;
  factors: {
    nameMatch: number;
    phoneMatch: number;
    addressMatch: number;
    categoryMatch: number;
    websiteMatch: number;
  };
  matchDetails: MatchDetails;
}

export interface MatchDetails {
  nameMatchType: 'exact' | 'fuzzy' | 'partial' | 'none';
  phoneNormalized: boolean;
  addressDistance?: number;
  categoryRelevance: number;
  websiteDomainMatch: boolean;
  flags: string[];
}

export interface BusinessHours {
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  saturday?: string;
  sunday?: string;
}

export abstract class BaseScraper {
  protected browser: Browser;
  protected page: Page;
  protected antiDetectionConfig: AntiDetectionConfig;
  protected sessionId: string;
  protected requestCount = 0;
  protected successCount = 0;
  protected errorCount = 0;
  protected startTime = Date.now();

  public abstract platform: Platform;

  constructor(
    browser: Browser,
    page: Page,
    antiDetectionConfig: AntiDetectionConfig
  ) {
    this.browser = browser;
    this.page = page;
    this.antiDetectionConfig = antiDetectionConfig;
    this.sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.initializePage();
  }

  /**
   * Initialize page with anti-detection measures
   */
  protected async initializePage(): Promise<void> {
    // Set realistic viewport
    await this.page.setViewport({
      width: 1366 + Math.floor(Math.random() * 200),
      height: 768 + Math.floor(Math.random() * 200),
    });

    // Set user agent
    const userAgents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
    ];
    const randomUserAgent =
      userAgents[Math.floor(Math.random() * userAgents.length)];
    await this.page.setUserAgent(randomUserAgent);

    // Block unnecessary resources if configured
    if (this.antiDetectionConfig.resourceBlocking) {
      await this.page.setRequestInterception(true);
      this.page.on('request', req => {
        const resourceType = req.resourceType();
        const shouldBlock =
          (this.antiDetectionConfig.resourceBlocking.images &&
            resourceType === 'image') ||
          (this.antiDetectionConfig.resourceBlocking.stylesheets &&
            resourceType === 'stylesheet') ||
          (this.antiDetectionConfig.resourceBlocking.fonts &&
            resourceType === 'font') ||
          (this.antiDetectionConfig.resourceBlocking.media &&
            resourceType === 'media');

        if (shouldBlock) {
          req.abort();
        } else {
          req.continue();
        }
      });
    }

    // Set extra headers for realism
    await this.page.setExtraHTTPHeaders({
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      DNT: '1',
      Connection: 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Cache-Control': 'max-age=0',
    });
  }

  /**
   * Abstract method for searching businesses - must be implemented by subclasses
   */
  public abstract searchBusiness(lead: ProcessingLead): Promise<ScrapingResult>;

  /**
   * Abstract method for building search URL - must be implemented by subclasses
   */
  protected abstract buildSearchUrl(query: SearchQuery): string;

  /**
   * Abstract method for parsing business data - must be implemented by subclasses
   */
  protected abstract parseBusinessData(
    lead: ProcessingLead
  ): Promise<BusinessData | null>;

  /**
   * Apply request delay with random jitter
   */
  protected async applyRequestDelay(): Promise<void> {
    const [minDelay, maxDelay] = this.antiDetectionConfig.requestDelayRange;
    const delay = Math.floor(Math.random() * (maxDelay - minDelay) + minDelay);
    await this.sleep(delay);
  }

  /**
   * Navigate to URL with retry logic
   */
  protected async navigateWithRetry(
    url: string,
    maxRetries = 3
  ): Promise<void> {
    let retryCount = 0;

    while (retryCount < maxRetries) {
      try {
        await this.page.goto(url, {
          waitUntil: 'networkidle2',
          timeout: 30000,
        });
        return;
      } catch (error) {
        retryCount++;
        log.warning(`Navigation failed (attempt ${retryCount}/${maxRetries})`, {
          url: url.substring(0, 100) + '...',
          error: error instanceof Error ? error.message : String(error),
        });

        if (retryCount >= maxRetries) {
          throw new Error(
            `Failed to navigate to URL after ${maxRetries} attempts: ${error}`
          );
        }

        await this.sleep(2000 * retryCount); // Exponential backoff
      }
    }
  }

  /**
   * Wait for selector with enhanced error handling
   */
  protected async waitForSelectorSafe(
    selector: string,
    timeout = 10000
  ): Promise<ElementHandle | null> {
    try {
      return await this.page.waitForSelector(selector, { timeout });
    } catch (error) {
      log.debug(`Selector not found: ${selector}`, {
        timeout,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Extract text from element safely
   */
  protected async safeExtractText(
    selector: string,
    element?: ElementHandle
  ): Promise<string | undefined> {
    try {
      const targetElement = element || (await this.page.$(selector));
      if (!targetElement) return undefined;

      const text = await this.page.evaluate(
        (el: Element) => el.textContent?.trim(),
        targetElement
      );
      return text || undefined;
    } catch (error) {
      log.debug(`Failed to extract text from selector: ${selector}`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  /**
   * Validate scraped result and calculate confidence - preserves original logic
   */
  public validateResult(
    data: BusinessData,
    originalQuery: SearchQuery
  ): ConfidenceAnalysis {
    const factors = {
      nameMatch: this.calculateNameMatch(data.name, originalQuery.businessName),
      phoneMatch: this.calculatePhoneMatch(
        data.phone,
        originalQuery.phoneNumber
      ),
      addressMatch: this.calculateAddressMatch(
        data.address,
        originalQuery.city,
        originalQuery.state
      ),
      categoryMatch: this.calculateCategoryMatch(
        data.categories,
        originalQuery.category
      ),
      websiteMatch: 0, // Will be calculated if website data available
    };

    const matchDetails: MatchDetails = {
      nameMatchType: this.getNameMatchType(factors.nameMatch),
      phoneNormalized: !!data.phone && !!originalQuery.phoneNumber,
      categoryRelevance: factors.categoryMatch,
      websiteDomainMatch: false,
      flags: [],
    };

    // Calculate overall confidence with healthcare-specific weights
    const weights =
      this.platform === 'GOOGLE'
        ? {
            nameMatch: 0.35, // High weight for name matching
            phoneMatch: 0.3, // Very important for healthcare
            addressMatch: 0.2, // Geographic validation
            categoryMatch: 0.15, // Healthcare category validation
            websiteMatch: 0.0, // Not used in basic scraping
          }
        : {
            nameMatch: 0.4, // Higher weight for name on Yelp
            phoneMatch: 0.25, // Important but less available on Yelp
            addressMatch: 0.2, // Geographic validation
            categoryMatch: 0.15, // Yelp has good categories
            websiteMatch: 0.0, // Not used in basic Yelp scraping
          };

    const overallScore = Math.round(
      (factors.nameMatch * weights.nameMatch +
        factors.phoneMatch * weights.phoneMatch +
        factors.addressMatch * weights.addressMatch +
        factors.categoryMatch * weights.categoryMatch) *
        100
    );

    // Add flags based on confidence levels
    if (factors.nameMatch < 0.7) {
      matchDetails.flags.push('low_name_confidence');
    }
    if (factors.phoneMatch === 0 && originalQuery.phoneNumber) {
      matchDetails.flags.push(
        this.platform === 'GOOGLE' ? 'phone_mismatch' : 'phone_not_available'
      );
    }
    if (factors.addressMatch < 0.5) {
      matchDetails.flags.push('location_mismatch');
    }

    log.debug(`${this.platform} scraper: Calculated confidence`, {
      overallScore,
      factors,
      flags: matchDetails.flags,
    });

    return {
      overallScore,
      factors,
      matchDetails,
    };
  }

  /**
   * Calculate name matching score using original algorithm
   */
  protected calculateNameMatch(
    foundName: string,
    originalName: string
  ): number {
    if (!foundName || !originalName) return 0;

    const normalizedFound = this.normalizeBusinessName(foundName);
    const normalizedOriginal = this.normalizeBusinessName(originalName);

    return this.calculateSimilarity(normalizedOriginal, normalizedFound);
  }

  /**
   * Calculate phone matching score using original algorithm
   */
  protected calculatePhoneMatch(
    foundPhone?: string,
    originalPhone?: string
  ): number {
    if (!foundPhone || !originalPhone) return 0;

    const normalizedFound = this.normalizePhoneNumber(foundPhone);
    const normalizedOriginal = this.normalizePhoneNumber(originalPhone);

    return normalizedFound === normalizedOriginal ? 1 : 0;
  }

  /**
   * Calculate address/location matching score using original algorithm
   */
  protected calculateAddressMatch(
    foundAddress?: string,
    city?: string,
    state?: string
  ): number {
    if (!foundAddress) return 0;

    let score = 0;
    const addressLower = foundAddress.toLowerCase();

    if (city && addressLower.includes(city.toLowerCase())) {
      score += 0.7;
    }

    if (state && addressLower.includes(state.toLowerCase())) {
      score += 0.3;
    }

    return Math.min(score, 1);
  }

  /**
   * Calculate category matching score using original algorithm
   */
  protected calculateCategoryMatch(
    foundCategories?: string[],
    originalCategory?: string
  ): number {
    if (!foundCategories || foundCategories.length === 0) return 0;
    if (!originalCategory) return 0.5; // Neutral if no category specified

    const categoryLower = originalCategory.toLowerCase();
    const healthcareKeywords = [
      'medical',
      'dental',
      'doctor',
      'physician',
      'clinic',
      'hospital',
      'healthcare',
      'dentist',
      'orthodontist',
      'surgeon',
      'practice',
      'health',
      'medical center',
      'urgent care',
      'dermatology',
      'cardiology',
      'orthopedic',
      'pediatric',
      'family medicine',
      'internal medicine',
    ];

    for (const category of foundCategories) {
      const categoryText = category.toLowerCase();

      // Direct match with original category
      if (categoryText.includes(categoryLower)) {
        return 1;
      }

      // Healthcare-related match
      for (const keyword of healthcareKeywords) {
        if (categoryText.includes(keyword)) {
          return 0.8;
        }
      }
    }

    return 0;
  }

  /**
   * Determine name match type using original algorithm
   */
  protected getNameMatchType(
    score: number
  ): 'exact' | 'fuzzy' | 'partial' | 'none' {
    if (score >= 0.95) return 'exact';
    if (score >= 0.8) return 'fuzzy';
    if (score >= 0.6) return 'partial';
    return 'none';
  }

  /**
   * Check if result is relevant to query using original algorithm
   */
  protected isRelevantResult(resultName: string, queryName: string): boolean {
    const similarity = this.calculateSimilarity(
      this.normalizeBusinessName(resultName),
      this.normalizeBusinessName(queryName)
    );

    return similarity >= (this.platform === 'GOOGLE' ? 0.6 : 0.5); // Lower threshold for Yelp
  }

  /**
   * Normalize phone number to consistent format - matches original
   */
  protected normalizePhoneNumber(phone: string): string {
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
   * Normalize business name for matching - matches original
   */
  protected normalizeBusinessName(name: string): string {
    if (!name) return '';

    return name
      .toLowerCase()
      .replace(/\s+/g, ' ') // Multiple spaces to single
      .replace(/[.,\-_]/g, ' ') // Replace punctuation with spaces
      .replace(
        /\b(inc|llc|corp|corporation|company|co|ltd|limited|pllc|pc|pa|associates|assoc)\b/g,
        ''
      ) // Remove business suffixes
      .replace(/\b(dr|doctor|prof|professor)\b\.?/g, '') // Remove titles
      .trim();
  }

  /**
   * Calculate string similarity using Levenshtein distance - matches original
   */
  protected calculateSimilarity(str1: string, str2: string): number {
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
   * Calculate Levenshtein distance between two strings - matches original
   */
  private levenshteinDistance(str1: string, str2: string): number {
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

  /**
   * Create scraping metadata
   */
  protected createScrapingMetadata(
    searchQuery: string,
    searchUrl: string,
    responseTime: number,
    retryCount = 0
  ): ScrapingMetadata {
    return {
      searchQuery,
      searchUrl,
      responseTime,
      proxyUsed: 'default', // Will be enhanced with actual proxy info
      timestamp: new Date().toISOString(),
      retryCount,
      pageLoadTime: responseTime,
      elementsFound: 0, // Will be set by specific implementations
      domParsingTime: 0, // Will be set by specific implementations
    };
  }

  /**
   * Create error result
   */
  protected createErrorResult(
    code: ScrapingErrorCode,
    message: string,
    details?: any
  ): ScrapingResult {
    const error: ScrapingError = new Error(message) as ScrapingError;
    error.code = code;
    error.platform = this.platform;
    error.retryable = [
      'RATE_LIMITED',
      'NETWORK_ERROR',
      'PAGE_LOAD_TIMEOUT',
    ].includes(code);
    error.proxyRelated = ['PROXY_ERROR', 'BLOCKED_REQUEST'].includes(code);
    error.sessionId = this.sessionId;
    error.details = details || {};

    this.errorCount++;

    return {
      platform: this.platform,
      success: false,
      businessData: {
        name: '',
        address: '',
        phone: '',
        website: '',
        rating: 0,
        reviewCount: 0,
        categories: [],
        businessHours: {},
        coordinates: undefined,
        photos: [],
        description: '',
        priceRange: '',
        verificationStatus: 'unverified',
      },
      confidence: 0,
      matchFactors: {
        nameMatch: {
          score: 0,
          originalName: '',
          foundName: '',
          similarity: 0,
          fuzzyMatch: false,
        },
        locationMatch: {
          score: 0,
          originalLocation: '',
          foundLocation: '',
          distance: undefined,
          stateMatch: false,
          cityMatch: false,
        },
      },
      scrapingMetadata: this.createScrapingMetadata('', '', 0),
      error: message,
    };
  }

  /**
   * Convert simple confidence factors to detailed MatchFactors interface
   */
  protected createMatchFactors(
    confidence: ConfidenceAnalysis,
    originalQuery: SearchQuery,
    foundData: BusinessData
  ): import('../types/actor.types').MatchFactors {
    return {
      nameMatch: {
        score: confidence.factors.nameMatch,
        originalName: originalQuery.businessName,
        foundName: foundData.name,
        similarity: confidence.factors.nameMatch,
        fuzzyMatch: confidence.matchDetails.nameMatchType === 'fuzzy',
      },
      locationMatch: {
        score: confidence.factors.addressMatch,
        originalLocation: `${originalQuery.city}, ${originalQuery.state}`,
        foundLocation: foundData.address || '',
        distance: confidence.matchDetails.addressDistance,
        stateMatch: originalQuery.state ? (foundData.address?.includes(originalQuery.state || '') || false) : false,
        cityMatch: originalQuery.city ? (foundData.address?.includes(originalQuery.city || '') || false) : false,
      },
      phoneMatch: originalQuery.phoneNumber ? {
        score: confidence.factors.phoneMatch,
        originalPhone: originalQuery.phoneNumber,
        foundPhone: foundData.phone || '',
        normalized: confidence.matchDetails.phoneNormalized,
      } : undefined,
      websiteMatch: foundData.website ? {
        score: confidence.factors.websiteMatch,
        domainMatch: 'none' as const,
        verified: false,
      } : undefined,
      categoryMatch: originalQuery.category ? {
        score: confidence.factors.categoryMatch,
        industryAlignment: confidence.factors.categoryMatch > 0.5,
        categories: foundData.categories || [],
      } : undefined,
    };
  }

  /**
   * Sleep utility
   */
  protected async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get session statistics
   */
  public getSessionStats() {
    return {
      sessionId: this.sessionId,
      platform: this.platform,
      requestCount: this.requestCount,
      successCount: this.successCount,
      errorCount: this.errorCount,
      successRate:
        this.requestCount > 0 ? this.successCount / this.requestCount : 0,
      sessionAge: Date.now() - this.startTime,
    };
  }

  /**
   * Cleanup resources
   */
  public async cleanup(): Promise<void> {
    try {
      if (this.page && !this.page.isClosed()) {
        await this.page.close();
      }
    } catch (error) {
      log.warning('Error during page cleanup', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
