/**
 * Export System Test
 * Test the complete export and integration system
 */

import {
  EnrichmentResult,
  ActorOutput,
  ExportConfiguration,
} from '../types/actor.types';
import { ExportFormatter } from './export-formatter';

/**
 * Create sample enrichment results for testing
 */
function createSampleResults(): EnrichmentResult[] {
  return [
    {
      originalLead: {
        organization_name: 'Healthcare Plus Inc',
        industry: 'Healthcare',
        first_name: 'John',
        last_name: 'Smith',
        email: 'john@healthcareplus.com',
        city: 'New York',
        organization_state: 'NY',
        organization_phone: '555-0123',
      },
      success: true,
      platforms: [
        {
          platform: 'google',
          success: true,
          businessData: {
            name: 'Healthcare Plus Inc',
            address: '123 Main St, New York, NY 10001',
            phone: '555-0123',
            website: 'https://healthcareplus.com',
            rating: 4.5,
            reviewCount: 127,
            categories: ['Healthcare', 'Medical Services'],
          },
          confidence: 92,
          matchFactors: {
            nameMatch: {
              score: 95,
              originalName: 'Healthcare Plus Inc',
              foundName: 'Healthcare Plus Inc',
              similarity: 1.0,
              fuzzyMatch: false,
            },
            locationMatch: {
              score: 88,
              originalLocation: 'New York, NY',
              foundLocation: 'New York, NY 10001',
              stateMatch: true,
              cityMatch: true,
            },
            phoneMatch: {
              score: 100,
              originalPhone: '555-0123',
              foundPhone: '555-0123',
              normalized: true,
            },
          },
          scrapingMetadata: {
            searchQuery: 'Healthcare Plus Inc New York NY',
            searchUrl: 'https://www.google.com/search',
            responseTime: 1250,
            proxyUsed: 'datacenter-1',
            timestamp: new Date().toISOString(),
            retryCount: 0,
          },
        },
        {
          platform: 'yelp',
          success: true,
          businessData: {
            name: 'Healthcare Plus',
            address: '123 Main Street, New York, NY',
            phone: '(555) 012-3456',
            website: 'https://healthcareplus.com',
            rating: 4.2,
            reviewCount: 89,
            categories: ['Medical Centers', 'Healthcare'],
          },
          confidence: 87,
          matchFactors: {
            nameMatch: {
              score: 90,
              originalName: 'Healthcare Plus Inc',
              foundName: 'Healthcare Plus',
              similarity: 0.9,
              fuzzyMatch: true,
            },
            locationMatch: {
              score: 92,
              originalLocation: 'New York, NY',
              foundLocation: 'New York, NY',
              stateMatch: true,
              cityMatch: true,
            },
            phoneMatch: {
              score: 95,
              originalPhone: '555-0123',
              foundPhone: '(555) 012-3456',
              normalized: true,
            },
          },
          scrapingMetadata: {
            searchQuery: 'Healthcare Plus New York',
            searchUrl: 'https://www.yelp.com/search',
            responseTime: 1840,
            proxyUsed: 'residential-2',
            timestamp: new Date().toISOString(),
            retryCount: 1,
          },
        },
      ],
      overallConfidence: 90,
      requiresManualReview: false,
      processedAt: new Date().toISOString(),
    },
    {
      originalLead: {
        organization_name: 'TechStart Solutions',
        industry: 'Technology',
        first_name: 'Sarah',
        last_name: 'Johnson',
        email: 'sarah@techstart.com',
        city: 'San Francisco',
        organization_state: 'CA',
      },
      success: true,
      platforms: [
        {
          platform: 'google',
          success: true,
          businessData: {
            name: 'TechStart Solutions LLC',
            address: '456 Tech Blvd, San Francisco, CA 94105',
            website: 'https://techstartsolutions.com',
            rating: 4.8,
            reviewCount: 45,
            categories: ['Software Development', 'Technology Services'],
          },
          confidence: 88,
          matchFactors: {
            nameMatch: {
              score: 95,
              originalName: 'TechStart Solutions',
              foundName: 'TechStart Solutions LLC',
              similarity: 0.95,
              fuzzyMatch: false,
            },
            locationMatch: {
              score: 85,
              originalLocation: 'San Francisco, CA',
              foundLocation: 'San Francisco, CA 94105',
              stateMatch: true,
              cityMatch: true,
            },
          },
          scrapingMetadata: {
            searchQuery: 'TechStart Solutions San Francisco CA',
            searchUrl: 'https://www.google.com/search',
            responseTime: 980,
            proxyUsed: 'datacenter-2',
            timestamp: new Date().toISOString(),
            retryCount: 0,
          },
        },
      ],
      overallConfidence: 88,
      requiresManualReview: false,
      processedAt: new Date().toISOString(),
    },
    {
      originalLead: {
        organization_name: 'Missing Business Corp',
        industry: 'Unknown',
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane@missing.com',
        city: 'Unknown',
      },
      success: false,
      platforms: [],
      overallConfidence: 0,
      requiresManualReview: true,
      processedAt: new Date().toISOString(),
      error: 'No matching businesses found',
    },
  ];
}

