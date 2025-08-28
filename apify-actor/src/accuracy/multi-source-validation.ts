/**
 * Multi-Source Validation System
 * Cross-references Google and Yelp data with consensus scoring and quality assessment
 */

import { Platform, Enrichment, MatchFactors } from '../types/shared.types';
import { logger } from '../utils/logger';

// Multi-source validation interfaces
export interface CrossReferenceResult {
  googleData?: EnrichmentData;
  yelpData?: EnrichmentData;
  consensus: ConsensusScoring;
  dataQuality: DataQualityScoring;
  confidenceInterval: ConfidenceInterval;
  validationFlags: string[];
}

export interface EnrichmentData {
  platform: Platform;
  businessName: string;
  rating?: number;
  reviewCount?: number;
  phoneNumber?: string;
  address?: string;
  website?: string;
  categories?: string[];
  businessHours?: Record<string, string>;
  confidence: number;
  lastUpdated: Date;
}

export interface ConsensusScoring {
  overallConsensus: number;
  fieldConsensus: {
    businessName: number;
    phoneNumber: number;
    address: number;
    website: number;
    categories: number;
  };
  conflictFlags: string[];
  agreementLevel: 'high' | 'medium' | 'low' | 'conflicting';
}

export interface DataQualityScoring {
  completeness: number;
  accuracy: number;
  consistency: number;
  freshness: number;
  overall: number;
  qualityFlags: string[];
}

export interface ConfidenceInterval {
  lower: number;
  upper: number;
  mean: number;
  standardDeviation: number;
  sampleSize: number;
  reliability: 'very_high' | 'high' | 'medium' | 'low' | 'unreliable';
}

// Weighted scoring configuration
export interface ValidationWeights {
  businessName: number;
  phoneNumber: number;
  address: number;
  website: number;
  rating: number;
  reviewCount: number;
  categories: number;
}

export class MultiSourceValidation {
  private readonly validationWeights: ValidationWeights = {
    businessName: 0.25,
    phoneNumber: 0.20,
    address: 0.20,
    website: 0.15,
    rating: 0.10,
    reviewCount: 0.05,
    categories: 0.05
  };

  private readonly qualityThresholds = {
    completeness: { high: 80, medium: 60, low: 40 },
    accuracy: { high: 85, medium: 70, low: 50 },
    consistency: { high: 90, medium: 75, low: 60 },
    freshness: { high: 95, medium: 80, low: 60 }
  };

  constructor() {
    logger.info('MultiSourceValidation: Initialized with consensus scoring');
  }

  /**
   * Cross-reference data from Google and Yelp sources
   */
  async crossReferenceData(
    googleEnrichment?: Enrichment,
    yelpEnrichment?: Enrichment
  ): Promise<CrossReferenceResult> {
    const startTime = Date.now();
    
    try {
      logger.debug('Starting multi-source cross-reference validation');

      const result: CrossReferenceResult = {
        consensus: this.initializeConsensusScoring(),
        dataQuality: this.initializeDataQualityScoring(),
        confidenceInterval: this.initializeConfidenceInterval(),
        validationFlags: []
      };

      // Convert enrichments to enrichment data
      if (googleEnrichment) {
        result.googleData = this.convertEnrichmentToData(googleEnrichment, 'GOOGLE');
      }
      
      if (yelpEnrichment) {
        result.yelpData = this.convertEnrichmentToData(yelpEnrichment, 'YELP');
      }

      // Validate we have at least one data source
      if (!result.googleData && !result.yelpData) {
        result.validationFlags.push('no_data_sources');
        logger.warn('No data sources available for cross-reference validation');
        return result;
      }

      // Perform consensus scoring
      result.consensus = await this.calculateConsensusScoring(
        result.googleData,
        result.yelpData
      );

      // Calculate data quality metrics
      result.dataQuality = await this.calculateDataQualityScoring(
        result.googleData,
        result.yelpData
      );

      // Calculate confidence interval
      result.confidenceInterval = await this.calculateConfidenceInterval(
        result.googleData,
        result.yelpData,
        result.consensus
      );

      // Add validation flags based on results
      this.addValidationFlags(result);

      const processingTime = Date.now() - startTime;
      logger.info('Multi-source cross-reference completed', {
        hasGoogle: !!result.googleData,
        hasYelp: !!result.yelpData,
        consensus: result.consensus.overallConsensus,
        dataQuality: result.dataQuality.overall,
        confidenceInterval: result.confidenceInterval.mean,
        processingTime
      });

      return result;

    } catch (error) {
      logger.error('Multi-source validation failed', {
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime
      });

      return {
        consensus: this.initializeConsensusScoring(),
        dataQuality: this.initializeDataQualityScoring(),
        confidenceInterval: this.initializeConfidenceInterval(),
        validationFlags: ['validation_error']
      };
    }
  }

