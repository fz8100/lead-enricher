/**
 * Yelp Scraping Service
 * Searches and scrapes Yelp for business information
 */

import { logger } from '../utils/logger';
import { YelpResult, ProcessingLead, PlatformSearchQuery } from '../types/workflow.types';

interface SearchConfig {
  timeout: number;
  maxRetries: number;
  userAgent: string;
  searchDelayMin: number;
  searchDelayMax: number;
}

export class YelpService {
  private config: SearchConfig = {
    timeout: 15000,        // 15 seconds (reduced for better throughput)
    maxRetries: 2,         // Reduced retries for faster processing
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    searchDelayMin: 1200,  // Reduced delay for healthcare optimization
    searchDelayMax: 3000   // Reduced max delay
  };

  // Performance optimization settings
  private performanceConfig = {
    healthcareFastTrack: true,
    intelligentDelay: true,
    highConfidenceSkip: true,
    concurrentLimit: 3
  };

  /**
   * Search Yelp for multiple leads
   */
  public async searchYelpForLeads(leads: ProcessingLead[]): Promise<YelpResult[]> {
    const results: YelpResult[] = [];
    
    logger.info('Starting Yelp search', { leadCount: leads.length });

    for (const lead of leads) {
      try {
        const result = await this.searchYelpForLead(lead);
        results.push(result);
        
        // Intelligent delay for Yelp with healthcare optimization
        const delay = this.calculateIntelligentDelay(lead, result);
        await this.delay(delay);
        
      } catch (error) {
        logger.error('Yelp search failed for lead', {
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

    logger.info('Yelp search completed', {
      totalLeads: leads.length,
      successful: results.filter(r => r.yelpId).length,
      failed: results.filter(r => !r.yelpId).length
    });

    return results;
  }

  /**
   * Search Yelp for a single lead
   */
  public async searchYelpForLead(lead: ProcessingLead): Promise<YelpResult> {
    const searchQuery = this.buildSearchQuery(lead);
    
    logger.debug('Searching Yelp', {
      leadId: lead.id,
      query: searchQuery
    });

    // Try different search strategies
    const searchStrategies = [
      () => this.searchByNameAndLocationWithCategory(searchQuery),
      () => this.searchByNameAndLocation(searchQuery),
      () => this.searchByNameAndPhone(searchQuery)
    ];

    for (const strategy of searchStrategies) {
      try {
        const result = await strategy();
        if (result.yelpId || result.businessName) {
          return result;
        }
      } catch (error) {
        logger.debug('Yelp search strategy failed, trying next', { error: error instanceof Error ? error.message : 'Unknown' });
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
      categories: this.inferYelpCategories(lead)
    };
  }

  /**
   * Infer Yelp categories from industry and title
   */
  private inferYelpCategories(lead: ProcessingLead): string[] {
    const categories: string[] = [];
    
    // Map Apollo industries to Yelp categories
    if (lead.industry) {
      const industry = lead.industry.toLowerCase();
      
      if (industry.includes('medical') || industry.includes('health')) {
        if (industry.includes('hospital')) {
          categories.push('hospitals');
        } else if (industry.includes('dental')) {
          categories.push('dentists', 'dental');
        } else {
          categories.push('doctors', 'physicians', 'medical');
        }
      }
    }

    // Infer from title
    if (lead.title) {
      const title = lead.title.toLowerCase();
      
      if (title.includes('dr.') || title.includes('doctor') || title.includes('md')) {
        categories.push('doctors', 'physicians');
      }
      if (title.includes('dental') || title.includes('dds')) {
        categories.push('dentists', 'dental');
      }
      if (title.includes('surgeon')) {
        categories.push('surgeons');
      }
    }

    return categories.length > 0 ? categories : ['health', 'medical'];
  }

  /**
   * Search by name, location, and category
   */
  private async searchByNameAndLocationWithCategory(query: PlatformSearchQuery): Promise<YelpResult> {
    const category = query.categories && query.categories.length > 0 ? query.categories[0] : 'health';
    const location = [query.city, query.state].filter(Boolean).join(', ');
    
    if (!location) {
      return this.searchByNameOnly(query);
    }

    const yelpUrl = this.buildYelpSearchUrl(query.businessName, location, category);
    return this.performYelpSearch(query, yelpUrl);
  }

  /**
   * Search by name and location
   */
  private async searchByNameAndLocation(query: PlatformSearchQuery): Promise<YelpResult> {
    const location = [query.city, query.state].filter(Boolean).join(', ');
    
    if (!location) {
      return this.searchByNameOnly(query);
    }

    const yelpUrl = this.buildYelpSearchUrl(query.businessName, location);
    return this.performYelpSearch(query, yelpUrl);
  }

  /**
   * Search by name and phone (if available)
   */
  private async searchByNameAndPhone(query: PlatformSearchQuery): Promise<YelpResult> {
    if (!query.phone) {
      return this.searchByNameOnly(query);
    }

    // Use location from city/state if available for broader search
    const location = [query.city, query.state].filter(Boolean).join(', ') || 'United States';
    const searchTerms = `${query.businessName} ${query.phone}`;
    
    const yelpUrl = this.buildYelpSearchUrl(searchTerms, location);
    return this.performYelpSearch(query, yelpUrl);
  }

  /**
   * Search by name only (least precise)
   */
  private async searchByNameOnly(query: PlatformSearchQuery): Promise<YelpResult> {
    const location = query.state || 'United States';
    const yelpUrl = this.buildYelpSearchUrl(query.businessName, location);
    return this.performYelpSearch(query, yelpUrl);
  }

  /**
   * Build Yelp search URL
   */
  private buildYelpSearchUrl(businessName: string, location: string, category?: string): string {
    const baseUrl = 'https://www.yelp.com/search';
    const params = new URLSearchParams();
    
    // Build search term
    let searchTerm = businessName;
    if (category) {
      searchTerm += ` ${category}`;
    }
    
    params.append('find_desc', searchTerm);
    params.append('find_loc', location);
    
    return `${baseUrl}?${params.toString()}`;
  }

  /**
   * Perform the actual Yelp search
   */
  private async performYelpSearch(query: PlatformSearchQuery, yelpUrl: string): Promise<YelpResult> {
    const result: YelpResult = {
      leadId: 0, // Will be set by caller
      confidence: 0,
      searchQuery: query,
      timestamp: new Date()
    };

    try {
      logger.debug('Performing Yelp search', { url: yelpUrl });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

      const response = await fetch(yelpUrl, {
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
          'Referer': 'https://www.yelp.com/',
          'Cache-Control': 'max-age=0'
        }
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        logger.warn('Yelp search failed', { status: response.status, statusText: response.statusText });
        return result;
      }

      const html = await response.text();
      
      // Parse the search results
      const parsedResult = this.parseYelpSearchResults(html, query);
      return {
        ...result,
        ...parsedResult,
        confidence: this.calculateConfidence(parsedResult, query)
      };

    } catch (error) {
      logger.error('Yelp search error', {
        url: yelpUrl,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return result;
    }
  }

  /**
   * Parse Yelp search results HTML
   */
  private parseYelpSearchResults(html: string, query: PlatformSearchQuery): Partial<YelpResult> {
    const result: Partial<YelpResult> = {};

    try {
      // Extract business name from first search result
      const namePatterns = [
        /<a[^>]*href="\/biz\/[^"]*"[^>]*><span[^>]*>([^<]+)<\/span><\/a>/gi,
        /<h4[^>]*><span[^>]*><a[^>]*>([^<]+)<\/a><\/span><\/h4>/gi,
        /<h3[^>]*><a[^>]*href="\/biz\/[^"]*"[^>]*>([^<]+)<\/a><\/h3>/gi
      ];

      for (const pattern of namePatterns) {
        const nameMatch = html.match(pattern);
        if (nameMatch && nameMatch.length > 0) {
          const businessName = nameMatch[0].replace(/<[^>]*>/g, '').trim();
          if (businessName && businessName.length > 0 && businessName.length < 100) {
            result.businessName = businessName;
            break;
          }
        }
      }

      // Extract Yelp business ID from URL
      const bizIdMatch = html.match(/\/biz\/([^"?]+)/);
      if (bizIdMatch) {
        result.yelpId = bizIdMatch[1];
        result.listingUrl = `https://www.yelp.com/biz/${bizIdMatch[1]}`;
      }

      // Extract rating and review count
      const ratingPatterns = [
        /(\d\.\d)\s*star[s]?.*?(\d{1,4})\s*review[s]?/i,
        /rating.*?(\d\.\d).*?(\d+)\s*review[s]?/i,
        /(\d\.\d).*?(\d+)\s*review[s]?/i
      ];

      for (const pattern of ratingPatterns) {
        const ratingMatch = html.match(pattern);
        if (ratingMatch) {
          result.rating = parseFloat(ratingMatch[1]);
          result.reviewCount = parseInt(ratingMatch[2]);
          break;
        }
      }

      // Extract address
      const addressPatterns = [
        /<p[^>]*address[^>]*>([^<]+)<\/p>/gi,
        /<address[^>]*>([^<]+)<\/address>/gi,
        /(\d+\s+[A-Za-z0-9\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct)\.?[^<]{0,50})/gi
      ];

      for (const pattern of addressPatterns) {
        const addressMatch = html.match(pattern);
        if (addressMatch && addressMatch.length > 0) {
          const address = addressMatch[0].replace(/<[^>]*>/g, '').trim();
          if (address.length > 10 && address.length < 200) {
            result.address = address;
            break;
          }
        }
      }

      // Extract phone number
      const phonePatterns = [
        /(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g,
        /phone[^>]*>([^<]+)</gi
      ];

      for (const pattern of phonePatterns) {
        const phoneMatch = html.match(pattern);
        if (phoneMatch && phoneMatch.length > 0) {
          const phone = phoneMatch[0].replace(/<[^>]*>/g, '').replace(/[^\d\-\(\)\+\s]/g, '').trim();
          if (phone.length >= 10) {
            result.phoneNumber = phone;
            break;
          }
        }
      }

      // Extract categories
      const categoryMatch = html.match(/category[^>]*>([^<]+)</gi);
      if (categoryMatch) {
        result.categories = categoryMatch.map(cat => 
          cat.replace(/<[^>]*>/g, '').replace(/category/i, '').trim()
        ).filter(cat => cat.length > 0).slice(0, 5); // Limit to 5 categories
      }

      // Extract website (if mentioned in business profile)
      const websiteMatch = html.match(/https?:\/\/(?!.*yelp\.com)[^\s"'<>]+/g);
      if (websiteMatch) {
        // Filter for likely business websites
        const businessWebsites = websiteMatch.filter(url => 
          !url.includes('yelp.com') && 
          !url.includes('facebook.com') && 
          !url.includes('instagram.com') &&
          !url.includes('google.com') &&
          url.length < 100
        );
        if (businessWebsites.length > 0) {
          result.website = businessWebsites[0];
        }
      }

      logger.debug('Parsed Yelp search result', {
        businessName: result.businessName,
        yelpId: result.yelpId,
        rating: result.rating,
        reviewCount: result.reviewCount,
        hasAddress: !!result.address,
        hasPhone: !!result.phoneNumber,
        categoryCount: result.categories?.length || 0
      });

    } catch (error) {
      logger.error('Error parsing Yelp search results', { error: error instanceof Error ? error.message : 'Unknown' });
    }

    return result;
  }

  /**
   * Calculate confidence score based on matched data
   */
  private calculateConfidence(result: Partial<YelpResult>, query: PlatformSearchQuery): number {
    let confidence = 0;

    if (!result.businessName) {
      return 0; // No business found
    }

    // Base confidence for finding a business
    confidence = 25;

    // Business name matching
    if (result.businessName && query.businessName) {
      const similarity = this.calculateStringSimilarity(
        result.businessName.toLowerCase(),
        query.businessName.toLowerCase()
      );
      confidence += similarity * 40; // Up to 40 points for name match
    }

    // Phone number matching (very strong signal)
    if (result.phoneNumber && query.phone) {
      const phoneMatch = this.normalizePhoneNumber(result.phoneNumber) === 
                        this.normalizePhoneNumber(query.phone);
      if (phoneMatch) {
        confidence += 25; // 25 points for exact phone match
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
        locationPoints += 3;
      }
      
      confidence += locationPoints;
    }

    // Category matching (healthcare specific)
    if (result.categories && query.categories) {
      for (const resultCat of result.categories) {
        for (const queryCat of query.categories) {
          if (resultCat.toLowerCase().includes(queryCat.toLowerCase()) ||
              queryCat.toLowerCase().includes(resultCat.toLowerCase())) {
            confidence += 3; // Small bonus for category match
            break;
          }
        }
      }
    }

    // Rating and review bonus (indicates established business)
    if (result.rating && result.reviewCount) {
      if (result.rating >= 4.0 && result.reviewCount >= 5) {
        confidence += 5; // Bonus for well-rated businesses
      }
      if (result.reviewCount >= 20) {
        confidence += 2; // Bonus for many reviews (established business)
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
   * Concurrent Yelp search for better performance
   */
  public async searchYelpForLeadsConcurrent(
    leads: ProcessingLead[], 
    concurrentLimit: number = 3
  ): Promise<YelpResult[]> {
    const startTime = Date.now();
    logger.info('Starting concurrent Yelp search', { 
      leadCount: leads.length,
      concurrentLimit,
      healthcareFastTrack: this.performanceConfig.healthcareFastTrack
    });

    // Process leads in concurrent batches
    const results: YelpResult[] = [];
    
    const processLead = async (lead: ProcessingLead): Promise<YelpResult> => {
      try {
        const result = await this.searchYelpForLead(lead);
        
        // Healthcare fast-track: shorter delays for medical practices
        const isHealthcare = this.isHealthcareEntity(lead);
        const delay = isHealthcare && this.performanceConfig.healthcareFastTrack ? 
          this.config.searchDelayMin * 0.6 : // 40% faster for healthcare
          this.calculateIntelligentDelay(lead, result);
          
        await this.delay(delay);
        return result;
        
      } catch (error) {
        logger.error('Concurrent Yelp search failed', {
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
    
    logger.info('Concurrent Yelp search completed', {
      totalLeads: leads.length,
      successful: results.filter(r => r.yelpId).length,
      failed: results.filter(r => !r.yelpId).length,
      duration: `${(duration / 1000).toFixed(2)}s`,
      processingRate: `${leadsPerSecond.toFixed(2)} leads/sec`,
      projectedHourlyRate: Math.round(leadsPerSecond * 3600)
    });

    return results;
  }

  /**
   * Calculate intelligent delay based on lead type and result confidence
   */
  private calculateIntelligentDelay(lead: ProcessingLead, result: YelpResult): number {
    let baseDelay = this.config.searchDelayMin;
    
    // Healthcare entities get faster processing
    const isHealthcare = this.isHealthcareEntity(lead);
    if (isHealthcare && this.performanceConfig.healthcareFastTrack) {
      baseDelay *= 0.7; // 30% faster for healthcare
    }
    
    // High confidence matches can proceed faster
    if (result.confidence > 80 && this.performanceConfig.highConfidenceSkip) {
      baseDelay *= 0.8; // 20% faster for high confidence
    }
    
    // Add randomization but keep Yelp delays slightly higher than Google
    const randomFactor = 0.7 + Math.random() * 0.6; // 0.7 to 1.3 multiplier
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
    logger.info('Yelp performance configuration updated', this.performanceConfig);
  }

  /**
   * Get search statistics
   */
  public getSearchStats(results: YelpResult[]): {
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
      successful: results.filter(r => r.yelpId || r.businessName).length,
      failed: results.filter(r => !r.yelpId && !r.businessName).length,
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