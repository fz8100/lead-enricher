/**
 * Yelp Scraper Service
 * Real Yelp business search scraping with pagination and healthcare optimization
 * Enhanced with advanced anti-detection measures
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import { Element } from 'domhandler';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';

import { logger } from '../utils/logger';
import { 
  AntiDetectionManager, 
  DataNormalizer, 
  DEFAULT_ANTI_DETECTION_CONFIG 
} from '../utils/anti-detection';
import { AntiDetectionService, ScrapingContext, ScrapingRequest } from '../services/anti-detection.service';
import {
  YelpScraperService,
  YelpSearchQuery,
  SearchQuery,
  ScrapingResult,
  BusinessData,
  ConfidenceAnalysis,
  MatchDetails,
  ScrapingError,
  BusinessHours
} from '../types/scraping.types';

export class YelpBusinessScraperService implements YelpScraperService {
  private httpClient: AxiosInstance;
  private antiDetection: AntiDetectionManager; // Legacy support
  private cookieJar: CookieJar;
  private antiDetectionService: AntiDetectionService;

  constructor(antiDetectionService?: AntiDetectionService) {
    this.cookieJar = new CookieJar();
    
    // Initialize enhanced anti-detection service
    this.antiDetectionService = antiDetectionService || new AntiDetectionService({
      platformSettings: {
        google: {
          maxRequestsPerMinute: 18,
          respectRobotsTxt: true,
          preferBusinessHours: false
        },
        yelp: {
          maxRequestsPerMinute: 22, // Slightly more permissive for Yelp
          respectRobotsTxt: true,
          preferBusinessHours: false
        }
      },
      healthcareOptimizations: true,
      respectPeakHours: true,
      baseDelay: 3500, // Slightly longer for Yelp
      maxDelay: 10000
    });
    
    // Legacy anti-detection manager for backward compatibility
    this.antiDetection = new AntiDetectionManager(DEFAULT_ANTI_DETECTION_CONFIG);
    
    // Create axios instance with cookie support
    this.httpClient = wrapper(axios.create({
      jar: this.cookieJar,
      timeout: 30000,
      maxRedirects: 5,
      validateStatus: (status) => status < 500, // Don't throw on 4xx errors
    }));

    logger.info('YelpBusinessScraperService: Initialized with enhanced anti-detection', {
      antiDetectionEnabled: !!antiDetectionService,
      healthcareOptimizations: true
    });
  }

  /**
   * Search for business on Yelp
   */
  public async searchBusiness(query: YelpSearchQuery): Promise<ScrapingResult> {
    const startTime = Date.now();
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount < maxRetries) {
      try {
        // Check if session needs refresh
        if (this.antiDetection.shouldRefreshSession()) {
          this.antiDetection.refreshSession();
          this.cookieJar = new CookieJar(); // Fresh cookies
        }

        // Apply request delay
        if (retryCount > 0) {
          await this.antiDetection.applyBackoffDelay(retryCount);
        } else {
          await this.antiDetection.applyRequestDelay();
        }

        // Build search URL and make request
        const searchUrl = this.buildSearchUrl(query);
        const response = await this.makeRequest(searchUrl);

        if (response.status === 429) {
          logger.warn('YelpScraper: Rate limited, applying backoff', {
            retryCount,
            query: query.businessName
          });
          retryCount++;
          continue;
        }

        if (response.status >= 400) {
          logger.warn('YelpScraper: HTTP error response', {
            status: response.status,
            statusText: response.statusText,
            url: searchUrl
          });
          retryCount++;
          continue;
        }

        // Parse the response
        const businessData = await this.parseBusinessData(response.data, query);
        
        if (!businessData) {
          return {
            success: false,
            error: {
              code: 'NO_RESULTS',
              message: 'No matching business found in search results',
              platform: 'YELP',
              isRetryable: false
            },
            retryCount,
            scrapedAt: new Date()
          };
        }

        // Validate and calculate confidence
        const confidence = this.validateResult(businessData, query);
        businessData.confidence = confidence;

        logger.info('YelpScraper: Successfully scraped business', {
          businessName: businessData.businessName,
          rating: businessData.rating,
          reviewCount: businessData.reviewCount,
          confidence: confidence.overallScore,
          processingTime: Date.now() - startTime
        });

        this.antiDetection.incrementRequestCount();

        return {
          success: true,
          data: businessData,
          retryCount,
          scrapedAt: new Date()
        };

      } catch (error) {
        retryCount++;
        logger.error('YelpScraper: Request failed', {
          error: error instanceof Error ? error.message : String(error),
          retryCount,
          query: query.businessName
        });

        if (retryCount >= maxRetries) {
          return {
            success: false,
            error: {
              code: 'NETWORK_ERROR',
              message: error instanceof Error ? error.message : 'Unknown error',
              platform: 'YELP',
              isRetryable: true,
              details: error
            },
            retryCount,
            scrapedAt: new Date()
          };
        }
      }
    }

    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Max retries exceeded',
        platform: 'YELP',
        isRetryable: false
      },
      retryCount: maxRetries,
      scrapedAt: new Date()
    };
  }

  /**
   * Parse business data from Yelp search HTML
   */
  public async parseBusinessData(html: string, query: SearchQuery): Promise<BusinessData | null> {
    try {
      const $ = cheerio.load(html);
      
      // Look for individual business listings
      const businessResults = this.parseBusinessListings($, query);
      if (businessResults.length > 0) {
        // Return the best match
        return this.selectBestMatch(businessResults, query);
      }

      return null;

    } catch (error) {
      logger.error('YelpScraper: Failed to parse HTML', {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Build Yelp search URL
   */
  public buildSearchUrl(query: YelpSearchQuery): string {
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
    
    logger.debug('YelpScraper: Built search URL', { 
      url: url.length > 100 ? url.substring(0, 100) + '...' : url,
      searchTerm
    });
    
    return url;
  }

  /**
   * Validate scraped result and calculate confidence
   */
  public validateResult(data: BusinessData, originalQuery: SearchQuery): ConfidenceAnalysis {
    const factors = {
      nameMatch: this.calculateNameMatch(data.businessName, originalQuery.businessName),
      phoneMatch: this.calculatePhoneMatch(data.phoneNumber, originalQuery.phoneNumber),
      addressMatch: this.calculateAddressMatch(data.address, originalQuery.city, originalQuery.state),
      categoryMatch: this.calculateCategoryMatch(data.categories, originalQuery.category),
      websiteMatch: 0 // Will be calculated if website data available
    };

    const matchDetails: MatchDetails = {
      nameMatchType: this.getNameMatchType(factors.nameMatch),
      phoneNormalized: !!data.phoneNumber && !!originalQuery.phoneNumber,
      categoryRelevance: factors.categoryMatch,
      websiteDomainMatch: false,
      flags: []
    };

    // Calculate overall confidence with healthcare-specific weights for Yelp
    const weights = {
      nameMatch: 0.40, // Higher weight for name on Yelp
      phoneMatch: 0.25, // Important but less available on Yelp
      addressMatch: 0.20, // Geographic validation
      categoryMatch: 0.15, // Yelp has good categories
      websiteMatch: 0.00 // Not used in basic Yelp scraping
    };

    const overallScore = Math.round(
      (factors.nameMatch * weights.nameMatch +
       factors.phoneMatch * weights.phoneMatch +
       factors.addressMatch * weights.addressMatch +
       factors.categoryMatch * weights.categoryMatch) * 100
    );

    // Add flags based on confidence levels
    if (factors.nameMatch < 0.7) {
      matchDetails.flags.push('low_name_confidence');
    }
    if (factors.phoneMatch === 0 && originalQuery.phoneNumber) {
      matchDetails.flags.push('phone_not_available');
    }
    if (factors.addressMatch < 0.5) {
      matchDetails.flags.push('location_mismatch');
    }

    logger.debug('YelpScraper: Calculated confidence', {
      overallScore,
      factors,
      flags: matchDetails.flags
    });

    return {
      overallScore,
      factors,
      matchDetails
    };
  }

  /**
   * Handle pagination for multiple results
   */
  public async handlePagination(html: string): Promise<BusinessData[]> {
    const $ = cheerio.load(html);
    const results: BusinessData[] = [];

    // Parse all business listings on the page
    const listings = this.parseAllBusinessListings($);
    results.push(...listings);

    // Check for next page (basic implementation)
    const nextPageUrl = $('.next-link').attr('href');
    if (nextPageUrl && results.length < 10) { // Limit to reasonable number
      try {
        await this.antiDetection.applyRequestDelay();
        const fullUrl = nextPageUrl.startsWith('http') ? nextPageUrl : `https://www.yelp.com${nextPageUrl}`;
        const nextResponse = await this.makeRequest(fullUrl);
        
        if (nextResponse.status === 200) {
          const nextPageResults = await this.handlePagination(nextResponse.data);
          results.push(...nextPageResults.slice(0, 5)); // Limit results from next page
        }
      } catch (error) {
        logger.error('YelpScraper: Failed to fetch next page', {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return results;
  }

  /**
   * Make HTTP request with anti-detection measures
   */
  private async makeRequest(url: string): Promise<AxiosResponse> {
    const headers = {
      ...this.antiDetection.getBrowserHeaders(),
      'User-Agent': this.antiDetection.getUserAgent(),
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    };

    logger.debug('YelpScraper: Making request', {
      url: url.substring(0, 100) + '...',
      userAgent: headers['User-Agent'].substring(0, 50) + '...'
    });

    return await this.httpClient.get(url, { headers });
  }

  /**
   * Parse business listings from search results
   */
  private parseBusinessListings($: cheerio.CheerioAPI, query: SearchQuery): BusinessData[] {
    const results: BusinessData[] = [];
    
    // Yelp search result selectors (may need updating based on Yelp's current layout)
    const businessItems = $('[data-testid="serp-ia-card"], .searchResult, .search-result');
    
    businessItems.each((index, element) => {
      if (index >= 5) return false; // Limit to first 5 results
      
      try {
        const $item = $(element);
        const businessData = this.extractBusinessFromElement($item);
        
        if (businessData && this.isRelevantResult(businessData.businessName, query.businessName)) {
          results.push(businessData);
        }
      } catch (error) {
        logger.debug('YelpScraper: Error parsing business item', {
          error: error instanceof Error ? error.message : String(error),
          index
        });
      }
      return; // Continue to next item
    });

    return results;
  }

  /**
   * Parse all business listings (for pagination)
   */
  private parseAllBusinessListings($: cheerio.CheerioAPI): BusinessData[] {
    const results: BusinessData[] = [];
    
    const businessItems = $('[data-testid="serp-ia-card"], .searchResult, .search-result');
    
    businessItems.each((index, element) => {
      try {
        const $item = $(element);
        const businessData = this.extractBusinessFromElement($item);
        
        if (businessData) {
          results.push(businessData);
        }
      } catch (error) {
        logger.debug('YelpScraper: Error parsing business item', {
          error: error instanceof Error ? error.message : String(error),
          index
        });
      }
    });

    return results;
  }

  /**
   * Extract business data from a single result element
   */
  private extractBusinessFromElement($item: any): BusinessData | null {
    try {
      // Business name
      const businessName = $item.find('[data-testid="business-name"], h3 a, .business-name a').first().text().trim();
      if (!businessName) return null;

      // Rating
      const ratingElement = $item.find('[role="img"][aria-label*="star"], .rating-large, .i-stars');
      let rating: number | undefined;
      if (ratingElement.length > 0) {
        const ariaLabel = ratingElement.attr('aria-label') || '';
        const ratingMatch = ariaLabel.match(/(\d+(?:\.\d+)?)\s*star/i);
        if (ratingMatch) {
          rating = parseFloat(ratingMatch[1]);
        } else {
          // Try to extract from class names or other attributes
          const ratingText = $item.find('.rating-large, .i-stars').attr('title') || '';
          const ratingMatch2 = ratingText.match(/(\d+(?:\.\d+)?)/);
          if (ratingMatch2) {
            rating = parseFloat(ratingMatch2[1]);
          }
        }
      }

      // Review count
      let reviewCount: number | undefined;
      const reviewText = $item.find('[data-testid="review-count"], .review-count').text();
      const reviewMatch = reviewText.match(/(\d+(?:,\d+)*)/);
      if (reviewMatch) {
        reviewCount = parseInt(reviewMatch[1].replace(/,/g, ''));
      }

      // Address
      const address = $item.find('[data-testid="address"], .address').text().trim() || undefined;

      // Phone number (often not displayed in search results)
      const phoneElement = $item.find('[data-testid="phone"], .biz-phone');
      const phoneNumber = phoneElement.text().trim() || undefined;

      // Categories
      const categories: string[] = [];
      $item.find('[data-testid="categories"], .category-str-list a, .business-categories a').each((_: number, catEl: any) => {
        const category = cheerio.load(catEl).text().trim();
        if (category) categories.push(category);
      });

      // Business URL
      const businessLink = $item.find('[data-testid="business-name"], h3 a, .business-name a').attr('href');
      const listingUrl = businessLink ? (businessLink.startsWith('http') ? businessLink : `https://www.yelp.com${businessLink}`) : '';

      return {
        platform: 'YELP',
        businessName,
        rating,
        reviewCount,
        address,
        phoneNumber,
        categories,
        listingUrl,
        confidence: { overallScore: 0, factors: { nameMatch: 0, phoneMatch: 0, addressMatch: 0, categoryMatch: 0, websiteMatch: 0 }, matchDetails: { nameMatchType: 'none', phoneNormalized: false, categoryRelevance: 0, websiteDomainMatch: false, flags: [] } }
      };

    } catch (error) {
      logger.error('YelpScraper: Error extracting business data', {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Select best match from multiple results
   */
  private selectBestMatch(results: BusinessData[], query: SearchQuery): BusinessData {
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
      const nameScore = this.calculateNameMatch(result.businessName, query.businessName);
      const locationScore = this.calculateAddressMatch(result.address, query.city, query.state);
      const categoryScore = this.calculateCategoryMatch(result.categories, query.category);
      
      const totalScore = nameScore * 0.6 + locationScore * 0.3 + categoryScore * 0.1;
      
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestMatch = result;
      }
    }

    logger.debug('YelpScraper: Selected best match', {
      selectedBusiness: bestMatch.businessName,
      score: bestScore,
      totalResults: results.length
    });

    return bestMatch;
  }

  /**
   * Calculate name matching score
   */
  private calculateNameMatch(foundName: string, originalName: string): number {
    if (!foundName || !originalName) return 0;

    const normalizedFound = DataNormalizer.normalizeBusinessName(foundName);
    const normalizedOriginal = DataNormalizer.normalizeBusinessName(originalName);

    return DataNormalizer.calculateSimilarity(normalizedOriginal, normalizedFound);
  }

  /**
   * Calculate phone matching score
   */
  private calculatePhoneMatch(foundPhone?: string, originalPhone?: string): number {
    if (!foundPhone || !originalPhone) return 0;

    const normalizedFound = DataNormalizer.normalizePhoneNumber(foundPhone);
    const normalizedOriginal = DataNormalizer.normalizePhoneNumber(originalPhone);

    return normalizedFound === normalizedOriginal ? 1 : 0;
  }

  /**
   * Calculate address/location matching score
   */
  private calculateAddressMatch(foundAddress?: string, city?: string, state?: string): number {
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
   * Calculate category matching score for healthcare businesses
   */
  private calculateCategoryMatch(foundCategories?: string[], originalCategory?: string): number {
    if (!foundCategories || foundCategories.length === 0) return 0;
    if (!originalCategory) return 0.5; // Neutral if no category specified

    const categoryLower = originalCategory.toLowerCase();
    const healthcareKeywords = [
      'medical', 'dental', 'doctor', 'physician', 'clinic', 'hospital', 
      'healthcare', 'dentist', 'orthodontist', 'surgeon', 'practice',
      'health', 'medical center', 'urgent care', 'dermatology', 'cardiology',
      'orthopedic', 'pediatric', 'family medicine', 'internal medicine'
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
   * Determine name match type
   */
  private getNameMatchType(score: number): 'exact' | 'fuzzy' | 'partial' | 'none' {
    if (score >= 0.95) return 'exact';
    if (score >= 0.80) return 'fuzzy';
    if (score >= 0.60) return 'partial';
    return 'none';
  }

  /**
   * Check if result is relevant to query
   */
  private isRelevantResult(resultName: string, queryName: string): boolean {
    const similarity = DataNormalizer.calculateSimilarity(
      DataNormalizer.normalizeBusinessName(resultName),
      DataNormalizer.normalizeBusinessName(queryName)
    );

    return similarity >= 0.5; // Lower threshold than Google since Yelp results can be more varied
  }

  /**
   * Determine if query is healthcare-related
   */
  private isHealthcareQuery(query: YelpSearchQuery): boolean {
    const healthcareKeywords = [
      'doctor', 'dr', 'physician', 'medical', 'clinic', 'hospital',
      'dentist', 'dental', 'orthodontist', 'surgeon', 'therapy',
      'therapist', 'psychiatrist', 'psychologist', 'optometrist',
      'dermatologist', 'cardiologist', 'neurologist', 'pediatrician',
      'gynecologist', 'urologist', 'oncologist', 'radiologist',
      'anesthesiologist', 'pathologist', 'emergency', 'urgent care',
      'family practice', 'internal medicine', 'orthopedic', 'plastic surgery',
      'ophthalmologist', 'ent', 'podiatrist', 'chiropractor', 'acupuncture',
      'pharmacy', 'pharmacist', 'nurse practitioner', 'pa', 'physician assistant',
      'healthcare', 'health care', 'medical center', 'health system'
    ];

    const searchText = (
      query.businessName + ' ' + 
      (query.category || '') + ' ' + 
      (query.city || '') + ' ' + 
      (query.state || '')
    ).toLowerCase();

    return healthcareKeywords.some(keyword => 
      searchText.includes(keyword.toLowerCase())
    );
  }

  /**
   * Determine query priority based on context
   */
  private determinePriority(query: YelpSearchQuery): 'low' | 'medium' | 'high' {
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

  /**
   * Get anti-detection service statistics
   */
  public getAntiDetectionStats() {
    return this.antiDetectionService.getStats();
  }

  /**
   * Get anti-detection health status
   */
  public getAntiDetectionHealth() {
    return this.antiDetectionService.getHealthStatus();
  }

  /**
   * Manually rotate session for recovery
   */
  public async rotateSession(): Promise<void> {
    await this.antiDetectionService.rotateSession('yelp');
  }

  /**
   * Reset circuit breaker for Yelp platform
   */
  public resetCircuitBreaker(): void {
    this.antiDetectionService.resetCircuitBreaker('yelp');
  }

  /**
   * Sleep utility
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Update anti-detection configuration
   */
  public updateAntiDetectionConfig(config: any): void {
    this.antiDetectionService.updateConfig(config);
  }

  /**
   * Cleanup resources
   */
  public destroy(): void {
    this.antiDetectionService.destroy();
    logger.info('YelpBusinessScraperService: Cleaned up resources');
  }
}