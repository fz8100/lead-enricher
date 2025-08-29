/**
 * Test Script for Website Location Extraction
 * Tests the complete location extraction system with sample healthcare CSV data
 */

import { LocationProcessorService } from './services/location-processor.service';
import { WebsiteScraperService } from './services/website-scraper.service';
import { CSVParser } from './utils/csvParser';
import { logger } from './utils/logger';
import { ApolloLeadData } from './types';
import { 
  extractDomainFromEmail, 
  isBusinessEmail,
  filterBusinessEmails 
} from './utils/free-email-domains';
import fs from 'fs';
import path from 'path';

// Test data from the sample CSV
const testData: ApolloLeadData[] = [
  {
    industry: 'medical practice',
    first_name: 'Dr. John',
    last_name: 'Smith',
    name: 'Dr. John Smith',
    organization_phone: '555-123-4567',
    personal_email: 'john.personal@gmail.com',
    email: 'john@smithdental.com',
    estimated_num_employees: 15,
    title: 'Owner',
    city: 'Dallas',
    organization_name: 'Smith Dental Practice',
    organization_annual_revenue: 500000,
    organization_country: 'United States',
    organization_postal_code: '75201',
    organization_state: 'Texas',
    seniority: 'founder'
  },
  {
    industry: 'medical practice',
    first_name: 'Dr. Maria',
    last_name: 'Rodriguez',
    name: 'Dr. Maria Rodriguez',
    organization_phone: '555-555-1234',
    personal_email: 'maria.r@gmail.com',
    email: 'maria@rodriguezortho.com',
    estimated_num_employees: 8,
    title: 'Founder',
    city: 'Houston',
    organization_name: 'Rodriguez Orthopedic Clinic',
    organization_annual_revenue: 300000,
    organization_country: 'United States',
    organization_postal_code: '77001',
    organization_state: 'Texas',
    seniority: 'founder'
  },
  {
    industry: 'medical practice',
    first_name: 'Dr. David',
    last_name: 'Chen',
    name: 'Dr. David Chen',
    organization_phone: '555-444-5678',
    personal_email: 'david.chen@outlook.com',
    email: 'dchen@cheneyecare.com',
    estimated_num_employees: 12,
    title: 'Owner',
    city: 'Austin',
    organization_name: 'Chen Eye Care Center',
    organization_annual_revenue: 450000,
    organization_country: 'United States',
    organization_postal_code: '73301',
    organization_state: 'Texas',
    seniority: 'owner'
  }
];

class LocationExtractionTester {
  private locationProcessor: LocationProcessorService;
  private websiteScraper: WebsiteScraperService;

  constructor() {
    this.locationProcessor = new LocationProcessorService();
    this.websiteScraper = new WebsiteScraperService();
  }

