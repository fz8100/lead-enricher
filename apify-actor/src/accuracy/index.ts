/**
 * Accuracy Enhancement & Multi-Source Validation System
 * Main module for advanced matching, validation, healthcare improvements, and ML scoring
 */

import { MatchingContext, Enrichment } from '../types/shared.types';
import { EnhancedMatchingAlgorithms } from './enhanced-matching';
import { MultiSourceValidation } from './multi-source-validation';
import { HealthcareImprovements } from './healthcare-improvements';
import { MLScoringSystem } from './ml-scoring-system';
import { logger } from '../utils/logger';

// Main accuracy system interface
export interface AccuracySystemResult {
  enhancedMatching: {
    nameNormalization: ReturnType<
      typeof EnhancedMatchingAlgorithms.prototype.advancedNameNormalization
    >;
    phoneValidation: Awaited<
      ReturnType<
        typeof EnhancedMatchingAlgorithms.prototype.enhancedPhoneValidation
      >
    >;
    addressValidation: Awaited<
      ReturnType<
        typeof EnhancedMatchingAlgorithms.prototype.addressGeocodingValidation
      >
    >;
    businessClassification: ReturnType<
      typeof EnhancedMatchingAlgorithms.prototype.classifyBusinessCategory
    >;
  };
  multiSourceValidation: Awaited<
    ReturnType<typeof MultiSourceValidation.prototype.crossReferenceData>
  >;
  healthcareImprovements: {
    specialtyMatching: Awaited<
      ReturnType<
        typeof HealthcareImprovements.prototype.enhancedMedicalSpecialtyMatching
      >
    >;
    providerValidation: Awaited<
      ReturnType<
        typeof HealthcareImprovements.prototype.validateHealthcareProvider
      >
    >;
  };
  mlScoring: {
    features: Awaited<
      ReturnType<typeof MLScoringSystem.prototype.featureEngineering>
    >;
    prediction: Awaited<
      ReturnType<typeof MLScoringSystem.prototype.predictConfidence>
    >;
  };
  overallConfidence: number;
  recommendedAction: 'accept' | 'review' | 'reject';
  processingTime: number;
  systemFlags: string[];
}

// Configuration interface
export interface AccuracySystemConfig {
  enableEnhancedMatching: boolean;
  enableMultiSourceValidation: boolean;
  enableHealthcareImprovements: boolean;
  enableMLScoring: boolean;
  confidenceThresholds: {
    accept: number;
    review: number;
    reject: number;
  };
  cacheResults: boolean;
}

export class AccuracyEnhancementSystem {
  private readonly enhancedMatching: EnhancedMatchingAlgorithms;
  private readonly multiSourceValidation: MultiSourceValidation;
  private readonly healthcareImprovements: HealthcareImprovements;
  private readonly mlScoringSystem: MLScoringSystem;

  private readonly config: AccuracySystemConfig;
  private readonly resultCache = new Map<string, AccuracySystemResult>();

  constructor(config?: Partial<AccuracySystemConfig>) {
    this.config = {
      enableEnhancedMatching: true,
      enableMultiSourceValidation: true,
      enableHealthcareImprovements: true,
      enableMLScoring: true,
      confidenceThresholds: {
        accept: 85,
        review: 55,
        reject: 40,
      },
      cacheResults: true,
      ...config,
    };

    this.enhancedMatching = new EnhancedMatchingAlgorithms();
    this.multiSourceValidation = new MultiSourceValidation();
    this.healthcareImprovements = new HealthcareImprovements();
    this.mlScoringSystem = new MLScoringSystem();

    logger.info(
      'AccuracyEnhancementSystem: Initialized with comprehensive validation pipeline',
      {
        config: this.config,
      }
    );
  }

