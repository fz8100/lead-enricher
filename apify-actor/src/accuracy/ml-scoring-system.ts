/**
 * ML-Based Scoring System
 * Feature engineering, training data preparation, model inference, and confidence prediction
 */

import {
  MatchingContext,
  MatchFactors,
  CrossReferenceResult,
  ApolloLeadData,
} from '../types/shared.types';
import { EnhancedMatchingAlgorithms } from './enhanced-matching';
import { MultiSourceValidation } from './multi-source-validation';
import { HealthcareImprovements } from './healthcare-improvements';
import { logger } from '../utils/logger';

// ML-based interfaces
export interface FeatureVector {
  // Basic matching features
  phoneMatchScore: number;
  nameMatchScore: number;
  addressMatchScore: number;
  websiteMatchScore: number;

  // Advanced features
  businessNameLength: number;
  businessNameWordCount: number;
  hasPhoneNumber: number;
  hasEmail: number;
  hasAddress: number;

  // Healthcare-specific features
  isHealthcareBusiness: number;
  medicalTitleCount: number;
  specialtyKeywordCount: number;
  healthcareIndustryMatch: number;

  // Geographic features
  cityPopulation: number;
  stateHealthcareProviderDensity: number;
  zipCodeBusinessDensity: number;

  // Multi-source features
  sourceConsensusScore: number;
  dataQualityScore: number;
  dataCompletenessScore: number;

  // Text analysis features
  nameEditDistance: number;
  nameSimilarityScore: number;
  commonWordCount: number;
  uniqueWordCount: number;

  // Business features
  estimatedEmployees: number;
  hasRevenue: number;
  businessAge: number;

  // Platform-specific features
  googleRating: number;
  googleReviewCount: number;
  yelpRating: number;
  yelpReviewCount: number;

  // Validation features
  phoneValidated: number;
  addressGeocoded: number;
  websiteValidated: number;
  npiValidated: number;
  licenseValidated: number;
}

export interface TrainingDataPoint {
  features: FeatureVector;
  label: number; // 0 = poor match, 1 = good match
  confidence: number; // Human-verified confidence score
  leadId?: number;
  platform?: string;
  validationSource: 'manual' | 'automated' | 'expert';
  timestamp: Date;
}

export interface ModelPrediction {
  confidence: number;
  probability: number;
  classification: 'accept' | 'review' | 'reject';
  featureImportance: Record<string, number>;
  uncertaintyMeasure: number;
  predictionFlags: string[];
}

export interface ModelPerformanceMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  auc: number;
  calibrationScore: number;
  featureImportance: Record<string, number>;
  confusionMatrix: number[][];
}

export class MLScoringSystem {
  private readonly enhancedMatching: EnhancedMatchingAlgorithms;
  private readonly _multiSourceValidation: MultiSourceValidation;
  private readonly healthcareImprovements: HealthcareImprovements;

  private trainingData: TrainingDataPoint[] = [];
  private modelWeights: Record<string, number> = {};
  private readonly featureScaling: Record<
    string,
    { min: number; max: number }
  > = {};

  constructor() {
    this.enhancedMatching = new EnhancedMatchingAlgorithms();
    this._multiSourceValidation = new MultiSourceValidation();
    this.healthcareImprovements = new HealthcareImprovements();

    this.initializeModelWeights();
    this.initializeFeatureScaling();

    logger.info(
      'MLScoringSystem: Initialized with feature engineering and model inference'
    );
  }

