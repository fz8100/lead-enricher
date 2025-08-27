/**
 * Google Places Scraping Service
 * Searches and scrapes Google Places for business information
 */

import { logger } from '../utils/logger';
import { GooglePlacesResult, ProcessingLead, PlatformSearchQuery } from '../types/workflow.types';

interface SearchConfig {
  timeout: number;
  maxRetries: number;
  userAgent: string;
  searchDelayMin: number;
  searchDelayMax: number;
}

export class GooglePlacesService {
  private config: SearchConfig = {
    timeout: 15000,        // 15 seconds (reduced for better throughput)
    maxRetries: 2,         // Reduced retries for faster processing
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    searchDelayMin: 800,   // Reduced delay for healthcare optimization
    searchDelayMax: 2000   // Reduced max delay
  };

  // Performance optimization settings
  private performanceConfig = {
    healthcareFastTrack: true,
    intelligentDelay: true,
    highConfidenceSkip: true,
    concurrentLimit: 3
  };

  /**
   * Search Google Places for multiple leads
   */
  public async searchGooglePlacesForLeads(leads: ProcessingLead[]): Promise<GooglePlacesResult[]> {
    const results: GooglePlacesResult[] = [];
    
    logger.info('Starting Google Places search', { leadCount: leads.length });

    for (const lead of leads) {
      try {
        const result = await this.searchGooglePlacesForLead(lead);
        results.push(result);
        
        // Intelligent delay based on healthcare optimization
        const delay = this.calculateIntelligentDelay(lead, result);
        await this.delay(delay);
        
      } catch (error) {
        logger.error('Google Places search failed for lead', {
          leadId: lead.id,
          organizationName: lead.organizationName,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        results.push({
          leadId: lead.id,
          confidence: 0,
          searchQuery: this.buildSearchQuery(lead),
          timestamp: new Date()
        });
      }
    }

    logger.info('Google Places search completed', {
      totalLeads: leads.length,
      successful: results.filter(r => r.placeId).length,
      failed: results.filter(r => !r.placeId).length
    });

    return results;
  }

  /**
   * Search Google Places for a single lead
   */
  public async searchGooglePlacesForLead(lead: ProcessingLead): Promise<GooglePlacesResult> {
    const searchQuery = this.buildSearchQuery(lead);
    
    logger.debug('Searching Google Places', {
      leadId: lead.id,
      query: searchQuery
    });

    // Try different search strategies
    const searchStrategies = [
      () => this.searchByNameAndLocation(searchQuery),
      () => this.searchByNameAndPhone(searchQuery),
      () => this.searchByNameOnly(searchQuery)
    ];

    for (const strategy of searchStrategies) {
      try {
        const result = await strategy();
        if (result.placeId) {
          return result;
        }
      } catch (error) {
        logger.debug('Search strategy failed, trying next', { error: error instanceof Error ? error.message : 'Unknown' });
        continue;
      }
    }

    return {
      leadId: lead.id,
      confidence: 0,
      searchQuery,
      timestamp: new Date()
    };
  }

  /**
   * Build search query from lead data
   */
  private buildSearchQuery(lead: ProcessingLead): PlatformSearchQuery {
    return {
      businessName: lead.organizationName || lead.name || 'Unknown Business',
      city: lead.city,
      state: lead.organizationState,
      zipCode: lead.organizationPostalCode,
      phone: lead.organizationPhone,
      categories: this.inferCategories(lead)
    };
  }

  /**
   * Infer business categories from industry and title
   */
  private inferCategories(lead: ProcessingLead): string[] {
    const categories: string[] = [];
    
    // Map Apollo industries to Google Places categories
    if (lead.industry) {
      const industry = lead.industry.toLowerCase();
      
      if (industry.includes('medical') || industry.includes('health')) {
        if (industry.includes('hospital')) {
          categories.push('hospital');
        } else if (industry.includes('dental')) {
          categories.push('dentist');
        } else {
          categories.push('doctor', 'medical clinic');
        }
      }
    }

    // Infer from title
    if (lead.title) {
      const title = lead.title.toLowerCase();
      
      if (title.includes('dr.') || title.includes('doctor') || title.includes('md')) {
        categories.push('doctor');
      }
      if (title.includes('dental') || title.includes('dds')) {
        categories.push('dentist');
      }
    }

    return categories.length > 0 ? categories : ['business'];
  }

  /**
   * Search by name and location
   */
  private async searchByNameAndLocation(query: PlatformSearchQuery): Promise<GooglePlacesResult> {
    const searchTerms = [
      query.businessName,
      query.city,
      query.state
    ].filter(Boolean).join(' ');

    return this.performGoogleSearch(query, searchTerms);
  }

  /**
   * Search by name and phone
   */
  private async searchByNameAndPhone(query: PlatformSearchQuery): Promise<GooglePlacesResult> {
    if (!query.phone) {
      return {
        leadId: 0,
        confidence: 0,
        searchQuery: query,
        timestamp: new Date()
      };
    }

    const searchTerms = [
      query.businessName,
      query.phone
    ].filter(Boolean).join(' ');

    return this.performGoogleSearch(query, searchTerms);
  }

  /**
   * Search by name only
   */
  private async searchByNameOnly(query: PlatformSearchQuery): Promise<GooglePlacesResult> {
    return this.performGoogleSearch(query, query.businessName);
  }

  /**
   * Perform the actual Google search
   */
  private async performGoogleSearch(query: PlatformSearchQuery, searchTerms: string): Promise<GooglePlacesResult> {
    const result: GooglePlacesResult = {
      leadId: 0, // Will be set by caller
      confidence: 0,
      searchQuery: query,
      timestamp: new Date()
    };

    try {
      // Construct Google search URL for places
      const encodedQuery = encodeURIComponent(searchTerms);
      const googleUrl = `https://www.google.com/search?q=${encodedQuery}&tbm=lcl`;
      
      logger.debug('Performing Google search', { searchTerms, url: googleUrl });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

      const response = await fetch(googleUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': this.config.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'DNT': '1',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
          'Referer': 'https://www.google.com/'
        }
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        logger.warn('Google search failed', { status: response.status, statusText: response.statusText });
        return result;
      }

      const html = await response.text();
      
      // Parse the search results
      const parsedResult = this.parseGoogleSearchResults(html, query);
      return {
        ...result,
        ...parsedResult,
        confidence: this.calculateConfidence(parsedResult, query)
      };

    } catch (error) {
      logger.error('Google search error', {
        searchTerms,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return result;
    }
  }

  /**
   * Parse Google search results HTML
   */
  private parseGoogleSearchResults(html: string, query: PlatformSearchQuery): Partial<GooglePlacesResult> {
    const result: Partial<GooglePlacesResult> = {};

    try {
      // Extract business name from search results
      const nameMatches = html.match(/<h3[^>]*>([^<]+)<\/h3>/gi);
      if (nameMatches && nameMatches.length > 0) {
        // Clean up the first business name
        const businessName = nameMatches[0].replace(/<[^>]*>/g, '').trim();
        if (businessName && businessName.length > 0 && businessName.length < 100) {
          result.businessName = businessName;
        }
      }

      // Extract rating and review count
      const ratingMatch = html.match(/(\d\.\d)\s*stars?.*?(\d{1,4})\s*reviews?/i);
      if (ratingMatch) {
        result.rating = parseFloat(ratingMatch[1]);
        result.reviewCount = parseInt(ratingMatch[2]);
      }

      // Alternative rating pattern
      if (!result.rating) {
        const altRatingMatch = html.match(/rating.*?(\d\.\d)/i);
        if (altRatingMatch) {
          result.rating = parseFloat(altRatingMatch[1]);
        }
      }

      // Extract address
      const addressMatches = html.match(/(\d+\s+[A-Za-z\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct)\.?[^<]{10,100})/gi);
      if (addressMatches && addressMatches.length > 0) {
        result.address = addressMatches[0].replace(/<[^>]*>/g, '').trim();
      }

      // Extract phone number
      const phoneMatches = html.match(/(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g);
      if (phoneMatches && phoneMatches.length > 0) {
        result.phoneNumber = phoneMatches[0];
      }

      // Extract place ID or listing URL (simplified approach)
      const placeIdMatch = html.match(/place_id[=:]([A-Za-z0-9_-]+)/);
      if (placeIdMatch) {
        result.placeId = placeIdMatch[1];
        result.listingUrl = `https://www.google.com/maps/place/?q=place_id:${placeIdMatch[1]}`;
      }

      // Extract website
      const websiteMatch = html.match(/https?:\/\/[^"'\s<>]+/g);
      if (websiteMatch) {
        // Filter for likely business websites (not Google URLs)
        const businessWebsites = websiteMatch.filter(url => 
          !url.includes('google.com') && 
          !url.includes('maps.') && 
          !url.includes('facebook.com') &&
          !url.includes('yelp.com')
        );
        if (businessWebsites.length > 0) {
          result.website = businessWebsites[0];
        }
      }

      logger.debug('Parsed Google search result', {
        businessName: result.businessName,
        rating: result.rating,
        reviewCount: result.reviewCount,
        hasAddress: !!result.address,
        hasPhone: !!result.phoneNumber,
        hasPlaceId: !!result.placeId
      });

    } catch (error) {
      logger.error('Error parsing Google search results', { error: error instanceof Error ? error.message : 'Unknown' });
    }

    return result;
  }

  /**
   * Calculate confidence score based on matched data
   */
  private calculateConfidence(result: Partial<GooglePlacesResult>, query: PlatformSearchQuery): number {
    let confidence = 0;

    if (!result.businessName) {
      return 0; // No business found
    }

    // Base confidence for finding a business
    confidence = 30;

    // Business name matching
    if (result.businessName && query.businessName) {
      const similarity = this.calculateStringSimilarity(
        result.businessName.toLowerCase(),
        query.businessName.toLowerCase()
      );
      confidence += similarity * 40; // Up to 40 points for name match
    }

    // Phone number matching
    if (result.phoneNumber && query.phone) {
      const phoneMatch = this.normalizePhoneNumber(result.phoneNumber) === 
                        this.normalizePhoneNumber(query.phone);
      if (phoneMatch) {
        confidence += 20; // 20 points for exact phone match
      }
    }

    // Location matching
    if (result.address && (query.city || query.state)) {
      const addressLower = result.address.toLowerCase();
      let locationPoints = 0;
      
      if (query.city && addressLower.includes(query.city.toLowerCase())) {
        locationPoints += 5;
      }
      if (query.state && addressLower.includes(query.state.toLowerCase())) {
        locationPoints += 5;
      }
      
      confidence += locationPoints;
    }

    // Rating and review bonus (indicates established business)
    if (result.rating && result.reviewCount) {
      if (result.rating >= 4.0 && result.reviewCount >= 10) {
        confidence += 5; // Bonus for well-rated businesses
      }
    }

    return Math.min(Math.max(Math.round(confidence), 0), 100);
  }

  /**
   * Calculate string similarity using simple algorithm
   */
  private calculateStringSimilarity(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;
    
    if (len1 === 0 || len2 === 0) return 0;
    
    // Simple similarity: count common words
    const words1 = str1.split(/\s+/).filter(w => w.length > 2);
    const words2 = str2.split(/\s+/).filter(w => w.length > 2);
    
    let matches = 0;
    for (const word1 of words1) {
      if (words2.some(word2 => word2.includes(word1) || word1.includes(word2))) {
        matches++;
      }
    }
    
    return matches / Math.max(words1.length, words2.length);
  }

  /**
   * Normalize phone number for comparison
   */
  private normalizePhoneNumber(phone: string): string {
    return phone.replace(/[^\d]/g, '').replace(/^1/, ''); // Remove all non-digits and leading 1
  }

  /**
   * Add delay between requests
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Concurrent Google Places search for better performance
   */
  public async searchGooglePlacesForLeadsConcurrent(
    leads: ProcessingLead[], 
    concurrentLimit: number = 3
  ): Promise<GooglePlacesResult[]> {
    const startTime = Date.now();
    logger.info('Starting concurrent Google Places search', { 
      leadCount: leads.length,
      concurrentLimit,
      healthcareFastTrack: this.performanceConfig.healthcareFastTrack
    });

    // Process leads in concurrent batches
    const results: GooglePlacesResult[] = [];
    
    const processLead = async (lead: ProcessingLead): Promise<GooglePlacesResult> => {
      try {
        const result = await this.searchGooglePlacesForLead(lead);
        
        // Healthcare fast-track: shorter delays for medical practices
        const isHealthcare = this.isHealthcareEntity(lead);
        const delay = isHealthcare && this.performanceConfig.healthcareFastTrack ? 
          this.config.searchDelayMin * 0.5 : // 50% faster for healthcare
          this.calculateIntelligentDelay(lead, result);
          
        await this.delay(delay);
        return result;
        
      } catch (error) {
        logger.error('Concurrent Google Places search failed', {
          leadId: lead.id,
          organizationName: lead.organizationName,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        return {
          leadId: lead.id,
          confidence: 0,
          searchQuery: this.buildSearchQuery(lead),
          timestamp: new Date()
        };
      }
    };

    // Execute concurrent processing with semaphore control
    for (let i = 0; i < leads.length; i += concurrentLimit) {
      const batch = leads.slice(i, i + concurrentLimit);
      const batchPromises = batch.map(processLead);
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }
    
    const duration = Date.now() - startTime;
    const leadsPerSecond = leads.length / (duration / 1000);
    
    logger.info('Concurrent Google Places search completed', {
      totalLeads: leads.length,
      successful: results.filter(r => r.placeId).length,
      failed: results.filter(r => !r.placeId).length,
      duration: `${(duration / 1000).toFixed(2)}s`,
      processingRate: `${leadsPerSecond.toFixed(2)} leads/sec`,
      projectedHourlyRate: Math.round(leadsPerSecond * 3600)
    });

    return results;
  }

  /**
   * Calculate intelligent delay based on lead type and result confidence
   */
  private calculateIntelligentDelay(lead: ProcessingLead, result: GooglePlacesResult): number {
    let baseDelay = this.config.searchDelayMin;
    
    // Healthcare entities get faster processing
    const isHealthcare = this.isHealthcareEntity(lead);
    if (isHealthcare && this.performanceConfig.healthcareFastTrack) {
      baseDelay *= 0.6; // 40% faster
    }
    
    // High confidence matches can proceed faster
    if (result.confidence > 80 && this.performanceConfig.highConfidenceSkip) {
      baseDelay *= 0.7; // 30% faster for high confidence
    }
    
    // Add randomization
    const randomFactor = 0.5 + Math.random(); // 0.5 to 1.5 multiplier
    return Math.round(baseDelay * randomFactor);
  }

  /**
   * Check if lead is a healthcare entity
   */
  private isHealthcareEntity(lead: ProcessingLead): boolean {
    if (!lead.industry) return false;
    
    const industry = lead.industry.toLowerCase();
    const healthcare = industry.includes('medical') || 
                      industry.includes('health') || 
                      industry.includes('dental') || 
                      industry.includes('hospital') || 
                      industry.includes('clinic');
                      
    const healthcareTitle = lead.title && (
      lead.title.toLowerCase().includes('dr.') ||
      lead.title.toLowerCase().includes('doctor') ||
      lead.title.toLowerCase().includes('md') ||
      lead.title.toLowerCase().includes('dds')
    );
    
    return healthcare || healthcareTitle || false;
  }

  /**
   * Update performance configuration
   */
  public updatePerformanceConfig(config: Partial<typeof this.performanceConfig>): void {
    this.performanceConfig = { ...this.performanceConfig, ...config };
    logger.info('Google Places performance configuration updated', this.performanceConfig);
  }

  /**
   * Get search statistics
   */
  public getSearchStats(results: GooglePlacesResult[]): {
    total: number;
    successful: number;
    failed: number;
    successRate: number;
    averageConfidence: number;
    withRatings: number;
    withReviews: number;
    highConfidence: number;
    mediumConfidence: number;
    lowConfidence: number;
  } {
    const stats = {
      total: results.length,
      successful: results.filter(r => r.placeId || r.businessName).length,
      failed: results.filter(r => !r.placeId && !r.businessName).length,
      successRate: 0,
      averageConfidence: 0,
      withRatings: results.filter(r => r.rating).length,
      withReviews: results.filter(r => r.reviewCount && r.reviewCount > 0).length,
      highConfidence: results.filter(r => r.confidence >= 80).length,
      mediumConfidence: results.filter(r => r.confidence >= 60 && r.confidence < 80).length,
      lowConfidence: results.filter(r => r.confidence >= 30 && r.confidence < 60).length
    };

    stats.successRate = stats.total > 0 ? Math.round((stats.successful / stats.total) * 100) : 0;
    
    const totalConfidence = results.reduce((sum, r) => sum + r.confidence, 0);
    stats.averageConfidence = stats.total > 0 ? Math.round(totalConfidence / stats.total) : 0;

    return stats;
  }
}