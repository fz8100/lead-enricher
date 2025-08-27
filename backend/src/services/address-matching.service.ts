/**
 * Address Normalization and Geographic Matching Service
 * Handles address comparison, ZIP code validation, and geographic distance calculations
 */

import { 
  AddressMatchDetails,
  MatchingContext 
} from '../types/matching.types';
import { 
  normalizeAddress,
  extractZipCode,
  extractCityState,
  calculateDistance,
  isValidZipCode,
  calculateStringSimilarity
} from '../utils/normalization';
import { logger } from '../utils/logger';

export class AddressMatchingService {
  private readonly maxScore = 20; // 20% weight in overall confidence
  private readonly maxDistanceMiles = 5; // Maximum distance for valid match
  private readonly zipCodeRadius = 10; // Miles within ZIP code for validation

  /**
   * Matches addresses between Apollo CSV data and listing data
   */
  async matchAddresses(context: MatchingContext): Promise<AddressMatchDetails> {
    const startTime = Date.now();
    
    try {
      // Construct Apollo address from available fields
      const apolloAddress = this.constructApolloAddress(context);
      const listingAddress = context.listingData.address;
      
      logger.debug('Address matching started', {
        leadId: context.leadId,
        platform: context.platform,
        apolloAddress: apolloAddress || 'N/A',
        listingAddress: listingAddress || 'N/A'
      });
      
      // Initialize result with defaults
      const result: AddressMatchDetails = {
        score: 0,
        exactMatch: false,
        normalizedMatch: false,
        distanceMiles: 0,
        zipCodeMatch: false,
        cityMatch: false,
        stateMatch: false,
        streetMatch: false,
        originalAddress: apolloAddress,
        foundAddress: listingAddress,
        validationFlags: []
      };
      
      // No address data to match
      if (!apolloAddress && !listingAddress) {
        result.validationFlags.push('no_address_data');
        logger.debug('No address data available for matching', { leadId: context.leadId });
        return result;
      }
      
      // Only one address available
      if (!apolloAddress || !listingAddress) {
        result.validationFlags.push('single_address_source');
        result.score = 2; // Small score for having at least one address
        logger.debug('Only one address available', { 
          leadId: context.leadId,
          hasApollo: !!apolloAddress,
          hasListing: !!listingAddress 
        });
        return result;
      }
      
      // Perform exact match first
      if (apolloAddress.toLowerCase() === listingAddress.toLowerCase()) {
        result.exactMatch = true;
        result.score = this.maxScore;
        result.zipCodeMatch = true;
        result.cityMatch = true;
        result.stateMatch = true;
        result.streetMatch = true;
        
        logger.info('Exact address match found', { leadId: context.leadId });
        return this.finalizeAddressMatch(result);
      }
      
      // Normalize addresses for comparison
      const normalizedApollo = normalizeAddress(apolloAddress);
      const normalizedListing = normalizeAddress(listingAddress);
      
      result.normalizedOriginal = normalizedApollo;
      result.normalizedFound = normalizedListing;
      
      // Check normalized match
      if (normalizedApollo && normalizedListing && 
          normalizedApollo.toLowerCase() === normalizedListing.toLowerCase()) {
        result.normalizedMatch = true;
        result.score = this.maxScore - 1; // Slightly less than exact match
        result.zipCodeMatch = true;
        result.cityMatch = true;
        result.stateMatch = true;
        result.streetMatch = true;
        
        logger.info('Normalized address match found', { leadId: context.leadId });
        return this.finalizeAddressMatch(result);
      }
      
      // Perform component-wise matching
      const componentResults = await this.performComponentMatching(
        apolloAddress, 
        listingAddress, 
        context
      );
      
      result.zipCodeMatch = componentResults.zipCodeMatch;
      result.cityMatch = componentResults.cityMatch;
      result.stateMatch = componentResults.stateMatch;
      result.streetMatch = componentResults.streetMatch;
      result.distanceMiles = componentResults.distanceMiles;
      result.score = componentResults.score;
      result.validationFlags.push(...componentResults.flags);
      
      // Set coordinates if available
      if (componentResults.coordinates) {
        result.coordinates = componentResults.coordinates;
      }
      
      const processingTime = Date.now() - startTime;
      logger.debug('Address matching completed', {
        leadId: context.leadId,
        score: result.score,
        zipCodeMatch: result.zipCodeMatch,
        cityMatch: result.cityMatch,
        distanceMiles: result.distanceMiles,
        processingTime
      });
      
      return this.finalizeAddressMatch(result);
      
    } catch (error) {
      logger.error('Address matching failed', {
        leadId: context.leadId,
        platform: context.platform,
        error: error instanceof Error ? error.message : String(error)
      });
      
      return {
        score: 0,
        exactMatch: false,
        normalizedMatch: false,
        distanceMiles: 0,
        zipCodeMatch: false,
        cityMatch: false,
        stateMatch: false,
        streetMatch: false,
        validationFlags: ['matching_error']
      };
    }
  }
  