  /**
   * Convert Enrichment to EnrichmentData
   */
  private convertEnrichmentToData(enrichment: Enrichment, platform: Platform): EnrichmentData {
    return {
      platform,
      businessName: enrichment.businessNameFound || '',
      rating: enrichment.rating,
      reviewCount: enrichment.reviewCount,
      phoneNumber: enrichment.phoneNumber,
      address: enrichment.address,
      website: enrichment.website,
      categories: enrichment.categories,
      businessHours: enrichment.businessHours,
      confidence: enrichment.confidenceScore,
      lastUpdated: enrichment.scrapedAt
    };
  }

  /**
   * Calculate consensus scoring between data sources
   */
  private async calculateConsensusScoring(
    googleData?: EnrichmentData,
    yelpData?: EnrichmentData
  ): Promise<ConsensusScoring> {
    const consensus: ConsensusScoring = {
      overallConsensus: 0,
      fieldConsensus: {
        businessName: 0,
        phoneNumber: 0,
        address: 0,
        website: 0,
        categories: 0
      },
      conflictFlags: [],
      agreementLevel: 'low'
    };

    if (!googleData || !yelpData) {
      consensus.overallConsensus = 50; // Base score for single source
      consensus.agreementLevel = 'medium';
      return consensus;
    }

    // Business name consensus
    consensus.fieldConsensus.businessName = this.calculateBusinessNameConsensus(
      googleData.businessName,
      yelpData.businessName
    );

    // Phone number consensus
    consensus.fieldConsensus.phoneNumber = this.calculatePhoneConsensus(
      googleData.phoneNumber,
      yelpData.phoneNumber
    );

    // Address consensus
    consensus.fieldConsensus.address = this.calculateAddressConsensus(
      googleData.address,
      yelpData.address
    );

    // Website consensus
    consensus.fieldConsensus.website = this.calculateWebsiteConsensus(
      googleData.website,
      yelpData.website
    );

    // Categories consensus
    consensus.fieldConsensus.categories = this.calculateCategoriesConsensus(
      googleData.categories,
      yelpData.categories
    );

    // Calculate overall consensus using weighted average
    consensus.overallConsensus = 
      (consensus.fieldConsensus.businessName * this.validationWeights.businessName) +
      (consensus.fieldConsensus.phoneNumber * this.validationWeights.phoneNumber) +
      (consensus.fieldConsensus.address * this.validationWeights.address) +
      (consensus.fieldConsensus.website * this.validationWeights.website) +
      (consensus.fieldConsensus.categories * this.validationWeights.categories);

    // Determine agreement level
    if (consensus.overallConsensus >= 90) {
      consensus.agreementLevel = 'high';
    } else if (consensus.overallConsensus >= 75) {
      consensus.agreementLevel = 'medium';
    } else if (consensus.overallConsensus >= 50) {
      consensus.agreementLevel = 'low';
    } else {
      consensus.agreementLevel = 'conflicting';
    }

    // Add conflict flags
    this.addConflictFlags(consensus, googleData, yelpData);

    return consensus;
  }

