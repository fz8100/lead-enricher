/**
 * Advanced Phone Number Matching Service
 * Handles US phone number normalization, validation, and matching with confidence scoring
 */

import { 
  PhoneMatchDetails, 
  PhoneMatchSource,
  MatchingContext 
} from '../types/matching.types';
import { 
  normalizePhoneNumber,
  formatPhoneNumber,
  isValidUSPhoneNumber,
  isTollFreeNumber
} from '../utils/normalization';
import { logger } from '../utils/logger';

export class PhoneMatchingService {
  private readonly maxScore = 45; // Increased to 45% weight for enhanced phone matching
  private readonly partialMatchThreshold = 0.7; // 70% similarity for partial matches
  private readonly healthcarePhoneBonus = 5; // Bonus for healthcare facility phones

  /**
   * Matches phone numbers between Apollo CSV data and listing data
   */
  async matchPhoneNumbers(context: MatchingContext): Promise<PhoneMatchDetails> {
    const startTime = Date.now();
    
    try {
      const apolloPhone = context.apolloData.organizationPhone;
      const listingPhone = context.listingData.phoneNumber;
      
      logger.debug('Phone matching started', {
        leadId: context.leadId,
        platform: context.platform,
        apolloPhone: apolloPhone ? this.maskPhoneForLogging(apolloPhone) : 'N/A',
        listingPhone: listingPhone ? this.maskPhoneForLogging(listingPhone) : 'N/A'
      });
      
      // Initialize result with defaults
      const result: PhoneMatchDetails = {
        score: 0,
        exact: false,
        normalized: false,
        source: 'csv',
        confidence: 0,
        validationFlags: []
      };
      
      // No phone data to match
      if (!apolloPhone && !listingPhone) {
        result.validationFlags.push('no_phone_data');
        logger.debug('No phone data available for matching', { leadId: context.leadId });
        return result;
      }
      
      // Only one phone number available
      if (!apolloPhone || !listingPhone) {
        result.validationFlags.push('single_phone_source');
        result.score = 8; // Increased score for having at least one phone (healthcare context)
        logger.debug('Only one phone number available', { 
          leadId: context.leadId,
          hasApollo: !!apolloPhone,
          hasListing: !!listingPhone 
        });
        return this.finalizePhoneMatch(result, apolloPhone, listingPhone);
      }
      
      // Store original phone numbers
      result.originalPhone = apolloPhone;
      result.foundPhone = listingPhone;
      
      // Normalize both phone numbers
      const normalizedApollo = normalizePhoneNumber(apolloPhone);
      const normalizedListing = normalizePhoneNumber(listingPhone);
      
      result.normalizedOriginal = normalizedApollo;
      result.normalizedFound = normalizedListing;
      
      // Validate phone numbers
      const apolloValid = isValidUSPhoneNumber(apolloPhone);
      const listingValid = isValidUSPhoneNumber(listingPhone);
      
      if (!apolloValid) {
        result.validationFlags.push('apollo_phone_invalid');
      }
      if (!listingValid) {
        result.validationFlags.push('listing_phone_invalid');
      }
      
      // Check for toll-free numbers
      if (isTollFreeNumber(apolloPhone)) {
        result.validationFlags.push('apollo_toll_free');
      }
      if (isTollFreeNumber(listingPhone)) {
        result.validationFlags.push('listing_toll_free');
      }
      
      // Enhanced healthcare phone validation
      const healthcareContext = this.detectHealthcareContext(context);
      if (healthcareContext.isHealthcare) {
        // Apply healthcare-specific phone validation
        result.score += this.healthcarePhoneBonus;
        result.validationFlags.push('healthcare_phone_context');
        
        // Check for common healthcare phone patterns
        if (this.isHealthcareFacilityPhone(apolloPhone) || this.isHealthcareFacilityPhone(listingPhone)) {
          result.validationFlags.push('healthcare_facility_phone');
          result.score += 2;
        }
      }
      
      // Cross-reference with website scraped phones for enhanced validation
      const allPhones = await this.getPhoneNumbersFromMultipleSources(context);
      
      if (allPhones.length > 2) {
        // Multiple phone sources available - perform advanced validation
        const phoneValidation = await this.validatePhoneConsistency(allPhones, apolloPhone, listingPhone);
        if (phoneValidation.isConsistent) {
          result.score = Math.min(this.maxScore, result.score + phoneValidation.confidenceBoost);
          result.confidence = Math.min(1.0, result.confidence + phoneValidation.normalizedConfidence);
          result.validationFlags.push('multi_source_validated');
          
          logger.debug('Multi-source phone validation passed', {
            leadId: context.leadId,
            totalSources: allPhones.length,
            confidenceBoost: phoneValidation.confidenceBoost
          });
        } else {
          result.validationFlags.push('inconsistent_phone_sources');
          result.score = Math.max(0, result.score - 8); // Reduced penalty for healthcare
        }
      }
      
      // Perform matching
      if (normalizedApollo && normalizedListing) {
        if (normalizedApollo === normalizedListing) {
          // Perfect normalized match
          result.exact = apolloPhone === listingPhone;
          result.normalized = true;
          result.score = this.maxScore;
          result.confidence = 1.0;
          result.source = 'csv';
          
          // Healthcare bonus for exact phone match
          if (healthcareContext.isHealthcare) {
            result.validationFlags.push('healthcare_exact_phone_match');
          }
          
          logger.info('Phone numbers matched perfectly', {
            leadId: context.leadId,
            exact: result.exact,
            normalized: result.normalized,
            healthcareContext: healthcareContext.isHealthcare
          });
        } else {
          // Enhanced partial matching for healthcare context
          const partialMatch = this.checkPartialPhoneMatch(normalizedApollo, normalizedListing, healthcareContext);
          if (partialMatch.isMatch) {
            result.score = Math.min(this.maxScore, partialMatch.score);
            result.confidence = partialMatch.confidence;
            result.validationFlags.push(...partialMatch.flags);
            
            // Additional healthcare context bonuses
            if (healthcareContext.isHealthcare && partialMatch.score >= 25) {
              result.score += 3;
              result.validationFlags.push('healthcare_partial_match_bonus');
            }
            
            logger.debug('Partial phone match found', {
              leadId: context.leadId,
              matchType: partialMatch.type,
              score: result.score
            });
          } else {
            // No match
            result.validationFlags.push('phone_mismatch');
            logger.debug('Phone numbers do not match', { leadId: context.leadId });
          }
        }
      } else {
        // One or both numbers failed normalization
        result.validationFlags.push('normalization_failed');
        logger.debug('Phone normalization failed', {
          leadId: context.leadId,
          apolloNormalized: !!normalizedApollo,
          listingNormalized: !!normalizedListing
        });
      }
      
      // Apply penalties for validation flags
      result.score = this.applyPhonePenalties(result.score, result.validationFlags);
      
      const processingTime = Date.now() - startTime;
      logger.debug('Phone matching completed', {
        leadId: context.leadId,
        score: result.score,
        confidence: result.confidence,
        processingTime
      });
      
      return this.finalizePhoneMatch(result, apolloPhone, listingPhone);
      
    } catch (error) {
      logger.error('Phone matching failed', {
        leadId: context.leadId,
        platform: context.platform,
        error: error instanceof Error ? error.message : String(error)
      });
      
      return {
        score: 0,
        exact: false,
        normalized: false,
        source: 'csv',
        confidence: 0,
        validationFlags: ['matching_error']
      };
    }
  }
  
