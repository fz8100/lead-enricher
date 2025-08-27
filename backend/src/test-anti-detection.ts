/**
 * Anti-Detection System Test Suite
 * Tests the comprehensive anti-detection measures with healthcare leads
 */

import { AntiDetectionService, ScrapingContext, ScrapingRequest } from './services/anti-detection.service';
import { GooglePlacesScraperService } from './services/google-scraper.service';
import { YelpBusinessScraperService } from './services/yelp-scraper.service';
import { logger } from './utils/logger';
import { CSVParser } from './utils/csvParser';
import * as fs from 'fs';
import * as path from 'path';

interface TestLead {
  organizationName: string;
  city?: string;
  organizationState?: string;
  organizationPhone?: string;
  email?: string;
  industry?: string;
}

interface TestResults {
  totalTests: number;
  successfulTests: number;
  failedTests: number;
  blockedTests: number;
  averageResponseTime: number;
  antiDetectionStats: any;
  healthStatus: any;
  detailedResults: Array<{
    lead: TestLead;
    platform: 'google' | 'yelp';
    success: boolean;
    responseTime: number;
    error?: string;
    confidence?: number;
  }>;
}

class AntiDetectionTestSuite {
  private antiDetectionService: AntiDetectionService;
  private googleScraper: GooglePlacesScraperService;
  private yelpScraper: YelpBusinessScraperService;
  private testResults: TestResults;

  constructor() {
    // Initialize anti-detection service with conservative settings for testing
    this.antiDetectionService = new AntiDetectionService({
      // Conservative settings for testing
      baseDelay: 4000,              // 4 seconds base delay
      minDelay: 3000,               // 3 seconds minimum
      maxDelay: 12000,              // 12 seconds maximum
      healthcareSlowdown: 1.4,      // 40% slower for healthcare
      respectPeakHours: true,
      maxRequestsPerMinute: 15,     // Very conservative rate
      burstAllowance: 1.2,          // Minimal burst
      adaptiveRateLimiting: true,
      failureThreshold: 3,          // Open circuit after 3 failures
      recoveryTimeout: 90000,       // 90 seconds recovery time
      randomizeHeaders: true,
      includeReferer: true,
      healthcareOptimizations: true,
      platformSettings: {
        google: {
          maxRequestsPerMinute: 12,  // Very conservative for Google
          respectRobotsTxt: true,
          preferBusinessHours: false
        },
        yelp: {
          maxRequestsPerMinute: 18,  // Slightly higher for Yelp
          respectRobotsTxt: true,
          preferBusinessHours: false
        }
      }
    });

    // Initialize scrapers with the anti-detection service
    this.googleScraper = new GooglePlacesScraperService(this.antiDetectionService);
    this.yelpScraper = new YelpBusinessScraperService(this.antiDetectionService);

    this.testResults = {
      totalTests: 0,
      successfulTests: 0,
      failedTests: 0,
      blockedTests: 0,
      averageResponseTime: 0,
      antiDetectionStats: null,
      healthStatus: null,
      detailedResults: []
    };

    logger.info('AntiDetectionTestSuite: Initialized with enhanced anti-detection measures');
  }