  /**
   * Calculate business name consensus
   */
  private calculateBusinessNameConsensus(googleName?: string, yelpName?: string): number {
    if (!googleName || !yelpName) return 50;
    
    const normalized1 = this.normalizeBusinessName(googleName);
    const normalized2 = this.normalizeBusinessName(yelpName);
    
    if (normalized1 === normalized2) return 100;
    
    // Calculate similarity
    const similarity = this.calculateStringSimilarity(normalized1, normalized2);
    return similarity * 100;
  }

  /**
   * Calculate phone number consensus
   */
  private calculatePhoneConsensus(googlePhone?: string, yelpPhone?: string): number {
    if (!googlePhone || !yelpPhone) return 50;
    
    const normalized1 = this.normalizePhoneNumber(googlePhone);
    const normalized2 = this.normalizePhoneNumber(yelpPhone);
    
    return normalized1 === normalized2 ? 100 : 0;
  }

  /**
   * Calculate address consensus
   */
  private calculateAddressConsensus(googleAddress?: string, yelpAddress?: string): number {
    if (!googleAddress || !yelpAddress) return 50;
    
    const normalized1 = this.normalizeAddress(googleAddress);
    const normalized2 = this.normalizeAddress(yelpAddress);
    
    const similarity = this.calculateStringSimilarity(normalized1, normalized2);
    return similarity * 100;
  }

  /**
   * Calculate website consensus
   */
  private calculateWebsiteConsensus(googleWebsite?: string, yelpWebsite?: string): number {
    if (!googleWebsite || !yelpWebsite) return 50;
    
    const domain1 = this.extractDomain(googleWebsite);
    const domain2 = this.extractDomain(yelpWebsite);
    
    return domain1 === domain2 ? 100 : 0;
  }

  /**
   * Calculate categories consensus
   */
  private calculateCategoriesConsensus(googleCategories?: string[], yelpCategories?: string[]): number {
    if (!googleCategories?.length || !yelpCategories?.length) return 50;
    
    const overlap = this.calculateCategoryOverlap(googleCategories, yelpCategories);
    const totalUnique = new Set([...googleCategories, ...yelpCategories]).size;
    
    return (overlap / totalUnique) * 100;
  }

  /**
   * Calculate data quality scoring
   */
  private async calculateDataQualityScoring(
    googleData?: EnrichmentData,
    yelpData?: EnrichmentData
  ): Promise<DataQualityScoring> {
    const quality: DataQualityScoring = {
      completeness: 0,
      accuracy: 0,
      consistency: 0,
      freshness: 0,
      overall: 0,
      qualityFlags: []
    };

    const dataSources = [googleData, yelpData].filter(Boolean);
    if (dataSources.length === 0) {
      quality.qualityFlags.push('no_data_sources');
      return quality;
    }

    // Calculate completeness
    quality.completeness = this.calculateCompleteness(dataSources);

    // Calculate accuracy (based on confidence scores)
    quality.accuracy = this.calculateAccuracy(dataSources);

    // Calculate consistency (between sources)
    quality.consistency = this.calculateConsistency(googleData, yelpData);

    // Calculate freshness (based on last updated timestamps)
    quality.freshness = this.calculateFreshness(dataSources);

    // Calculate overall quality
    quality.overall = (
      quality.completeness * 0.30 +
      quality.accuracy * 0.30 +
      quality.consistency * 0.25 +
      quality.freshness * 0.15
    );

    // Add quality flags
    this.addQualityFlags(quality);

    return quality;
  }