  /**
   * Detects healthcare context for enhanced phone matching
   */
  private detectHealthcareContext(context: MatchingContext): {
    isHealthcare: boolean;
    confidence: number;
    indicators: string[];
  } {
    const indicators: string[] = [];
    let confidence = 0;
    
    // Check business names for healthcare patterns
    const apolloName = context.apolloData.organizationName?.toLowerCase() || '';
    const listingName = context.listingData.businessName?.toLowerCase() || '';
    
    const healthcareKeywords = [
      'medical', 'health', 'hospital', 'clinic', 'practice', 'doctor', 'dr.',
      'dental', 'vision', 'pharmacy', 'rehab', 'therapy', 'surgery', 'surgical'
    ];
    
    healthcareKeywords.forEach(keyword => {
      if (apolloName.includes(keyword) || listingName.includes(keyword)) {
        indicators.push(keyword);
        confidence += 0.1;
      }
    });
    
    // Check email domains for healthcare patterns
    const email = context.apolloData.email?.toLowerCase() || '';
    if (email.includes('medical') || email.includes('health') || email.includes('clinic')) {
      indicators.push('healthcare_email_domain');
      confidence += 0.2;
    }
    
    return {
      isHealthcare: confidence >= 0.3,
      confidence: Math.min(1.0, confidence),
      indicators
    };
  }
  
