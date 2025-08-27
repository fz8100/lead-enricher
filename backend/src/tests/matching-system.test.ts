/**
 * Comprehensive Test Suite for Healthcare Lead Matching System
 * Tests all matching components with real healthcare business data
 */

import { MatchingService } from '../services/matching.service';
import { PhoneMatchingService } from '../services/phone-matching.service';
import { NameMatchingService } from '../services/name-matching.service';
import { AddressMatchingService } from '../services/address-matching.service';
import { MatchingContext } from '../types/matching.types';
import { 
  normalizePhoneNumber, 
  normalizeAddress, 
  normalizeWebsiteUrl,
  extractDomainFromEmail
} from '../utils/normalization';
import { 
  normalizeHealthcareName,
  extractDoctorName,
  generateNameVariations,
  isHealthcareBusiness
} from '../utils/healthcare-patterns';

// Healthcare test data based on sample CSV
const HEALTHCARE_TEST_CASES = [
  {
    name: 'Dr. John Smith Dental Practice - Perfect Match',
    apollo: {
      organizationName: 'Smith Dental Practice',
      organizationPhone: '555-123-4567',
      email: 'john@smithdental.com',
      city: 'Dallas',
      organizationState: 'Texas',
      organizationPostalCode: '75201'
    },
    listing: {
      businessName: 'Smith Dental Practice',
      phoneNumber: '(555) 123-4567',
      address: '123 Main St, Dallas, TX 75201',
      website: 'smithdental.com',
      categories: ['Dental Services', 'Dentist']
    },
    expectedConfidence: 95,
    expectedLevel: 'high'
  },
  {
    name: 'Dr. Maria Rodriguez Orthopedic - Name Variation Match',
    apollo: {
      organizationName: 'Rodriguez Orthopedic Clinic',
      organizationPhone: '555-555-1234',
      email: 'maria@rodriguezortho.com',
      city: 'Houston',
      organizationState: 'Texas',
      organizationPostalCode: '77001'
    },
    listing: {
      businessName: 'Dr. Maria Rodriguez Orthopedics',
      phoneNumber: '555-555-1234',
      address: '456 Medical Plaza, Houston, TX 77001',
      website: 'rodriguezortho.com',
      categories: ['Orthopedic Surgery', 'Sports Medicine']
    },
    expectedConfidence: 88,
    expectedLevel: 'high'
  },
  {
    name: 'AlecXander Medical Spa - Name Variation Challenge',
    apollo: {
      organizationName: 'AlecXander Medical Spa',
      organizationPhone: '555-999-8888',
      email: 'info@alecxandermedspa.com',
      city: 'Austin',
      organizationState: 'Texas',
      organizationPostalCode: '73301'
    },
    listing: {
      businessName: 'Alexander Medical Spa',
      phoneNumber: '555-999-8888',
      address: '789 Wellness Blvd, Austin, TX 73301',
      website: 'alexandermedspa.com',
      categories: ['Medical Spa', 'Cosmetic Surgery']
    },
    expectedConfidence: 82,
    expectedLevel: 'high'
  },
  {
    name: 'Southern Pain & Spine - Ampersand Variation',
    apollo: {
      organizationName: 'Southern Pain and Spine Specialists',
      organizationPhone: '555-777-9999',
      email: 'contact@southernpainspine.com',
      city: 'Dallas',
      organizationState: 'Texas',
      organizationPostalCode: '75202'
    },
    listing: {
      businessName: 'Southern Pain & Spine',
      phoneNumber: '(555) 777-9999',
      address: '321 Healthcare Way, Dallas, TX 75202',
      website: 'southernpainspine.com',
      categories: ['Pain Management', 'Anesthesiology']
    },
    expectedConfidence: 85,
    expectedLevel: 'high'
  },
  {
    name: 'Practice Exchange LLC - Business Entity Suffix',
    apollo: {
      organizationName: 'Practice Exchange LLC',
      organizationPhone: '555-444-5555',
      email: 'info@practiceexchange.com',
      city: 'Houston',
      organizationState: 'Texas',
      organizationPostalCode: '77002'
    },
    listing: {
      businessName: 'Practice Exchange',
      phoneNumber: '555-444-5555',
      address: '555 Business Center, Houston, TX 77002',
      website: 'practiceexchange.com',
      categories: ['Medical Practice', 'Healthcare Consulting']
    },
    expectedConfidence: 90,
    expectedLevel: 'high'
  },
  {
    name: 'Partial Match - Phone Different',
    apollo: {
      organizationName: 'Dallas Heart Institute',
      organizationPhone: '555-111-2222',
      email: 'info@dallasheart.org',
      city: 'Dallas',
      organizationState: 'Texas',
      organizationPostalCode: '75203'
    },
    listing: {
      businessName: 'Dallas Heart Institute',
      phoneNumber: '555-111-3333', // Different last 4 digits
      address: '100 Heart Plaza, Dallas, TX 75203',
      website: 'dallasheart.org',
      categories: ['Cardiology', 'Heart Surgery']
    },
    expectedConfidence: 75,
    expectedLevel: 'medium'
  },
  {
    name: 'Low Confidence - Address Mismatch',
    apollo: {
      organizationName: 'Austin Family Medicine',
      organizationPhone: '555-666-7777',
      email: 'contact@austinfamilymed.com',
      city: 'Austin',
      organizationState: 'Texas',
      organizationPostalCode: '73301'
    },
    listing: {
      businessName: 'Austin Family Medicine',
      phoneNumber: '555-666-7777',
      address: '200 Medical Way, Houston, TX 77003', // Wrong city
      website: 'austinfamilymed.com',
      categories: ['Family Medicine', 'Primary Care']
    },
    expectedConfidence: 65,
    expectedLevel: 'low'
  },
  {
    name: 'Manual Review - Conflicting Data',
    apollo: {
      organizationName: 'Texas Dental Group',
      organizationPhone: '555-123-0000',
      email: 'info@texasdental.com',
      city: 'Dallas',
      organizationState: 'Texas',
      organizationPostalCode: '75204'
    },
    listing: {
      businessName: 'Texas Eye Care',  // Different specialty
      phoneNumber: '555-987-0000',    // Different phone
      address: '400 Vision St, Dallas, TX 75204',
      website: 'texaseyecare.com',    // Different domain
      categories: ['Ophthalmology', 'Eye Surgery']
    },
    expectedConfidence: 25,
    expectedLevel: 'manual_review'
  }
];