  /**
   * Calculate confidence interval
   */
  private async calculateConfidenceInterval(
    googleData?: EnrichmentData,
    yelpData?: EnrichmentData,
    consensus?: ConsensusScoring
  ): Promise<ConfidenceInterval> {
    const confidence: ConfidenceInterval = {
      lower: 0,
      upper: 100,
      mean: 50,
      standardDeviation: 0,
      sampleSize: 0,
      reliability: 'unreliable'
    };

    const confidenceScores: number[] = [];
    
    if (googleData) confidenceScores.push(googleData.confidence);
    if (yelpData) confidenceScores.push(yelpData.confidence);
    if (consensus) confidenceScores.push(consensus.overallConsensus);

    if (confidenceScores.length === 0) {
      return confidence;
    }

    // Calculate statistics
    confidence.sampleSize = confidenceScores.length;
    confidence.mean = confidenceScores.reduce((sum, score) => sum + score, 0) / confidenceScores.length;
    
    const variance = confidenceScores.reduce((sum, score) => 
      sum + Math.pow(score - confidence.mean, 2), 0
    ) / confidenceScores.length;
    
    confidence.standardDeviation = Math.sqrt(variance);

    // Calculate confidence interval (95% confidence)
    const margin = 1.96 * (confidence.standardDeviation / Math.sqrt(confidence.sampleSize));
    confidence.lower = Math.max(0, confidence.mean - margin);
    confidence.upper = Math.min(100, confidence.mean + margin);

    // Determine reliability
    if (confidence.standardDeviation <= 5 && confidence.sampleSize >= 2) {
      confidence.reliability = 'very_high';
    } else if (confidence.standardDeviation <= 10 && confidence.sampleSize >= 2) {
      confidence.reliability = 'high';
    } else if (confidence.standardDeviation <= 20) {
      confidence.reliability = 'medium';
    } else if (confidence.standardDeviation <= 30) {
      confidence.reliability = 'low';
    } else {
      confidence.reliability = 'unreliable';
    }

    return confidence;
  }

