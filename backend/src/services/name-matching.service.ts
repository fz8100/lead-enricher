/**
 * Healthcare-Specific Name Matching Service
 * Handles medical practice name variations, doctor names, and business entities
 */

import { 
  NameMatchDetails, 
  NameMatchComponents,
  MatchingContext 
} from '../types/matching.types';
import { 
  normalizeHealthcareName,
  extractDoctorName,
  generateNameVariations,
  isHealthcareBusiness,
  MEDICAL_TITLES,
  MEDICAL_SPECIALTIES,
  BUSINESS_ENTITY_SUFFIXES,
  NAME_VARIATIONS
} from '../utils/healthcare-patterns';
import { 
  calculateStringSimilarity,
  normalizeForMatching,
  removeStopWords
} from '../utils/normalization';
import { logger } from '../utils/logger';

export class NameMatchingService {
  private readonly maxScore = 25; // 25% weight in overall confidence
  private readonly fuzzyThreshold = 0.8; // 80% similarity threshold
  private readonly healthcareBonus = 3; // Bonus points for healthcare-specific matches

  /**
   * Matches business names between Apollo CSV data and listing data
   */
  async matchBusinessNames(context: MatchingContext): Promise<NameMatchDetails> {
    const startTime = Date.now();
    
    try {
      const apolloName = context.apolloData.organizationName;
      const listingName = context.listingData.businessName;
      
      logger.debug('Name matching started', {
        leadId: context.leadId,
        platform: context.platform,
        apolloName: apolloName || 'N/A',
        listingName: listingName || 'N/A'
      });
      
      // Initialize result with defaults
      const result: NameMatchDetails = {
        score: 0,
        exactMatch: false,
        fuzzyScore: 0,
        normalizedMatch: false,
        healthcareContext: false,
        originalName: apolloName,
        foundName: listingName,
        matchedComponents: {
          doctorName: false,
          practiceType: false,
          businessSuffix: false,
          locationName: false,
          specialtyMatch: false
        },
        validationFlags: []
      };
      
      // No name data to match
      if (!apolloName && !listingName) {
        result.validationFlags.push('no_name_data');
        logger.debug('No name data available for matching', { leadId: context.leadId });
        return result;
      }
      
      // Only one name available
      if (!apolloName || !listingName) {
        result.validationFlags.push('single_name_source');
        result.score = 2; // Small score for having at least one name
        logger.debug('Only one name available', { 
          leadId: context.leadId,
          hasApollo: !!apolloName,
          hasListing: !!listingName 
        });
        return result;
      }
      
      // Check if both are healthcare businesses
      const apolloIsHealthcare = isHealthcareBusiness(apolloName);
      const listingIsHealthcare = isHealthcareBusiness(listingName);
      
      if (apolloIsHealthcare || listingIsHealthcare) {
        result.healthcareContext = true;
        logger.debug('Healthcare context detected', {
          leadId: context.leadId,
          apolloIsHealthcare,
          listingIsHealthcare
        });
      }
      
      // Perform exact match first
      if (apolloName.toLowerCase() === listingName.toLowerCase()) {
        result.exactMatch = true;
        result.score = this.maxScore;
        result.fuzzyScore = 1.0;
        
        logger.info('Exact name match found', { leadId: context.leadId });
        return this.finalizeNameMatch(result, context);
      }
      
      // Normalize names for matching
      const normalizedApollo = normalizeHealthcareName(apolloName);
      const normalizedListing = normalizeHealthcareName(listingName);
      
      result.normalizedOriginal = normalizedApollo;
      result.normalizedFound = normalizedListing;
      
      // Check normalized match
      if (normalizedApollo && normalizedListing && 
          normalizedApollo.toLowerCase() === normalizedListing.toLowerCase()) {
        result.normalizedMatch = true;
        result.score = this.maxScore - 2; // Slightly less than exact match
        result.fuzzyScore = 0.95;
        
        logger.info('Normalized name match found', { leadId: context.leadId });
        return this.finalizeNameMatch(result, context);
      }
      
      // Perform fuzzy matching with healthcare-specific logic
      const fuzzyResult = await this.performHealthcareFuzzyMatch(apolloName, listingName, context);
      
      result.fuzzyScore = fuzzyResult.similarity;
      result.score = fuzzyResult.score;
      result.matchedComponents = fuzzyResult.components;
      result.validationFlags.push(...fuzzyResult.flags);
      
      // Apply healthcare context bonus
      if (result.healthcareContext && result.score > 10) {
        result.score += this.healthcareBonus;
        result.validationFlags.push('healthcare_context_bonus');
      }
      
      const processingTime = Date.now() - startTime;
      logger.debug('Name matching completed', {
        leadId: context.leadId,
        score: result.score,
        fuzzyScore: result.fuzzyScore,
        processingTime
      });
      
      return this.finalizeNameMatch(result, context);
      
    } catch (error) {
      logger.error('Name matching failed', {
        leadId: context.leadId,
        platform: context.platform,
        error: error instanceof Error ? error.message : String(error)
      });
      
      return {
        score: 0,
        exactMatch: false,
        fuzzyScore: 0,
        normalizedMatch: false,
        healthcareContext: false,
        matchedComponents: {
          doctorName: false,
          practiceType: false,
          businessSuffix: false,
          locationName: false,
          specialtyMatch: false
        },
        validationFlags: ['matching_error']
      };
    }
  }
  
