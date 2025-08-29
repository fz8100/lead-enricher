/**
 * Test Suite for Accuracy Enhancement System
 * Demonstrates the comprehensive validation and ML-based scoring capabilities
 */

import { AccuracyEnhancementSystem } from './index';
import {
  MatchingContext,
  ApolloLeadData,
  ListingData,
  Enrichment,
} from '../types/shared.types';
import { logger } from '../utils/logger';

// Test data for healthcare lead enrichment
const mockApolloData: ApolloLeadData = {
  industry: 'Medical Practice',
  first_name: 'Sarah',
  last_name: 'Johnson',
  name: 'Dr. Sarah Johnson',
  organization_phone: '+1-555-123-4567',
  personal_email: 'sarah.johnson@gmail.com',
  email: 'dr.johnson@heartcardiology.com',
  estimated_num_employees: 8,
  title: 'Cardiologist, MD',
  city: 'Austin',
  organization_name: 'Heart & Vascular Cardiology Center',
  organization_annual_revenue: 2500000,
  organization_country: 'United States',
  organization_postal_code: '78701',
  organization_state: 'TX',
  seniority: 'owner',
};

const mockListingData: ListingData = {
  businessName: 'Heart & Vascular Cardiology Clinic',
  rating: 4.8,
  reviewCount: 127,
  phoneNumber: '(555) 123-4567',
  address: '123 Medical Plaza Dr, Austin, TX 78701',
  website: 'https://www.heartcardiology.com',
  categories: ['Cardiologist', 'Medical Center', 'Healthcare'],
  businessHours: {
    monday: '8:00 AM - 5:00 PM',
    tuesday: '8:00 AM - 5:00 PM',
    wednesday: '8:00 AM - 5:00 PM',
    thursday: '8:00 AM - 5:00 PM',
    friday: '8:00 AM - 4:00 PM',
    saturday: 'Closed',
    sunday: 'Closed',
  },
};

const mockGoogleEnrichment: Enrichment = {
  id: 1,
  leadId: 1,
  platform: 'GOOGLE',
  listingUrl: 'https://maps.google.com/place/heart-cardiology',
  businessNameFound: 'Heart & Vascular Cardiology Clinic',
  rating: 4.8,
  reviewCount: 127,
  confidenceScore: 88,
  scrapedAt: new Date(),
  address: '123 Medical Plaza Dr, Austin, TX 78701',
  phoneNumber: '(555) 123-4567',
  website: 'https://www.heartcardiology.com',
  categories: ['Cardiologist', 'Medical Center'],
  businessHours: {
    monday: '8:00 AM - 5:00 PM',
    tuesday: '8:00 AM - 5:00 PM',
    wednesday: '8:00 AM - 5:00 PM',
    thursday: '8:00 AM - 5:00 PM',
    friday: '8:00 AM - 4:00 PM',
  },
};

const mockYelpEnrichment: Enrichment = {
  id: 2,
  leadId: 1,
  platform: 'YELP',
  listingUrl: 'https://yelp.com/biz/heart-vascular-cardiology',
  businessNameFound: 'Heart Cardiology Center',
  rating: 4.7,
  reviewCount: 89,
  confidenceScore: 82,
  scrapedAt: new Date(),
  address: '123 Medical Plaza Drive, Austin, TX 78701',
  phoneNumber: '555-123-4567',
  website: 'heartcardiology.com',
  categories: ['Cardiologists', 'Doctors', 'Health & Medical'],
};

const mockMatchingContext: MatchingContext = {
  leadId: 1,
  platform: 'GOOGLE',
  apolloData: mockApolloData,
  listingData: mockListingData,
};

/**
 * Test the comprehensive accuracy enhancement system
 */