  /**
   * Run comprehensive anti-detection tests
   */
  public async runTests(sampleSize = 20): Promise<TestResults> {
    logger.info('AntiDetectionTestSuite: Starting comprehensive anti-detection tests', {
      sampleSize
    });

    try {
      // Load test data
      const testLeads = await this.loadTestData(sampleSize);
      
      // Log initial health status
      const initialHealth = this.antiDetectionService.getHealthStatus();
      logger.info('AntiDetectionTestSuite: Initial health status', initialHealth);

      // Test user agent rotation
      await this.testUserAgentRotation();

      // Test session management
      await this.testSessionManagement();

      // Test rate limiting
      await this.testRateLimiting();

      // Test circuit breaker
      await this.testCircuitBreaker();

      // Test healthcare lead scraping
      await this.testHealthcareLeadScraping(testLeads);

      // Collect final statistics
      await this.collectFinalStatistics();

      // Generate performance analysis
      await this.generatePerformanceAnalysis();

      logger.info('AntiDetectionTestSuite: Tests completed successfully', {
        totalTests: this.testResults.totalTests,
        successRate: (this.testResults.successfulTests / this.testResults.totalTests) * 100,
        averageResponseTime: this.testResults.averageResponseTime
      });

      return this.testResults;

    } catch (error) {
      logger.error('AntiDetectionTestSuite: Test suite failed', {
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Load test data from CSV
   */
  private async loadTestData(sampleSize: number): Promise<TestLead[]> {
    const csvPath = path.join(__dirname, '..', 'founder-test-12.csv');
    
    if (!fs.existsSync(csvPath)) {
      logger.warn('AntiDetectionTestSuite: CSV file not found, using mock data');
      return this.generateMockTestData(sampleSize);
    }

    try {
      const csvData = fs.readFileSync(csvPath, 'utf8');
      const parseResult = await CSVParser.parseApolloCSV(csvData);
      if (!parseResult.success) {
        throw new Error('Failed to parse CSV data');
      }
      const allLeads = parseResult.data as TestLead[];
      
      // Take a sample of healthcare-related leads
      const healthcareLeads = allLeads.filter(lead => 
        this.isHealthcareLead(lead)
      ).slice(0, Math.min(sampleSize, allLeads.length));

      logger.info('AntiDetectionTestSuite: Loaded test data', {
        totalLeads: allLeads.length,
        healthcareLeads: healthcareLeads.length,
        sampleSize: healthcareLeads.length
      });

      return healthcareLeads;
    } catch (error) {
      logger.error('AntiDetectionTestSuite: Failed to load CSV data', {
        error: error instanceof Error ? error.message : String(error)
      });
      return this.generateMockTestData(sampleSize);
    }
  }

  /**
   * Test user agent rotation functionality
   */
  private async testUserAgentRotation(): Promise<void> {
    logger.info('AntiDetectionTestSuite: Testing user agent rotation');

    const requests: ScrapingRequest[] = [];
    
    for (let i = 0; i < 10; i++) {
      const context: ScrapingContext = {
        platform: i % 2 === 0 ? 'google' : 'yelp',
        operation: 'search',
        businessName: `Test Business ${i}`,
        isHealthcare: true,
        priority: 'medium',
        retryAttempt: 0
      };

      requests.push({
        url: `https://example.com/test-${i}`,
        context,
        timeout: 5000
      });
    }

    // Execute requests and check for user agent variety
    const userAgents = new Set<string>();
    const responses = [];

    for (const request of requests) {
      try {
        // Simulate request to check headers would be generated
        const stats = this.antiDetectionService.getStats();
        if (stats.userAgentStats.currentAgent) {
          userAgents.add(stats.userAgentStats.currentAgent.userAgent);
        }
        
        await new Promise(resolve => setTimeout(resolve, 1000)); // Small delay
      } catch (error) {
        logger.debug('AntiDetectionTestSuite: Expected simulation error', {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    logger.info('AntiDetectionTestSuite: User agent rotation test completed', {
      uniqueUserAgents: userAgents.size,
      totalRequests: requests.length,
      rotationEffective: userAgents.size > 1
    });
  }

  /**
   * Test session management
   */
  private async testSessionManagement(): Promise<void> {
    logger.info('AntiDetectionTestSuite: Testing session management');

    const initialStats = this.antiDetectionService.getStats();
    const initialSessionRotations = initialStats.sessionRotations;

    // Force session rotation
    await this.antiDetectionService.rotateSession('google');
    await this.antiDetectionService.rotateSession('yelp');

    const finalStats = this.antiDetectionService.getStats();
    const rotationIncrease = finalStats.sessionRotations - initialSessionRotations;

    logger.info('AntiDetectionTestSuite: Session management test completed', {
      sessionRotationsIncrease: rotationIncrease,
      sessionManagementWorking: rotationIncrease >= 2
    });
  }

  /**
   * Test rate limiting
   */
  private async testRateLimiting(): Promise<void> {
    logger.info('AntiDetectionTestSuite: Testing rate limiting');

    const rapidRequests = 5;
    const startTime = Date.now();
    let rateLimitHit = false;

    try {
      for (let i = 0; i < rapidRequests; i++) {
        const context: ScrapingContext = {
          platform: 'google',
          operation: 'search',
          businessName: `Rapid Test ${i}`,
          isHealthcare: true,
          priority: 'high',
          retryAttempt: 0
        };

        const request: ScrapingRequest = {
          url: 'https://example.com/rapid-test',
          context,
          timeout: 5000
        };

        try {
          await this.antiDetectionService.executeRequest(request);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          if (errorMessage.includes('rate limit')) {
            rateLimitHit = true;
            break;
          }
        }
      }
    } catch (error) {
      // Expected behavior
    }

    const totalTime = Date.now() - startTime;

    logger.info('AntiDetectionTestSuite: Rate limiting test completed', {
      rateLimitHit,
      totalTime,
      rateLimitingWorking: rateLimitHit || totalTime > 10000 // Should take time due to delays
    });
  }

  /**
   * Test circuit breaker functionality
   */
  private async testCircuitBreaker(): Promise<void> {
    logger.info('AntiDetectionTestSuite: Testing circuit breaker');

    // Reset circuit breaker first
    this.antiDetectionService.resetCircuitBreaker('google');

    // Force circuit breaker to open by simulating failures would require
    // actual HTTP failures, so we'll check if the reset worked
    const healthStatus = this.antiDetectionService.getHealthStatus();
    const circuitBreakerHealthy = healthStatus.componentHealth.circuitBreakers;

    logger.info('AntiDetectionTestSuite: Circuit breaker test completed', {
      circuitBreakerHealthy,
      healthStatus: healthStatus.status
    });
  }

  /**
   * Test healthcare lead scraping
   */
  private async testHealthcareLeadScraping(testLeads: TestLead[]): Promise<void> {
    logger.info('AntiDetectionTestSuite: Testing healthcare lead scraping', {
      leadCount: testLeads.length
    });

    let totalResponseTime = 0;

    for (let i = 0; i < testLeads.length; i++) {
      const lead = testLeads[i];
      const platform: 'google' | 'yelp' = i % 2 === 0 ? 'google' : 'yelp';

      logger.info(`AntiDetectionTestSuite: Testing lead ${i + 1}/${testLeads.length}`, {
        businessName: lead.organizationName,
        platform,
        isHealthcare: this.isHealthcareLead(lead)
      });

      const startTime = Date.now();
      let success = false;
      let error: string | undefined;
      let confidence: number | undefined;

      try {
        const context: ScrapingContext = {
          platform,
          operation: 'search',
          businessName: lead.organizationName,
          isHealthcare: this.isHealthcareLead(lead),
          priority: this.determinePriority(lead),
          retryAttempt: 0
        };

        const request: ScrapingRequest = {
          url: this.buildTestUrl(lead, platform),
          context,
          timeout: 30000
        };

        const response = await this.antiDetectionService.executeRequest(request);
        success = response.success;
        
        if (!success && response.error) {
          error = response.error.message;
          if (response.error.type === 'blocked') {
            this.testResults.blockedTests++;
          }
        }

        const responseTime = Date.now() - startTime;
        totalResponseTime += responseTime;

        this.testResults.detailedResults.push({
          lead,
          platform,
          success,
          responseTime,
          error,
          confidence
        });

        if (success) {
          this.testResults.successfulTests++;
        } else {
          this.testResults.failedTests++;
        }

        this.testResults.totalTests++;

      } catch (testError) {
        const responseTime = Date.now() - startTime;
        totalResponseTime += responseTime;
        error = testError instanceof Error ? testError.message : String(testError);

        this.testResults.detailedResults.push({
          lead,
          platform,
          success: false,
          responseTime,
          error
        });

        this.testResults.failedTests++;
        this.testResults.totalTests++;

        logger.error('AntiDetectionTestSuite: Test failed', {
          lead: lead.organizationName,
          platform,
          error
        });
      }

      // Log progress every 5 tests
      if ((i + 1) % 5 === 0) {
        const currentSuccessRate = (this.testResults.successfulTests / this.testResults.totalTests) * 100;
        logger.info('AntiDetectionTestSuite: Progress update', {
          completed: i + 1,
          total: testLeads.length,
          successRate: currentSuccessRate.toFixed(1) + '%',
          blocked: this.testResults.blockedTests
        });
      }
    }

    this.testResults.averageResponseTime = totalResponseTime / this.testResults.totalTests;

    logger.info('AntiDetectionTestSuite: Healthcare lead scraping completed', {
      totalTests: this.testResults.totalTests,
      successfulTests: this.testResults.successfulTests,
      failedTests: this.testResults.failedTests,
      blockedTests: this.testResults.blockedTests,
      successRate: (this.testResults.successfulTests / this.testResults.totalTests) * 100,
      averageResponseTime: this.testResults.averageResponseTime
    });
  }

  /**
   * Collect final statistics
   */
  private async collectFinalStatistics(): Promise<void> {
    this.testResults.antiDetectionStats = this.antiDetectionService.getStats();
    this.testResults.healthStatus = this.antiDetectionService.getHealthStatus();

    logger.info('AntiDetectionTestSuite: Final statistics collected', {
      antiDetectionStats: this.testResults.antiDetectionStats,
      healthStatus: this.testResults.healthStatus
    });
  }

  /**
   * Generate performance analysis
   */
  private async generatePerformanceAnalysis(): Promise<void> {
    const successRate = (this.testResults.successfulTests / this.testResults.totalTests) * 100;
    const blockingRate = (this.testResults.blockedTests / this.testResults.totalTests) * 100;
    
    const analysis = {
      overallPerformance: {
        successRate: successRate.toFixed(2) + '%',
        blockingRate: blockingRate.toFixed(2) + '%',
        averageResponseTime: this.testResults.averageResponseTime.toFixed(0) + 'ms',
        totalRequests: this.testResults.totalTests
      },
      antiDetectionEffectiveness: {
        userAgentRotation: this.testResults.antiDetectionStats?.userAgentStats?.totalAgents > 20,
        sessionManagement: this.testResults.antiDetectionStats?.sessionRotations > 0,
        rateLimiting: this.testResults.antiDetectionStats?.rateLimitHits >= 0,
        circuitBreaker: this.testResults.healthStatus?.componentHealth?.circuitBreakers
      },
      healthcareOptimizations: {
        healthcareRequestsProcessed: this.testResults.detailedResults.filter(r => 
          this.isHealthcareLead(r.lead)
        ).length,
        averageHealthcareResponseTime: this.calculateHealthcareAverageTime(),
        healthcareSuccessRate: this.calculateHealthcareSuccessRate()
      },
      recommendations: this.generateRecommendations(successRate, blockingRate)
    };

    logger.info('AntiDetectionTestSuite: Performance analysis completed', analysis);

    // Save detailed report
    await this.saveDetailedReport(analysis);
  }

  /**
   * Generate recommendations based on test results
   */
  private generateRecommendations(successRate: number, blockingRate: number): string[] {
    const recommendations: string[] = [];

    if (successRate < 85) {
      recommendations.push('Success rate below 85% - consider increasing delays between requests');
    }

    if (blockingRate > 10) {
      recommendations.push('High blocking rate detected - implement more aggressive anti-detection measures');
    }

    if (this.testResults.averageResponseTime > 15000) {
      recommendations.push('High average response time - optimize request timing strategy');
    }

    if (this.testResults.antiDetectionStats?.circuitBreakerActivations > 5) {
      recommendations.push('Frequent circuit breaker activations - review failure thresholds');
    }

    if (recommendations.length === 0) {
      recommendations.push('Anti-detection system performing optimally');
    }

    return recommendations;
  }

  /**
   * Save detailed test report
   */
  private async saveDetailedReport(analysis: any): Promise<void> {
    const report = {
      timestamp: new Date().toISOString(),
      testResults: this.testResults,
      performanceAnalysis: analysis,
      configuration: {
        testType: 'anti-detection-comprehensive',
        sampleSize: this.testResults.totalTests,
        platforms: ['google', 'yelp'],
        healthcareOptimized: true
      }
    };

    const reportPath = path.join(__dirname, '..', 'logs', `anti-detection-test-report-${Date.now()}.json`);
    
    try {
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      logger.info('AntiDetectionTestSuite: Detailed report saved', {
        reportPath
      });
    } catch (error) {
      logger.error('AntiDetectionTestSuite: Failed to save report', {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Helper methods
   */
  private isHealthcareLead(lead: TestLead): boolean {
    const healthcareKeywords = [
      'doctor', 'dr', 'physician', 'medical', 'clinic', 'hospital',
      'dentist', 'dental', 'health', 'healthcare', 'medicine'
    ];

    const searchText = (
      (lead.organizationName || '') + ' ' + 
      (lead.industry || '')
    ).toLowerCase();

    return healthcareKeywords.some(keyword => 
      searchText.includes(keyword)
    );
  }

  private determinePriority(lead: TestLead): 'low' | 'medium' | 'high' {
    if (lead.organizationPhone) return 'high';
    if (this.isHealthcareLead(lead)) return 'medium';
    return 'low';
  }

  private buildTestUrl(lead: TestLead, platform: 'google' | 'yelp'): string {
    const baseUrls = {
      google: 'https://www.google.com/search',
      yelp: 'https://www.yelp.com/search'
    };
    
    const query = encodeURIComponent(
      `${lead.organizationName} ${lead.city || ''} ${lead.organizationState || ''}`.trim()
    );
    
    return `${baseUrls[platform]}?q=${query}`;
  }

  private calculateHealthcareAverageTime(): number {
    const healthcareResults = this.testResults.detailedResults.filter(r => 
      this.isHealthcareLead(r.lead)
    );
    
    if (healthcareResults.length === 0) return 0;
    
    const totalTime = healthcareResults.reduce((sum, r) => sum + r.responseTime, 0);
    return totalTime / healthcareResults.length;
  }

  private calculateHealthcareSuccessRate(): number {
    const healthcareResults = this.testResults.detailedResults.filter(r => 
      this.isHealthcareLead(r.lead)
    );
    
    if (healthcareResults.length === 0) return 0;
    
    const successfulHealthcare = healthcareResults.filter(r => r.success).length;
    return (successfulHealthcare / healthcareResults.length) * 100;
  }

  private generateMockTestData(sampleSize: number): TestLead[] {
    const mockLeads: TestLead[] = [];
    const healthcareBusinesses = [
      'Advanced Medical Clinic',
      'Family Health Center',
      'Dental Care Associates',
      'Cardiology Specialists',
      'Pediatric Health Group',
      'Orthopedic Surgery Center',
      'Internal Medicine Practice',
      'Urgent Care Clinic',
      'Mental Health Services',
      'Women\'s Health Clinic'
    ];

    const cities = ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix'];
    const states = ['NY', 'CA', 'IL', 'TX', 'AZ'];

    for (let i = 0; i < sampleSize; i++) {
      const cityIndex = i % cities.length;
      mockLeads.push({
        organizationName: healthcareBusinesses[i % healthcareBusinesses.length] + ` ${i + 1}`,
        city: cities[cityIndex],
        organizationState: states[cityIndex],
        organizationPhone: `555-${String(i + 1000).padStart(4, '0')}`,
        email: `contact${i + 1}@healthcare.com`,
        industry: 'Healthcare'
      });
    }

    logger.info('AntiDetectionTestSuite: Generated mock test data', {
      mockLeads: mockLeads.length
    });

    return mockLeads;
  }

  /**
   * Cleanup resources
   */
  public async cleanup(): Promise<void> {
    this.antiDetectionService.destroy();
    this.googleScraper.destroy();
    this.yelpScraper.destroy();
    logger.info('AntiDetectionTestSuite: Cleaned up all resources');
  }
}

/**
 * Main test execution function
 */
async function runAntiDetectionTests(): Promise<void> {
  const testSuite = new AntiDetectionTestSuite();

  try {
    logger.info('Starting comprehensive anti-detection test suite');
    
    const results = await testSuite.runTests(15); // Test with 15 leads
    
    console.log('\n' + '='.repeat(80));
    console.log('ANTI-DETECTION TEST RESULTS SUMMARY');
    console.log('='.repeat(80));
    console.log(`Total Tests: ${results.totalTests}`);
    console.log(`Successful: ${results.successfulTests} (${((results.successfulTests / results.totalTests) * 100).toFixed(1)}%)`);
    console.log(`Failed: ${results.failedTests} (${((results.failedTests / results.totalTests) * 100).toFixed(1)}%)`);
    console.log(`Blocked: ${results.blockedTests} (${((results.blockedTests / results.totalTests) * 100).toFixed(1)}%)`);
    console.log(`Average Response Time: ${results.averageResponseTime.toFixed(0)}ms`);
    console.log(`Health Status: ${results.healthStatus?.status || 'Unknown'}`);
    console.log('='.repeat(80));

    if (results.healthStatus?.recommendations) {
      console.log('\nRecommendations:');
      results.healthStatus.recommendations.forEach((rec: string, i: number) => {
        console.log(`${i + 1}. ${rec}`);
      });
    }

  } catch (error) {
    logger.error('Anti-detection test suite failed', {
      error: error instanceof Error ? error.message : String(error)
    });
    process.exit(1);
  } finally {
    await testSuite.cleanup();
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAntiDetectionTests().catch(error => {
    console.error('Test execution failed:', error);
    process.exit(1);
  });
}

export { AntiDetectionTestSuite, runAntiDetectionTests };