/**
 * Google Places Scraper Service
 * Real Google search scraping with healthcare-specific optimizations
 * Enhanced with advanced anti-detection measures
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import { Element } from 'domhandler';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';
import * as similarity from 'string-similarity';

import { logger } from '../utils/logger';
import { 
  AntiDetectionManager, 
  DataNormalizer, 
  DEFAULT_ANTI_DETECTION_CONFIG 
} from '../utils/anti-detection';
import { AntiDetectionService, ScrapingContext, ScrapingRequest } from '../services/anti-detection.service';
import {
  GoogleScraperService,
  GoogleSearchQuery,
  SearchQuery,
  ScrapingResult,
  BusinessData,
  ConfidenceAnalysis,
  MatchDetails,
  ScrapingError,
  BusinessHours
} from '../types/scraping.types';

export class GooglePlacesScraperService implements GoogleScraperService {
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
          maxRequestsPerMinute: 18, // Conservative for Google
          respectRobotsTxt: true,
          preferBusinessHours: false
        },
        yelp: {
          maxRequestsPerMinute: 25,
          respectRobotsTxt: true,
          preferBusinessHours: false
        }
      },
      healthcareOptimizations: true,
      respectPeakHours: true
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

    logger.info('GooglePlacesScraperService: Initialized with enhanced anti-detection', {
      antiDetectionEnabled: !!antiDetectionService,
      healthcareOptimizations: true
    });
  }

  /**
   * Search for business on Google Places
   */
  public async searchBusiness(query: GoogleSearchQuery): Promise<ScrapingResult> {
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
          logger.warn('GoogleScraper: Rate limited, applying backoff', {
            retryCount,
            query: query.businessName
          });
          retryCount++;
          continue;
        }

        if (response.status >= 400) {
          logger.warn('GoogleScraper: HTTP error response', {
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
              platform: 'GOOGLE',
              isRetryable: false
            },
            retryCount,
            scrapedAt: new Date()
          };
        }

        // Validate and calculate confidence
        const confidence = this.validateResult(businessData, query);
        businessData.confidence = confidence;

        logger.info('GoogleScraper: Successfully scraped business', {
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
        logger.error('GoogleScraper: Request failed', {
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
              platform: 'GOOGLE',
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
        platform: 'GOOGLE',
        isRetryable: false
      },
      retryCount: maxRetries,
      scrapedAt: new Date()
    };
  }

  /**
   * Parse business data from Google search HTML
   */
  public async parseBusinessData(html: string, query: SearchQuery): Promise<BusinessData | null> {
    try {
      const $ = cheerio.load(html);
      
      // Look for Google business panel (right side of search)
      const businessPanel = this.parseBusinessPanel($, query);
      if (businessPanel) {
        return businessPanel;
      }

      // Look for local pack results (maps listings)
      const localPackResult = this.parseLocalPackResults($, query);
      if (localPackResult) {
        return localPackResult;
      }

      // Look for organic results with business information
      const organicResult = this.parseOrganicResults($, query);
      if (organicResult) {
        return organicResult;
      }

      return null;

    } catch (error) {
      logger.error('GoogleScraper: Failed to parse HTML', {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Build Google search URL with healthcare optimizations
   */
  public buildSearchUrl(query: GoogleSearchQuery): string {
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
      searchQuery += ` "${DataNormalizer.normalizePhoneNumber(query.phoneNumber)}"`;
    }

    params.set('q', searchQuery);
    params.set('tbm', 'lcl'); // Local search
    params.set('hl', 'en'); // English language
    params.set('gl', 'us'); // US location
    
    const url = `${baseUrl}?${params.toString()}`;
    
    logger.debug('GoogleScraper: Built search URL', { 
      url: url.length > 100 ? url.substring(0, 100) + '...' : url,
      query: searchQuery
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

    // Calculate overall confidence with healthcare-specific weights
    const weights = {
      nameMatch: 0.35, // High weight for name matching
      phoneMatch: 0.30, // Very important for healthcare
      addressMatch: 0.20, // Geographic validation
      categoryMatch: 0.15, // Healthcare category validation
      websiteMatch: 0.00 // Not used in basic Google scraping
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
      matchDetails.flags.push('phone_mismatch');
    }
    if (factors.addressMatch < 0.5) {
      matchDetails.flags.push('location_mismatch');
    }

    logger.debug('GoogleScraper: Calculated confidence', {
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
   * Make HTTP request with anti-detection measures
   */
  private async makeRequest(url: string): Promise<AxiosResponse> {
    const headers = {
      ...this.antiDetection.getBrowserHeaders(),
      'User-Agent': this.antiDetection.getUserAgent()
    };

    logger.debug('GoogleScraper: Making request', {
      url: url.substring(0, 100) + '...',
      userAgent: headers['User-Agent'].substring(0, 50) + '...'
    });

    return await this.httpClient.get(url, { headers });
  }

  /**
   * Parse Google business panel (knowledge panel)
   */
  private parseBusinessPanel($: cheerio.CheerioAPI, query: SearchQuery): BusinessData | null {
    // Look for knowledge panel
    const panel = $('[data-attrid="kc:/business/business:phone"]').closest('[data-ved]');
    
    if (panel.length === 0) {
      return null;
    }

    try {
      const businessName = panel.find('[data-attrid="title"]').first().text().trim() ||
                          panel.find('h2, h3').first().text().trim();
      
      const rating = this.extractRating(panel as any);
      const reviewCount = this.extractReviewCount(panel as any);
      const address = this.extractAddress(panel as any);
      const phoneNumber = this.extractPhoneNumber(panel as any);
      const categories = this.extractCategories(panel as any);
      const businessHours = this.extractBusinessHours(panel as any);

      if (!businessName) {
        return null;
      }

      return {
        platform: 'GOOGLE',
        businessName,
        rating,
        reviewCount,
        address,
        phoneNumber,
        categories,
        businessHours,
        listingUrl: this.extractListingUrl(panel as any) || '',
        confidence: { overallScore: 0, factors: { nameMatch: 0, phoneMatch: 0, addressMatch: 0, categoryMatch: 0, websiteMatch: 0 }, matchDetails: { nameMatchType: 'none', phoneNormalized: false, categoryRelevance: 0, websiteDomainMatch: false, flags: [] } }
      };

    } catch (error) {
      logger.error('GoogleScraper: Error parsing business panel', {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Parse local pack results (map listings)
   */
  private parseLocalPackResults($: cheerio.CheerioAPI, query: SearchQuery): BusinessData | null {
    const localResults = $('[data-ved] [data-cid]').first();
    
    if (localResults.length === 0) {
      return null;
    }

    try {
      const businessName = localResults.find('[data-attrid="name"] span, .BNeawe').first().text().trim();
      const rating = this.extractRating(localResults);
      const reviewCount = this.extractReviewCount(localResults);
      const address = this.extractAddress(localResults);
      const phoneNumber = this.extractPhoneNumber(localResults);

      if (!businessName) {
        return null;
      }

      return {
        platform: 'GOOGLE',
        businessName,
        rating,
        reviewCount,
        address,
        phoneNumber,
        listingUrl: this.extractListingUrl(localResults) || '',
        confidence: { overallScore: 0, factors: { nameMatch: 0, phoneMatch: 0, addressMatch: 0, categoryMatch: 0, websiteMatch: 0 }, matchDetails: { nameMatchType: 'none', phoneNormalized: false, categoryRelevance: 0, websiteDomainMatch: false, flags: [] } }
      };

    } catch (error) {
      logger.error('GoogleScraper: Error parsing local pack', {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Parse organic search results
   */
  private parseOrganicResults($: cheerio.CheerioAPI, query: SearchQuery): BusinessData | null {
    // Look for organic results with structured data
    const results = $('[data-ved] h3').parent().parent();
    
    for (let i = 0; i < Math.min(results.length, 5); i++) {
      const result = results.eq(i);
      const businessName = result.find('h3').text().trim();
      
      if (businessName && this.isRelevantResult(businessName, query.businessName)) {
        const snippet = result.find('[data-snf]').text() || result.find('.s').text() || '';
        const phoneNumber = this.extractPhoneFromText(snippet);
        const address = this.extractAddressFromText(snippet);
        
        return {
          platform: 'GOOGLE',
          businessName,
          phoneNumber,
          address,
          listingUrl: result.find('a[href]').attr('href') || '',
          confidence: { overallScore: 0, factors: { nameMatch: 0, phoneMatch: 0, addressMatch: 0, categoryMatch: 0, websiteMatch: 0 }, matchDetails: { nameMatchType: 'none', phoneNormalized: false, categoryRelevance: 0, websiteDomainMatch: false, flags: [] } }
        };
      }
    }

    return null;
  }

  /**
   * Extract rating from element
   */
  private extractRating(element: cheerio.Cheerio<Element>): number | undefined {
    const ratingText = element.find('[data-attrid="rating"], .Aq14fc, .fTKmHE99XvM').text();
    const ratingMatch = ratingText.match(/(\d+[.,]\d+)/);
    return ratingMatch ? parseFloat(ratingMatch[1].replace(',', '.')) : undefined;
  }

  /**
   * Extract review count from element
   */
  private extractReviewCount(element: cheerio.Cheerio<Element>): number | undefined {
    const reviewText = element.text();
    const reviewMatch = reviewText.match(/\((\d+(?:,\d+)*)\s*reviews?\)/i) ||
                       reviewText.match(/(\d+(?:,\d+)*)\s*reviews?/i);
    return reviewMatch ? parseInt(reviewMatch[1].replace(/,/g, '')) : undefined;
  }

  /**
   * Extract address from element
   */
  private extractAddress(element: cheerio.Cheerio<Element>): string | undefined {
    const addressElement = element.find('[data-attrid="kc:/location/location:address"], .fTKmHE99XvM').first();
    return addressElement.text().trim() || undefined;
  }

  /**
   * Extract phone number from element
   */
  private extractPhoneNumber(element: cheerio.Cheerio<Element>): string | undefined {
    const phoneElement = element.find('[data-attrid="kc:/business/business:phone"]').first();
    return phoneElement.text().trim() || undefined;
  }

  /**
   * Extract categories from element
   */
  private extractCategories(element: cheerio.Cheerio<Element>): string[] {
    const categories: string[] = [];
    element.find('[data-attrid="kc:/business/business:category"]').each((_, el) => {
      const category = cheerio.load(el).text().trim();
      if (category) categories.push(category);
    });
    return categories;
  }

  /**
   * Extract business hours from element
   */
  private extractBusinessHours(element: cheerio.Cheerio<Element>): BusinessHours | undefined {
    const hoursElement = element.find('[data-attrid="kc:/business/business:hours"]');
    if (hoursElement.length === 0) return undefined;

    const hoursText = hoursElement.text();
    // Simple parsing - could be enhanced
    return hoursText ? { monday: hoursText } : undefined;
  }

  /**
   * Extract listing URL from element
   */
  private extractListingUrl(element: cheerio.Cheerio<Element>): string | undefined {
    const link = element.find('a[href*="place_id"], a[href*="maps"]').first();
    return link.attr('href') || undefined;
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
   * Calculate category matching score
   */
  private calculateCategoryMatch(foundCategories?: string[], originalCategory?: string): number {
    if (!foundCategories || foundCategories.length === 0) return 0;
    if (!originalCategory) return 0.5; // Neutral if no category specified

    const categoryLower = originalCategory.toLowerCase();
    const relevantTerms = ['medical', 'dental', 'doctor', 'clinic', 'hospital', 'healthcare', 'physician'];

    for (const category of foundCategories) {
      const categoryText = category.toLowerCase();
      
      // Direct match
      if (categoryText.includes(categoryLower)) {
        return 1;
      }

      // Healthcare-related match
      for (const term of relevantTerms) {
        if (categoryText.includes(term)) {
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

    return similarity >= 0.6;
  }

  /**
   * Extract phone number from text
   */
  private extractPhoneFromText(text: string): string | undefined {
    const phoneMatch = text.match(/\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
    return phoneMatch ? phoneMatch[0] : undefined;
  }

  /**
   * Extract address from text
   */
  private extractAddressFromText(text: string): string | undefined {
    // Simple address extraction - could be enhanced
    const addressMatch = text.match(/\d+\s+[\w\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Place|Pl)/i);
    return addressMatch ? addressMatch[0] : undefined;
  }

  /**
   * Determine if query is healthcare-related
   */
  private isHealthcareQuery(query: GoogleSearchQuery): boolean {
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
  private determinePriority(query: GoogleSearchQuery): 'low' | 'medium' | 'high' {
    // High priority for exact matches with phone numbers
    if (query.phoneNumber && query.useAdvancedOperators) {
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
    await this.antiDetectionService.rotateSession('google');
  }

  /**
   * Reset circuit breaker for Google platform
   */
  public resetCircuitBreaker(): void {
    this.antiDetectionService.resetCircuitBreaker('google');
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
    logger.info('GooglePlacesScraperService: Cleaned up resources');
  }
}