  // Helper methods for calculations
  private normalizeBusinessName(name: string): string {
    return name.toLowerCase()
              .replace(/[^\w\s]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
  }

  private normalizePhoneNumber(phone: string): string {
    return phone.replace(/\D/g, '');
  }

  private normalizeAddress(address: string): string {
    return address.toLowerCase()
                 .replace(/\b(street|st|avenue|ave|road|rd|boulevard|blvd)\b/g, '')
                 .replace(/[^\w\s]/g, ' ')
                 .replace(/\s+/g, ' ')
                 .trim();
  }

  private extractDomain(url: string): string {
    try {
      return new URL(url.includes('://') ? url : `https://${url}`).hostname.toLowerCase();
    } catch {
      return url.toLowerCase();
    }
  }

  private calculateStringSimilarity(str1: string, str2: string): number {
    // Simple Levenshtein distance based similarity
    const len1 = str1.length;
    const len2 = str2.length;
    const matrix = Array(len1 + 1).fill(null).map(() => Array(len2 + 1).fill(null));

    for (let i = 0; i <= len1; i++) matrix[i][0] = i;
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    const distance = matrix[len1][len2];
    const maxLength = Math.max(len1, len2);
    return maxLength === 0 ? 1 : (maxLength - distance) / maxLength;
  }

  private calculateCategoryOverlap(categories1: string[], categories2: string[]): number {
    const set1 = new Set(categories1.map(cat => cat.toLowerCase()));
    const set2 = new Set(categories2.map(cat => cat.toLowerCase()));
    const intersection = new Set([...set1].filter(cat => set2.has(cat)));
    return intersection.size;
  }

  private calculateCompleteness(dataSources: EnrichmentData[]): number {
    const fields = ['businessName', 'phoneNumber', 'address', 'website', 'categories'];
    let totalFields = 0;
    let filledFields = 0;

    dataSources.forEach(source => {
      totalFields += fields.length;
      fields.forEach(field => {
        const value = (source as any)[field];
        if (value && (Array.isArray(value) ? value.length > 0 : true)) {
          filledFields++;
        }
      });
    });

    return totalFields > 0 ? (filledFields / totalFields) * 100 : 0;
  }

  private calculateAccuracy(dataSources: EnrichmentData[]): number {
    const confidenceScores = dataSources.map(source => source.confidence);
    return confidenceScores.reduce((sum, score) => sum + score, 0) / confidenceScores.length;
  }

  private calculateConsistency(googleData?: EnrichmentData, yelpData?: EnrichmentData): number {
    if (!googleData || !yelpData) return 100; // Single source is always consistent
    
    // Use consensus scores as consistency measure
    const businessNameConsistency = this.calculateBusinessNameConsensus(
      googleData.businessName, 
      yelpData.businessName
    );
    const phoneConsistency = this.calculatePhoneConsensus(
      googleData.phoneNumber, 
      yelpData.phoneNumber
    );
    
    return (businessNameConsistency + phoneConsistency) / 2;
  }

  private calculateFreshness(dataSources: EnrichmentData[]): number {
    const now = new Date();
    const scores = dataSources.map(source => {
      const ageInDays = (now.getTime() - source.lastUpdated.getTime()) / (1000 * 60 * 60 * 24);
      
      if (ageInDays <= 1) return 100;
      if (ageInDays <= 7) return 90;
      if (ageInDays <= 30) return 70;
      if (ageInDays <= 90) return 50;
      return 30;
    });

    return scores.reduce((sum, score) => sum + score, 0) / scores.length;
  }

  // Initialization methods
  private initializeConsensusScoring(): ConsensusScoring {
    return {
      overallConsensus: 0,
      fieldConsensus: {
        businessName: 0,
        phoneNumber: 0,
        address: 0,
        website: 0,
        categories: 0
      },
      conflictFlags: [],
      agreementLevel: 'low'
    };
  }

  private initializeDataQualityScoring(): DataQualityScoring {
    return {
      completeness: 0,
      accuracy: 0,
      consistency: 0,
      freshness: 0,
      overall: 0,
      qualityFlags: []
    };
  }

  private initializeConfidenceInterval(): ConfidenceInterval {
    return {
      lower: 0,
      upper: 100,
      mean: 50,
      standardDeviation: 0,
      sampleSize: 0,
      reliability: 'unreliable'
    };
  }

  // Flag management methods
  private addValidationFlags(result: CrossReferenceResult): void {
    if (result.consensus.agreementLevel === 'conflicting') {
      result.validationFlags.push('data_conflicts_detected');
    }
    
    if (result.dataQuality.overall < 60) {
      result.validationFlags.push('low_data_quality');
    }
    
    if (result.confidenceInterval.reliability === 'unreliable') {
      result.validationFlags.push('unreliable_confidence');
    }
    
    if (result.googleData && result.yelpData) {
      result.validationFlags.push('multi_source_validation');
    } else {
      result.validationFlags.push('single_source_validation');
    }
  }

  private addConflictFlags(
    consensus: ConsensusScoring,
    googleData: EnrichmentData,
    yelpData: EnrichmentData
  ): void {
    if (consensus.fieldConsensus.businessName < 70) {
      consensus.conflictFlags.push('business_name_conflict');
    }
    
    if (consensus.fieldConsensus.phoneNumber === 0) {
      consensus.conflictFlags.push('phone_number_conflict');
    }
    
    if (consensus.fieldConsensus.address < 70) {
      consensus.conflictFlags.push('address_conflict');
    }
    
    if (consensus.fieldConsensus.website === 0) {
      consensus.conflictFlags.push('website_conflict');
    }
  }

  private addQualityFlags(quality: DataQualityScoring): void {
    if (quality.completeness < this.qualityThresholds.completeness.low) {
      quality.qualityFlags.push('incomplete_data');
    }
    
    if (quality.accuracy < this.qualityThresholds.accuracy.low) {
      quality.qualityFlags.push('low_accuracy');
    }
    
    if (quality.consistency < this.qualityThresholds.consistency.low) {
      quality.qualityFlags.push('inconsistent_data');
    }
    
    if (quality.freshness < this.qualityThresholds.freshness.low) {
      quality.qualityFlags.push('stale_data');
    }
  }
}