  /**
   * Performs healthcare-specific fuzzy matching with component analysis
   */
  private async performHealthcareFuzzyMatch(
    apolloName: string, 
    listingName: string, 
    context: MatchingContext
  ): Promise<{
    similarity: number;
    score: number;
    components: NameMatchComponents;
    flags: string[];
  }> {
    const components: NameMatchComponents = {
      doctorName: false,
      practiceType: false,
      businessSuffix: false,
      locationName: false,
      specialtyMatch: false
    };
    const flags: string[] = [];
    
    // Generate variations for both names
    const apolloVariations = generateNameVariations(apolloName);
    const listingVariations = generateNameVariations(listingName);
    
    let bestSimilarity = 0;
    let bestScore = 0;
    
    // Test all combinations of variations
    for (const apolloVar of apolloVariations) {
      for (const listingVar of listingVariations) {
        const similarity = calculateStringSimilarity(
          normalizeForMatching(apolloVar),
          normalizeForMatching(listingVar)
        );
        
        if (similarity > bestSimilarity) {
          bestSimilarity = similarity;
        }
      }
    }
    
    // Component-based matching with enhanced analysis
    const componentResults = await this.analyzeNameComponents(apolloName, listingName, context);
    components.doctorName = componentResults.doctorName;
    components.practiceType = componentResults.practiceType;
    components.businessSuffix = componentResults.businessSuffix;
    components.locationName = componentResults.locationName;
    components.specialtyMatch = componentResults.specialtyMatch;
    
    // Enhanced scoring algorithm with healthcare context
    if (bestSimilarity >= this.fuzzyThreshold) {
      bestScore = Math.round(this.maxScore * bestSimilarity);
      flags.push('high_fuzzy_match');
    } else if (bestSimilarity >= 0.6) {
      bestScore = Math.round((this.maxScore * 0.7) * bestSimilarity); // Increased from 0.6
      flags.push('medium_fuzzy_match');
    } else if (bestSimilarity >= 0.45) { // Lowered threshold from 0.4
      bestScore = Math.round((this.maxScore * 0.4) * bestSimilarity); // Increased from 0.3
      flags.push('low_fuzzy_match');
    } else if (bestSimilarity >= 0.3) { // New tier for very low similarity
      bestScore = Math.round((this.maxScore * 0.2) * bestSimilarity);
      flags.push('very_low_fuzzy_match');
    } else {
      flags.push('poor_name_match');
    }
    
    // Enhanced component bonuses with healthcare focus
    let componentBonus = 0;
    if (components.doctorName) {
      componentBonus += 8; // doctorNameBonus
      flags.push('doctor_name_match');
    }
    if (components.practiceType) {
      componentBonus += 4; // Increased from 3
      flags.push('practice_type_match');
    }
    if (components.businessSuffix) {
      componentBonus += 2; // Increased from 1
      flags.push('business_suffix_match');
    }
    if (components.locationName) {
      componentBonus += 3; // Increased from 2
      flags.push('location_name_match');
    }
    if (components.specialtyMatch) {
      componentBonus += 6; // specialtyBonus (increased from 4)
      flags.push('specialty_match');
    }
    
    bestScore += componentBonus;
    
    // Check for common issues
    const commonWords = this.getCommonWords(apolloName, listingName);
    if (commonWords.length <= 1 && bestSimilarity < 0.8) {
      flags.push('common_words_only');
      bestScore = Math.max(0, bestScore - 5);
    }
    
    // Check for abbreviation mismatches
    if (this.hasAbbreviationMismatch(apolloName, listingName)) {
      flags.push('abbreviation_mismatch');
    }
    
    return {
      similarity: bestSimilarity,
      score: Math.min(this.maxScore, bestScore),
      components,
      flags
    };
  }
  
