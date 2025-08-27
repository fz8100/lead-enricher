/**
 * Business Matching Service
 * Matches scraped business data with Apollo leads using multi-factor confidence scoring
 */

import { logger } from '../utils/logger';
import { 
  BusinessMatch, 
  ProcessingLead, 
  GooglePlacesResult, 
  YelpResult,
  MatchingFactors 
} from '../types/workflow.types';

interface MatchingConfig {
  confidenceThresholds: {
    high: number;      // 85-100: Auto-accept
    medium: number;    // 70-84: Accept with logging
    low: number;       // 50-69: Flag for manual review
  };
  weights: {
    phoneMatch: number;      // 40%
    nameMatch: number;       // 25%
    addressMatch: number;    // 20%
    websiteMatch: number;    // 15%
    categoryMatch: number;   // 10% (bonus)
  };
  fuzzyMatchThreshold: number; // 0.75 = 75% similarity required
}

export class BusinessMatchingService {
  private config: MatchingConfig = {
    confidenceThresholds: {
      high: 85,
      medium: 70,
      low: 50
    },
    weights: {
      phoneMatch: 40,
      nameMatch: 25,
      addressMatch: 20,
      websiteMatch: 15,
      categoryMatch: 10
    },
    fuzzyMatchThreshold: 0.75
  };