  /**
   * Checks if a phone number belongs to a healthcare facility
   */
  private isHealthcareFacilityPhone(phone: string): boolean {
    if (!phone) return false;
    
    // Healthcare facilities often use specific area codes or patterns
    const normalizedPhone = phone.replace(/\D/g, '');
    
    // Check for common healthcare facility patterns
    // This is a simplified check - in production, you might use a database of known healthcare numbers
    const healthcarePatterns = [
      /^1?800/, // Many healthcare systems use toll-free numbers
      /^1?888/,
      /^1?877/,
      /^1?866/
    ];
    
    return healthcarePatterns.some(pattern => pattern.test(normalizedPhone));
  }
  
  /**
   * Checks for partial phone number matches - Enhanced for healthcare
   */
  private checkPartialPhoneMatch(phone1: string, phone2: string, healthcareContext?: any): {
    isMatch: boolean;
    score: number;
    confidence: number;
    type: string;
    flags: string[];
  } {
    const isHealthcare = healthcareContext?.isHealthcare || false;
    
    // Check for swapped last 4 digits (common data entry error)
    if (phone1.slice(0, 6) === phone2.slice(0, 6)) {
      const last4_1 = phone1.slice(6);
      const last4_2 = phone2.slice(6);
      
      if (this.isSwappedDigits(last4_1, last4_2)) {
        const score = isHealthcare ? 35 : 30; // Higher score in healthcare context
        return {
          isMatch: true,
          score,
          confidence: 0.85,
          type: 'swapped_digits',
          flags: ['possible_data_entry_error']
        };
      }
      
      // Same area code and exchange, different last 4 (common in healthcare systems)
      const score = isHealthcare ? 25 : 20; // Healthcare facilities often have sequential numbers
      return {
        isMatch: true,
        score,
        confidence: isHealthcare ? 0.7 : 0.6,
        type: 'same_exchange',
        flags: ['same_exchange_different_number']
      };
    }
    
    // Same area code only (more relevant for healthcare facilities)
    if (phone1.slice(0, 3) === phone2.slice(0, 3)) {
      const score = isHealthcare ? 15 : 10; // Higher relevance in healthcare
      const confidence = isHealthcare ? 0.4 : 0.3;
      return {
        isMatch: true,
        score,
        confidence,
        type: 'same_area_code',
        flags: ['same_area_code_only']
      };
    }
    
    // Check for minor digit differences (typos) - more forgiving in healthcare
    const differences = this.countDigitDifferences(phone1, phone2);
    const maxDifferences = isHealthcare ? 3 : 2; // Allow more differences in healthcare
    
    if (differences <= maxDifferences) {
      const baseScore = isHealthcare ? 30 : 25;
      const score = Math.max(5, baseScore - (differences * 8)); // Reduced penalty
      const confidence = Math.max(0.2, (isHealthcare ? 0.85 : 0.8) - (differences * 0.25));
      
      return {
        isMatch: true,
        score,
        confidence,
        type: 'minor_differences',
        flags: ['possible_typo']
      };
    }
    
    return {
      isMatch: false,
      score: 0,
      confidence: 0,
      type: 'no_match',
      flags: []
    };
  }
  