  /**
   * Constructs full address from Apollo CSV fields
   */
  private constructApolloAddress(context: MatchingContext): string | undefined {
    const { city, organizationState, organizationPostalCode } = context.apolloData;
    
    if (!city && !organizationState && !organizationPostalCode) {
      return undefined;
    }
    
    const parts: string[] = [];
    
    if (city) parts.push(city);
    if (organizationState) parts.push(organizationState);
    if (organizationPostalCode) parts.push(organizationPostalCode);
    
    return parts.join(', ');
  }
  
  /**
   * Performs component-wise address matching
   */
  private async performComponentMatching(
    apolloAddress: string,
    listingAddress: string,
    context: MatchingContext
  ): Promise<{
    zipCodeMatch: boolean;
    cityMatch: boolean;
    stateMatch: boolean;
    streetMatch: boolean;
    distanceMiles: number;
    score: number;
    flags: string[];
    coordinates?: {
      original?: { lat: number; lng: number };
      found?: { lat: number; lng: number };
    };
  }> {
    const flags: string[] = [];
    let score = 0;
    let distanceMiles = 0;
    
    // Extract components from both addresses
    const apolloZip = extractZipCode(apolloAddress);
    const listingZip = extractZipCode(listingAddress);
    
    const apolloCityState = extractCityState(apolloAddress);
    const listingCityState = extractCityState(listingAddress);
    
    // ZIP code matching (highest priority for location validation)
    const zipCodeMatch = this.compareZipCodes(apolloZip, listingZip);
    if (zipCodeMatch.isMatch) {
      score += 8; // High score for ZIP match
      flags.push('zip_code_match');
      
      if (zipCodeMatch.exactMatch) {
        flags.push('exact_zip_match');
      } else {
        flags.push('nearby_zip_match');
      }
    } else if (apolloZip && listingZip) {
      flags.push('zip_code_mismatch');
      score -= 3; // Penalty for ZIP mismatch
    }
    
    // City matching
    const cityMatch = this.compareCities(apolloCityState.city, listingCityState.city);
    if (cityMatch.isMatch) {
      score += 4;
      flags.push('city_match');
      
      if (cityMatch.exactMatch) {
        flags.push('exact_city_match');
      } else {
        flags.push('fuzzy_city_match');
      }
    } else if (apolloCityState.city && listingCityState.city) {
      flags.push('city_mismatch');
      score -= 2;
    }
    
    // State matching
    const stateMatch = this.compareStates(apolloCityState.state, listingCityState.state);
    if (stateMatch) {
      score += 3;
      flags.push('state_match');
    } else if (apolloCityState.state && listingCityState.state) {
      flags.push('state_mismatch');
      score -= 5; // Heavy penalty for state mismatch
    }
    
    // Street address matching (if available in listing)
    const streetMatch = this.compareStreetAddresses(apolloAddress, listingAddress);
    if (streetMatch.isMatch) {
      score += 5;
      flags.push('street_match');
    }
    
    // Geographic distance calculation (if coordinates available)
    // TODO: Integrate with geocoding service for precise distance calculation
    distanceMiles = this.estimateDistanceFromComponents(
      apolloCityState,
      listingCityState,
      zipCodeMatch.isMatch
    );
    
    // Apply distance penalty
    if (distanceMiles > this.maxDistanceMiles) {
      flags.push('distance_too_far');
      score -= Math.min(10, Math.floor(distanceMiles - this.maxDistanceMiles));
    }
    
    // Validate address completeness
    if (!apolloZip && !apolloCityState.city) {
      flags.push('apollo_address_incomplete');
    }
    if (!listingZip && !listingCityState.city) {
      flags.push('listing_address_incomplete');
    }
    
    return {
      zipCodeMatch: zipCodeMatch.isMatch,
      cityMatch: cityMatch.isMatch,
      stateMatch,
      streetMatch: streetMatch.isMatch,
      distanceMiles,
      score: Math.max(0, score),
      flags
    };
  }
  