  /**
   * Analyzes name components for healthcare-specific matching
   */
  private async analyzeNameComponents(
    apolloName: string, 
    listingName: string, 
    context: MatchingContext
  ): Promise<NameMatchComponents> {
    const components: NameMatchComponents = {
      doctorName: false,
      practiceType: false,
      businessSuffix: false,
      locationName: false,
      specialtyMatch: false
    };
    
    // Extract and compare doctor names
    const apolloDoctor = extractDoctorName(apolloName);
    const listingDoctor = extractDoctorName(listingName);
    
    if (apolloDoctor && listingDoctor) {
      const similarity = this.matchDoctorNames(apolloDoctor, listingDoctor);
      if (similarity > 0.8) {
        components.doctorName = true;
        logger.debug('Doctor name match found', {
          leadId: context.leadId,
          apolloDoctor,
          listingDoctor,
          similarity
        });
      }
    }
    
    // Check for practice type matches
    const apolloPracticeType = this.extractPracticeType(apolloName);
    const listingPracticeType = this.extractPracticeType(listingName);
    
    if (apolloPracticeType && listingPracticeType && 
        apolloPracticeType.toLowerCase() === listingPracticeType.toLowerCase()) {
      components.practiceType = true;
    }
    
    // Check for business suffix matches
    components.businessSuffix = this.hasSimilarBusinessSuffix(apolloName, listingName);
    
    // Check for location matches (if available in context)
    if (context.apolloData.city) {
      components.locationName = this.containsLocation(listingName, context.apolloData.city);
    }
    
    // Check for specialty matches
    components.specialtyMatch = this.hasSpecialtyMatch(apolloName, listingName);
    
    return components;
  }
  
  /**
   * Matches doctor names considering common variations
   */
  private matchDoctorNames(doctor1: string, doctor2: string): number {
    const normalized1 = doctor1.toLowerCase().replace(/^dr\.?\s*/, '').trim();
    const normalized2 = doctor2.toLowerCase().replace(/^dr\.?\s*/, '').trim();
    
    // Exact match
    if (normalized1 === normalized2) return 1.0;
    
    // Check name variations
    const parts1 = normalized1.split(/\s+/);
    const parts2 = normalized2.split(/\s+/);
    
    // Check if one is a nickname of the other
    for (const part1 of parts1) {
      for (const part2 of parts2) {
        const variations = NAME_VARIATIONS[part1] || [];
        if (variations.includes(part2) || NAME_VARIATIONS[part2]?.includes(part1)) {
          return 0.9; // High confidence for known name variations
        }
      }
    }
    
    // Fuzzy match on normalized names
    return calculateStringSimilarity(normalized1, normalized2);
  }
  
  /**
   * Extracts practice type from business name
   */
  private extractPracticeType(businessName: string): string | null {
    const name = businessName.toLowerCase();
    
    const practiceTypes = [
      'dental', 'medical', 'vision', 'eye care', 'chiropractic',
      'physical therapy', 'mental health', 'veterinary', 'urgent care'
    ];
    
    for (const type of practiceTypes) {
      if (name.includes(type)) {
        return type;
      }
    }
    
    return null;
  }
  
  /**
   * Checks for similar business suffixes
   */
  private hasSimilarBusinessSuffix(name1: string, name2: string): boolean {
    const getSuffix = (name: string): string | null => {
      const words = name.split(/\s+/);
      const lastWord = words[words.length - 1]?.replace(/[.,]/g, '');
      
      return BUSINESS_ENTITY_SUFFIXES.includes(lastWord) ? lastWord : null;
    };
    
    const suffix1 = getSuffix(name1);
    const suffix2 = getSuffix(name2);
    
    if (!suffix1 || !suffix2) return false;
    
    // Normalize common variations
    const normalizeSuffix = (suffix: string): string => {
      const normalized = suffix.toLowerCase().replace(/\./g, '');
      const mappings: Record<string, string> = {
        'inc': 'incorporated',
        'llc': 'limited liability company',
        'pc': 'professional corporation',
        'pa': 'professional association'
      };
      return mappings[normalized] || normalized;
    };
    
    return normalizeSuffix(suffix1) === normalizeSuffix(suffix2);
  }
  
