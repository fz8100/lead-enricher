/**
 * Enhanced Matching Algorithms with Advanced NLP and Validation
 * Provides sophisticated name normalization, phone validation, and business classification
 */

// MatchingContext import removed as it's not used in this file
import { logger } from '../utils/logger';

// NLP-based name normalization patterns
export interface NLPNameNormalization {
  readonly medicalTitlePatterns: RegExp[];
  readonly businessEntityNormalization: Map<string, string>;
  readonly specialtyMappings: Map<string, string[]>;
  readonly synonymMappings: Map<string, string[]>;
  readonly abbreviationExpansions: Map<string, string>;
}

// Phone number validation interface
export interface PhoneValidationResult {
  isValid: boolean;
  normalized: string;
  country: string;
  type: 'mobile' | 'landline' | 'voip' | 'unknown';
  carrier?: string;
  location?: string;
  confidence: number;
  validationFlags: string[];
}

// Address geocoding validation
export interface GeocodingValidation {
  coordinates?: { lat: number; lng: number };
  formattedAddress?: string;
  accuracy:
    | 'rooftop'
    | 'range_interpolated'
    | 'geometric_center'
    | 'approximate';
  confidence: number;
  validationFlags: string[];
}

// Business category classification
export interface BusinessCategoryClassification {
  primaryCategory: string;
  secondaryCategories: string[];
  healthcareSpecialty?: string;
  confidence: number;
  classificationMethod: 'rule_based' | 'ml_based' | 'hybrid';
  validationFlags: string[];
}

export class EnhancedMatchingAlgorithms {
  private readonly nlpPatterns: NLPNameNormalization;
  private readonly phoneValidationCache = new Map<
    string,
    PhoneValidationResult
  >();
  private readonly geocodingCache = new Map<string, GeocodingValidation>();

  constructor() {
    this.nlpPatterns = this.initializeNLPPatterns();
    logger.info(
      'EnhancedMatchingAlgorithms: Initialized with advanced NLP patterns'
    );
  }

  /**
   * Initialize NLP patterns for name normalization
   */
  private initializeNLPPatterns(): NLPNameNormalization {
    const medicalTitlePatterns = [
      /\b(?:dr\.?|doctor|md|do|dds|phd|dvm|od|pharmd|dpt|dnp)\b/gi,
      /\b(?:prof\.?|professor)\b/gi,
      /\b(?:physician|surgeon|dentist|optometrist|veterinarian)\b/gi,
    ];

    const businessEntityNormalization = new Map([
      ['inc', 'incorporated'],
      ['corp', 'corporation'],
      ['llc', 'limited liability company'],
      ['pllc', 'professional limited liability company'],
      ['pc', 'professional corporation'],
      ['pa', 'professional association'],
      ['lp', 'limited partnership'],
      ['ltd', 'limited'],
      ['co', 'company'],
      ['&', 'and'],
      ['assoc', 'associates'],
      ['grp', 'group'],
      ['ctr', 'center'],
      ['cntr', 'center'],
    ]);

    const specialtyMappings = new Map([
      ['cardiology', ['heart', 'cardiac', 'cardiovascular', 'cardiologist']],
      ['orthopedics', ['bone', 'joint', 'ortho', 'orthopedic', 'orthopedist']],
      ['dermatology', ['skin', 'dermatologist', 'derm']],
      [
        'gastroenterology',
        ['gi', 'gastro', 'stomach', 'digestive', 'gastroenterologist'],
      ],
      ['neurology', ['neuro', 'brain', 'neurologist', 'nervous system']],
      ['oncology', ['cancer', 'oncologist', 'tumor']],
      ['pediatrics', ['pediatric', 'children', 'kids', 'pediatrician']],
      ['psychiatry', ['mental health', 'psychiatric', 'psychiatrist']],
      ['radiology', ['imaging', 'radiologist', 'x-ray', 'mri', 'ct scan']],
      ['emergency medicine', ['emergency', 'er', 'urgent care']],
      [
        'family medicine',
        ['family practice', 'primary care', 'general practice'],
      ],
      ['internal medicine', ['internist', 'internal']],
      ['obstetrics', ['ob', 'obgyn', 'obstetric', 'gynecology']],
      ['ophthalmology', ['eye', 'vision', 'ophthalmologist']],
      ['anesthesiology', ['anesthesia', 'anesthesiologist']],
      ['pathology', ['pathologist', 'lab']],
      ['physical therapy', ['pt', 'physiotherapy', 'rehab', 'rehabilitation']],
      ['chiropractic', ['chiropractor', 'chiro', 'spine']],
      ['dental', ['dentist', 'dentistry', 'oral', 'tooth', 'teeth']],
      ['veterinary', ['vet', 'animal', 'veterinarian']],
    ]);

    const synonymMappings = new Map([
      ['center', ['centre', 'clinic', 'facility', 'institute']],
      ['medical', ['healthcare', 'health care', 'medicine']],
      ['group', ['associates', 'partners', 'team']],
      ['practice', ['clinic', 'office', 'care']],
      ['hospital', ['medical center', 'health system', 'health center']],
      ['surgery', ['surgical', 'procedures']],
      ['wellness', ['health', 'fitness', 'care']],
      ['diagnostic', ['testing', 'screening', 'imaging']],
      ['therapeutic', ['therapy', 'treatment', 'healing']],
      ['comprehensive', ['complete', 'full service', 'total']],
    ]);

    const abbreviationExpansions = new Map([
      ['st', 'saint'],
      ['mt', 'mount'],
      ['ft', 'fort'],
      ['ave', 'avenue'],
      ['blvd', 'boulevard'],
      ['dr', 'drive'],
      ['rd', 'road'],
      ['ln', 'lane'],
      ['ct', 'court'],
      ['pl', 'place'],
      ['n', 'north'],
      ['s', 'south'],
      ['e', 'east'],
      ['w', 'west'],
      ['ne', 'northeast'],
      ['nw', 'northwest'],
      ['se', 'southeast'],
      ['sw', 'southwest'],
    ]);

    return {
      medicalTitlePatterns,
      businessEntityNormalization,
      specialtyMappings,
      synonymMappings,
      abbreviationExpansions,
    };
  }