  /**
   * Compares ZIP codes with validation
   */
  private compareZipCodes(zip1: string, zip2: string): {
    isMatch: boolean;
    exactMatch: boolean;
  } {
    if (!zip1 || !zip2) {
      return { isMatch: false, exactMatch: false };
    }
    
    // Validate ZIP code formats
    const valid1 = isValidZipCode(zip1);
    const valid2 = isValidZipCode(zip2);
    
    if (!valid1 || !valid2) {
      return { isMatch: false, exactMatch: false };
    }
    
    // Extract 5-digit ZIP codes for comparison
    const zip1Base = zip1.replace(/[^\d]/g, '').substring(0, 5);
    const zip2Base = zip2.replace(/[^\d]/g, '').substring(0, 5);
    
    if (zip1Base === zip2Base) {
      return { isMatch: true, exactMatch: true };
    }
    
    // Check for nearby ZIP codes (within reasonable distance)
    if (zip1Base.substring(0, 3) === zip2Base.substring(0, 3)) {
      // Same first 3 digits indicates same general area
      return { isMatch: true, exactMatch: false };
    }
    
    return { isMatch: false, exactMatch: false };
  }
  
  /**
   * Compares city names with fuzzy matching
   */
  private compareCities(city1: string, city2: string): {
    isMatch: boolean;
    exactMatch: boolean;
    similarity: number;
  } {
    if (!city1 || !city2) {
      return { isMatch: false, exactMatch: false, similarity: 0 };
    }
    
    const normalized1 = this.normalizeCityName(city1);
    const normalized2 = this.normalizeCityName(city2);
    
    // Exact match
    if (normalized1 === normalized2) {
      return { isMatch: true, exactMatch: true, similarity: 1.0 };
    }
    
    // Fuzzy match
    const similarity = calculateStringSimilarity(normalized1, normalized2);
    const isMatch = similarity >= 0.8; // 80% similarity threshold
    
    return { isMatch, exactMatch: false, similarity };
  }
  
  /**
   * Normalizes city names for comparison
   */
  private normalizeCityName(city: string): string {
    let normalized = city.toLowerCase().trim();
    
    // Handle common city name variations
    const cityMappings: Record<string, string> = {
      'saint': 'st',
      'st.': 'st',
      'fort': 'ft',
      'ft.': 'ft',
      'mount': 'mt',
      'mt.': 'mt'
    };
    
    Object.entries(cityMappings).forEach(([from, to]) => {
      normalized = normalized.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
    });
    
    return normalized;
  }
  
  /**
   * Compares state abbreviations
   */
  private compareStates(state1: string, state2: string): boolean {
    if (!state1 || !state2) return false;
    
    const normalized1 = this.normalizeStateName(state1);
    const normalized2 = this.normalizeStateName(state2);
    
    return normalized1 === normalized2;
  }
  