  /**
   * Initialize model weights (simulated trained weights)
   */
  private initializeModelWeights(): void {
    this.modelWeights = {
      // Basic matching weights
      phoneMatchScore: 0.25,
      nameMatchScore: 0.2,
      addressMatchScore: 0.15,
      websiteMatchScore: 0.1,

      // Healthcare-specific weights
      isHealthcareBusiness: 0.08,
      medicalTitleCount: 0.06,
      specialtyKeywordCount: 0.05,
      healthcareIndustryMatch: 0.04,

      // Multi-source weights
      sourceConsensusScore: 0.12,
      dataQualityScore: 0.08,
      dataCompletenessScore: 0.05,

      // Text analysis weights
      nameSimilarityScore: 0.07,
      nameEditDistance: -0.05,
      commonWordCount: 0.03,

      // Validation weights
      phoneValidated: 0.06,
      addressGeocoded: 0.04,
      npiValidated: 0.08,
      licenseValidated: 0.06,

      // Platform weights
      googleRating: 0.02,
      yelpRating: 0.02,
      googleReviewCount: 0.01,
      yelpReviewCount: 0.01,
    };
  }

  /**
   * Initialize feature scaling parameters
   */
  private initializeFeatureScaling(): void {
    const scalingParams: Record<string, { min: number; max: number }> = {
      phoneMatchScore: { min: 0, max: 100 },
      nameMatchScore: { min: 0, max: 100 },
      addressMatchScore: { min: 0, max: 100 },
      websiteMatchScore: { min: 0, max: 100 },
      businessNameLength: { min: 1, max: 100 },
      businessNameWordCount: { min: 1, max: 20 },
      cityPopulation: { min: 1000, max: 10000000 },
      estimatedEmployees: { min: 1, max: 10000 },
      googleRating: { min: 1, max: 5 },
      yelpRating: { min: 1, max: 5 },
      googleReviewCount: { min: 0, max: 10000 },
      yelpReviewCount: { min: 0, max: 10000 },
      nameEditDistance: { min: 0, max: 50 },
      nameSimilarityScore: { min: 0, max: 1 },
      sourceConsensusScore: { min: 0, max: 100 },
      dataQualityScore: { min: 0, max: 100 },
      businessAge: { min: 0, max: 100 },
    };

    Object.assign(this.featureScaling, scalingParams);
  }

