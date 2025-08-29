/**
 * Google Places Scraper Service for Apify+Puppeteer
 * Real Google search scraping with healthcare-specific optimizations
 * Port of backend GooglePlacesScraperService to Apify framework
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

export interface GoogleSearchQuery extends SearchQuery {
  searchType: 'places' | 'local';
  useAdvancedOperators: boolean;
}

export class GooglePlacesScraperService extends BaseScraper {
  public platform: 'GOOGLE' = 'GOOGLE';

  constructor(
    browser: Browser,
    page: Page,
    antiDetectionConfig: AntiDetectionConfig
  ) {
    super(browser, page, antiDetectionConfig);
  }

  /**
   * Search for business on Google Places - main entry point
   */
  public async searchBusiness(lead: ProcessingLead): Promise<ScrapingResult> {
    const startTime = Date.now();
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount < maxRetries) {
      try {
        this.requestCount++;

        // Apply request delay with anti-detection
        if (retryCount > 0) {
          await this.sleep(2000 * retryCount); // Exponential backoff
        } else {
          await this.applyRequestDelay();
        }

        // Build search query
        const query = this.buildSearchQuery(lead);
        const searchUrl = this.buildSearchUrl(query);

        log.info(`Google search attempt ${retryCount + 1}/${maxRetries}`, {
          businessName: lead.organization_name,
          searchUrl: searchUrl.substring(0, 100) + '...',
        });

        // Navigate to search URL
        await this.navigateWithRetry(searchUrl);

        // Check for blocking/captcha
        if (await this.isBlocked()) {
          throw new Error(
            'Google has blocked our request - captcha or rate limit detected'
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

        log.info('Google scraper: Successfully scraped business', {
          businessName: businessData.name,
          rating: businessData.rating,
          reviewCount: businessData.reviewCount,
          confidence: confidence.overallScore,
          processingTime: responseTime,
        });

        return {
          platform: 'GOOGLE',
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

        log.warning('Google scraper: Request failed', {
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
  private buildSearchQuery(lead: ProcessingLead): GoogleSearchQuery {
    return {
      businessName: lead.organization_name,
      city: lead.city,
      state: lead.organization_state,
      phoneNumber: lead.organization_phone,
      category: lead.industry,
      zipCode: lead.organization_postal_code,
      searchType: 'places',
      useAdvancedOperators: !!lead.organization_phone,
    };
  }

  /**
   * Build Google search URL with healthcare optimizations - matches original logic
   */
  protected buildSearchUrl(query: GoogleSearchQuery): string {
    const baseUrl = 'https://www.google.com/search';
    const params = new URLSearchParams();

    // Build search query with location
    let searchQuery = query.businessName;

    if (query.city && query.state) {
      searchQuery += ` ${query.city} ${query.state}`;
    } else if (query.city) {
      searchQuery += ` ${query.city}`;
    }

    // Add category/specialty for healthcare
    if (query.category) {
      searchQuery += ` ${query.category}`;
    }

    // Add phone for more precise matching
    if (query.phoneNumber && query.useAdvancedOperators) {
      searchQuery += ` "${this.normalizePhoneNumber(query.phoneNumber)}"`;
    }

    params.set('q', searchQuery);
    params.set('tbm', 'lcl'); // Local search
    params.set('hl', 'en'); // English language
    params.set('gl', 'us'); // US location

    const url = `${baseUrl}?${params.toString()}`;

    log.debug('Google scraper: Built search URL', {
      url: url.length > 100 ? url.substring(0, 100) + '...' : url,
      query: searchQuery,
    });

    return url;
  }

  /**
   * Parse business data from Google search HTML - matches original parsing logic
   */
  protected async parseBusinessData(
    lead: ProcessingLead
  ): Promise<BusinessData | null> {
    try {
      // Wait for search results to load
      await this.page.waitForSelector('[data-ved]', { timeout: 10000 });

      // Look for Google business panel (knowledge panel) first
      const businessPanel = await this.parseBusinessPanel(lead);
      if (businessPanel) {
        return businessPanel;
      }

      // Look for local pack results (maps listings)
      const localPackResult = await this.parseLocalPackResults(lead);
      if (localPackResult) {
        return localPackResult;
      }

      // Look for organic results with business information
      const organicResult = await this.parseOrganicResults(lead);
      if (organicResult) {
        return organicResult;
      }

      return null;
    } catch (error) {
      log.error('Google scraper: Failed to parse HTML', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Parse Google business panel (knowledge panel) - matches original logic
   */
  private async parseBusinessPanel(
    lead: ProcessingLead
  ): Promise<BusinessData | null> {
    try {
      // Look for knowledge panel
      const panel = await this.page.$(
        '[data-attrid="kc:/business/business:phone"]'
      );
      if (!panel) {
        return null;
      }

      const panelContainer = await panel.evaluateHandle((el: Element) => {
        return el.closest('[data-ved]');
      });

      if (!panelContainer) {
        return null;
      }

      const name =
        (await this.safeExtractText(
          '[data-attrid="title"]',
          panelContainer as ElementHandle
        )) ||
        (await this.safeExtractText('h2, h3', panelContainer as ElementHandle));

      if (!name) {
        return null;
      }

      const rating = await this.extractRating(panelContainer as ElementHandle);
      const reviewCount = await this.extractReviewCount(
        panelContainer as ElementHandle
      );
      const address = await this.extractAddress(
        panelContainer as ElementHandle
      );
      const phoneNumber = await this.extractPhoneNumber(
        panelContainer as ElementHandle
      );
      const categories = await this.extractCategories(
        panelContainer as ElementHandle
      );
      const businessHours = await this.extractBusinessHours(
        panelContainer as ElementHandle
      );
      const listingUrl = await this.extractListingUrl(
        panelContainer as ElementHandle
      );

      return {
        name,
        rating: rating || 0,
        reviewCount: reviewCount || 0,
        address: address || '',
        phone: phoneNumber || '',
        website: '', // Will be extracted if needed
        categories: categories || [],
        businessHours: businessHours || {},
        confidence: 0, // Will be calculated later
      };
    } catch (error) {
      log.error('Google scraper: Error parsing business panel', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Parse local pack results (map listings) - matches original logic
   */
  private async parseLocalPackResults(
    lead: ProcessingLead
  ): Promise<BusinessData | null> {
    try {
      const localResults = await this.page.$('[data-ved] [data-cid]');
      if (!localResults) {
        return null;
      }

      const name = await this.safeExtractText(
        '[data-attrid="name"] span, .BNeawe',
        localResults
      );
      if (!name) {
        return null;
      }

      const rating = await this.extractRating(localResults);
      const reviewCount = await this.extractReviewCount(localResults);
      const address = await this.extractAddress(localResults);
      const phoneNumber = await this.extractPhoneNumber(localResults);
      const listingUrl = await this.extractListingUrl(localResults);

      return {
        name,
        rating: rating || 0,
        reviewCount: reviewCount || 0,
        address: address || '',
        phone: phoneNumber || '',
        website: '', // Will be extracted if needed
        categories: [],
        businessHours: {},
        confidence: 0, // Will be calculated later
      };
    } catch (error) {
      log.error('Google scraper: Error parsing local pack', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Parse organic search results - matches original logic
   */
  private async parseOrganicResults(
    lead: ProcessingLead
  ): Promise<BusinessData | null> {
    try {
      // Look for organic results with structured data
      const results = await this.page.$$('[data-ved] h3');

      for (let i = 0; i < Math.min(results.length, 5); i++) {
        const result = results[i];
        const name = await this.safeExtractText('', result);

        if (
          name &&
          this.isRelevantResult(name, lead.organization_name)
        ) {
          const resultContainer = await result.evaluateHandle((el: Element) => {
            return el.closest('[data-ved]');
          });

          const snippet = await this.safeExtractText(
            '[data-snf], .s',
            resultContainer as ElementHandle
          );
          const phoneNumber = snippet
            ? this.extractPhoneFromText(snippet)
            : undefined;
          const address = snippet
            ? this.extractAddressFromText(snippet)
            : undefined;
          const linkElement = await (resultContainer as ElementHandle).$(
            'a[href]'
          );
          const listingUrl = linkElement
            ? await linkElement.evaluate((el: HTMLAnchorElement) => el.href)
            : '';

          return {
            name,
            rating: 0,
            reviewCount: 0,
            address: address || '',
            phone: phoneNumber || '',
            website: '', // Will be extracted if needed
            categories: [],
            businessHours: {},
            confidence: 0, // Will be calculated later
          };
        }
      }

      return null;
    } catch (error) {
      log.error('Google scraper: Error parsing organic results', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Extract rating from element - matches original logic
   */
  private async extractRating(
    element: ElementHandle
  ): Promise<number | undefined> {
    try {
      const ratingText = await this.safeExtractText(
        '[data-attrid="rating"], .Aq14fc, .fTKmHE99XvM',
        element
      );
      if (!ratingText) return undefined;

      const ratingMatch = ratingText.match(/(\d+[.,]\d+)/);
      return ratingMatch
        ? parseFloat(ratingMatch[1].replace(',', '.'))
        : undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract review count from element - matches original logic
   */
  private async extractReviewCount(
    element: ElementHandle
  ): Promise<number | undefined> {
    try {
      const reviewText = await element.evaluate(
        (el: Element) => el.textContent
      );
      if (!reviewText) return undefined;

      const reviewMatch =
        reviewText.match(/\((\d+(?:,\d+)*)\s*reviews?\)/i) ||
        reviewText.match(/(\d+(?:,\d+)*)\s*reviews?/i);
      return reviewMatch
        ? parseInt(reviewMatch[1].replace(/,/g, ''))
        : undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract address from element - matches original logic
   */
  private async extractAddress(
    element: ElementHandle
  ): Promise<string | undefined> {
    try {
      return await this.safeExtractText(
        '[data-attrid="kc:/location/location:address"], .fTKmHE99XvM',
        element
      );
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract phone number from element - matches original logic
   */
  private async extractPhoneNumber(
    element: ElementHandle
  ): Promise<string | undefined> {
    try {
      return await this.safeExtractText(
        '[data-attrid="kc:/business/business:phone"]',
        element
      );
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract categories from element - matches original logic
   */
  private async extractCategories(element: ElementHandle): Promise<string[]> {
    try {
      const categories: string[] = [];
      const categoryElements = await element.$$(
        '[data-attrid="kc:/business/business:category"]'
      );

      for (const categoryEl of categoryElements) {
        const category = await this.safeExtractText('', categoryEl);
        if (category) categories.push(category);
      }

      return categories;
    } catch (error) {
      return [];
    }
  }

  /**
   * Extract business hours from element - matches original logic
   */
  private async extractBusinessHours(
    element: ElementHandle
  ): Promise<BusinessHours | undefined> {
    try {
      const hoursText = await this.safeExtractText(
        '[data-attrid="kc:/business/business:hours"]',
        element
      );
      if (!hoursText) return undefined;

      // Simple parsing - could be enhanced
      return hoursText ? { monday: hoursText } : undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract listing URL from element - matches original logic
   */
  private async extractListingUrl(
    element: ElementHandle
  ): Promise<string | undefined> {
    try {
      const linkElement = await element.$(
        'a[href*="place_id"], a[href*="maps"]'
      );
      if (!linkElement) return undefined;

      return await linkElement.evaluate((el: HTMLAnchorElement) => el.href);
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract phone number from text - matches original logic
   */
  private extractPhoneFromText(text: string): string | undefined {
    const phoneMatch = text.match(/\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
    return phoneMatch ? phoneMatch[0] : undefined;
  }

  /**
   * Extract address from text - matches original logic
   */
  private extractAddressFromText(text: string): string | undefined {
    // Simple address extraction - could be enhanced
    const addressMatch = text.match(
      /\d+\s+[\w\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Place|Pl)/i
    );
    return addressMatch ? addressMatch[0] : undefined;
  }

  /**
   * Check if Google has blocked the request
   */
  private async isBlocked(): Promise<boolean> {
    try {
      // Check for captcha
      const captcha = await this.page.$(
        '#captcha, .g-recaptcha, [data-recaptcha]'
      );
      if (captcha) {
        log.warning('Google captcha detected');
        return true;
      }

      // Check for rate limiting message
      const blockedText = await this.page
        .$eval('body', (body: HTMLBodyElement) => body.textContent || '')
        .catch(() => '');
      const isBlocked =
        blockedText.toLowerCase().includes('unusual traffic') ||
        blockedText.toLowerCase().includes('automated queries') ||
        blockedText.toLowerCase().includes('sorry');

      if (isBlocked) {
        log.warning('Google rate limiting detected');
      }

      return isBlocked;
    } catch (error) {
      return false;
    }
  }

  /**
   * Determine if query is healthcare-related - matches original logic
   */
  private isHealthcareQuery(query: GoogleSearchQuery): boolean {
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
}