  /**
   * Normalizes state names to 2-letter abbreviations
   */
  private normalizeStateName(state: string): string {
    const stateAbbrev = state.trim().toUpperCase();
    
    // If already 2-letter abbreviation
    if (stateAbbrev.length === 2) {
      return stateAbbrev;
    }
    
    // Map full state names to abbreviations
    const stateMappings: Record<string, string> = {
      'ALABAMA': 'AL', 'ALASKA': 'AK', 'ARIZONA': 'AZ', 'ARKANSAS': 'AR',
      'CALIFORNIA': 'CA', 'COLORADO': 'CO', 'CONNECTICUT': 'CT', 'DELAWARE': 'DE',
      'FLORIDA': 'FL', 'GEORGIA': 'GA', 'HAWAII': 'HI', 'IDAHO': 'ID',
      'ILLINOIS': 'IL', 'INDIANA': 'IN', 'IOWA': 'IA', 'KANSAS': 'KS',
      'KENTUCKY': 'KY', 'LOUISIANA': 'LA', 'MAINE': 'ME', 'MARYLAND': 'MD',
      'MASSACHUSETTS': 'MA', 'MICHIGAN': 'MI', 'MINNESOTA': 'MN', 'MISSISSIPPI': 'MS',
      'MISSOURI': 'MO', 'MONTANA': 'MT', 'NEBRASKA': 'NE', 'NEVADA': 'NV',
      'NEW HAMPSHIRE': 'NH', 'NEW JERSEY': 'NJ', 'NEW MEXICO': 'NM', 'NEW YORK': 'NY',
      'NORTH CAROLINA': 'NC', 'NORTH DAKOTA': 'ND', 'OHIO': 'OH', 'OKLAHOMA': 'OK',
      'OREGON': 'OR', 'PENNSYLVANIA': 'PA', 'RHODE ISLAND': 'RI', 'SOUTH CAROLINA': 'SC',
      'SOUTH DAKOTA': 'SD', 'TENNESSEE': 'TN', 'TEXAS': 'TX', 'UTAH': 'UT',
      'VERMONT': 'VT', 'VIRGINIA': 'VA', 'WASHINGTON': 'WA', 'WEST VIRGINIA': 'WV',
      'WISCONSIN': 'WI', 'WYOMING': 'WY'
    };
    
    return stateMappings[stateAbbrev] || stateAbbrev;
  }
  
  /**
   * Compares street addresses
   */
  private compareStreetAddresses(address1: string, address2: string): {
    isMatch: boolean;
    similarity: number;
  } {
    // Extract street portions (before city/state/zip)
    const street1 = this.extractStreetAddress(address1);
    const street2 = this.extractStreetAddress(address2);
    
    if (!street1 || !street2) {
      return { isMatch: false, similarity: 0 };
    }
    
    const normalized1 = normalizeAddress(street1);
    const normalized2 = normalizeAddress(street2);
    
    const similarity = calculateStringSimilarity(normalized1, normalized2);
    const isMatch = similarity >= 0.8; // 80% similarity threshold
    
    return { isMatch, similarity };
  }
  
  /**
   * Extracts street address portion from full address
   */
  private extractStreetAddress(fullAddress: string): string | null {
    // Remove ZIP code, state, and city from end
    let street = fullAddress.replace(/,?\s*\d{5}(-\d{4})?\s*$/, ''); // Remove ZIP
    street = street.replace(/,?\s*[A-Z]{2}\s*$/, ''); // Remove state
    
    // Remove last city component (basic heuristic)
    const parts = street.split(',');
    if (parts.length > 1) {
      parts.pop(); // Remove last part (likely city)
      street = parts.join(',').trim();
    }
    
    return street.length > 0 ? street : null;
  }
  
  /**
   * Estimates distance based on address components
   */
  private estimateDistanceFromComponents(
    apollo: { city: string; state: string },
    listing: { city: string; state: string },
    zipMatch: boolean
  ): number {
    // If ZIP codes match, assume close proximity
    if (zipMatch) return 1;
    
    // Different states = far distance
    if (apollo.state && listing.state && apollo.state !== listing.state) {
      return 100; // Assume 100+ miles for different states
    }
    
    // Same city = close proximity
    if (apollo.city && listing.city && 
        this.normalizeCityName(apollo.city) === this.normalizeCityName(listing.city)) {
      return 2;
    }
    
    // Same state, different cities = medium distance
    if (apollo.state && listing.state && apollo.state === listing.state) {
      return 25; // Assume 25 miles for different cities in same state
    }
    
    return 50; // Unknown distance
  }
  
  /**
   * Finalizes the address match result
   */
  private finalizeAddressMatch(result: AddressMatchDetails): AddressMatchDetails {
    // Ensure score is within valid range
    result.score = Math.max(0, Math.min(this.maxScore, result.score));
    
    // Add final validation flags based on overall result
    if (result.score >= 15) {
      result.validationFlags.push('high_confidence_address_match');
    } else if (result.score >= 8) {
      result.validationFlags.push('medium_confidence_address_match');
    } else if (result.score >= 3) {
      result.validationFlags.push('low_confidence_address_match');
    } else {
      result.validationFlags.push('poor_address_match');
    }
    
    return result;
  }
}