  /**
   * Process comprehensive accuracy enhancement
   */
  async processAccuracyEnhancement(
    context: MatchingContext,
    googleEnrichment?: Enrichment,
    yelpEnrichment?: Enrichment
  ): Promise<AccuracySystemResult> {
    const startTime = Date.now();
    const cacheKey = this.generateCacheKey(
      context,
      googleEnrichment,
      yelpEnrichment
    );

    try {
      // Check cache first
      if (this.config.cacheResults && this.resultCache.has(cacheKey)) {
        logger.debug('Returning cached accuracy result', {
          leadId: context.leadId,
        });
        return this.resultCache.get(cacheKey)!;
      }

      logger.info('Starting comprehensive accuracy enhancement', {
        leadId: context.leadId,
        platform: context.platform,
        hasGoogleData: !!googleEnrichment,
        hasYelpData: !!yelpEnrichment,
      });

      const result: AccuracySystemResult = {
        enhancedMatching: {
          nameNormalization: {
            normalized: '',
            extracted: { medicalTitles: [], specialties: [] },
            confidence: 0,
            flags: [],
          },
          phoneValidation: {
            isValid: false,
            normalized: '',
            country: 'US',
            type: 'unknown',
            confidence: 0,
            validationFlags: [],
          },
          addressValidation: {
            accuracy: 'approximate',
            confidence: 0,
            validationFlags: [],
          },
          businessClassification: {
            primaryCategory: 'other',
            secondaryCategories: [],
            confidence: 0,
            classificationMethod: 'hybrid',
            validationFlags: [],
          },
        },
        multiSourceValidation: {
          consensus: {
            overallConsensus: 0,
            fieldConsensus: {
              businessName: 0,
              phoneNumber: 0,
              address: 0,
              website: 0,
              categories: 0,
            },
            conflictFlags: [],
            agreementLevel: 'low',
          },
          dataQuality: {
            completeness: 0,
            accuracy: 0,
            consistency: 0,
            freshness: 0,
            overall: 0,
            qualityFlags: [],
          },
          confidenceInterval: {
            lower: 0,
            upper: 100,
            mean: 50,
            standardDeviation: 0,
            sampleSize: 0,
            reliability: 'unreliable',
          },
          validationFlags: [],
        },
        healthcareImprovements: {
          specialtyMatching: [],
          providerValidation: {
            isHealthcareProvider: false,
            providerType: 'unknown',
            specialties: [],
            confidence: 0,
            validationFlags: [],
          },
        },
        mlScoring: {
          features: {} as Awaited<
            ReturnType<typeof MLScoringSystem.prototype.featureEngineering>
          >,
          prediction: {
            confidence: 50,
            probability: 0.5,
            classification: 'review',
            featureImportance: {},
            uncertaintyMeasure: 1.0,
            predictionFlags: [],
          },
        },
        overallConfidence: 0,
        recommendedAction: 'review',
        processingTime: 0,
        systemFlags: [],
      };

      // Process each component based on configuration
      await Promise.all([
        this.processEnhancedMatching(context, result),
        this.processMultiSourceValidation(
          googleEnrichment,
          yelpEnrichment,
          result
        ),
        this.processHealthcareImprovements(context, result),
        this.processMLScoring(context, result),
      ]);

      // Calculate overall confidence and recommendation
      this.calculateOverallAssessment(result);

      result.processingTime = Date.now() - startTime;

      // Cache result if enabled
      if (this.config.cacheResults) {
        this.resultCache.set(cacheKey, result);
      }

      logger.info('Accuracy enhancement completed', {
        leadId: context.leadId,
        overallConfidence: result.overallConfidence,
        recommendedAction: result.recommendedAction,
        processingTime: result.processingTime,
        systemFlags: result.systemFlags.length,
      });

      return result;
    } catch (error) {
      logger.error('Accuracy enhancement failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      return this.createErrorResult(Date.now() - startTime);
    }
  }

  /**
   * Process enhanced matching algorithms
   */
  private async processEnhancedMatching(
    context: MatchingContext,
    result: AccuracySystemResult
  ): Promise<void> {
    if (!this.config.enableEnhancedMatching) {
      result.systemFlags.push('enhanced_matching_disabled');
      return;
    }

    try {
      // Advanced name normalization
      if (context.apolloData.organization_name) {
        result.enhancedMatching.nameNormalization =
          this.enhancedMatching.advancedNameNormalization(
            context.apolloData.organization_name
          );
      }

      // Enhanced phone validation
      if (context.apolloData.organization_phone) {
        result.enhancedMatching.phoneValidation =
          await this.enhancedMatching.enhancedPhoneValidation(
            context.apolloData.organization_phone
          );
      }

      // Address geocoding validation
      if (context.listingData.address) {
        result.enhancedMatching.addressValidation =
          await this.enhancedMatching.addressGeocodingValidation(
            context.listingData.address
          );
      }

      // Business category classification
      result.enhancedMatching.businessClassification =
        this.enhancedMatching.classifyBusinessCategory(
          context.apolloData.organization_name || '',
          context.apolloData.industry,
          context.apolloData.industry
        );

      result.systemFlags.push('enhanced_matching_completed');
    } catch (error) {
      logger.error('Enhanced matching processing failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error),
      });
      result.systemFlags.push('enhanced_matching_error');
    }
  }

