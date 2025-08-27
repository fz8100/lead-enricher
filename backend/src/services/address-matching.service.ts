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
  isValidZipCode,
  calculateStringSimilarity
} from '../utils/normalization';
import { logger } from '../utils/logger';
import { GeocodingService, GeocodingResult } from './geocoding.service';

export class AddressMatchingService {
  private readonly maxScore = 20; // 20% weight in overall confidence
  private readonly maxDistanceMiles = 8; // Increased for healthcare facilities with multiple locations
  private readonly zipCodeRadius = 15; // Increased miles within ZIP code for healthcare systems
  private readonly medicalFacilityRadius = 12; // Special radius for medical facilities
  private readonly geocodingService: GeocodingService;

  constructor() {
    this.geocodingService = new GeocodingService({
      rateLimitPerSecond: 5, // Conservative rate limiting for address matching
      cacheTTL: 7 * 24 * 60 * 60, // 1 week cache for addresses
      retryAttempts: 2,
      timeout: 3000
    });
    
    logger.info('AddressMatchingService: Initialized with geocoding support');
  }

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
      // Graduated scoring based on proximity
      if (zipCodeMatch.exactMatch) {
        score += 10; // Increased bonus for exact match
        flags.push('exact_zip_match');
      } else if (zipCodeMatch.proximity === 'adjacent') {
        score += 8; // High score for adjacent ZIP codes
        flags.push('adjacent_zip_match');
      } else if (zipCodeMatch.proximity === 'nearby') {
        score += 6; // Medium score for nearby ZIP codes
        flags.push('nearby_zip_match');
      }
      flags.push('zip_code_match');
    } else if (apolloZip && listingZip) {
      flags.push('zip_code_mismatch');
      score -= 2; // Reduced penalty to be less harsh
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
    
    // Geographic distance calculation with geocoding service integration
    const geoDistanceResult = await this.calculatePreciseDistance(
      apolloAddress,
      listingAddress,
      context
    );

    let coordinates: any = undefined;
    if (geoDistanceResult) {
      distanceMiles = geoDistanceResult.distanceMiles;
      coordinates = geoDistanceResult.coordinates;
      
      flags.push('geocoded_distance');
      logger.debug('AddressMatchingService: Using precise geocoded distance', {
        leadId: context.leadId,
        distanceMiles,
        accuracy: geoDistanceResult.accuracy
      });
    } else {
      // Fallback to component-based estimation
      distanceMiles = this.estimateDistanceFromComponents(
        apolloCityState,
        listingCityState,
        zipCodeMatch.isMatch
      );
      flags.push('estimated_distance');
    }
    
    // Apply distance penalty with healthcare facility consideration
    if (distanceMiles > this.maxDistanceMiles) {
      // Check if this could be a healthcare system with multiple locations
      const isHealthcareSystem = this.isLikelyHealthcareSystem(apolloAddress, listingAddress);
      
      if (isHealthcareSystem && distanceMiles <= this.medicalFacilityRadius) {
        flags.push('healthcare_system_distance');
        score -= Math.min(3, Math.floor(distanceMiles - this.maxDistanceMiles)); // Reduced penalty
      } else {
        flags.push('distance_too_far');
        score -= Math.min(8, Math.floor(distanceMiles - this.maxDistanceMiles)); // Reduced penalty
      }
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
      flags,
      coordinates
    };
  }
  
  /**
   * Compares ZIP codes with validation - Enhanced for healthcare facilities
   */
  private compareZipCodes(zip1: string, zip2: string): {
    isMatch: boolean;
    exactMatch: boolean;
    proximity: 'exact' | 'adjacent' | 'nearby' | 'distant';
  } {
    if (!zip1 || !zip2) {
      return { isMatch: false, exactMatch: false, proximity: 'distant' };
    }
    
    // Validate ZIP code formats
    const valid1 = isValidZipCode(zip1);
    const valid2 = isValidZipCode(zip2);
    
    if (!valid1 || !valid2) {
      return { isMatch: false, exactMatch: false, proximity: 'distant' };
    }
    
    // Extract 5-digit ZIP codes for comparison
    const zip1Base = zip1.replace(/[^\d]/g, '').substring(0, 5);
    const zip2Base = zip2.replace(/[^\d]/g, '').substring(0, 5);
    
    if (zip1Base === zip2Base) {
      return { isMatch: true, exactMatch: true, proximity: 'exact' };
    }
    
    // Check ZIP code proximity for healthcare systems
    const zip1Num = parseInt(zip1Base);
    const zip2Num = parseInt(zip2Base);
    const zipDifference = Math.abs(zip1Num - zip2Num);
    
    // Adjacent ZIP codes (healthcare facilities often span multiple ZIP codes)
    if (zipDifference <= 5) {
      return { isMatch: true, exactMatch: false, proximity: 'adjacent' };
    }
    
    // Same first 3 digits indicates same general area
    if (zip1Base.substring(0, 3) === zip2Base.substring(0, 3)) {
      return { isMatch: true, exactMatch: false, proximity: 'nearby' };
    }
    
    // Same first 2 digits for large metropolitan areas
    if (zip1Base.substring(0, 2) === zip2Base.substring(0, 2) && zipDifference <= 100) {
      return { isMatch: true, exactMatch: false, proximity: 'nearby' };
    }
    
    return { isMatch: false, exactMatch: false, proximity: 'distant' };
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
   * Normalizes city names for comparison - Enhanced for healthcare contexts
   */
  private normalizeCityName(city: string): string {
    let normalized = city.toLowerCase().trim();
    
    // Handle common city name variations and healthcare-specific patterns
    const cityMappings: Record<string, string> = {
      'saint': 'st',
      'st.': 'st',
      'fort': 'ft',
      'ft.': 'ft',
      'mount': 'mt',
      'mt.': 'mt',
      'north': 'n',
      'south': 's',
      'east': 'e',
      'west': 'w',
      'northeast': 'ne',
      'northwest': 'nw',
      'southeast': 'se',
      'southwest': 'sw'
    };
    
    Object.entries(cityMappings).forEach(([from, to]) => {
      normalized = normalized.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
    });
    
    // Remove common suffixes that don't affect matching
    const suffixesToRemove = ['city', 'town', 'village', 'borough'];
    suffixesToRemove.forEach(suffix => {
      normalized = normalized.replace(new RegExp(`\\b${suffix}\\b$`, 'g'), '').trim();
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
   * Estimates distance based on address components - Enhanced for healthcare facilities
   */
  private estimateDistanceFromComponents(
    apollo: { city: string; state: string },
    listing: { city: string; state: string },
    zipMatch: boolean
  ): number {
    // If ZIP codes match exactly, assume very close proximity
    if (zipMatch) return 0.5;
    
    // Different states = far distance (but allow for border cases)
    if (apollo.state && listing.state && apollo.state !== listing.state) {
      // Check for border metropolitan areas
      const borderMetroAreas = [
        ['NY', 'NJ'], ['PA', 'NJ'], ['DC', 'VA'], ['DC', 'MD'],
        ['IL', 'IN'], ['MO', 'KS'], ['TX', 'OK']
      ];
      
      const isBorderArea = borderMetroAreas.some(([state1, state2]) => 
        (apollo.state === state1 && listing.state === state2) ||
        (apollo.state === state2 && listing.state === state1)
      );
      
      return isBorderArea ? 15 : 75; // Reduced distance for border areas
    }
    
    // Same city = close proximity
    if (apollo.city && listing.city && 
        this.normalizeCityName(apollo.city) === this.normalizeCityName(listing.city)) {
      return 1; // Reduced from 2
    }
    
    // Check for metropolitan area variations
    const metroVariations = this.getMetropolitanAreaVariations(apollo.city, listing.city);
    if (metroVariations) {
      return 5; // Close metropolitan area
    }
    
    // Same state, different cities = medium distance
    if (apollo.state && listing.state && apollo.state === listing.state) {
      return 20; // Reduced from 25 miles
    }
    
    return 40; // Reduced unknown distance
  }
  
  /**
   * Checks for metropolitan area variations
   */
  private getMetropolitanAreaVariations(city1?: string, city2?: string): boolean {
    if (!city1 || !city2) return false;
    
    const metro1 = this.normalizeCityName(city1);
    const metro2 = this.normalizeCityName(city2);
    
    // Common metropolitan area variations
    const metroAreas: Record<string, string[]> = {
      'los angeles': ['la', 'hollywood', 'beverly hills', 'santa monica', 'west hollywood'],
      'new york': ['nyc', 'manhattan', 'brooklyn', 'queens', 'bronx', 'new york city'],
      'chicago': ['chi', 'windy city'],
      'san francisco': ['sf', 'frisco'],
      'philadelphia': ['philly'],
      'las vegas': ['vegas'],
      'new orleans': ['nola'],
      'washington': ['dc', 'washington dc'],
      'miami': ['miami beach', 'south beach']
    };
    
    for (const [metro, variations] of Object.entries(metroAreas)) {
      if ((metro1 === metro && variations.includes(metro2)) ||
          (metro2 === metro && variations.includes(metro1)) ||
          (variations.includes(metro1) && variations.includes(metro2))) {
        return true;
      }
    }
    
    return false;
  }
  
  /**
   * Calculate precise distance using geocoding service
   */
  private async calculatePreciseDistance(
    apolloAddress: string,
    listingAddress: string,
    context: MatchingContext
  ): Promise<{
    distanceMiles: number;
    coordinates?: {
      original?: { lat: number; lng: number };
      found?: { lat: number; lng: number };
    };
    accuracy: string;
  } | null> {
    try {
      const distanceResult = await this.geocodingService.calculateDistance(
        apolloAddress,
        listingAddress
      );

      if (!distanceResult) {
        return null;
      }

      // Get individual geocoding results for coordinate information
      const [apolloGeocode, listingGeocode] = await Promise.all([
        this.geocodingService.geocodeAddress(apolloAddress),
        this.geocodingService.geocodeAddress(listingAddress)
      ]);

      const coordinates: {
        original?: { lat: number; lng: number };
        found?: { lat: number; lng: number };
      } = {};

      if (apolloGeocode) {
        coordinates.original = apolloGeocode.coordinates;
      }
      if (listingGeocode) {
        coordinates.found = listingGeocode.coordinates;
      }

      // Determine overall accuracy based on both geocoding results
      const accuracy = this.determineOverallAccuracy(apolloGeocode, listingGeocode);

      return {
        distanceMiles: distanceResult.distanceMiles,
        coordinates: Object.keys(coordinates).length > 0 ? coordinates : undefined,
        accuracy
      };

    } catch (error) {
      logger.error('AddressMatchingService: Failed to calculate precise distance', {
        leadId: context.leadId,
        apolloAddress,
        listingAddress,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Determine overall accuracy from two geocoding results
   */
  private determineOverallAccuracy(
    apollo: GeocodingResult | null,
    listing: GeocodingResult | null
  ): string {
    if (!apollo && !listing) return 'unknown';
    if (!apollo || !listing) return 'partial';

    // Use the less accurate of the two results
    const accuracyRanking = {
      'rooftop': 4,
      'range_interpolated': 3,
      'geometric_center': 2,
      'approximate': 1
    };

    const apolloRank = accuracyRanking[apollo.accuracy] || 0;
    const listingRank = accuracyRanking[listing.accuracy] || 0;
    
    const minRank = Math.min(apolloRank, listingRank);
    
    for (const [accuracy, rank] of Object.entries(accuracyRanking)) {
      if (rank === minRank) {
        return accuracy;
      }
    }

    return 'approximate';
  }

  /**
   * Get geocoding service health status
   */
  getGeocodingHealthStatus(): ReturnType<typeof this.geocodingService.getHealthStatus> {
    return this.geocodingService.getHealthStatus();
  }

  /**
   * Get geocoding cache statistics
   */
  getGeocodingCacheStats(): ReturnType<typeof this.geocodingService.getCacheStats> {
    return this.geocodingService.getCacheStats();
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.geocodingService.destroy();
    logger.info('AddressMatchingService: Destroyed and cleaned up resources');
  }

  /**
   * Checks if the addresses suggest a healthcare system with multiple locations
   */
  private isLikelyHealthcareSystem(apolloAddress: string, listingAddress: string): boolean {
    const healthcareSystemPatterns = [
      /\b(?:medical\s+center|health\s+system|healthcare\s+network|hospital\s+system)\b/i,
      /\b(?:regional|community|university|memorial)\s+(?:medical|health|hospital)\b/i,
      /\b(?:clinic|center|practice)\s+(?:network|system|group)\b/i
    ];
    
    return healthcareSystemPatterns.some(pattern => 
      pattern.test(apolloAddress) || pattern.test(listingAddress)
    );
  }
  
  /**
   * Finalizes the address match result - Enhanced for healthcare
   */
  private finalizeAddressMatch(result: AddressMatchDetails): AddressMatchDetails {
    // Healthcare-specific adjustments
    if (result.zipCodeMatch && result.cityMatch && result.stateMatch) {
      // Bonus for complete address alignment in healthcare context
      result.score = Math.min(this.maxScore, result.score + 2);
      result.validationFlags.push('complete_address_alignment');
    }
    
    // Ensure score is within valid range
    result.score = Math.max(0, Math.min(this.maxScore, result.score));
    
    // Add final validation flags based on overall result
    if (result.score >= 17) {
      result.validationFlags.push('very_high_confidence_address_match');
    } else if (result.score >= 13) {
      result.validationFlags.push('high_confidence_address_match');
    } else if (result.score >= 8) {
      result.validationFlags.push('medium_confidence_address_match');
    } else if (result.score >= 4) {
      result.validationFlags.push('low_confidence_address_match');
    } else {
      result.validationFlags.push('poor_address_match');
    }
    
    // Healthcare-specific flags
    if (result.distanceMiles <= 1 && result.zipCodeMatch) {
      result.validationFlags.push('same_facility_location');
    }
    
    if (result.distanceMiles <= 5 && result.cityMatch) {
      result.validationFlags.push('local_healthcare_area');
    }
    
    return result;
  }
}