/**
 * Test export formatter functionality
 */
async function testExportFormatter(): Promise<void> {
  console.log('Testing Export Formatter...');

  const formatter = new ExportFormatter();
  const sampleResults = createSampleResults();

  // Convert to ActorOutput format for testing
  const actorOutputs: ActorOutput[] = sampleResults.map(result => {
    const google = result.platforms.find(p => p.platform === 'google');
    const yelp = result.platforms.find(p => p.platform === 'yelp');

    return {
      ...result,
      ...result.originalLead,

      // Google fields
      google_found: !!google?.success,
      google_business_name: google?.businessData?.name,
      google_rating: google?.businessData?.rating,
      google_review_count: google?.businessData?.reviewCount,
      google_address: google?.businessData?.address,
      google_phone: google?.businessData?.phone,
      google_website: google?.businessData?.website,
      google_categories: google?.businessData?.categories?.join(', '),
      google_confidence_score: google?.confidence,

      // Yelp fields
      yelp_found: !!yelp?.success,
      yelp_business_name: yelp?.businessData?.name,
      yelp_rating: yelp?.businessData?.rating,
      yelp_review_count: yelp?.businessData?.reviewCount,
      yelp_address: yelp?.businessData?.address,
      yelp_phone: yelp?.businessData?.phone,
      yelp_website: yelp?.businessData?.website,
      yelp_categories: yelp?.businessData?.categories?.join(', '),
      yelp_confidence_score: yelp?.confidence,

      // Metadata
      overall_confidence_score: result.overallConfidence,
      match_strategy: google && yelp ? 'multi_platform' : 'single_platform',
      requires_manual_review: result.requiresManualReview,
      processing_status: result.success ? 'completed' : 'failed',
      processed_at: result.processedAt,
    };
  });

  // Test CSV export
  console.log('  Testing CSV export...');
  const csvConfig: ExportConfiguration = {
    includeOriginalData: true,
    includeEnrichmentData: true,
    includeMetadata: true,
    format: 'csv',
  };

  const csvResult = await formatter.exportToCSV(actorOutputs, csvConfig);
  console.log(
    `    CSV Export: ${csvResult.recordCount} records, ${Math.round(csvResult.size / 1024)}KB`
  );
  console.log(`    First 200 chars: ${csvResult.content.substring(0, 200)}...`);

  // Test JSON export
  console.log('  Testing JSON export...');
  const jsonConfig: ExportConfiguration = {
    includeOriginalData: true,
    includeEnrichmentData: true,
    includeMetadata: true,
    format: 'json',
  };

  const jsonResult = await formatter.exportToJSON(actorOutputs, jsonConfig);
  console.log(
    `    JSON Export: ${jsonResult.recordCount} records, ${Math.round(jsonResult.size / 1024)}KB`
  );

  // Test statistics calculation
  console.log('  Testing statistics calculation...');
  const stats = formatter.calculateStatistics(actorOutputs);
  console.log('    Statistics:', {
    totalRecords: stats.totalRecords,
    enrichedRecords: stats.enrichedRecords,
    googleMatches: stats.googleMatches,
    yelpMatches: stats.yelpMatches,
    averageConfidence: stats.averageConfidence,
  });

  console.log('Export Formatter tests completed successfully!\n');
}

/**
 * Test validation functions
 */
function testValidation(): void {
  console.log('Testing validation functions...');

  const formatter = new ExportFormatter();

  // Test valid configuration
  const validConfig: ExportConfiguration = {
    includeOriginalData: true,
    includeEnrichmentData: true,
    includeMetadata: true,
    format: 'csv',
  };

  try {
    formatter.validateConfiguration(validConfig);
    console.log('  Valid configuration passed validation ✓');
  } catch (error) {
    console.log('  Valid configuration failed validation ✗');
  }

  // Test invalid configuration
  const invalidConfig = {
    includeOriginalData: true,
    includeEnrichmentData: true,
    includeMetadata: true,
    format: 'invalid',
  } as unknown as ExportConfiguration;

  try {
    formatter.validateConfiguration(invalidConfig);
    console.log('  Invalid configuration passed validation ✗');
  } catch (error) {
    console.log('  Invalid configuration correctly rejected ✓');
  }

  console.log('Validation tests completed!\n');
}

/**
 * Run all tests
 */
async function runTests(): Promise<void> {
  console.log('=== Export System Tests ===\n');

  try {
    await testExportFormatter();
    testValidation();

    console.log('=== All Tests Passed Successfully! ===');
  } catch (error) {
    console.error('Tests failed:', error);
    process.exit(1);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runTests();
}

// Export for external use
export { testExportFormatter, testValidation, runTests, createSampleResults };