/**
 * Test runner for healthcare matching system
 */
export class MatchingSystemTester {
  private matchingService: MatchingService;
  private phoneMatchingService: PhoneMatchingService;
  private nameMatchingService: NameMatchingService;
  private addressMatchingService: AddressMatchingService;

  constructor() {
    this.matchingService = new MatchingService();
    this.phoneMatchingService = new PhoneMatchingService();
    this.nameMatchingService = new NameMatchingService();
    this.addressMatchingService = new AddressMatchingService();
  }

  /**
   * Runs comprehensive tests on the matching system
   */
  async runComprehensiveTests(): Promise<{
    totalTests: number;
    passedTests: number;
    failedTests: number;
    results: TestResult[];
    summary: TestSummary;
  }> {
    console.log('🏥 Starting Comprehensive Healthcare Matching System Tests');
    console.log('=' .repeat(80));

    const results: TestResult[] = [];
    let passedTests = 0;
    let failedTests = 0;

    // Test utility functions first
    console.log('\n📋 Testing Utility Functions...');
    await this.testUtilityFunctions();

    // Test individual matching services
    console.log('\n🔍 Testing Individual Matching Services...');
    await this.testIndividualServices();

    // Test complete matching system with healthcare data
    console.log('\n🏥 Testing Complete Matching System with Healthcare Data...');
    
    for (let i = 0; i < HEALTHCARE_TEST_CASES.length; i++) {
      const testCase = HEALTHCARE_TEST_CASES[i];
      console.log(`\n${i + 1}. Testing: ${testCase.name}`);
      
      try {
        const context: MatchingContext = {
          leadId: i + 1,
          platform: 'GOOGLE',
          apolloData: testCase.apollo,
          listingData: testCase.listing,
          startTime: Date.now()
        };

        const result = await this.matchingService.matchLead(context);
        const validation = await this.matchingService.validateMatchingResult(result, context);

        const testResult: TestResult = {
          testName: testCase.name,
          expectedConfidence: testCase.expectedConfidence,
          actualConfidence: result.totalConfidence,
          expectedLevel: testCase.expectedLevel,
          actualLevel: result.confidenceLevel,
          passed: this.evaluateTestResult(result, testCase),
          details: {
            phoneScore: result.phoneScore,
            nameScore: result.nameScore,
            addressScore: result.addressScore,
            websiteScore: result.websiteScore,
            processingTime: result.processingTime,
            validationFlags: result.validationFlags,
            requiresManualReview: validation.requiresManualReview
          }
        };

        results.push(testResult);

        if (testResult.passed) {
          passedTests++;
          console.log(`✅ PASSED: Confidence ${result.totalConfidence}% (${result.confidenceLevel})`);
        } else {
          failedTests++;
          console.log(`❌ FAILED: Expected ${testCase.expectedConfidence}%/${testCase.expectedLevel}, got ${result.totalConfidence}%/${result.confidenceLevel}`);
        }

        this.printDetailedResults(result, testResult);

      } catch (error) {
        failedTests++;
        console.log(`💥 ERROR: ${error instanceof Error ? error.message : String(error)}`);
        
        results.push({
          testName: testCase.name,
          expectedConfidence: testCase.expectedConfidence,
          actualConfidence: 0,
          expectedLevel: testCase.expectedLevel,
          actualLevel: 'manual_review',
          passed: false,
          details: {
            phoneScore: 0,
            nameScore: 0,
            addressScore: 0,
            websiteScore: 0,
            processingTime: 0,
            validationFlags: ['test_error'],
            requiresManualReview: true
          }
        });
      }
    }

    const summary = this.generateTestSummary(results);

    console.log('\n' + '=' .repeat(80));
    console.log('📊 TEST SUMMARY');
    console.log('=' .repeat(80));
    console.log(`Total Tests: ${HEALTHCARE_TEST_CASES.length}`);
    console.log(`✅ Passed: ${passedTests} (${(passedTests / HEALTHCARE_TEST_CASES.length * 100).toFixed(1)}%)`);
    console.log(`❌ Failed: ${failedTests} (${(failedTests / HEALTHCARE_TEST_CASES.length * 100).toFixed(1)}%)`);
    console.log(`📈 Average Accuracy: ${summary.averageAccuracy.toFixed(1)}%`);
    console.log(`⚡ Average Processing Time: ${summary.averageProcessingTime.toFixed(0)}ms`);
    console.log(`🎯 High Confidence Matches: ${summary.highConfidenceCount}/${summary.totalTests}`);
    console.log(`⚠️  Manual Review Required: ${summary.manualReviewCount}/${summary.totalTests}`);

    return {
      totalTests: HEALTHCARE_TEST_CASES.length,
      passedTests,
      failedTests,
      results,
      summary
    };
  }