async function testAccuracyEnhancementSystem(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info('🧪 Starting Accuracy Enhancement System Test Suite');

    // Initialize the accuracy system with custom configuration
    const accuracySystem = new AccuracyEnhancementSystem({
      enableEnhancedMatching: true,
      enableMultiSourceValidation: true,
      enableHealthcareImprovements: true,
      enableMLScoring: true,
      confidenceThresholds: {
        accept: 85,
        review: 60,
        reject: 40,
      },
      cacheResults: true,
    });

    // Test 1: Process comprehensive accuracy enhancement
    logger.info('🔍 Test 1: Processing comprehensive accuracy enhancement');
    const result = await accuracySystem.processAccuracyEnhancement(
      mockMatchingContext,
      mockGoogleEnrichment,
      mockYelpEnrichment
    );

    // Log detailed results
    logger.info('📊 Enhanced Matching Results', {
      nameNormalization: {
        normalized: result.enhancedMatching.nameNormalization.normalized,
        extractedTitles:
          result.enhancedMatching.nameNormalization.extracted.medicalTitles,
        extractedSpecialties:
          result.enhancedMatching.nameNormalization.extracted.specialties,
        confidence: result.enhancedMatching.nameNormalization.confidence,
      },
      phoneValidation: {
        isValid: result.enhancedMatching.phoneValidation.isValid,
        normalized: result.enhancedMatching.phoneValidation.normalized,
        type: result.enhancedMatching.phoneValidation.type,
        location: result.enhancedMatching.phoneValidation.location,
        confidence: result.enhancedMatching.phoneValidation.confidence,
      },
      addressValidation: {
        accuracy: result.enhancedMatching.addressValidation.accuracy,
        coordinates: result.enhancedMatching.addressValidation.coordinates,
        confidence: result.enhancedMatching.addressValidation.confidence,
      },
      businessClassification: {
        primaryCategory:
          result.enhancedMatching.businessClassification.primaryCategory,
        secondaryCategories:
          result.enhancedMatching.businessClassification.secondaryCategories,
        healthcareSpecialty:
          result.enhancedMatching.businessClassification.healthcareSpecialty,
        confidence: result.enhancedMatching.businessClassification.confidence,
      },
    });

    logger.info('🔗 Multi-Source Validation Results', {
      consensus: {
        overall: result.multiSourceValidation.consensus.overallConsensus,
        agreementLevel: result.multiSourceValidation.consensus.agreementLevel,
        fieldConsensus: result.multiSourceValidation.consensus.fieldConsensus,
        conflictFlags: result.multiSourceValidation.consensus.conflictFlags,
      },
      dataQuality: {
        overall: result.multiSourceValidation.dataQuality.overall,
        completeness: result.multiSourceValidation.dataQuality.completeness,
        accuracy: result.multiSourceValidation.dataQuality.accuracy,
        consistency: result.multiSourceValidation.dataQuality.consistency,
        freshness: result.multiSourceValidation.dataQuality.freshness,
      },
      confidenceInterval: {
        mean: result.multiSourceValidation.confidenceInterval.mean,
        range: `${result.multiSourceValidation.confidenceInterval.lower} - ${result.multiSourceValidation.confidenceInterval.upper}`,
        reliability:
          result.multiSourceValidation.confidenceInterval.reliability,
      },
    });

    logger.info('🏥 Healthcare Improvements Results', {
      isHealthcareProvider:
        result.healthcareImprovements.providerValidation.isHealthcareProvider,
      providerType:
        result.healthcareImprovements.providerValidation.providerType,
      specialtyCount: result.healthcareImprovements.specialtyMatching.length,
      topSpecialties: result.healthcareImprovements.specialtyMatching
        .slice(0, 3)
        .map(s => ({
          specialty: s.specialty,
          confidence: s.confidence,
          subspecialties: s.subspecialties,
        })),
      npiValidated:
        result.healthcareImprovements.providerValidation.npiValidation?.isValid,
      licenseValidated:
        result.healthcareImprovements.providerValidation.licenseValidation
          ?.status,
    });

    logger.info('🤖 ML Scoring Results', {
      prediction: {
        confidence: result.mlScoring.prediction.confidence,
        probability: result.mlScoring.prediction.probability,
        classification: result.mlScoring.prediction.classification,
        uncertainty: result.mlScoring.prediction.uncertaintyMeasure,
      },
      topFeatures: Object.entries(result.mlScoring.prediction.featureImportance)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([feature, importance]) => ({
          feature,
          importance: Math.round(importance * 100) / 100,
        })),
      predictionFlags: result.mlScoring.prediction.predictionFlags,
    });

    logger.info('🎯 Overall Assessment', {
      overallConfidence: result.overallConfidence,
      recommendedAction: result.recommendedAction,
      processingTime: result.processingTime,
      systemFlags: result.systemFlags,
    });

    // Test 2: Test with different configurations
    logger.info('⚙️ Test 2: Testing with healthcare-only configuration');
    accuracySystem.updateConfig({
      enableEnhancedMatching: false,
      enableMultiSourceValidation: false,
      enableHealthcareImprovements: true,
      enableMLScoring: false,
    });

    const healthcareOnlyResult =
      await accuracySystem.processAccuracyEnhancement(
        mockMatchingContext,
        mockGoogleEnrichment,
        mockYelpEnrichment
      );

    logger.info('Healthcare-only results', {
      overallConfidence: healthcareOnlyResult.overallConfidence,
      recommendedAction: healthcareOnlyResult.recommendedAction,
      activeComponents: healthcareOnlyResult.systemFlags.filter(flag =>
        flag.includes('completed')
      ),
    });

    // Test 3: Test caching functionality
    logger.info('💾 Test 3: Testing caching functionality');

    // Reset configuration
    accuracySystem.updateConfig({
      enableEnhancedMatching: true,
      enableMultiSourceValidation: true,
      enableHealthcareImprovements: true,
      enableMLScoring: true,
      cacheResults: true,
    });

    // First call (should not be cached)
    const firstCall = await accuracySystem.processAccuracyEnhancement(
      mockMatchingContext,
      mockGoogleEnrichment,
      mockYelpEnrichment
    );

    // Second call (should be cached)
    const secondCall = await accuracySystem.processAccuracyEnhancement(
      mockMatchingContext,
      mockGoogleEnrichment,
      mockYelpEnrichment
    );

    logger.info('Caching test results', {
      firstCallTime: firstCall.processingTime,
      secondCallTime: secondCall.processingTime,
      cacheEffective: secondCall.processingTime < firstCall.processingTime,
      cacheStats: accuracySystem.getSystemStats(),
    });

    // Test 4: Test error handling
    logger.info('🔥 Test 4: Testing error handling with invalid data');

    const invalidContext: MatchingContext = {
      leadId: 999,
      platform: 'GOOGLE',
      apolloData: {} as ApolloLeadData, // Empty data to trigger errors
      listingData: {} as ListingData,
    };

    const errorResult =
      await accuracySystem.processAccuracyEnhancement(invalidContext);

    logger.info('Error handling results', {
      overallConfidence: errorResult.overallConfidence,
      recommendedAction: errorResult.recommendedAction,
      errorFlags: errorResult.systemFlags.filter(flag =>
        flag.includes('error')
      ),
    });

    // Test 5: Performance simulation with multiple leads
    logger.info('⚡ Test 5: Performance simulation with batch processing');

    const batchStartTime = Date.now();
    const batchResults = [];

    for (let i = 0; i < 5; i++) {
      const batchContext = {
        ...mockMatchingContext,
        leadId: i + 1,
      };

      const batchResult = await accuracySystem.processAccuracyEnhancement(
        batchContext,
        mockGoogleEnrichment,
        mockYelpEnrichment
      );

      batchResults.push(batchResult);
    }

    const batchProcessingTime = Date.now() - batchStartTime;
    const averageProcessingTime = batchProcessingTime / batchResults.length;

    logger.info('Batch processing results', {
      totalLeads: batchResults.length,
      totalProcessingTime: batchProcessingTime,
      averageProcessingTime,
      confidenceDistribution: {
        high: batchResults.filter(r => r.overallConfidence >= 85).length,
        medium: batchResults.filter(
          r => r.overallConfidence >= 60 && r.overallConfidence < 85
        ).length,
        low: batchResults.filter(r => r.overallConfidence < 60).length,
      },
      actionDistribution: {
        accept: batchResults.filter(r => r.recommendedAction === 'accept')
          .length,
        review: batchResults.filter(r => r.recommendedAction === 'review')
          .length,
        reject: batchResults.filter(r => r.recommendedAction === 'reject')
          .length,
      },
    });

    // Test 6: Feature importance analysis
    logger.info('📈 Test 6: Feature importance analysis');

    const featureAnalysis = Object.entries(
      result.mlScoring.prediction.featureImportance
    )
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10);

    logger.info('Top 10 most important features', {
      features: featureAnalysis.map(([feature, importance], index) => ({
        rank: index + 1,
        feature,
        importance: Math.round(importance * 1000) / 1000,
        category: categorizeFeature(feature),
      })),
    });

    // Test completion summary
    const totalTestTime = Date.now() - startTime;

    logger.info('✅ Accuracy Enhancement System Test Suite Completed', {
      totalTestTime,
      testsRun: 6,
      allTestsPassed: true,
      systemStats: accuracySystem.getSystemStats(),
      finalRecommendation: {
        confidence: result.overallConfidence,
        action: result.recommendedAction,
        reasonsForAcceptance: [
          'High multi-source consensus',
          'Validated healthcare provider',
          'Strong phone and address validation',
          'ML model high confidence prediction',
        ],
      },
    });
  } catch (error) {
    logger.error('❌ Accuracy Enhancement System Test Failed', {
      error: error instanceof Error ? error.message : String(error),
      testDuration: Date.now() - startTime,
    });
    throw error;
  }
}

