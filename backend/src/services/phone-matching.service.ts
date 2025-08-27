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
  private readonly maxScore = 40; // 40% weight in overall confidence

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
        result.score = 5; // Small score for having at least one phone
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
      
      // Perform matching
      if (normalizedApollo && normalizedListing) {
        if (normalizedApollo === normalizedListing) {
          // Perfect normalized match
          result.exact = apolloPhone === listingPhone;
          result.normalized = true;
          result.score = this.maxScore;
          result.confidence = 1.0;
          result.source = 'csv';
          
          logger.info('Phone numbers matched perfectly', {
            leadId: context.leadId,
            exact: result.exact,
            normalized: result.normalized
          });
        } else {
          // Check for partial matches or common variations
          const partialMatch = this.checkPartialPhoneMatch(normalizedApollo, normalizedListing);
          if (partialMatch.isMatch) {
            result.score = partialMatch.score;
            result.confidence = partialMatch.confidence;
            result.validationFlags.push(...partialMatch.flags);
            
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
   * Checks for partial phone number matches
   */
  private checkPartialPhoneMatch(phone1: string, phone2: string): {
    isMatch: boolean;
    score: number;
    confidence: number;
    type: string;
    flags: string[];
  } {
    // Check for swapped last 4 digits (common data entry error)
    if (phone1.slice(0, 6) === phone2.slice(0, 6)) {
      const last4_1 = phone1.slice(6);
      const last4_2 = phone2.slice(6);
      
      if (this.isSwappedDigits(last4_1, last4_2)) {
        return {
          isMatch: true,
          score: 30, // High score for likely data entry error
          confidence: 0.85,
          type: 'swapped_digits',
          flags: ['possible_data_entry_error']
        };
      }
      
      // Same area code and exchange, different last 4
      return {
        isMatch: true,
        score: 20,
        confidence: 0.6,
        type: 'same_exchange',
        flags: ['same_exchange_different_number']
      };
    }
    
    // Same area code only
    if (phone1.slice(0, 3) === phone2.slice(0, 3)) {
      return {
        isMatch: true,
        score: 10,
        confidence: 0.3,
        type: 'same_area_code',
        flags: ['same_area_code_only']
      };
    }
    
    // Check for one digit difference (typo)
    const differences = this.countDigitDifferences(phone1, phone2);
    if (differences <= 2) {
      return {
        isMatch: true,
        score: Math.max(5, 25 - (differences * 10)),
        confidence: Math.max(0.2, 0.8 - (differences * 0.3)),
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
      'apollo_phone_invalid': -15,
      'listing_phone_invalid': -10,
      'apollo_toll_free': -5, // Toll-free numbers are less specific
      'listing_toll_free': -5,
      'normalization_failed': -20,
      'possible_typo': -5,
      'same_area_code_only': -15,
      'matching_error': -40
    };
    
    flags.forEach(flag => {
      const penalty = penalties[flag] || 0;
      penalizedScore += penalty;
    });
    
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
    
    // TODO: Add website scraped phones, additional listing sources
    // This would be integrated with website scraping service
    
    return Array.from(phoneNumbers);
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