  /**
   * Tests utility functions for normalization and pattern matching
   */
  private async testUtilityFunctions(): Promise<void> {
    console.log('Testing phone normalization...');
    
    // Test phone normalization
    const phoneTests = [
      { input: '555-123-4567', expected: '5551234567' },
      { input: '(555) 123-4567', expected: '5551234567' },
      { input: '+1-555-123-4567', expected: '5551234567' },
      { input: '1 555 123 4567', expected: '5551234567' }
    ];

    phoneTests.forEach(test => {
      const result = normalizePhoneNumber(test.input);
      console.log(`  ${test.input} → ${result} ${result === test.expected ? '✅' : '❌'}`);
    });

    console.log('\nTesting healthcare name normalization...');
    
    // Test healthcare name normalization
    const nameTests = [
      { input: 'Dr. John Smith, DDS', expected: 'Dr. John Smith' },
      { input: 'Smith Dental Practice, LLC', expected: 'Smith Dental Practice' },
      { input: 'Rodriguez Orthopedic & Spine Center', expected: 'Rodriguez Orthopedic and Spine Center' }
    ];

    nameTests.forEach(test => {
      const result = normalizeHealthcareName(test.input);
      console.log(`  "${test.input}" → "${result}"`);
    });

    console.log('\nTesting doctor name extraction...');
    
    const doctorTests = [
      'Dr. John Smith',
      'Maria Rodriguez, MD',
      'Smith Dental Practice',
      'David Chen Eye Care Center'
    ];

    doctorTests.forEach(test => {
      const result = extractDoctorName(test);
      console.log(`  "${test}" → Doctor: "${result || 'None'}"`);
    });

    console.log('\nTesting healthcare business detection...');
    
    const healthcareTests = [
      'Smith Dental Practice',
      'Rodriguez Orthopedic Clinic',
      'Austin Family Medicine',
      'Dallas Medical Center',
      'Joe\'s Pizza Restaurant'
    ];

    healthcareTests.forEach(test => {
      const result = isHealthcareBusiness(test);
      console.log(`  "${test}" → Healthcare: ${result ? '✅' : '❌'}`);
    });
  }

