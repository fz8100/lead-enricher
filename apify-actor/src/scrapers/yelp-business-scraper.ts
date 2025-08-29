/**
 * Yelp Business Scraper Service for Apify+Puppeteer
 * Real Yelp business search scraping with pagination and healthcare optimization
 * Port of backend YelpBusinessScraperService to Apify framework
 */

import { Page, Browser, ElementHandle } from 'puppeteer';
import { Actor } from 'apify';
import { Log } from '@apify/log';

const log = new Log();
import {
  BaseScraper,
  SearchQuery,
  ConfidenceAnalysis,
  BusinessHours,
} from './base-scraper';
import {
  ScrapingResult,
  ScrapingMetadata,
  AntiDetectionConfig,
} from '../types/scraping.types';
import { ProcessingLead, BusinessData } from '../types/actor.types';

export interface YelpSearchQuery extends SearchQuery {
  priceLevel?: 1 | 2 | 3 | 4;
  radius?: number; // miles
  openNow?: boolean;
}

export class YelpBusinessScraperService extends BaseScraper {
  public platform: 'YELP' = 'YELP';

  constructor(
    browser: Browser,
    page: Page,
    antiDetectionConfig: AntiDetectionConfig
  ) {
    super(browser, page, antiDetectionConfig);
  }

  /**
   * Search for business on Yelp - main entry point
   */
  public async searchBusiness(lead: ProcessingLead): Promise<ScrapingResult> {
    const startTime = Date.now();
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount < maxRetries) {
      try {
        this.requestCount++;

        // Apply request delay with anti-detection (slightly longer for Yelp)
        if (retryCount > 0) {
          await this.sleep(3000 * retryCount); // Exponential backoff
        } else {
          await this.applyRequestDelay();
          await this.sleep(500); // Extra delay for Yelp
        }

        // Build search query
        const query = this.buildSearchQuery(lead);
        const searchUrl = this.buildSearchUrl(query);

        log.info(`Yelp search attempt ${retryCount + 1}/${maxRetries}`, {
          businessName: lead.organization_name,
          searchUrl: searchUrl.substring(0, 100) + '...',
        });

        // Navigate to search URL
        await this.navigateWithRetry(searchUrl);

        // Check for blocking/captcha
        if (await this.isBlocked()) {
          throw new Error(
            'Yelp has blocked our request - captcha or rate limit detected'
          );
        }

        // Parse business data
        const businessData = await this.parseBusinessData(lead);

        if (!businessData) {
          return this.createErrorResult(
            'ELEMENT_NOT_FOUND',
            'No matching business found in search results'
          );
        }

        // Validate and calculate confidence
        const confidence = this.validateResult(businessData, query);
        const responseTime = Date.now() - startTime;

        this.successCount++;

        log.info('Yelp scraper: Successfully scraped business', {
          businessName: businessData.name,
          rating: businessData.rating,
          reviewCount: businessData.reviewCount,
          confidence: confidence.overallScore,
          processingTime: responseTime,
        });

        return {
          platform: 'YELP',
          success: true,
          businessData: {
            ...businessData,
            confidence: confidence.overallScore,
          },
          confidence: confidence.overallScore,
          matchFactors: this.createMatchFactors(confidence, query, businessData),
          scrapingMetadata: this.createScrapingMetadata(
            query.businessName,
            searchUrl,
            responseTime,
            retryCount
          ),
        };
      } catch (error) {
        retryCount++;
        this.errorCount++;

        log.warning('Yelp scraper: Request failed', {
          error: error instanceof Error ? error.message : String(error),
          retryCount,
          businessName: lead.organization_name,
        });

        if (retryCount >= maxRetries) {
          return this.createErrorResult(
            'NETWORK_ERROR',
            error instanceof Error ? error.message : 'Unknown error',
            { originalError: error, retryCount }
          );
        }
      }
    }