  /**
   * Match leads with Google Places and Yelp results
   */
  public async matchBusinesses(
    leads: ProcessingLead[],
    googleResults: GooglePlacesResult[],
    yelpResults: YelpResult[]
  ): Promise<BusinessMatch[]> {
    const matches: BusinessMatch[] = [];
    
    logger.info('Starting business matching', {
      leadCount: leads.length,
      googleResultCount: googleResults.length,
      yelpResultCount: yelpResults.length
    });

    for (const lead of leads) {
      try {
        // Find corresponding results for this lead
        const googleResult = googleResults.find(g => g.leadId === lead.id);
        const yelpResult = yelpResults.find(y => y.leadId === lead.id);

        // Create matches for each platform
        if (googleResult && (googleResult.placeId || googleResult.businessName)) {
          const googleMatch = await this.createBusinessMatch(lead, googleResult, undefined);
          matches.push(googleMatch);
        }

        if (yelpResult && (yelpResult.yelpId || yelpResult.businessName)) {
          const yelpMatch = await this.createBusinessMatch(lead, undefined, yelpResult);
          matches.push(yelpMatch);
        }

        // If we have both results, we could create a combined match
        // For now, we'll keep them separate for better granular analysis

      } catch (error) {
        logger.error('Business matching failed for lead', {
          leadId: lead.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    logger.info('Business matching completed', {
      totalMatches: matches.length,
      googleMatches: matches.filter(m => m.platform === 'GOOGLE').length,
      yelpMatches: matches.filter(m => m.platform === 'YELP').length,
      highConfidence: matches.filter(m => m.confidenceLevel === 'high').length,
      mediumConfidence: matches.filter(m => m.confidenceLevel === 'medium').length,
      lowConfidence: matches.filter(m => m.confidenceLevel === 'low').length,
      needsReview: matches.filter(m => m.requiresManualReview).length
    });

    return matches;
  }

  /**
   * Create a business match for a single platform
   */
  private async createBusinessMatch(
    lead: ProcessingLead,
    googleResult?: GooglePlacesResult,
    yelpResult?: YelpResult
  ): Promise<BusinessMatch> {
    const platform = googleResult ? 'GOOGLE' : 'YELP';
    const platformResult = googleResult || yelpResult!;

    // Calculate matching factors
    const matchingFactors = this.calculateMatchingFactors(lead, googleResult, yelpResult);
    
    // Calculate overall confidence
    const overallConfidence = this.calculateOverallConfidence(matchingFactors);
    
    // Determine confidence level
    const confidenceLevel = this.determineConfidenceLevel(overallConfidence);
    
    // Determine if manual review is required
    const requiresManualReview = this.requiresManualReview(matchingFactors, overallConfidence);
    
    // Determine matching strategy used
    const matchStrategy = this.determineMatchStrategy(matchingFactors);
    
    // Generate validation flags
    const validationFlags = this.generateValidationFlags(matchingFactors, lead, platformResult);

    const businessMatch: BusinessMatch = {
      leadId: lead.id,
      platform,
      googleResult,
      yelpResult,
      matchingFactors,
      overallConfidence,
      confidenceLevel,
      requiresManualReview,
      matchStrategy,
      validationFlags,
      timestamp: new Date()
    };

    logger.debug('Business match created', {
      leadId: lead.id,
      platform,
      confidence: overallConfidence,
      confidenceLevel,
      strategy: matchStrategy,
      flagCount: validationFlags.length,
      requiresReview: requiresManualReview
    });

    return businessMatch;
  }

  /**
   * Calculate matching factors for all comparison points
   */
  private calculateMatchingFactors(
    lead: ProcessingLead,
    googleResult?: GooglePlacesResult,
    yelpResult?: YelpResult
  ): MatchingFactors {
    const platformResult = googleResult || yelpResult!;
    const factors: MatchingFactors = {};

    // Phone number matching
    if (lead.organizationPhone && platformResult.phoneNumber) {
      factors.phoneMatch = this.calculatePhoneMatch(lead.organizationPhone, platformResult.phoneNumber);
    }

    // Business name matching
    if (lead.organizationName && platformResult.businessName) {
      factors.nameMatch = this.calculateNameMatch(lead.organizationName, platformResult.businessName);
    }

    // Address matching
    if ((lead.city || lead.organizationState) && platformResult.address) {
      factors.addressMatch = this.calculateAddressMatch(lead, platformResult.address);
    }

    // Website matching
    if (lead.domain && platformResult.website) {
      factors.websiteMatch = this.calculateWebsiteMatch(lead.domain, platformResult.website);
    }

    // Category matching
    if (lead.industry && platformResult.categories) {
      factors.categoryMatch = this.calculateCategoryMatch(lead.industry, platformResult.categories);
    }

    return factors;
  }

  /**
   * Calculate phone number match score
   */
  private calculatePhoneMatch(apolloPhone: string, platformPhone: string): MatchingFactors['phoneMatch'] {
    const normalizedApollo = this.normalizePhoneNumber(apolloPhone);
    const normalizedPlatform = this.normalizePhoneNumber(platformPhone);

    const exactMatch = normalizedApollo === normalizedPlatform;
    const similarity = exactMatch ? 1.0 : this.calculatePhoneSimilarity(normalizedApollo, normalizedPlatform);

    return {
      score: Math.round(similarity * 100),
      originalPhone: apolloPhone,
      foundPhone: platformPhone,
      normalized: true,
      similarity: similarity
    };
  }

  /**
   * Calculate business name match score
   */
  private calculateNameMatch(apolloName: string, platformName: string): MatchingFactors['nameMatch'] {
    const cleanApollo = this.cleanBusinessName(apolloName);
    const cleanPlatform = this.cleanBusinessName(platformName);

    const exactMatch = cleanApollo.toLowerCase() === cleanPlatform.toLowerCase();
    const fuzzyScore = this.calculateFuzzyMatch(cleanApollo, cleanPlatform);
    const healthcarePatterns = this.hasHealthcarePatterns(apolloName, platformName);

    let score = fuzzyScore * 100;
    
    // Bonus for exact matches
    if (exactMatch) {
      score = 100;
    }
    
    // Bonus for healthcare-specific patterns
    if (healthcarePatterns) {
      score += 5;
    }

    return {
      score: Math.min(Math.round(score), 100),
      originalName: apolloName,
      foundName: platformName,
      fuzzyScore: fuzzyScore,
      healthcarePatterns: healthcarePatterns,
      exactMatch: exactMatch
    };
  }

  /**
   * Calculate address/location match score
   */
  private calculateAddressMatch(lead: ProcessingLead, platformAddress: string): MatchingFactors['addressMatch'] {
    const apolloAddress = [lead.city, lead.organizationState, lead.organizationPostalCode]
      .filter(Boolean)
      .join(', ');

    const cleanAddress = platformAddress.toLowerCase();
    let score = 0;
    let zipMatch = false;
    let cityMatch = false;
    let stateMatch = false;

    // Check city match
    if (lead.city && cleanAddress.includes(lead.city.toLowerCase())) {
      cityMatch = true;
      score += 40;
    }

    // Check state match
    if (lead.organizationState && cleanAddress.includes(lead.organizationState.toLowerCase())) {
      stateMatch = true;
      score += 30;
    }

    // Check ZIP code match
    if (lead.organizationPostalCode && cleanAddress.includes(lead.organizationPostalCode)) {
      zipMatch = true;
      score += 30;
    }

    return {
      score: Math.min(score, 100),
      originalAddress: apolloAddress,
      foundAddress: platformAddress,
      distanceKm: undefined, // Could implement geolocation distance calculation
      zipCodeMatch: zipMatch,
      cityMatch: cityMatch,
      stateMatch: stateMatch
    };
  }

  /**
   * Calculate website domain match score
   */
  private calculateWebsiteMatch(apolloDomain: string, platformWebsite: string): MatchingFactors['websiteMatch'] {
    try {
      const platformUrl = new URL(platformWebsite);
      const platformDomain = platformUrl.hostname.toLowerCase().replace(/^www\./, '');
      const normalizedApollo = apolloDomain.toLowerCase().replace(/^www\./, '');

      let domainMatch: 'exact' | 'subdomain' | 'related' | 'none' = 'none';
      let score = 0;

      if (normalizedApollo === platformDomain) {
        domainMatch = 'exact';
        score = 100;
      } else if (platformDomain.includes(normalizedApollo) || normalizedApollo.includes(platformDomain)) {
        domainMatch = 'subdomain';
        score = 80;
      } else if (this.areRelatedDomains(normalizedApollo, platformDomain)) {
        domainMatch = 'related';
        score = 60;
      }

      return {
        score: score,
        domainMatch: domainMatch,
        redirectValidated: false // Could implement redirect checking
      };

    } catch (error) {
      return {
        score: 0,
        domainMatch: 'none',
        redirectValidated: false
      };
    }
  }

  /**
   * Calculate category/industry match score
   */
  private calculateCategoryMatch(apolloIndustry: string, platformCategories: string[]): MatchingFactors['categoryMatch'] {
    const industryLower = apolloIndustry.toLowerCase();
    let score = 0;
    let healthcareMatch = false;
    let industryAlignment = 0;

    // Check for healthcare match
    const healthcareKeywords = ['medical', 'health', 'dental', 'hospital', 'clinic', 'practice', 'doctor', 'physician'];
    const isHealthcareIndustry = healthcareKeywords.some(keyword => industryLower.includes(keyword));
    
    if (isHealthcareIndustry) {
      const hasHealthcareCategory = platformCategories.some(cat => 
        healthcareKeywords.some(keyword => cat.toLowerCase().includes(keyword))
      );
      
      if (hasHealthcareCategory) {
        healthcareMatch = true;
        score += 80;
      }
    }

    // General industry alignment
    const industryWords = industryLower.split(/\s+/).filter(w => w.length > 3);
    for (const word of industryWords) {
      const categoryMatch = platformCategories.some(cat => 
        cat.toLowerCase().includes(word) || word.includes(cat.toLowerCase())
      );
      if (categoryMatch) {
        industryAlignment += 20;
      }
    }

    score = Math.max(score, industryAlignment);

    return {
      score: Math.min(score, 100),
      apolloIndustry: apolloIndustry,
      foundCategories: platformCategories,
      healthcareMatch: healthcareMatch,
      industryAlignment: industryAlignment / 100
    };
  }

  /**
   * Calculate overall confidence score using weighted factors
   */
  private calculateOverallConfidence(factors: MatchingFactors): number {
    let totalScore = 0;
    let totalWeight = 0;

    // Phone match (highest weight due to uniqueness)
    if (factors.phoneMatch) {
      totalScore += factors.phoneMatch.score * (this.config.weights.phoneMatch / 100);
      totalWeight += this.config.weights.phoneMatch / 100;
    }

    // Name match
    if (factors.nameMatch) {
      totalScore += factors.nameMatch.score * (this.config.weights.nameMatch / 100);
      totalWeight += this.config.weights.nameMatch / 100;
    }

    // Address match
    if (factors.addressMatch) {
      totalScore += factors.addressMatch.score * (this.config.weights.addressMatch / 100);
      totalWeight += this.config.weights.addressMatch / 100;
    }

    // Website match
    if (factors.websiteMatch) {
      totalScore += factors.websiteMatch.score * (this.config.weights.websiteMatch / 100);
      totalWeight += this.config.weights.websiteMatch / 100;
    }

    // Category match (bonus, doesn't count against total if missing)
    if (factors.categoryMatch) {
      totalScore += factors.categoryMatch.score * (this.config.weights.categoryMatch / 100);
      // Don't add to totalWeight - this is a bonus factor
    }

    // Calculate weighted average
    const confidence = totalWeight > 0 ? totalScore / totalWeight : 0;
    return Math.min(Math.max(Math.round(confidence), 0), 100);
  }

  /**
   * Determine confidence level based on score
   */
  private determineConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' | 'manual_review' {
    if (confidence >= this.config.confidenceThresholds.high) {
      return 'high';
    } else if (confidence >= this.config.confidenceThresholds.medium) {
      return 'medium';
    } else if (confidence >= this.config.confidenceThresholds.low) {
      return 'low';
    } else {
      return 'manual_review';
    }
  }

  /**
   * Determine if manual review is required
   */
  private requiresManualReview(factors: MatchingFactors, confidence: number): boolean {
    // Low confidence always requires review
    if (confidence < this.config.confidenceThresholds.low) {
      return true;
    }

    // Conflicting signals require review
    if (factors.phoneMatch && factors.nameMatch) {
      // If phone matches well but name doesn't, or vice versa
      if ((factors.phoneMatch.score >= 90 && factors.nameMatch.score < 60) ||
          (factors.nameMatch.score >= 90 && factors.phoneMatch.score < 60)) {
        return true;
      }
    }

    // Missing key identifying information
    if (!factors.phoneMatch && !factors.websiteMatch && factors.nameMatch && factors.nameMatch.score < 80) {
      return true;
    }

    return false;
  }

  /**
   * Determine the primary matching strategy used
   */
  private determineMatchStrategy(factors: MatchingFactors): 'phone_primary' | 'name_location' | 'website_domain' | 'multi_factor' {
    const factorCount = Object.keys(factors).length;

    if (factorCount === 1) {
      if (factors.phoneMatch) return 'phone_primary';
      if (factors.websiteMatch) return 'website_domain';
      if (factors.nameMatch || factors.addressMatch) return 'name_location';
    }

    if (factors.phoneMatch && factors.phoneMatch.score >= 90) {
      return 'phone_primary';
    }

    if (factors.websiteMatch && factors.websiteMatch.score >= 90) {
      return 'website_domain';
    }

    return 'multi_factor';
  }

  /**
   * Generate validation flags for potential issues
   */
  private generateValidationFlags(factors: MatchingFactors, lead: ProcessingLead, platformResult: any): string[] {
    const flags: string[] = [];

    // Missing key data flags
    if (!lead.organizationPhone) {
      flags.push('missing_apollo_phone');
    }
    if (!platformResult.phoneNumber) {
      flags.push('missing_platform_phone');
    }

    // Conflicting data flags
    if (factors.phoneMatch && factors.phoneMatch.score < 50) {
      flags.push('phone_mismatch');
    }
    if (factors.nameMatch && factors.nameMatch.score < 50) {
      flags.push('name_mismatch');
    }

    // Data quality flags
    if (factors.nameMatch && factors.nameMatch.originalName && factors.nameMatch.originalName.length < 5) {
      flags.push('short_business_name');
    }

    // Healthcare specific flags
    if (lead.industry?.toLowerCase().includes('medical') && 
        factors.categoryMatch && !factors.categoryMatch.healthcareMatch) {
      flags.push('industry_category_mismatch');
    }

    return flags;
  }

  // Utility methods

  private normalizePhoneNumber(phone: string): string {
    return phone.replace(/[^\d]/g, '').replace(/^1/, '');
  }

  private calculatePhoneSimilarity(phone1: string, phone2: string): number {
    if (phone1 === phone2) return 1.0;
    
    // Check if one is contained in the other (partial matches)
    if (phone1.includes(phone2) || phone2.includes(phone1)) {
      return 0.8;
    }
    
    // Check last 7 digits (local number)
    if (phone1.length >= 7 && phone2.length >= 7) {
      const last7_1 = phone1.slice(-7);
      const last7_2 = phone2.slice(-7);
      if (last7_1 === last7_2) {
        return 0.9;
      }
    }

    return 0.0;
  }

  private cleanBusinessName(name: string): string {
    return name
      .replace(/\b(LLC|Inc|Corp|Ltd|PC|PA|Associates|Group|Center|Clinic|Practice)\b/gi, '')
      .replace(/\b(Dr|Doctor|MD|DDS|DO|DPM)\b/gi, '')
      .replace(/[^\w\s]/g, '')
      .trim();
  }

  private calculateFuzzyMatch(str1: string, str2: string): number {
    const words1 = str1.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const words2 = str2.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    
    if (words1.length === 0 || words2.length === 0) return 0;
    
    let matches = 0;
    for (const word1 of words1) {
      if (words2.some(word2 => 
        word2.includes(word1) || 
        word1.includes(word2) || 
        this.levenshteinSimilarity(word1, word2) > 0.8
      )) {
        matches++;
      }
    }
    
    return matches / Math.max(words1.length, words2.length);
  }

  private levenshteinSimilarity(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;
    
    if (len1 === 0) return len2 === 0 ? 1 : 0;
    if (len2 === 0) return 0;
    
    const matrix = Array(len2 + 1).fill(null).map(() => Array(len1 + 1).fill(0));
    
    for (let i = 0; i <= len1; i++) matrix[0][i] = i;
    for (let j = 0; j <= len2; j++) matrix[j][0] = j;
    
    for (let j = 1; j <= len2; j++) {
      for (let i = 1; i <= len1; i++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j - 1][i] + 1,
          matrix[j][i - 1] + 1,
          matrix[j - 1][i - 1] + cost
        );
      }
    }
    
    const distance = matrix[len2][len1];
    return 1 - distance / Math.max(len1, len2);
  }

  private hasHealthcarePatterns(name1: string, name2: string): boolean {
    const healthcarePatterns = /\b(medical|health|dental|clinic|practice|hospital|doctor|physician|md|dds|do|dpm)\b/i;
    return healthcarePatterns.test(name1) && healthcarePatterns.test(name2);
  }

  private areRelatedDomains(domain1: string, domain2: string): boolean {
    const parts1 = domain1.split('.');
    const parts2 = domain2.split('.');
    
    // Check if main domain parts are similar
    const main1 = parts1[0];
    const main2 = parts2[0];
    
    return this.levenshteinSimilarity(main1, main2) > 0.8;
  }

  /**
   * Get matching statistics
   */
  public getMatchingStats(matches: BusinessMatch[]): {
    total: number;
    highConfidence: number;
    mediumConfidence: number;
    lowConfidence: number;
    requiresReview: number;
    googleMatches: number;
    yelpMatches: number;
    averageConfidence: number;
    strategyBreakdown: Record<string, number>;
  } {
    const stats = {
      total: matches.length,
      highConfidence: matches.filter(m => m.confidenceLevel === 'high').length,
      mediumConfidence: matches.filter(m => m.confidenceLevel === 'medium').length,
      lowConfidence: matches.filter(m => m.confidenceLevel === 'low').length,
      requiresReview: matches.filter(m => m.requiresManualReview).length,
      googleMatches: matches.filter(m => m.platform === 'GOOGLE').length,
      yelpMatches: matches.filter(m => m.platform === 'YELP').length,
      averageConfidence: 0,
      strategyBreakdown: {} as Record<string, number>
    };

    // Calculate average confidence
    if (matches.length > 0) {
      const totalConfidence = matches.reduce((sum, m) => sum + m.overallConfidence, 0);
      stats.averageConfidence = Math.round(totalConfidence / matches.length);
    }

    // Strategy breakdown
    for (const match of matches) {
      const strategy = match.matchStrategy;
      stats.strategyBreakdown[strategy] = (stats.strategyBreakdown[strategy] || 0) + 1;
    }

    return stats;
  }
}