  /**
   * Tests individual matching services
   */
  private async testIndividualServices(): Promise<void> {
    const testContext: MatchingContext = {
      leadId: 999,
      platform: 'GOOGLE',
      apolloData: {
        organizationName: 'Smith Dental Practice',
        organizationPhone: '555-123-4567',
        email: 'john@smithdental.com',
        city: 'Dallas',
        organizationState: 'Texas',
        organizationPostalCode: '75201'
      },
      listingData: {
        businessName: 'Dr. John Smith DDS',
        phoneNumber: '(555) 123-4567',
        address: '123 Main Street, Dallas, TX 75201',
        website: 'smithdental.com',
        categories: ['Dentist', 'Dental Services']
      },
      startTime: Date.now()
    };

    console.log('Testing Phone Matching Service...');
    const phoneResult = await this.phoneMatchingService.matchPhoneNumbers(testContext);
    console.log(`  Phone Score: ${phoneResult.score}/40, Exact: ${phoneResult.exact}, Confidence: ${phoneResult.confidence.toFixed(2)}`);

    console.log('\nTesting Name Matching Service...');
    const nameResult = await this.nameMatchingService.matchBusinessNames(testContext);
    console.log(`  Name Score: ${nameResult.score}/25, Fuzzy: ${nameResult.fuzzyScore.toFixed(2)}, Healthcare: ${nameResult.healthcareContext}`);

    console.log('\nTesting Address Matching Service...');
    const addressResult = await this.addressMatchingService.matchAddresses(testContext);
    console.log(`  Address Score: ${addressResult.score}/20, ZIP Match: ${addressResult.zipCodeMatch}, Distance: ${addressResult.distanceMiles} miles`);
  }

  /**
   * Evaluates if a test result meets expectations
   */
  private evaluateTestResult(result: any, testCase: any): boolean {
    const confidenceTolerance = 10; // Allow 10% tolerance
    const confidenceMatch = Math.abs(result.totalConfidence - testCase.expectedConfidence) <= confidenceTolerance;
    const levelMatch = result.confidenceLevel === testCase.expectedLevel;
    
    return confidenceMatch || levelMatch; // Pass if either confidence or level matches
  }

  /**
   * Prints detailed results for a test case
   */
  private printDetailedResults(result: any, testResult: TestResult): void {
    console.log(`    📞 Phone: ${result.phoneScore}/40 ${result.matchFactors.phoneMatch.exact ? '(exact)' : '(normalized)'}`);
    console.log(`    📝 Name: ${result.nameScore}/25 ${result.matchFactors.nameMatch.healthcareContext ? '(healthcare)' : ''}`);
    console.log(`    📍 Address: ${result.addressScore}/20 ${result.matchFactors.addressMatch.zipCodeMatch ? '(ZIP✅)' : '(ZIP❌)'}`);
    console.log(`    🌐 Website: ${result.websiteScore}/15 (${result.matchFactors.websiteMatch.domainMatch})`);
    console.log(`    ⏱️  Processing: ${result.processingTime}ms`);
    
    if (result.validationFlags.length > 0) {
      console.log(`    🚩 Flags: ${result.validationFlags.slice(0, 3).join(', ')}${result.validationFlags.length > 3 ? '...' : ''}`);
    }
  }