    return this.createErrorResult('NETWORK_ERROR', 'Max retries exceeded', {
      retryCount: maxRetries,
    });
  }

  /**
   * Build search query from lead data
   */
  private buildSearchQuery(lead: ProcessingLead): YelpSearchQuery {
    return {
      businessName: lead.organization_name,
      city: lead.city,
      state: lead.organization_state,
      phoneNumber: lead.organization_phone,
      category: lead.industry,
      zipCode: lead.organization_postal_code,
    };
  }

  /**
   * Build Yelp search URL - matches original logic
   */
  protected buildSearchUrl(query: YelpSearchQuery): string {
    const baseUrl = 'https://www.yelp.com/search';
    const params = new URLSearchParams();

    // Build search term
    let searchTerm = query.businessName;
    if (query.category) {
      searchTerm += ` ${query.category}`;
    }

    params.set('find_desc', searchTerm);

    // Location
    if (query.city && query.state) {
      params.set('find_loc', `${query.city}, ${query.state}`);
    } else if (query.city) {
      params.set('find_loc', query.city);
    }

    // Additional filters
    if (query.priceLevel) {
      params.set('attrs', `RestaurantsPriceRange2.${query.priceLevel}`);
    }

    if (query.radius) {
      const radiusMeters = Math.round(query.radius * 1609.34); // Convert miles to meters
      params.set('radius', radiusMeters.toString());
    }

    if (query.openNow) {
      params.set('open_now', 'true');
    }

    const url = `${baseUrl}?${params.toString()}`;

    log.debug('Yelp scraper: Built search URL', {
      url: url.length > 100 ? url.substring(0, 100) + '...' : url,
      searchTerm,
    });

    return url;
  }

  /**
   * Parse business data from Yelp search HTML - matches original parsing logic
   */
  protected async parseBusinessData(
    lead: ProcessingLead
  ): Promise<BusinessData | null> {
    try {
      // Wait for search results to load
      await this.page.waitForSelector(
        '[data-testid="serp-ia-card"], .searchResult, .search-result',
        { timeout: 10000 }
      );

      // Look for individual business listings
      const businessResults = await this.parseBusinessListings(lead);
      if (businessResults.length > 0) {
        // Return the best match
        return this.selectBestMatch(
          businessResults,
          this.buildSearchQuery(lead)
        );
      }

      return null;
    } catch (error) {
      log.error('Yelp scraper: Failed to parse HTML', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Parse business listings from search results - matches original logic
   */
  private async parseBusinessListings(
    lead: ProcessingLead
  ): Promise<BusinessData[]> {
    const results: BusinessData[] = [];

    try {
      // Yelp search result selectors (may need updating based on Yelp's current layout)
      const businessItems = await this.page.$$(
        '[data-testid="serp-ia-card"], .searchResult, .search-result'
      );

      for (let i = 0; i < Math.min(businessItems.length, 5); i++) {
        const businessData = await this.extractBusinessFromElement(
          businessItems[i]
        );

        if (
          businessData &&
          this.isRelevantResult(
            businessData.name,
            lead.organization_name
          )
        ) {
          results.push(businessData);
        }
      }

      return results;
    } catch (error) {
      log.error('Yelp scraper: Error parsing business listings', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * Extract business data from a single result element - matches original logic
   */
  private async extractBusinessFromElement(
    element: ElementHandle
  ): Promise<BusinessData | null> {
    try {
      // Business name
      const name = await this.safeExtractText(
        '[data-testid="business-name"], h3 a, .business-name a',
        element
      );
      if (!name) return null;

      // Rating
      let rating: number | undefined;
      const ratingElement = await element.$(
        '[role="img"][aria-label*="star"], .rating-large, .i-stars'
      );
      if (ratingElement) {
        const ariaLabel = await ratingElement.evaluate(
          (el: Element) => el.getAttribute('aria-label') || ''
        );
        const ratingMatch = ariaLabel.match(/(\d+(?:\.\d+)?)\s*star/i);
        if (ratingMatch) {
          rating = parseFloat(ratingMatch[1]);
        } else {
          // Try to extract from class names or other attributes
          const ratingText = await this.safeExtractText(
            '.rating-large, .i-stars',
            element
          );
          const ratingMatch2 = ratingText?.match(/(\d+(?:\.\d+)?)/);
          if (ratingMatch2) {
            rating = parseFloat(ratingMatch2[1]);
          }
        }
      }

      // Review count
      let reviewCount: number | undefined;
      const reviewText = await this.safeExtractText(
        '[data-testid="review-count"], .review-count',
        element
      );
      if (reviewText) {
        const reviewMatch = reviewText.match(/(\d+(?:,\d+)*)/);
        if (reviewMatch) {
          reviewCount = parseInt(reviewMatch[1].replace(/,/g, ''));
        }
      }

      // Address
      const address = await this.safeExtractText(
        '[data-testid="address"], .address',
        element
      );

      // Phone number (often not displayed in search results)
      const phoneNumber = await this.safeExtractText(
        '[data-testid="phone"], .biz-phone',
        element
      );

      // Categories
      const categories: string[] = [];
      const categoryElements = await element.$$(
        '[data-testid="categories"], .category-str-list a, .business-categories a'
      );
      for (const catEl of categoryElements) {
        const category = await this.safeExtractText('', catEl);
        if (category) categories.push(category);
      }

      // Business URL
      const businessLink = await element.$(
        '[data-testid="business-name"], h3 a, .business-name a'
      );
      let listingUrl = '';
      if (businessLink) {
        const href = await businessLink.evaluate(
          (el: HTMLAnchorElement) => el.href
        );
        listingUrl =
          href && href.startsWith('http')
            ? href
            : `https://www.yelp.com${href}`;
      }

      return {
        name,
        rating: rating || 0,
        reviewCount: reviewCount || 0,
        address: address || '',
        phone: phoneNumber || '',
        website: '', // Will be extracted if needed
        categories: categories,
        businessHours: {},
        confidence: 0, // Will be calculated later
      };
    } catch (error) {
      log.error('Yelp scraper: Error extracting business data', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Select best match from multiple results - matches original logic
   */
  private selectBestMatch(
    results: BusinessData[],
    query: YelpSearchQuery
  ): BusinessData {
    if (results.length === 0) {
      throw new Error('No results to select from');
    }

    if (results.length === 1) {
      return results[0];
    }

    // Score each result
    let bestMatch = results[0];
    let bestScore = 0;

    for (const result of results) {
      const nameScore = this.calculateNameMatch(
        result.name,
        query.businessName
      );
      const locationScore = this.calculateAddressMatch(
        result.address,
        query.city,
        query.state
      );
      const categoryScore = this.calculateCategoryMatch(
        result.categories,
        query.category
      );

      const totalScore =
        nameScore * 0.6 + locationScore * 0.3 + categoryScore * 0.1;

      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestMatch = result;
      }
    }

    log.debug('Yelp scraper: Selected best match', {
      selectedBusiness: bestMatch.name,
      score: bestScore,
      totalResults: results.length,
    });

    return bestMatch;
  }

  /**
   * Handle pagination for multiple results - matches original logic
   */
  public async handlePagination(): Promise<BusinessData[]> {
    const results: BusinessData[] = [];

    try {
      // Parse all business listings on current page
      const listings = await this.parseAllBusinessListings();
      results.push(...listings);

      // Check for next page (basic implementation)
      const nextPageElement = await this.page.$('.next-link');
      if (nextPageElement && results.length < 10) {
        // Limit to reasonable number
        try {
          await this.applyRequestDelay();

          const nextPageUrl = await nextPageElement.evaluate(
            (el) => (el as HTMLAnchorElement).href
          ) as string;
          const fullUrl = nextPageUrl.startsWith('http')
            ? nextPageUrl
            : `https://www.yelp.com${nextPageUrl}`;

          await this.navigateWithRetry(fullUrl);

          const nextPageResults = await this.handlePagination();
          results.push(...nextPageResults.slice(0, 5)); // Limit results from next page
        } catch (error) {
          log.error('Yelp scraper: Failed to fetch next page', {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return results;
    } catch (error) {
      log.error('Yelp scraper: Error in pagination', {
        error: error instanceof Error ? error.message : String(error),
      });
      return results;
    }
  }

  /**
   * Parse all business listings (for pagination) - matches original logic
   */
  private async parseAllBusinessListings(): Promise<BusinessData[]> {
    const results: BusinessData[] = [];

    try {
      const businessItems = await this.page.$$(
        '[data-testid="serp-ia-card"], .searchResult, .search-result'
      );

      for (let i = 0; i < businessItems.length; i++) {
        const businessData = await this.extractBusinessFromElement(
          businessItems[i]
        );

        if (businessData) {
          results.push(businessData);
        }
      }

      return results;
    } catch (error) {
      log.error('Yelp scraper: Error parsing all business listings', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * Calculate category matching score for healthcare businesses - matches original logic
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
   * Check if Yelp has blocked the request
   */
  private async isBlocked(): Promise<boolean> {
    try {
      // Check for captcha
      const captcha = await this.page.$(
        '.captcha, .g-recaptcha, [data-recaptcha]'
      );
      if (captcha) {
        log.warning('Yelp captcha detected');
        return true;
      }

      // Check for rate limiting message
      const blockedText = await this.page
        .$eval('body', (body: HTMLBodyElement) => body.textContent || '')
        .catch(() => '');
      const isBlocked =
        blockedText.toLowerCase().includes('unusual activity') ||
        blockedText.toLowerCase().includes('automated') ||
        blockedText.toLowerCase().includes('blocked');

      if (isBlocked) {
        log.warning('Yelp rate limiting detected');
      }

      return isBlocked;
    } catch (error) {
      return false;
    }
  }

  /**
   * Determine if query is healthcare-related - matches original logic
   */
  private isHealthcareQuery(query: YelpSearchQuery): boolean {
    const healthcareKeywords = [
      'doctor',
      'dr',
      'physician',
      'medical',
      'clinic',
      'hospital',
      'dentist',
      'dental',
      'orthodontist',
      'surgeon',
      'therapy',
      'therapist',
      'psychiatrist',
      'psychologist',
      'optometrist',
      'dermatologist',
      'cardiologist',
      'neurologist',
      'pediatrician',
      'gynecologist',
      'urologist',
      'oncologist',
      'radiologist',
      'anesthesiologist',
      'pathologist',
      'emergency',
      'urgent care',
      'family practice',
      'internal medicine',
      'orthopedic',
      'plastic surgery',
      'ophthalmologist',
      'ent',
      'podiatrist',
      'chiropractor',
      'acupuncture',
      'pharmacy',
      'pharmacist',
      'nurse practitioner',
      'pa',
      'physician assistant',
      'healthcare',
      'health care',
      'medical center',
      'health system',
    ];

    const searchText = (
      query.businessName +
      ' ' +
      (query.category || '') +
      ' ' +
      (query.city || '') +
      ' ' +
      (query.state || '')
    ).toLowerCase();

    return healthcareKeywords.some(keyword =>
      searchText.includes(keyword.toLowerCase())
    );
  }

  /**
   * Determine query priority based on context - matches original logic
   */
  private _determinePriority(
    query: YelpSearchQuery
  ): 'low' | 'medium' | 'high' {
    // High priority for exact matches with phone numbers
    if (query.phoneNumber) {
      return 'high';
    }

    // Medium priority for healthcare queries
    if (this.isHealthcareQuery(query)) {
      return 'medium';
    }

    // Low priority for general queries
    return 'low';
  }
}