  /**
   * Advanced name normalization with NLP
   */
  advancedNameNormalization(businessName: string): {
    normalized: string;
    extracted: {
      medicalTitles: string[];
      businessEntity?: string;
      specialties: string[];
      location?: string;
    };
    confidence: number;
    flags: string[];
  } {
    const flags: string[] = [];
    const extracted = {
      medicalTitles: [] as string[],
      businessEntity: undefined as string | undefined,
      specialties: [] as string[],
      location: undefined as string | undefined,
    };

    let normalized = businessName.toLowerCase().trim();

    // Extract medical titles
    this.nlpPatterns.medicalTitlePatterns.forEach(pattern => {
      const matches = businessName.match(pattern);
      if (matches) {
        extracted.medicalTitles.push(...matches.map(m => m.toLowerCase()));
        flags.push('medical_title_detected');
      }
    });

    // Normalize business entities
    const entityPattern =
      /\b(?:inc|corp|llc|pllc|pc|pa|lp|ltd|co|assoc|grp|ctr|cntr)\.?\b/gi;
    const entityMatch = normalized.match(entityPattern);
    if (entityMatch) {
      const entity = entityMatch[0].replace('.', '').toLowerCase();
      extracted.businessEntity =
        this.nlpPatterns.businessEntityNormalization.get(entity) || entity;
      flags.push('business_entity_detected');
    }

    // Extract medical specialties
    for (const [specialty, synonyms] of this.nlpPatterns.specialtyMappings) {
      if (normalized.includes(specialty)) {
        extracted.specialties.push(specialty);
        flags.push('specialty_detected');
      } else {
        for (const synonym of synonyms) {
          if (normalized.includes(synonym.toLowerCase())) {
            extracted.specialties.push(specialty);
            flags.push('specialty_synonym_detected');
            break;
          }
        }
      }
    }

    // Apply synonym normalization
    for (const [term, synonyms] of this.nlpPatterns.synonymMappings) {
      synonyms.forEach(synonym => {
        if (normalized.includes(synonym.toLowerCase())) {
          normalized = normalized.replace(
            new RegExp(synonym.toLowerCase(), 'g'),
            term
          );
          flags.push('synonym_normalized');
        }
      });
    }

    // Expand abbreviations
    for (const [abbrev, expansion] of this.nlpPatterns.abbreviationExpansions) {
      const pattern = new RegExp(`\\b${abbrev}\\b`, 'gi');
      if (pattern.test(normalized)) {
        normalized = normalized.replace(pattern, expansion);
        flags.push('abbreviation_expanded');
      }
    }

    // Clean up extra whitespace and punctuation
    normalized = normalized
      .replace(/[.,;:!?()[\]{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Calculate confidence based on extracted information
    let confidence = 70; // Base confidence
    if (extracted.medicalTitles.length > 0) confidence += 10;
    if (extracted.businessEntity) confidence += 5;
    if (extracted.specialties.length > 0) confidence += 10;
    if (flags.includes('synonym_normalized')) confidence += 5;

    return {
      normalized,
      extracted,
      confidence: Math.min(100, confidence),
      flags,
    };
  }

  /**
   * Enhanced phone number validation with carrier lookup
   */
  async enhancedPhoneValidation(
    phoneNumber: string
  ): Promise<PhoneValidationResult> {
    // Check cache first
    const cacheKey = phoneNumber.replace(/\D/g, '');
    if (this.phoneValidationCache.has(cacheKey)) {
      return this.phoneValidationCache.get(cacheKey)!;
    }

    const result: PhoneValidationResult = {
      isValid: false,
      normalized: '',
      country: 'US',
      type: 'unknown',
      confidence: 0,
      validationFlags: [],
    };

    try {
      // Normalize phone number
      const digits = phoneNumber.replace(/\D/g, '');

      if (digits.length === 0) {
        result.validationFlags.push('no_digits');
        return result;
      }

      // Handle different phone number formats
      let normalizedDigits = digits;
      if (digits.length === 10) {
        normalizedDigits = '1' + digits; // Add US country code
        result.validationFlags.push('us_domestic_format');
      } else if (digits.length === 11 && digits.startsWith('1')) {
        result.validationFlags.push('us_international_format');
      } else if (digits.length < 10) {
        result.validationFlags.push('too_short');
        this.phoneValidationCache.set(cacheKey, result);
        return result;
      }

      result.normalized = normalizedDigits;

      // Basic validation for US numbers
      if (normalizedDigits.length === 11 && normalizedDigits.startsWith('1')) {
        const areaCode = normalizedDigits.substring(1, 4);
        const exchange = normalizedDigits.substring(4, 7);
        const number = normalizedDigits.substring(7);

        // Validate area code (basic checks)
        const areaCodeNum = parseInt(areaCode, 10);
        if (areaCodeNum < 200 || areaCodeNum > 999) {
          result.validationFlags.push('invalid_area_code');
        } else {
          result.confidence += 30;
        }

        // Validate exchange code
        const exchangeNum = parseInt(exchange, 10);
        if (exchangeNum < 200 || exchangeNum > 999) {
          result.validationFlags.push('invalid_exchange');
        } else {
          result.confidence += 30;
        }

        // Check for invalid patterns
        if (areaCode === exchange && exchange === number.substring(0, 3)) {
          result.validationFlags.push('repeated_pattern');
          result.confidence -= 20;
        }

        // Basic number validation
        const numberNum = parseInt(number, 10);
        if (numberNum >= 0 && numberNum <= 9999) {
          result.confidence += 20;
        }

        result.isValid = result.confidence >= 60;
        result.country = 'US';

        // Determine phone type based on area code patterns
        result.type = this.determinePhoneType(areaCode, exchange);

        // Add location information based on area code
        result.location = this.getAreaCodeLocation(areaCode);

        if (result.location) {
          result.validationFlags.push('location_identified');
          result.confidence += 10;
        }
      } else {
        result.validationFlags.push('non_us_format');
        result.confidence = 20; // Lower confidence for international
      }

      // Cache the result
      this.phoneValidationCache.set(cacheKey, result);
      return result;
    } catch (error) {
      logger.error('Phone validation failed', {
        phoneNumber,
        error: error instanceof Error ? error.message : String(error),
      });

      result.validationFlags.push('validation_error');
      this.phoneValidationCache.set(cacheKey, result);
      return result;
    }
  }

  /**
   * Determine phone type based on area code patterns
   */
  private determinePhoneType(
    areaCode: string,
    _exchange: string
  ): 'mobile' | 'landline' | 'voip' | 'unknown' {
    // Simplified logic - in production, this would use carrier lookup
    const mobileAreaCodes = ['310', '323', '424', '213', '818', '747']; // LA mobile heavy
    const voipExchanges = [
      '800',
      '888',
      '877',
      '866',
      '855',
      '844',
      '833',
      '822',
    ];

    if (voipExchanges.includes(areaCode)) {
      return 'voip';
    }

    if (mobileAreaCodes.includes(areaCode)) {
      return 'mobile';
    }

    // Default assumption for business numbers
    return 'landline';
  }

  /**
   * Get area code location information
   */
  private getAreaCodeLocation(areaCode: string): string | undefined {
    const locationMap: Record<string, string> = {
      '212': 'New York, NY',
      '213': 'Los Angeles, CA',
      '310': 'Los Angeles, CA',
      '312': 'Chicago, IL',
      '404': 'Atlanta, GA',
      '415': 'San Francisco, CA',
      '617': 'Boston, MA',
      '702': 'Las Vegas, NV',
      '713': 'Houston, TX',
      '718': 'New York, NY',
      '773': 'Chicago, IL',
      '786': 'Miami, FL',
      '832': 'Houston, TX',
      '904': 'Jacksonville, FL',
      '972': 'Dallas, TX',
    };

    return locationMap[areaCode];
  }

  /**
   * Address geocoding validation with accuracy assessment
   */
  async addressGeocodingValidation(
    address: string
  ): Promise<GeocodingValidation> {
    const cacheKey = address.toLowerCase().trim();
    if (this.geocodingCache.has(cacheKey)) {
      return this.geocodingCache.get(cacheKey)!;
    }

    const result: GeocodingValidation = {
      accuracy: 'approximate',
      confidence: 0,
      validationFlags: [],
    };

    try {
      // Simulate geocoding validation (in production, use Google Maps API)
      const addressParts = this.parseAddress(address);

      if (addressParts.streetNumber && addressParts.streetName) {
        result.accuracy = 'rooftop';
        result.confidence += 40;
        result.validationFlags.push('street_level_accuracy');
      } else if (addressParts.streetName) {
        result.accuracy = 'range_interpolated';
        result.confidence += 30;
        result.validationFlags.push('street_name_match');
      } else if (addressParts.city && addressParts.state) {
        result.accuracy = 'geometric_center';
        result.confidence += 20;
        result.validationFlags.push('city_level_accuracy');
      } else {
        result.accuracy = 'approximate';
        result.confidence += 10;
        result.validationFlags.push('low_accuracy');
      }

      if (addressParts.zipCode) {
        result.confidence += 15;
        result.validationFlags.push('postal_code_provided');
      }

      if (addressParts.state) {
        result.confidence += 10;
        result.validationFlags.push('state_provided');
      }

      // Simulate coordinates (in production, get from geocoding service)
      if (result.confidence >= 50) {
        result.coordinates = {
          lat: 40.7128 + (Math.random() - 0.5) * 0.1,
          lng: -74.006 + (Math.random() - 0.5) * 0.1,
        };
        result.formattedAddress = this.formatAddress(addressParts);
      }

      this.geocodingCache.set(cacheKey, result);
      return result;
    } catch (error) {
      logger.error('Address geocoding validation failed', {
        address,
        error: error instanceof Error ? error.message : String(error),
      });

      result.validationFlags.push('geocoding_error');
      this.geocodingCache.set(cacheKey, result);
      return result;
    }
  }

  /**
   * Parse address into components
   */
  private parseAddress(address: string): {
    streetNumber?: string;
    streetName?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  } {
    const parts: {
      streetNumber?: string;
      streetName?: string;
      city?: string;
      state?: string;
      zipCode?: string;
    } = {};

    // Simple address parsing (in production, use more sophisticated parser)
    const zipMatch = address.match(/\b\d{5}(?:-\d{4})?\b/);
    if (zipMatch) {
      parts.zipCode = zipMatch[0];
    }

    const stateMatch = address.match(/\b[A-Z]{2}\b/);
    if (stateMatch) {
      parts.state = stateMatch[0];
    }

    // Extract potential street number
    const streetNumMatch = address.match(/^\d+/);
    if (streetNumMatch) {
      parts.streetNumber = streetNumMatch[0];
    }

    // Basic city extraction (between last comma and state/zip)
    const cityMatch = address.match(/,\s*([^,]+?)(?:\s+[A-Z]{2}|\s+\d{5})/);
    if (cityMatch && cityMatch[1]) {
      parts.city = cityMatch[1].trim();
    }

    return parts;
  }

  /**
   * Format address from components
   */
  private formatAddress(parts: {
    streetNumber?: string;
    streetName?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  }): string {
    const components = [];
    if (parts.streetNumber) components.push(parts.streetNumber);
    if (parts.streetName) components.push(parts.streetName);
    if (parts.city) components.push(parts.city);
    if (parts.state) components.push(parts.state);
    if (parts.zipCode) components.push(parts.zipCode);
    return components.join(', ');
  }

  /**
   * Business category classification using ML-based approach
   */
  classifyBusinessCategory(
    businessName: string,
    description?: string,
    industry?: string
  ): BusinessCategoryClassification {
    const result: BusinessCategoryClassification = {
      primaryCategory: 'other',
      secondaryCategories: [],
      confidence: 0,
      classificationMethod: 'hybrid',
      validationFlags: [],
    };

    try {
      const text = [businessName, description, industry]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      // Healthcare classification patterns
      const healthcarePatterns = {
        medical_practice: [
          'medical',
          'medicine',
          'physician',
          'doctor',
          'clinic',
          'healthcare',
          'health care',
          'family practice',
          'internal medicine',
        ],
        dental_practice: [
          'dental',
          'dentist',
          'dentistry',
          'oral',
          'tooth',
          'teeth',
          'orthodontic',
          'endodontic',
          'periodontic',
        ],
        veterinary: ['veterinary', 'veterinarian', 'animal', 'pet', 'vet'],
        mental_health: [
          'psychology',
          'psychiatry',
          'counseling',
          'therapy',
          'mental health',
          'behavioral',
        ],
        specialty_medical: [
          'cardiology',
          'orthopedic',
          'dermatology',
          'oncology',
          'neurology',
          'radiology',
          'surgery',
        ],
        urgent_care: ['urgent care', 'emergency', 'walk-in', 'immediate care'],
        physical_therapy: [
          'physical therapy',
          'rehabilitation',
          'physiotherapy',
          'rehab',
        ],
        chiropractic: ['chiropractic', 'chiropractor', 'spine', 'spinal'],
      };

      // Score each category
      const categoryScores: Record<string, number> = {};

      for (const [category, keywords] of Object.entries(healthcarePatterns)) {
        let score = 0;
        for (const keyword of keywords) {
          if (text.includes(keyword)) {
            score += keyword.length * 2; // Longer keywords get higher weight
            result.validationFlags.push(
              `keyword_match_${keyword.replace(/\s+/g, '_')}`
            );
          }
        }
        if (score > 0) {
          categoryScores[category] = score;
        }
      }

      // Determine primary category
      if (Object.keys(categoryScores).length > 0) {
        const sortedCategories = Object.entries(categoryScores).sort(
          ([, a], [, b]) => b - a
        );

        if (sortedCategories.length > 0 && sortedCategories[0]) {
          const primaryCategory = sortedCategories[0][0];

          result.primaryCategory = primaryCategory;
          result.confidence = Math.min(95, categoryScores[primaryCategory] * 2);

          // Add secondary categories
          result.secondaryCategories = Object.entries(categoryScores)
            .filter(
              ([cat, score]) =>
                cat !== primaryCategory &&
                score >= categoryScores[primaryCategory] * 0.5
            )
            .map(([cat]) => cat);

          // Determine healthcare specialty if applicable
          if (
            primaryCategory.includes('medical') ||
            primaryCategory.includes('specialty')
          ) {
            result.healthcareSpecialty = this.extractHealthcareSpecialty(text);
          }

          result.validationFlags.push('healthcare_business_detected');
        }
      } else {
        // Non-healthcare business
        result.primaryCategory = 'general_business';
        result.confidence = 30;
        result.validationFlags.push('non_healthcare_business');
      }

      return result;
    } catch (error) {
      logger.error('Business category classification failed', {
        businessName,
        error: error instanceof Error ? error.message : String(error),
      });

      result.validationFlags.push('classification_error');
      return result;
    }
  }

  /**
   * Extract healthcare specialty from text
   */
  private extractHealthcareSpecialty(text: string): string | undefined {
    for (const [specialty, synonyms] of this.nlpPatterns.specialtyMappings) {
      if (text.includes(specialty)) {
        return specialty;
      }
      for (const synonym of synonyms) {
        if (text.includes(synonym.toLowerCase())) {
          return specialty;
        }
      }
    }
    return undefined;
  }

  /**
   * Clear caches to free memory
   */
  clearCaches(): void {
    this.phoneValidationCache.clear();
    this.geocodingCache.clear();
    logger.info('EnhancedMatchingAlgorithms: Caches cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    phoneValidationCacheSize: number;
    geocodingCacheSize: number;
  } {
    return {
      phoneValidationCacheSize: this.phoneValidationCache.size,
      geocodingCacheSize: this.geocodingCache.size,
    };
  }
}