  /**
   * Checks if two 4-digit strings are swapped versions of each other
   */
  private isSwappedDigits(digits1: string, digits2: string): boolean {
    if (digits1.length !== 4 || digits2.length !== 4) return false;
    
    // Common swap patterns: 1234 -> 1243, 2134, 2143
    const swapPatterns = [
      [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3] // Adjacent and non-adjacent swaps
    ];
    
    for (const [i, j] of swapPatterns) {
      const swapped = digits1.split('');
      [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
      
      if (swapped.join('') === digits2) {
        return true;
      }
    }
    
    return false;
  }
  
  /**
   * Counts the number of different digits between two phone numbers
   */
  private countDigitDifferences(phone1: string, phone2: string): number {
    if (phone1.length !== phone2.length) return 10; // Max differences
    
    let differences = 0;
    for (let i = 0; i < phone1.length; i++) {
      if (phone1[i] !== phone2[i]) {
        differences++;
      }
    }
    
    return differences;
  }
  
  /**
   * Applies penalties based on validation flags
   */
  private applyPhonePenalties(baseScore: number, flags: string[]): number {
    let penalizedScore = baseScore;
    
    const penalties: Record<string, number> = {
      'apollo_phone_invalid': -12, // Reduced penalty
      'listing_phone_invalid': -8,  // Reduced penalty
      'apollo_toll_free': -2,      // Reduced - common in healthcare
      'listing_toll_free': -2,     // Reduced - common in healthcare
      'normalization_failed': -15, // Reduced penalty
      'possible_typo': -3,         // Reduced penalty
      'same_area_code_only': -8,   // Reduced penalty
      'matching_error': -35,       // Reduced penalty
      'healthcare_phone_context': 3,    // Bonus for healthcare context
      'healthcare_facility_phone': 2    // Bonus for facility phone
    };
    
    flags.forEach(flag => {
      const adjustment = penalties[flag] || 0;
      penalizedScore += adjustment; // Can be positive (bonus) or negative (penalty)
    });
    
    // Healthcare-specific adjustments
    if (flags.includes('healthcare_phone_context') && penalizedScore > 0) {
      // Additional boost for healthcare context with positive scores
      penalizedScore = Math.min(this.maxScore, penalizedScore * 1.05);
    }
    
    return Math.max(0, penalizedScore);
  }
  
  /**
   * Finalizes the phone match result
   */
  private finalizePhoneMatch(
    result: PhoneMatchDetails, 
    apolloPhone?: string, 
    listingPhone?: string
  ): PhoneMatchDetails {
    // Set source based on data availability and quality
    if (apolloPhone && listingPhone) {
      result.source = 'multiple';
    } else if (listingPhone) {
      result.source = 'listing';
    } else {
      result.source = 'csv';
    }
    
    // Ensure confidence is within valid range
    result.confidence = Math.max(0, Math.min(1, result.confidence));
    
    // Ensure score is within valid range
    result.score = Math.max(0, Math.min(this.maxScore, result.score));
    
    return result;
  }
  
  /**
   * Masks phone number for secure logging
   */
  private maskPhoneForLogging(phone: string): string {
    if (!phone || phone.length < 4) return '***';
    return phone.slice(0, -4).replace(/\d/g, '*') + phone.slice(-4);
  }
  
  /**
   * Gets multiple phone numbers from various sources for cross-validation
   */
  async getPhoneNumbersFromMultipleSources(context: MatchingContext): Promise<string[]> {
    const phoneNumbers = new Set<string>();
    
    // Add Apollo CSV phone
    if (context.apolloData.organizationPhone) {
      phoneNumbers.add(context.apolloData.organizationPhone);
    }
    
    // Add listing phone
    if (context.listingData.phoneNumber) {
      phoneNumbers.add(context.listingData.phoneNumber);
    }
    
    // Add website scraped phones
    await this.addWebsiteScrapedPhones(phoneNumbers, context);
    
    // Add additional listing sources phones
    await this.addListingSourcePhones(phoneNumbers, context);
    
    return Array.from(phoneNumbers);
  }

  /**
   * Add phone numbers scraped from websites
   */
  private async addWebsiteScrapedPhones(phoneNumbers: Set<string>, context: MatchingContext): Promise<void> {
    try {
      // For now, we'll focus on the basic phone numbers from context
      // Future enhancement: add website scraping
      logger.debug('Website phone scraping not yet implemented', {
        leadId: context.leadId
      });

      // Future enhancement: add enrichment data phones
      // For now, only use basic context data
    } catch (error) {
      logger.error('Failed to add website scraped phones', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Add phone numbers from additional listing sources
   */
  private async addListingSourcePhones(phoneNumbers: Set<string>, context: MatchingContext): Promise<void> {
    try {
      // Add phones from listing data
      const platformPhones = [
        context.listingData.phoneNumber
      ].filter((phone): phone is string => Boolean(phone));

      for (const phone of platformPhones) {
        const normalizedPhone = this.cleanAndValidatePhoneNumber(phone);
        if (normalizedPhone) {
          phoneNumbers.add(normalizedPhone);
        }
      }
    } catch (error) {
      logger.error('Failed to add listing source phones', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Clean and validate phone number from various sources
   */
  private cleanAndValidatePhoneNumber(phone: string): string | null {
    if (!phone || typeof phone !== 'string') return null;
    
    // Remove all non-digit characters except + at the start
    let cleaned = phone.replace(/[^\d+]/g, '');
    
    // Handle different phone formats
    if (cleaned.startsWith('+1')) {
      cleaned = cleaned.substring(2); // Remove +1
    } else if (cleaned.startsWith('1') && cleaned.length === 11) {
      cleaned = cleaned.substring(1); // Remove leading 1
    }
    
    // Validate US phone number format (10 digits)
    if (cleaned.length === 10 && /^\d{10}$/.test(cleaned)) {
      return cleaned;
    }
    
    return null;
  }

  /**
   * Validate phone number consistency across multiple sources
   */
  private async validatePhoneConsistency(
    allPhones: string[], 
    apolloPhone: string, 
    listingPhone: string
  ): Promise<{
    isConsistent: boolean;
    confidenceBoost: number;
    normalizedConfidence: number;
    consistentPhone?: string;
    conflictingPhones: string[];
  }> {
    try {
      // Normalize all phone numbers
      const normalizedPhones = allPhones
        .map(phone => this.cleanAndValidatePhoneNumber(phone))
        .filter(phone => phone !== null) as string[];

      if (normalizedPhones.length === 0) {
        return {
          isConsistent: false,
          confidenceBoost: 0,
          normalizedConfidence: 0,
          conflictingPhones: allPhones
        };
      }

      // Count frequency of each normalized phone
      const phoneFrequency = new Map<string, number>();
      normalizedPhones.forEach(phone => {
        phoneFrequency.set(phone, (phoneFrequency.get(phone) || 0) + 1);
      });

      // Find most common phone number
      let maxCount = 0;
      let consistentPhone: string | undefined;
      
      for (const [phone, count] of phoneFrequency.entries()) {
        if (count > maxCount) {
          maxCount = count;
          consistentPhone = phone;
        }
      }

      const totalSources = normalizedPhones.length;
      const consistency = maxCount / totalSources;
      const isConsistent = consistency >= 0.6; // 60% of sources agree

      // Calculate confidence boost based on consistency and source count
      let confidenceBoost = 0;
      let normalizedConfidence = 0;

      if (isConsistent) {
        // More sources and higher consistency = higher boost
        confidenceBoost = Math.min(15, (maxCount - 1) * 5); // Up to 15 points boost
        normalizedConfidence = Math.min(0.3, consistency * 0.3); // Up to 0.3 confidence boost
        
        // Extra boost if Apollo and listing phones match the consensus
        const normalizedApollo = this.cleanAndValidatePhoneNumber(apolloPhone || '');
        const normalizedListing = this.cleanAndValidatePhoneNumber(listingPhone || '');
        
        if (normalizedApollo === consistentPhone && normalizedListing === consistentPhone) {
          confidenceBoost += 10; // Bonus for perfect alignment
          normalizedConfidence += 0.2;
        }
      }

      // Get conflicting phones
      const conflictingPhones = allPhones.filter(phone => {
        const normalized = this.cleanAndValidatePhoneNumber(phone);
        return normalized !== consistentPhone;
      });

      logger.debug('Phone consistency validation completed', {
        totalSources,
        uniquePhones: phoneFrequency.size,
        maxCount,
        consistency: Math.round(consistency * 100),
        isConsistent,
        confidenceBoost,
        conflictingCount: conflictingPhones.length
      });

      return {
        isConsistent,
        confidenceBoost,
        normalizedConfidence,
        consistentPhone,
        conflictingPhones
      };

    } catch (error) {
      logger.error('Phone consistency validation failed', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      return {
        isConsistent: false,
        confidenceBoost: 0,
        normalizedConfidence: 0,
        conflictingPhones: allPhones
      };
    }
  }
  
  /**
   * Validates phone number against multiple sources for higher confidence
   */
  async crossValidatePhoneNumber(phoneNumber: string, context: MatchingContext): Promise<{
    isValid: boolean;
    confidence: number;
    sources: PhoneMatchSource[];
    flags: string[];
  }> {
    const sources: PhoneMatchSource[] = [];
    const flags: string[] = [];
    let confidence = 0;
    
    // Check if phone appears in CSV
    if (context.apolloData.organizationPhone && 
        normalizePhoneNumber(context.apolloData.organizationPhone) === normalizePhoneNumber(phoneNumber)) {
      sources.push('csv');
      confidence += 0.4;
    }
    
    // Check if phone appears in listing
    if (context.listingData.phoneNumber && 
        normalizePhoneNumber(context.listingData.phoneNumber) === normalizePhoneNumber(phoneNumber)) {
      sources.push('listing');
      confidence += 0.6;
    }
    
    // Validate phone number format
    if (!isValidUSPhoneNumber(phoneNumber)) {
      flags.push('invalid_format');
      confidence *= 0.5;
    }
    
    // Check for toll-free (less reliable for local businesses)
    if (isTollFreeNumber(phoneNumber)) {
      flags.push('toll_free');
      confidence *= 0.8;
    }
    
    const isValid = sources.length > 0 && confidence > 0.3;
    
    return {
      isValid,
      confidence: Math.min(1, confidence),
      sources,
      flags
    };
  }
}