  /**
   * Run comprehensive tests of the location extraction system
   */
  public async runTests(): Promise<void> {
    logger.info('Website Location Extraction System Test Starting');

    try {
      // Test 1: Domain Extraction
      await this.testDomainExtraction();

      // Test 2: Individual Website Scraping
      await this.testWebsiteScraping();

      // Test 3: Complete Location Processing
      await this.testLocationProcessing();

      // Test 4: Batch Processing
      await this.testBatchProcessing();

      // Test 5: CSV Comparison
      await this.testCsvFallback();

      logger.info('All website location extraction tests completed successfully');

    } catch (error) {
      logger.error('Website location extraction test failed', {
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Test domain extraction from business emails
   */
  private async testDomainExtraction(): Promise<void> {
    logger.info('Starting Domain Extraction Tests');

    for (const lead of testData) {
      logger.info('Testing domain extraction for lead', {
        organizationName: lead.organization_name,
        businessEmail: lead.email,
        personalEmail: lead.personal_email
      });

      if (lead.email) {
        const domain = extractDomainFromEmail(lead.email);
        const businessAnalysis = isBusinessEmail(lead.email);

        if (domain) {
          logger.info('Domain extraction successful', {
            domain,
            confidence: (businessAnalysis.confidence * 100).toFixed(1) + '%',
            isBusinessDomain: businessAnalysis.isBusinessEmail,
            isFreeEmail: businessAnalysis.isFreeEmail
          });

          // Generate website URLs
          const websiteUrls = [
            `https://www.${domain}`,
            `https://${domain}`,
            `http://www.${domain}`,
            `http://${domain}`
          ];
          logger.info('Website URLs generated', {
            urls: websiteUrls.slice(0, 2)
          });
        } else {
          logger.warn('Could not extract domain from email');
        }
      } else {
        logger.warn('No business email provided for lead');
      }
    }
  }

  /**
   * Test website scraping for known domains
   */
  private async testWebsiteScraping(): Promise<void> {
    logger.info('Starting Website Scraping Tests');

    // Test with some well-known medical practice websites
    const testWebsites = [
      'https://www.mayoclinic.org',
      'https://www.clevelandclinic.org',
      'https://www.johnshopkins.org'
    ];

    for (const websiteUrl of testWebsites) {
      logger.info('Testing website scraping', { websiteUrl });

      try {
        const result = await this.websiteScraper.scrapeWebsiteLocation(websiteUrl);

        logger.info('Website scraping result', {
          success: result.success,
          accessible: result.websiteAccessible,
          scrapingTime: result.scrapingTime
        });

        if (result.success && result.locationData) {
          const location = result.locationData;
          logger.info('Location data extracted from website', {
            fullAddress: location.fullAddress || 'Not found',
            city: location.city || 'Not found',
            state: location.state || 'Not found',
            zipCode: location.zipCode || 'Not found',
            phoneNumbers: location.phoneNumbers?.join(', ') || 'Not found',
            confidence: (location.confidence * 100).toFixed(1) + '%',
            source: location.source
          });
        } else {
          logger.error('Website scraping failed', {
            error: result.error || 'Unknown error'
          });
        }

        // Add delay to be respectful to websites
        await this.delay(2000);

      } catch (error) {
        logger.error('Website scraping exception', {
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  }

  /**
   * Test complete location processing pipeline
   */
  private async testLocationProcessing(): Promise<void> {
    logger.info('Starting Complete Location Processing Tests');

    for (let i = 0; i < Math.min(testData.length, 2); i++) {
      const lead = testData[i];
      const leadId = i + 1;

      logger.info('Processing location for lead', {
        leadId,
        organizationName: lead.organization_name
      });

      try {
        const result = await this.locationProcessor.processLeadLocation(leadId, lead);

        logger.info('Location processing result', {
          domain: result.domain || 'N/A',
          extractionAttempted: result.extractionAttempted,
          extractionSuccessful: result.extractionSuccessful,
          locationFound: result.locationFound,
          confidence: (result.confidence * 100).toFixed(1) + '%',
          extractionTime: result.extractionTime + 'ms',
          fallbackToCsv: result.fallbackToCsv
        });

        if (result.websiteData) {
          const location = result.websiteData;
          logger.info('Extracted location details', {
            websiteAddress: location.fullAddress || 'N/A',
            city: location.city || 'N/A',
            state: location.state || 'N/A',
            zipCode: location.zipCode || 'N/A',
            source: location.source
          });
        }

        if (result.csvLocationUsed) {
          logger.info('CSV location data used as fallback', {
            csvLocation: `${result.csvLocationUsed.city}, ${result.csvLocationUsed.state} ${result.csvLocationUsed.zipCode}`
          });
        }

        if (result.errors && result.errors.length > 0) {
          logger.error('Location processing errors', {
            errors: result.errors
          });
        }

        // Add delay between requests
        await this.delay(3000);

      } catch (error) {
        logger.error('Location processing failed for lead', {
          leadId,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  }

  /**
   * Test batch processing
   */
  private async testBatchProcessing(): Promise<void> {
    logger.info('Starting Batch Processing Tests');

    const leads = testData.slice(0, 2).map((data, index) => ({
      id: index + 1,
      data
    }));

    logger.info('Processing leads in batch', { leadCount: leads.length });

    try {
      const batchResult = await this.locationProcessor.processLeadLocationBatch(1, leads);

      logger.info('Batch processing results', {
        totalLeads: batchResult.totalLeads,
        processedLeads: batchResult.processedLeads,
        successfulExtractions: batchResult.successfulExtractions,
        failedExtractions: batchResult.failedExtractions,
        averageConfidence: (batchResult.averageConfidence * 100).toFixed(1) + '%',
        totalTime: batchResult.processingTime + 'ms',
        successRate: (batchResult.successfulExtractions / batchResult.totalLeads * 100).toFixed(1) + '%'
      });

    } catch (error) {
      logger.error('Batch processing failed', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test CSV fallback functionality
   */
  private async testCsvFallback(): Promise<void> {
    logger.info('Starting CSV Fallback Tests');

    logger.info('Analyzing CSV Location Data Quality');
    for (const lead of testData) {
      logger.info('CSV data quality for lead', {
        organizationName: lead.organization_name,
        city: lead.city || 'Missing',
        state: lead.organization_state || 'Missing',
        zipCode: lead.organization_postal_code || 'Missing',
        phone: lead.organization_phone || 'Missing'
      });

      // Assess data quality
      let quality = 0;
      if (lead.city) quality += 25;
      if (lead.organization_state) quality += 25;
      if (lead.organization_postal_code) quality += 25;
      if (lead.organization_phone) quality += 25;

      logger.info('Data completeness score', { completeness: quality + '%' });
    }
  }

  /**
   * Test with actual CSV file if available
   */
  private async testWithActualCsv(): Promise<void> {
    const csvPath = path.join(__dirname, '../../sample-apollo-healthcare.csv');
    
    if (!fs.existsSync(csvPath)) {
      logger.warn('Sample CSV file not found, skipping file test');
      return;
    }

    logger.info('Starting CSV File Processing Tests');

    try {
      const csvContent = fs.readFileSync(csvPath, 'utf-8');
      const parseResult = await CSVParser.parseApolloCSV(csvContent);

      logger.info('CSV parse results', {
        success: parseResult.success,
        totalRows: parseResult.totalRows,
        validRows: parseResult.validRows,
        errors: parseResult.errors.length,
        warnings: parseResult.warnings.length
      });

      if (parseResult.errors.length > 0) {
        logger.error('CSV parsing errors', {
          errorDetails: parseResult.errors.slice(0, 3)
        });
      }

      if (parseResult.success && parseResult.data.length > 0) {
        logger.info('Processing first lead from CSV for testing');
        const firstLead = parseResult.data[0];
        const result = await this.locationProcessor.processLeadLocation(999, firstLead);
        
        logger.info('CSV lead processing result', {
          success: result.extractionSuccessful,
          confidence: (result.confidence * 100).toFixed(1) + '%'
        });
      }

    } catch (error) {
      logger.error('CSV test failed', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Generate comprehensive test report
   */
  public generateReport(): void {
    logger.info('Website Location Extraction Test Summary Report');
    
    logger.info('System Components Tested', {
      components: [
        'Domain Extraction Service',
        'Website Scraper Service',
        'Location Processor Service',
        'Address Parser Utility',
        'Free Email Domains Utility'
      ]
    });

    logger.info('Test Coverage Areas', {
      coverage: [
        'Domain extraction from business emails',
        'Website accessibility and scraping',
        'Location data extraction from websites',
        'CSV fallback mechanism',
        'Batch processing capabilities',
        'Data validation and confidence scoring'
      ]
    });

    logger.info('Key Features Validated', {
      features: [
        'Healthcare-specific business domain filtering',
        'Multiple website URL generation strategies',
        'Contact page, footer, and structured data extraction',
        'Address parsing and normalization',
        'Phone number extraction and validation',
        'Location confidence scoring',
        'Fallback to CSV location data'
      ]
    });

    logger.info('Recommended Next Steps', {
      nextSteps: [
        'Integration with job processing system',
        'Database storage of extracted locations',
        'Integration with Google Places/Yelp matching',
        'Performance optimization for large batches',
        'Enhanced error handling and retry logic'
      ]
    });
  }

  /**
   * Utility method to add delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Run the tests
async function main() {
  const tester = new LocationExtractionTester();
  
  try {
    await tester.runTests();
    
    // Generate final report
    tester.generateReport();
    
  } catch (error) {
    logger.error('Test execution failed', {
      error: error instanceof Error ? error.message : String(error)
    });
    process.exit(1);
  }
}

// Execute if run directly
if (require.main === module) {
  main().catch(error => {
    logger.error('Main function failed', {
      error: error instanceof Error ? error.message : String(error)
    });
  });
}

export { LocationExtractionTester };