  /**
   * Process multi-source validation
   */
  private async processMultiSourceValidation(
    googleEnrichment?: Enrichment,
    yelpEnrichment?: Enrichment,
    result?: AccuracySystemResult
  ): Promise<void> {
    if (!this.config.enableMultiSourceValidation || !result) {
      result?.systemFlags.push('multi_source_validation_disabled');
      return;
    }

    try {
      result.multiSourceValidation =
        await this.multiSourceValidation.crossReferenceData(
          googleEnrichment,
          yelpEnrichment
        );

      result.systemFlags.push('multi_source_validation_completed');
    } catch (error) {
      logger.error('Multi-source validation processing failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      result.systemFlags.push('multi_source_validation_error');
    }
  }

  /**
   * Process healthcare improvements
   */
  private async processHealthcareImprovements(
    context: MatchingContext,
    result: AccuracySystemResult
  ): Promise<void> {
    if (!this.config.enableHealthcareImprovements) {
      result.systemFlags.push('healthcare_improvements_disabled');
      return;
    }

    try {
      // Enhanced medical specialty matching
      result.healthcareImprovements.specialtyMatching =
        await this.healthcareImprovements.enhancedMedicalSpecialtyMatching(
          context.apolloData
        );

      // Healthcare provider validation
      result.healthcareImprovements.providerValidation =
        await this.healthcareImprovements.validateHealthcareProvider(
          context.apolloData
        );

      result.systemFlags.push('healthcare_improvements_completed');
    } catch (error) {
      logger.error('Healthcare improvements processing failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error),
      });
      result.systemFlags.push('healthcare_improvements_error');
    }
  }