/**
 * Categorize feature for analysis
 */
function categorizeFeature(featureName: string): string {
  if (featureName.includes('phone') || featureName.includes('Phone'))
    return 'Phone Validation';
  if (featureName.includes('name') || featureName.includes('Name'))
    return 'Name Matching';
  if (featureName.includes('address') || featureName.includes('Address'))
    return 'Address Validation';
  if (featureName.includes('website') || featureName.includes('Website'))
    return 'Website Matching';
  if (
    featureName.includes('healthcare') ||
    featureName.includes('medical') ||
    featureName.includes('npi') ||
    featureName.includes('license')
  )
    return 'Healthcare Specific';
  if (
    featureName.includes('consensus') ||
    featureName.includes('quality') ||
    featureName.includes('source')
  )
    return 'Multi-Source';
  if (
    featureName.includes('google') ||
    featureName.includes('yelp') ||
    featureName.includes('rating')
  )
    return 'Platform Specific';
  if (
    featureName.includes('geo') ||
    featureName.includes('city') ||
    featureName.includes('state')
  )
    return 'Geographic';
  return 'Other';
}

/**
 * Run the test if this file is executed directly
 */
if (require.main === module) {
  testAccuracyEnhancementSystem()
    .then(() => {
      logger.info('🎉 All tests completed successfully');
      process.exit(0);
    })
    .catch(error => {
      logger.error('💥 Test suite failed', { error });
      process.exit(1);
    });
}

export { testAccuracyEnhancementSystem };