  /**
   * Checks if a business name contains a location
   */
  private containsLocation(businessName: string, city: string): boolean {
    if (!city) return false;
    
    const name = businessName.toLowerCase();
    const cityLower = city.toLowerCase();
    
    // Direct city name match
    if (name.includes(cityLower)) return true;
    
    // Check for common city abbreviations or variations
    const cityVariations = this.getCityVariations(city);
    return cityVariations.some(variation => name.includes(variation.toLowerCase()));
  }
  
  /**
   * Gets common variations of a city name
   */
  private getCityVariations(city: string): string[] {
    const variations = [city];
    
    // Add common abbreviations and variations
    const commonVariations: Record<string, string[]> = {
      'Saint': ['St', 'St.'],
      'Fort': ['Ft', 'Ft.'],
      'Mount': ['Mt', 'Mt.'],
      'North': ['N', 'N.'],
      'South': ['S', 'S.'],
      'East': ['E', 'E.'],
      'West': ['W', 'W.']
    };
    
    Object.entries(commonVariations).forEach(([full, abbrevs]) => {
      if (city.includes(full)) {
        abbrevs.forEach(abbrev => {
          variations.push(city.replace(full, abbrev));
        });
      }
    });
    
    return variations;
  }
  
  /**
   * Checks for medical specialty matches
   */
  private hasSpecialtyMatch(name1: string, name2: string): boolean {
    const extractSpecialties = (name: string): string[] => {
      const specialties: string[] = [];
      const nameLower = name.toLowerCase();
      
      Object.entries(MEDICAL_SPECIALTIES).forEach(([specialty, variations]) => {
        if (nameLower.includes(specialty.toLowerCase())) {
          specialties.push(specialty);
        }
        variations.forEach(variation => {
          if (nameLower.includes(variation.toLowerCase())) {
            specialties.push(specialty);
          }
        });
      });
      
      return [...new Set(specialties)];
    };
    
    const specialties1 = extractSpecialties(name1);
    const specialties2 = extractSpecialties(name2);
    
    // Check for any common specialties
    return specialties1.some(spec => specialties2.includes(spec));
  }
  
  /**
   * Gets common words between two names
   */
  private getCommonWords(name1: string, name2: string): string[] {
    const words1 = removeStopWords(name1).toLowerCase().split(/\s+/);
    const words2 = removeStopWords(name2).toLowerCase().split(/\s+/);
    
    return words1.filter(word => words2.includes(word) && word.length > 2);
  }
  
  /**
   * Checks for abbreviation mismatches that might indicate different businesses
   */
  private hasAbbreviationMismatch(name1: string, name2: string): boolean {
    // Check for conflicting medical specialties
    const specialties1 = Object.keys(MEDICAL_SPECIALTIES).filter(spec => 
      name1.toLowerCase().includes(spec.toLowerCase())
    );
    const specialties2 = Object.keys(MEDICAL_SPECIALTIES).filter(spec => 
      name2.toLowerCase().includes(spec.toLowerCase())
    );
    
    if (specialties1.length > 0 && specialties2.length > 0) {
      return !specialties1.some(spec => specialties2.includes(spec));
    }
    
    return false;
  }
  
  /**
   * Finalizes the name match result
   */
  private finalizeNameMatch(result: NameMatchDetails, context: MatchingContext): NameMatchDetails {
    // Ensure score is within valid range
    result.score = Math.max(0, Math.min(this.maxScore, result.score));
    
    // Add final validation flags
    if (result.score >= 20) {
      result.validationFlags.push('high_confidence_name_match');
    } else if (result.score >= 10) {
      result.validationFlags.push('medium_confidence_name_match');
    } else if (result.score >= 5) {
      result.validationFlags.push('low_confidence_name_match');
    } else {
      result.validationFlags.push('poor_name_match');
    }
    
    return result;
  }
}