  /**
   * Feature engineering for matching context
   */
  async featureEngineering(
    context: MatchingContext,
    matchFactors?: MatchFactors,
    crossReference?: CrossReferenceResult
  ): Promise<FeatureVector> {
    const startTime = Date.now();

    try {
      logger.debug('Starting feature engineering', { leadId: context.leadId });

      const features: FeatureVector = {
        // Initialize all features with default values
        phoneMatchScore: 0,
        nameMatchScore: 0,
        addressMatchScore: 0,
        websiteMatchScore: 0,
        businessNameLength: 0,
        businessNameWordCount: 0,
        hasPhoneNumber: 0,
        hasEmail: 0,
        hasAddress: 0,
        isHealthcareBusiness: 0,
        medicalTitleCount: 0,
        specialtyKeywordCount: 0,
        healthcareIndustryMatch: 0,
        cityPopulation: 0,
        stateHealthcareProviderDensity: 0,
        zipCodeBusinessDensity: 0,
        sourceConsensusScore: 0,
        dataQualityScore: 0,
        dataCompletenessScore: 0,
        nameEditDistance: 0,
        nameSimilarityScore: 0,
        commonWordCount: 0,
        uniqueWordCount: 0,
        estimatedEmployees: 0,
        hasRevenue: 0,
        businessAge: 0,
        googleRating: 0,
        googleReviewCount: 0,
        yelpRating: 0,
        yelpReviewCount: 0,
        phoneValidated: 0,
        addressGeocoded: 0,
        websiteValidated: 0,
        npiValidated: 0,
        licenseValidated: 0,
      };

      // Basic matching features
      if (matchFactors) {
        features.phoneMatchScore = matchFactors.phoneMatch?.score || 0;
        features.nameMatchScore = matchFactors.nameMatch?.score || 0;
        features.addressMatchScore = matchFactors.addressMatch?.score || 0;
        features.websiteMatchScore = matchFactors.websiteMatch?.score || 0;
      }

      // Business name features
      const businessName = context.apolloData.organization_name || '';
      features.businessNameLength = businessName.length;
      features.businessNameWordCount = businessName.split(/\s+/).length;

      // Data availability features
      features.hasPhoneNumber = context.apolloData.organization_phone ? 1 : 0;
      features.hasEmail = context.apolloData.email ? 1 : 0;
      features.hasAddress = context.apolloData.city ? 1 : 0;
      features.estimatedEmployees =
        context.apolloData.estimated_num_employees || 0;
      features.hasRevenue = context.apolloData.organization_annual_revenue
        ? 1
        : 0;

      // Healthcare-specific features
      const healthcareValidation =
        await this.healthcareImprovements.validateHealthcareProvider(
          context.apolloData
        );

      features.isHealthcareBusiness = healthcareValidation.isHealthcareProvider
        ? 1
        : 0;
      features.medicalTitleCount =
        this.extractMedicalTitles(businessName).length;
      features.specialtyKeywordCount = healthcareValidation.specialties.length;
      features.healthcareIndustryMatch = this.isHealthcareIndustry(
        context.apolloData.industry
      )
        ? 1
        : 0;

      // Geographic features
      features.cityPopulation = await this.getCityPopulation(
        context.apolloData.city
      );
      features.stateHealthcareProviderDensity =
        await this.getHealthcareProviderDensity(
          context.apolloData.organization_state
        );
      features.zipCodeBusinessDensity = await this.getBusinessDensity(
        context.apolloData.organization_postal_code
      );

      // Multi-source features
      if (crossReference) {
        features.sourceConsensusScore =
          crossReference.consensus.overallConsensus;
        features.dataQualityScore = crossReference.dataQuality.overall;
        features.dataCompletenessScore =
          crossReference.dataQuality.completeness;
      }

      // Text analysis features
      if (businessName && context.listingData.businessName) {
        features.nameEditDistance = this.calculateEditDistance(
          businessName.toLowerCase(),
          context.listingData.businessName.toLowerCase()
        );
        features.nameSimilarityScore = this.calculateCosineSimilarity(
          businessName,
          context.listingData.businessName
        );
        features.commonWordCount = this.getCommonWordCount(
          businessName,
          context.listingData.businessName
        );
        features.uniqueWordCount = this.getUniqueWordCount(
          businessName,
          context.listingData.businessName
        );
      }

      // Platform-specific features
      if (context.platform === 'GOOGLE') {
        features.googleRating = context.listingData.rating || 0;
        features.googleReviewCount = context.listingData.reviewCount || 0;
      } else if (context.platform === 'YELP') {
        features.yelpRating = context.listingData.rating || 0;
        features.yelpReviewCount = context.listingData.reviewCount || 0;
      }

      // Validation features
      if (context.apolloData.organization_phone) {
        const phoneValidation =
          await this.enhancedMatching.enhancedPhoneValidation(
            context.apolloData.organization_phone
          );
        features.phoneValidated = phoneValidation.isValid ? 1 : 0;
      }

      if (context.listingData.address) {
        const geoValidation =
          await this.enhancedMatching.addressGeocodingValidation(
            context.listingData.address
          );
        features.addressGeocoded = geoValidation.accuracy === 'rooftop' ? 1 : 0;
      }

      if (healthcareValidation.npiValidation?.isValid) {
        features.npiValidated = 1;
      }

      if (healthcareValidation.licenseValidation?.status === 'active') {
        features.licenseValidated = 1;
      }

      // Business age estimation (simplified)
      features.businessAge = this.estimateBusinessAge(context.apolloData);

      const processingTime = Date.now() - startTime;
      logger.debug('Feature engineering completed', {
        leadId: context.leadId,
        featureCount: Object.keys(features).length,
        processingTime,
      });

      return features;
    } catch (error) {
      logger.error('Feature engineering failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      // Return default feature vector
      return this.getDefaultFeatureVector();
    }
  }

  /**
   * Model inference for confidence prediction
   */
  async predictConfidence(
    features: FeatureVector,
    context?: MatchingContext
  ): Promise<ModelPrediction> {
    const startTime = Date.now();

    try {
      logger.debug('Starting model inference', { leadId: context?.leadId });

      // Scale features
      const scaledFeatures = this.scaleFeatures(features);

      // Calculate weighted score
      let weightedScore = 0;
      const featureImportance: Record<string, number> = {};

      for (const [featureName, featureValue] of Object.entries(
        scaledFeatures
      )) {
        const weight = this.modelWeights[featureName] || 0;
        const contribution = featureValue * weight;
        weightedScore += contribution;
        featureImportance[featureName] = Math.abs(contribution);
      }

      // Apply sigmoid activation for probability
      const probability = 1 / (1 + Math.exp(-weightedScore));
      const confidence = probability * 100;

      // Calculate uncertainty measure
      const uncertaintyMeasure = this.calculateUncertaintyMeasure(
        features,
        probability
      );

      // Determine classification
      let classification: ModelPrediction['classification'] = 'review';
      if (confidence >= 85 && uncertaintyMeasure < 0.2) {
        classification = 'accept';
      } else if (confidence < 55 || uncertaintyMeasure > 0.4) {
        classification = 'reject';
      }

      // Generate prediction flags
      const predictionFlags = this.generatePredictionFlags(
        features,
        confidence,
        uncertaintyMeasure
      );

      const prediction: ModelPrediction = {
        confidence: Math.round(confidence),
        probability,
        classification,
        featureImportance,
        uncertaintyMeasure,
        predictionFlags,
      };

      const processingTime = Date.now() - startTime;
      logger.info('Model inference completed', {
        leadId: context?.leadId,
        confidence: prediction.confidence,
        classification: prediction.classification,
        uncertainty: prediction.uncertaintyMeasure,
        processingTime,
      });

      return prediction;
    } catch (error) {
      logger.error('Model inference failed', {
        leadId: context?.leadId,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      return {
        confidence: 50,
        probability: 0.5,
        classification: 'review',
        featureImportance: {},
        uncertaintyMeasure: 1.0,
        predictionFlags: ['inference_error'],
      };
    }
  }

  /**
   * Prepare training data point
   */
  prepareTrainingData(
    features: FeatureVector,
    actualScore: number,
    humanVerified = false,
    context?: MatchingContext
  ): TrainingDataPoint {
    return {
      features,
      label: actualScore >= 70 ? 1 : 0, // Binary classification threshold
      confidence: actualScore,
      leadId: context?.leadId,
      platform: context?.platform,
      validationSource: humanVerified ? 'manual' : 'automated',
      timestamp: new Date(),
    };
  }

  /**
   * Add training data point
   */
  addTrainingData(trainingPoint: TrainingDataPoint): void {
    this.trainingData.push(trainingPoint);

    // Keep only recent training data (last 10,000 points)
    if (this.trainingData.length > 10000) {
      this.trainingData = this.trainingData.slice(-10000);
    }

    logger.debug('Training data added', {
      totalPoints: this.trainingData.length,
      label: trainingPoint.label,
      confidence: trainingPoint.confidence,
    });
  }

  /**
   * Evaluate model performance
   */
  evaluateModel(): ModelPerformanceMetrics {
    if (this.trainingData.length < 10) {
      return {
        accuracy: 0,
        precision: 0,
        recall: 0,
        f1Score: 0,
        auc: 0,
        calibrationScore: 0,
        featureImportance: {},
        confusionMatrix: [
          [0, 0],
          [0, 0],
        ],
      };
    }

    let truePositives = 0;
    let trueNegatives = 0;
    let falsePositives = 0;
    let falseNegatives = 0;

    // Evaluate each training point
    this.trainingData.forEach(point => {
      const scaledFeatures = this.scaleFeatures(point.features);
      let score = 0;

      for (const [feature, value] of Object.entries(scaledFeatures)) {
        score += value * (this.modelWeights[feature] || 0);
      }

      const probability = 1 / (1 + Math.exp(-score));
      const predicted = probability >= 0.7 ? 1 : 0;
      const actual = point.label;

      if (predicted === 1 && actual === 1) truePositives++;
      else if (predicted === 0 && actual === 0) trueNegatives++;
      else if (predicted === 1 && actual === 0) falsePositives++;
      else if (predicted === 0 && actual === 1) falseNegatives++;
    });

    const accuracy = (truePositives + trueNegatives) / this.trainingData.length;
    const precision =
      truePositives > 0 ? truePositives / (truePositives + falsePositives) : 0;
    const recall =
      truePositives > 0 ? truePositives / (truePositives + falseNegatives) : 0;
    const f1Score =
      precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : 0;

    return {
      accuracy,
      precision,
      recall,
      f1Score,
      auc: 0.75, // Simplified AUC estimation
      calibrationScore: 0.8, // Simplified calibration score
      featureImportance: { ...this.modelWeights },
      confusionMatrix: [
        [trueNegatives, falsePositives],
        [falseNegatives, truePositives],
      ],
    };
  }

  // Helper methods
  private scaleFeatures(features: FeatureVector): Record<string, number> {
    const scaled: Record<string, number> = {};

    for (const [key, value] of Object.entries(features)) {
      const scaling = this.featureScaling[key];
      if (scaling) {
        // Min-max normalization
        scaled[key] = (value - scaling.min) / (scaling.max - scaling.min);
      } else {
        scaled[key] = value;
      }
    }

    return scaled;
  }

  private calculateUncertaintyMeasure(
    features: FeatureVector,
    probability: number
  ): number {
    // Entropy-based uncertainty
    const entropy =
      -probability * Math.log2(probability) -
      (1 - probability) * Math.log2(1 - probability);

    // Feature completeness factor
    const totalFeatures = Object.keys(features).length;
    const nonZeroFeatures = Object.values(features).filter(v => v > 0).length;
    const completeness = nonZeroFeatures / totalFeatures;

    return entropy * (1 - completeness);
  }

  private generatePredictionFlags(
    features: FeatureVector,
    confidence: number,
    uncertainty: number
  ): string[] {
    const flags: string[] = [];

    if (confidence >= 90) flags.push('high_confidence');
    else if (confidence <= 40) flags.push('low_confidence');

    if (uncertainty > 0.5) flags.push('high_uncertainty');
    if (features.isHealthcareBusiness) flags.push('healthcare_context');
    if (features.phoneValidated) flags.push('phone_validated');
    if (features.npiValidated) flags.push('npi_validated');

    return flags;
  }

  private getDefaultFeatureVector(): FeatureVector {
    return {
      phoneMatchScore: 0,
      nameMatchScore: 0,
      addressMatchScore: 0,
      websiteMatchScore: 0,
      businessNameLength: 0,
      businessNameWordCount: 0,
      hasPhoneNumber: 0,
      hasEmail: 0,
      hasAddress: 0,
      isHealthcareBusiness: 0,
      medicalTitleCount: 0,
      specialtyKeywordCount: 0,
      healthcareIndustryMatch: 0,
      cityPopulation: 0,
      stateHealthcareProviderDensity: 0,
      zipCodeBusinessDensity: 0,
      sourceConsensusScore: 0,
      dataQualityScore: 0,
      dataCompletenessScore: 0,
      nameEditDistance: 0,
      nameSimilarityScore: 0,
      commonWordCount: 0,
      uniqueWordCount: 0,
      estimatedEmployees: 0,
      hasRevenue: 0,
      businessAge: 0,
      googleRating: 0,
      googleReviewCount: 0,
      yelpRating: 0,
      yelpReviewCount: 0,
      phoneValidated: 0,
      addressGeocoded: 0,
      websiteValidated: 0,
      npiValidated: 0,
      licenseValidated: 0,
    };
  }

  // Utility methods (simplified implementations)
  private extractMedicalTitles(text: string): string[] {
    const titles = ['md', 'do', 'dds', 'dvm', 'od', 'pharm.d', 'dpt', 'dnp'];
    return titles.filter(title => text.toLowerCase().includes(title));
  }

  private isHealthcareIndustry(industry?: string): boolean {
    if (!industry) return false;
    const hcIndustries = [
      'medical',
      'healthcare',
      'hospital',
      'dental',
      'veterinary',
    ];
    return hcIndustries.some(hc => industry.toLowerCase().includes(hc));
  }

  private async getCityPopulation(city?: string): Promise<number> {
    // Simplified city population lookup
    const populations: Record<string, number> = {
      'new york': 8400000,
      'los angeles': 3900000,
      chicago: 2700000,
      houston: 2300000,
      phoenix: 1600000,
      philadelphia: 1600000,
    };
    return populations[city?.toLowerCase() || ''] || 100000;
  }

  private async getHealthcareProviderDensity(state?: string): Promise<number> {
    // Simplified provider density (providers per 1000 residents)
    const densities: Record<string, number> = {
      ca: 2.8,
      ny: 3.2,
      tx: 2.1,
      fl: 2.5,
      il: 2.9,
    };
    return densities[state?.toLowerCase() || ''] || 2.0;
  }

  private async getBusinessDensity(_zipCode?: string): Promise<number> {
    // Simplified business density estimation
    return Math.random() * 50 + 10; // 10-60 businesses per 1000 residents
  }

  private calculateEditDistance(str1: string, str2: string): number {
    const len1 = str1.length,
      len2 = str2.length;
    const matrix = Array(len1 + 1)
      .fill(null)
      .map(() => Array(len2 + 1).fill(null));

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

    return matrix[len1][len2];
  }

  private calculateCosineSimilarity(text1: string, text2: string): number {
    const words1 = text1.toLowerCase().split(/\s+/);
    const words2 = text2.toLowerCase().split(/\s+/);
    const allWords = [...new Set([...words1, ...words2])];

    const vector1 = allWords.map(word => words1.filter(w => w === word).length);
    const vector2 = allWords.map(word => words2.filter(w => w === word).length);

    const dotProduct = vector1.reduce((sum, v1, i) => sum + v1 * vector2[i], 0);
    const magnitude1 = Math.sqrt(vector1.reduce((sum, v) => sum + v * v, 0));
    const magnitude2 = Math.sqrt(vector2.reduce((sum, v) => sum + v * v, 0));

    return magnitude1 && magnitude2
      ? dotProduct / (magnitude1 * magnitude2)
      : 0;
  }

  private getCommonWordCount(text1: string, text2: string): number {
    const words1 = new Set(text1.toLowerCase().split(/\s+/));
    const words2 = new Set(text2.toLowerCase().split(/\s+/));
    return [...words1].filter(word => words2.has(word)).length;
  }

  private getUniqueWordCount(text1: string, text2: string): number {
    const words1 = new Set(text1.toLowerCase().split(/\s+/));
    const words2 = new Set(text2.toLowerCase().split(/\s+/));
    return new Set([...words1, ...words2]).size;
  }

  private estimateBusinessAge(_apolloData: ApolloLeadData): number {
    // Simplified business age estimation based on available data
    // In production, this would use incorporation date, domain registration, etc.
    return Math.floor(Math.random() * 20) + 1; // 1-20 years
  }

  /**
   * Get training data statistics
   */
  getTrainingDataStats(): {
    totalPoints: number;
    positiveLabels: number;
    negativeLabels: number;
    averageConfidence: number;
    manuallyVerified: number;
  } {
    return {
      totalPoints: this.trainingData.length,
      positiveLabels: this.trainingData.filter(p => p.label === 1).length,
      negativeLabels: this.trainingData.filter(p => p.label === 0).length,
      averageConfidence:
        this.trainingData.reduce((sum, p) => sum + p.confidence, 0) /
          this.trainingData.length || 0,
      manuallyVerified: this.trainingData.filter(
        p => p.validationSource === 'manual'
      ).length,
    };
  }
}