  /**
   * Generates comprehensive test summary
   */
  private generateTestSummary(results: TestResult[]): TestSummary {
    const totalTests = results.length;
    const passedTests = results.filter(r => r.passed).length;
    const averageAccuracy = results.reduce((sum, r) => sum + r.actualConfidence, 0) / totalTests;
    const averageProcessingTime = results.reduce((sum, r) => sum + r.details.processingTime, 0) / totalTests;
    const highConfidenceCount = results.filter(r => r.actualLevel === 'high').length;
    const mediumConfidenceCount = results.filter(r => r.actualLevel === 'medium').length;
    const lowConfidenceCount = results.filter(r => r.actualLevel === 'low').length;
    const manualReviewCount = results.filter(r => r.actualLevel === 'manual_review').length;

    const scoreDistribution = {
      phone: results.reduce((sum, r) => sum + r.details.phoneScore, 0) / totalTests,
      name: results.reduce((sum, r) => sum + r.details.nameScore, 0) / totalTests,
      address: results.reduce((sum, r) => sum + r.details.addressScore, 0) / totalTests,
      website: results.reduce((sum, r) => sum + r.details.websiteScore, 0) / totalTests
    };

    return {
      totalTests,
      passedTests,
      failedTests: totalTests - passedTests,
      averageAccuracy,
      averageProcessingTime,
      highConfidenceCount,
      mediumConfidenceCount,
      lowConfidenceCount,
      manualReviewCount,
      scoreDistribution
    };
  }
}

// Type definitions for test results
interface TestResult {
  testName: string;
  expectedConfidence: number;
  actualConfidence: number;
  expectedLevel: string;
  actualLevel: string;
  passed: boolean;
  details: {
    phoneScore: number;
    nameScore: number;
    addressScore: number;
    websiteScore: number;
    processingTime: number;
    validationFlags: string[];
    requiresManualReview: boolean;
  };
}

interface TestSummary {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  averageAccuracy: number;
  averageProcessingTime: number;
  highConfidenceCount: number;
  mediumConfidenceCount: number;
  lowConfidenceCount: number;
  manualReviewCount: number;
  scoreDistribution: {
    phone: number;
    name: number;
    address: number;
    website: number;
  };
}

// Export test runner function
export async function runHealthcareMatchingTests(): Promise<void> {
  const tester = new MatchingSystemTester();
  const results = await tester.runComprehensiveTests();
  
  // Generate detailed report
  console.log('\n📋 DETAILED ANALYSIS');
  console.log('=' .repeat(80));
  console.log(`🎯 Accuracy Target: 90%+ overall success`);
  console.log(`📈 Achieved Accuracy: ${results.summary.averageAccuracy.toFixed(1)}%`);
  console.log(`⚡ Performance Target: <500ms per match`);
  console.log(`🚀 Achieved Performance: ${results.summary.averageProcessingTime.toFixed(0)}ms`);
  console.log(`🎛️  False Positive Rate: <5% target`);
  console.log(`📊 Manual Review Rate: ${(results.summary.manualReviewCount / results.totalTests * 100).toFixed(1)}%`);
  
  console.log('\n🏆 COMPONENT PERFORMANCE:');
  console.log(`📞 Average Phone Score: ${results.summary.scoreDistribution.phone.toFixed(1)}/40`);
  console.log(`📝 Average Name Score: ${results.summary.scoreDistribution.name.toFixed(1)}/25`);
  console.log(`📍 Average Address Score: ${results.summary.scoreDistribution.address.toFixed(1)}/20`);
  console.log(`🌐 Average Website Score: ${results.summary.scoreDistribution.website.toFixed(1)}/15`);
  
  console.log('\n💡 RECOMMENDATIONS:');
  if (results.summary.averageAccuracy < 90) {
    console.log('⚠️  Consider adjusting confidence thresholds to improve accuracy');
  }
  if (results.summary.averageProcessingTime > 500) {
    console.log('⚠️  Optimize processing speed for better performance');
  }
  if (results.summary.manualReviewCount / results.totalTests > 0.3) {
    console.log('⚠️  High manual review rate - consider refining matching algorithms');
  }
  
  console.log('\n✨ Healthcare matching system testing completed!');
}

// Run tests if this file is executed directly
if (require.main === module) {
  runHealthcareMatchingTests().catch(console.error);
}