  /**
   * Process ML scoring
   */
  private async processMLScoring(
    context: MatchingContext,
    result: AccuracySystemResult
  ): Promise<void> {
    if (!this.config.enableMLScoring) {
      result.systemFlags.push('ml_scoring_disabled');
      return;
    }

    try {
      // Feature engineering
      result.mlScoring.features = await this.mlScoringSystem.featureEngineering(
        context,
        undefined, // matchFactors would be passed here
        result.multiSourceValidation
      );

      // Model prediction
      result.mlScoring.prediction =
        await this.mlScoringSystem.predictConfidence(
          result.mlScoring.features,
          context
        );

      result.systemFlags.push('ml_scoring_completed');
    } catch (error) {
      logger.error('ML scoring processing failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error),
      });
      result.systemFlags.push('ml_scoring_error');
    }
  }

  /**
   * Calculate overall assessment
   */
  private calculateOverallAssessment(result: AccuracySystemResult): void {
    const weights = {
      enhancedMatching: 0.25,
      multiSourceValidation: 0.25,
      healthcareImprovements: 0.25,
      mlScoring: 0.25,
    };

    let totalConfidence = 0;
    let totalWeight = 0;

    // Enhanced matching contribution
    if (result.systemFlags.includes('enhanced_matching_completed')) {
      const enhancedScore =
        (result.enhancedMatching.nameNormalization.confidence +
          result.enhancedMatching.phoneValidation.confidence +
          result.enhancedMatching.addressValidation.confidence +
          result.enhancedMatching.businessClassification.confidence) /
        4;

      totalConfidence += enhancedScore * weights.enhancedMatching;
      totalWeight += weights.enhancedMatching;
    }

    // Multi-source validation contribution
    if (result.systemFlags.includes('multi_source_validation_completed')) {
      const multiSourceScore =
        (result.multiSourceValidation.consensus.overallConsensus +
          result.multiSourceValidation.dataQuality.overall +
          result.multiSourceValidation.confidenceInterval.mean) /
        3;

      totalConfidence += multiSourceScore * weights.multiSourceValidation;
      totalWeight += weights.multiSourceValidation;
    }

    // Healthcare improvements contribution
    if (result.systemFlags.includes('healthcare_improvements_completed')) {
      const healthcareScore =
        result.healthcareImprovements.providerValidation.confidence;
      totalConfidence += healthcareScore * weights.healthcareImprovements;
      totalWeight += weights.healthcareImprovements;
    }

    // ML scoring contribution
    if (result.systemFlags.includes('ml_scoring_completed')) {
      const mlScore = result.mlScoring.prediction.confidence;
      totalConfidence += mlScore * weights.mlScoring;
      totalWeight += weights.mlScoring;
    }

    // Calculate weighted average
    result.overallConfidence =
      totalWeight > 0 ? Math.round(totalConfidence / totalWeight) : 50;

    // Determine recommended action
    if (result.overallConfidence >= this.config.confidenceThresholds.accept) {
      result.recommendedAction = 'accept';
    } else if (
      result.overallConfidence >= this.config.confidenceThresholds.review
    ) {
      result.recommendedAction = 'review';
    } else {
      result.recommendedAction = 'reject';
    }

    // Add confidence-based flags
    if (result.overallConfidence >= 90) {
      result.systemFlags.push('very_high_confidence');
    } else if (result.overallConfidence >= 70) {
      result.systemFlags.push('high_confidence');
    } else if (result.overallConfidence <= 30) {
      result.systemFlags.push('very_low_confidence');
    }
  }

  /**
   * Generate cache key for result caching
   */
  private generateCacheKey(
    context: MatchingContext,
    googleEnrichment?: Enrichment,
    yelpEnrichment?: Enrichment
  ): string {
    const keyComponents = [
      context.leadId,
      context.platform,
      context.apolloData.organization_name || '',
      context.apolloData.organization_phone || '',
      googleEnrichment?.id || 'no-google',
      yelpEnrichment?.id || 'no-yelp',
    ];

    return keyComponents.join('|');
  }

  /**
   * Create error result
   */
  private createErrorResult(processingTime: number): AccuracySystemResult {
    return {
      enhancedMatching: {
        nameNormalization: {
          normalized: '',
          extracted: { medicalTitles: [], specialties: [] },
          confidence: 0,
          flags: ['error'],
        },
        phoneValidation: {
          isValid: false,
          normalized: '',
          country: 'US',
          type: 'unknown',
          confidence: 0,
          validationFlags: ['error'],
        },
        addressValidation: {
          accuracy: 'approximate',
          confidence: 0,
          validationFlags: ['error'],
        },
        businessClassification: {
          primaryCategory: 'other',
          secondaryCategories: [],
          confidence: 0,
          classificationMethod: 'hybrid',
          validationFlags: ['error'],
        },
      },
      multiSourceValidation: {
        consensus: {
          overallConsensus: 0,
          fieldConsensus: {
            businessName: 0,
            phoneNumber: 0,
            address: 0,
            website: 0,
            categories: 0,
          },
          conflictFlags: [],
          agreementLevel: 'low',
        },
        dataQuality: {
          completeness: 0,
          accuracy: 0,
          consistency: 0,
          freshness: 0,
          overall: 0,
          qualityFlags: ['error'],
        },
        confidenceInterval: {
          lower: 0,
          upper: 100,
          mean: 50,
          standardDeviation: 0,
          sampleSize: 0,
          reliability: 'unreliable',
        },
        validationFlags: ['error'],
      },
      healthcareImprovements: {
        specialtyMatching: [],
        providerValidation: {
          isHealthcareProvider: false,
          providerType: 'unknown',
          specialties: [],
          confidence: 0,
          validationFlags: ['error'],
        },
      },
      mlScoring: {
        features: {} as Awaited<
          ReturnType<typeof MLScoringSystem.prototype.featureEngineering>
        >,
        prediction: {
          confidence: 0,
          probability: 0,
          classification: 'reject',
          featureImportance: {},
          uncertaintyMeasure: 1.0,
          predictionFlags: ['error'],
        },
      },
      overallConfidence: 0,
      recommendedAction: 'reject',
      processingTime,
      systemFlags: ['system_error'],
    };
  }

  /**
   * Get system statistics
   */
  getSystemStats(): {
    cacheSize: number;
    componentsEnabled: Record<string, boolean>;
    thresholds: typeof this.config.confidenceThresholds;
  } {
    return {
      cacheSize: this.resultCache.size,
      componentsEnabled: {
        enhancedMatching: this.config.enableEnhancedMatching,
        multiSourceValidation: this.config.enableMultiSourceValidation,
        healthcareImprovements: this.config.enableHealthcareImprovements,
        mlScoring: this.config.enableMLScoring,
      },
      thresholds: this.config.confidenceThresholds,
    };
  }

  /**
   * Clear all caches
   */
  clearCaches(): void {
    this.resultCache.clear();
    this.enhancedMatching.clearCaches();
    this.healthcareImprovements.clearCaches();
    logger.info('AccuracyEnhancementSystem: All caches cleared');
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<AccuracySystemConfig>): void {
    Object.assign(this.config, newConfig);
    logger.info('AccuracyEnhancementSystem: Configuration updated', {
      config: this.config,
    });
  }
}

// Export all components
export { EnhancedMatchingAlgorithms } from './enhanced-matching';
export { MultiSourceValidation } from './multi-source-validation';
export { HealthcareImprovements } from './healthcare-improvements';
export { MLScoringSystem } from './ml-scoring-system';
export * from './enhanced-matching';
export * from './multi-source-validation';
export * from './healthcare-improvements';
export * from './ml-scoring-system';
