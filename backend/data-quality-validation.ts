/**
 * DATA QUALITY VALIDATION SUITE
 * Healthcare Lead Enricher - Comprehensive Data Accuracy & Quality Assessment
 * 
 * Validates:
 * - Data accuracy and completeness
 * - Healthcare-specific data patterns
 * - Confidence score validation
 * - Data integrity checks
 * - Export quality validation
 * - Business matching accuracy
 */

import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse/sync';
import { performance } from 'perf_hooks';
import * as FormData from 'form-data';

// ================================================================================
// INTERFACES AND TYPES
// ================================================================================

interface DataQualityConfig {
  baseUrl: string;
  testDataPath: string;
  qualityThresholds: {
    overallAccuracy: number;
    websiteAccuracy: number;
    phoneAccuracy: number;
    addressAccuracy: number;
    confidenceScore: number;
    dataCompleteness: number;
  };
  healthcarePatterns: HealthcareValidationPattern[];
}

interface HealthcareValidationPattern {
  organizationName: string;
  expectedBusinessType: string;
  expectedWebsitePattern?: RegExp;
  expectedPhoneFormat?: RegExp;
  industry: string;
  confidenceThreshold: number;
}

interface DataQualityTest {
  testName: string;
  category: 'Accuracy' | 'Completeness' | 'Consistency' | 'Healthcare' | 'Export';
  status: 'PASSED' | 'FAILED' | 'WARNING';
  score: number;
  duration: number;
  details: any;
  issues?: string[];
  recommendations?: string[];
}

interface EnrichedDataAnalysis {
  organizationName: string;
  originalData: any;
  enrichedData: any;
  qualityMetrics: {
    hasWebsite: boolean;
    hasValidWebsite: boolean;
    hasPhone: boolean;
    hasValidPhone: boolean;
    hasAddress: boolean;
    hasValidAddress: boolean;
    hasBusinessName: boolean;
    confidenceScore: number;
  };
  healthcareValidation: {
    isHealthcareBusiness: boolean;
    matchesExpectedType: boolean;
    hasHealthcarePatterns: boolean;
  };
  overallQualityScore: number;
}

interface DataQualityReport {
  timestamp: string;
  overallStatus: 'HIGH_QUALITY' | 'ACCEPTABLE_QUALITY' | 'POOR_QUALITY';
  totalScore: number;
  categories: {
    accuracy: QualityCategory;
    completeness: QualityCategory;
    consistency: QualityCategory;
    healthcare: QualityCategory;
    export: QualityCategory;
  };
  dataAnalysis: {
    totalRecords: number;
    highQualityRecords: number;
    acceptableRecords: number;
    poorQualityRecords: number;
    averageConfidenceScore: number;
    healthcareAccuracy: number;
  };
  recommendations: string[];
  actionItems: string[];
}

interface QualityCategory {
  name: string;
  score: number;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  tests: DataQualityTest[];
  summary: string;
  criticalIssues: string[];
}

// ================================================================================
// DATA QUALITY VALIDATION SUITE
// ================================================================================

class DataQualityValidation {
  private config: DataQualityConfig;
  private testResults: DataQualityTest[] = [];
  private activeJobId: string | null = null;
  private enrichedDataAnalysis: EnrichedDataAnalysis[] = [];

  constructor() {
    this.config = {
      baseUrl: process.env.API_BASE_URL || 'http://localhost:3007',
      testDataPath: path.join(__dirname, 'founder-test-12.csv'),
      qualityThresholds: {
        overallAccuracy: 90,
        websiteAccuracy: 80,
        phoneAccuracy: 85,
        addressAccuracy: 75,
        confidenceScore: 70,
        dataCompleteness: 80
      },
      healthcarePatterns: [
        {
          organizationName: 'DR. AJAY B. SETYA, DDS',
          expectedBusinessType: 'Dental Practice',
          expectedWebsitePattern: /dental|dds|dentist/i,
          industry: 'medical practice',
          confidenceThreshold: 85
        },
        {
          organizationName: 'Practice Exchange',
          expectedBusinessType: 'Practice Management',
          industry: 'medical practice',
          confidenceThreshold: 80
        },
        {
          organizationName: 'Southern Pain and Spine Specialists',
          expectedBusinessType: 'Pain Management',
          expectedWebsitePattern: /pain|spine|specialist/i,
          industry: 'medical practice',
          confidenceThreshold: 90
        },
        {
          organizationName: 'AlecXander Medical Spa',
          expectedBusinessType: 'Medical Spa',
          expectedWebsitePattern: /medical.*spa|spa.*medical/i,
          industry: 'medical practice',
          confidenceThreshold: 85
        },
        {
          organizationName: 'Central Dentist',
          expectedBusinessType: 'Dental Practice',
          expectedWebsitePattern: /dental|dentist/i,
          industry: 'hospital & health care',
          confidenceThreshold: 90
        }
      ]
    };
  }

  /**
   * Run Complete Data Quality Validation Suite
   */
  async runDataQualityValidation(jobId?: string): Promise<DataQualityReport> {
    console.log('📊 HEALTHCARE LEAD ENRICHER - DATA QUALITY VALIDATION');
    console.log('=====================================================');
    console.log('🏥 Comprehensive data accuracy and quality assessment');
    console.log(`📅 Started: ${new Date().toISOString()}`);
    console.log(`🎯 Quality Targets: ${this.config.qualityThresholds.overallAccuracy}% accuracy, ${this.config.qualityThresholds.dataCompleteness}% completeness`);
    console.log('=====================================================');
    console.log('');

    try {
      // Get or create job for testing
      this.activeJobId = jobId || await this.getOrCreateTestJob();

      // Phase 1: Data Accuracy Validation
      console.log('🎯 PHASE 1: DATA ACCURACY VALIDATION');
      console.log('===================================');
      await this.validateDataAccuracy();
      await this.validateWebsiteAccuracy();
      await this.validatePhoneAccuracy();
      await this.validateAddressAccuracy();

      // Phase 2: Data Completeness Assessment
      console.log('\n📊 PHASE 2: DATA COMPLETENESS ASSESSMENT');
      console.log('=======================================');
      await this.assessDataCompleteness();
      await this.validateFieldPopulation();

      // Phase 3: Data Consistency Validation
      console.log('\n🔍 PHASE 3: DATA CONSISTENCY VALIDATION');
      console.log('=====================================');
      await this.validateDataConsistency();
      await this.validateConfidenceScores();

      // Phase 4: Healthcare-Specific Validation
      console.log('\n🏥 PHASE 4: HEALTHCARE-SPECIFIC VALIDATION');
      console.log('=========================================');
      await this.validateHealthcarePatterns();
      await this.validateMedicalBusinessTypes();
      await this.validateHealthcareDataAccuracy();

      // Phase 5: Export Quality Validation
      console.log('\n📤 PHASE 5: EXPORT QUALITY VALIDATION');
      console.log('====================================');
      await this.validateExportQuality();
      await this.validateExportCompleteness();

      // Generate Quality Report
      const report = await this.generateQualityReport();

      console.log('\n📋 DATA QUALITY VALIDATION COMPLETE');
      console.log('==================================');
      console.log(`🎯 Overall Status: ${report.overallStatus}`);
      console.log(`📊 Quality Score: ${report.totalScore}/100`);

      return report;

    } catch (error) {
      console.error('\n❌ DATA QUALITY VALIDATION FAILED:', error);
      throw error;
    }
  }

  // ================================================================================
  // HELPER METHODS
  // ================================================================================

  private async getOrCreateTestJob(): Promise<string> {
    try {
      // Check for existing recent job
      const jobsResponse = await axios.get(`${this.config.baseUrl}/api/jobs`);
      const recentJob = jobsResponse.data.find((job: any) => 
        job.status === 'completed' && 
        new Date().getTime() - new Date(job.createdAt).getTime() < 3600000 // Within 1 hour
      );

      if (recentJob) {
        console.log(`  🔄 Using existing job: ${recentJob.id}`);
        return recentJob.id;
      }

      // Create new job if needed
      console.log(`  📤 Creating new test job...`);
      const form = new FormData();
      form.append('file', fs.createReadStream(this.config.testDataPath));

      const uploadResponse = await axios.post(`${this.config.baseUrl}/api/jobs`, form, {
        headers: form.getHeaders(),
        timeout: 30000
      });

      const jobId = uploadResponse.data.jobId || uploadResponse.data.id;
      
      // Wait for completion
      await this.waitForJobCompletion(jobId);
      
      return jobId;

    } catch (error) {
      throw new Error(`Failed to get or create test job: ${error.message}`);
    }
  }

  private async waitForJobCompletion(jobId: string): Promise<void> {
    console.log(`  ⏳ Waiting for job completion...`);
    
    let attempts = 0;
    const maxAttempts = 120; // 10 minutes
    
    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      const statusResponse = await axios.get(`${this.config.baseUrl}/api/jobs/${jobId}`);
      const job = statusResponse.data;
      
      if (job.status === 'completed') {
        console.log(`  ✅ Job completed successfully`);
        return;
      } else if (job.status === 'failed') {
        throw new Error(`Job failed: ${job.error || 'Unknown error'}`);
      }
      
      attempts++;
      if (attempts % 12 === 0) {
        console.log(`    📊 Progress: ${job.processedLeads || 0}/${job.totalLeads || 0}`);
      }
    }
    
    throw new Error('Job did not complete within timeout');
  }

  // ================================================================================
  // PHASE 1: DATA ACCURACY VALIDATION
  // ================================================================================

  private async validateDataAccuracy(): Promise<void> {
    const testName = 'Overall Data Accuracy';
    console.log(`\n  🎯 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const resultsResponse = await axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      if (!Array.isArray(enrichedData) || enrichedData.length === 0) {
        throw new Error('No enriched data available for accuracy validation');
      }

      // Analyze each record for accuracy
      let totalValidations = 0;
      let accurateRecords = 0;
      const validationDetails: any[] = [];

      this.enrichedDataAnalysis = []; // Initialize analysis array

      for (const item of enrichedData) {
        totalValidations++;

        const analysis = await this.analyzeEnrichedRecord(item);
        this.enrichedDataAnalysis.push(analysis);

        if (analysis.overallQualityScore >= 70) {
          accurateRecords++;
        }

        validationDetails.push({
          organizationName: analysis.organizationName,
          qualityScore: analysis.overallQualityScore,
          hasWebsite: analysis.qualityMetrics.hasValidWebsite,
          hasPhone: analysis.qualityMetrics.hasValidPhone,
          hasAddress: analysis.qualityMetrics.hasValidAddress,
          confidenceScore: analysis.qualityMetrics.confidenceScore
        });
      }

      const overallAccuracy = (accurateRecords / totalValidations) * 100;
      const meetsTarget = overallAccuracy >= this.config.qualityThresholds.overallAccuracy;

      console.log(`    📊 Overall Accuracy: ${overallAccuracy.toFixed(1)}% (${accurateRecords}/${totalValidations})`);
      console.log(`    🎯 Target: ${this.config.qualityThresholds.overallAccuracy}% - ${meetsTarget ? 'MET' : 'NOT MET'}`);

      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: meetsTarget ? 'PASSED' : overallAccuracy >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(overallAccuracy),
        duration: performance.now() - startTime,
        details: {
          totalRecords: totalValidations,
          accurateRecords,
          overallAccuracy: Math.round(overallAccuracy * 100) / 100,
          target: this.config.qualityThresholds.overallAccuracy,
          meetsTarget,
          sampleValidations: validationDetails.slice(0, 10)
        },
        issues: meetsTarget ? undefined : [`Overall accuracy ${overallAccuracy.toFixed(1)}% below target ${this.config.qualityThresholds.overallAccuracy}%`],
        recommendations: meetsTarget ? undefined : [
          'Review and improve business matching algorithms',
          'Enhance data enrichment sources',
          'Implement better validation logic'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message },
        issues: [`Data accuracy validation failed: ${error.message}`]
      });
    }
  }

  private async validateWebsiteAccuracy(): Promise<void> {
    const testName = 'Website Data Accuracy';
    console.log(`\n  🌐 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      let totalWebsites = 0;
      let validWebsites = 0;
      let relevantWebsites = 0;

      for (const analysis of this.enrichedDataAnalysis) {
        if (analysis.qualityMetrics.hasWebsite) {
          totalWebsites++;
          
          if (analysis.qualityMetrics.hasValidWebsite) {
            validWebsites++;
          }

          // Check if website seems relevant to the business
          const website = analysis.enrichedData.website?.toLowerCase() || '';
          const orgName = analysis.organizationName.toLowerCase();
          
          const relevanceIndicators = [
            // Business name matches
            orgName.split(' ').some(word => word.length > 3 && website.includes(word)),
            // Healthcare-specific domains
            /health|medical|dental|care|clinic|practice/.test(website),
            // Professional domains (not social media)
            !/facebook|linkedin|twitter|instagram|yelp/.test(website)
          ];

          if (relevanceIndicators.filter(Boolean).length >= 1) {
            relevantWebsites++;
          }
        }
      }

      const websiteAccuracy = totalWebsites > 0 ? (validWebsites / totalWebsites) * 100 : 0;
      const websiteRelevance = totalWebsites > 0 ? (relevantWebsites / totalWebsites) * 100 : 0;
      const combinedScore = (websiteAccuracy + websiteRelevance) / 2;

      const meetsTarget = combinedScore >= this.config.qualityThresholds.websiteAccuracy;

      console.log(`    🌐 Website Accuracy: ${websiteAccuracy.toFixed(1)}% valid`);
      console.log(`    🎯 Website Relevance: ${websiteRelevance.toFixed(1)}% relevant`);
      console.log(`    📊 Combined Score: ${combinedScore.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: meetsTarget ? 'PASSED' : combinedScore >= 60 ? 'WARNING' : 'FAILED',
        score: Math.round(combinedScore),
        duration: performance.now() - startTime,
        details: {
          totalWebsites,
          validWebsites,
          relevantWebsites,
          websiteAccuracy: Math.round(websiteAccuracy * 100) / 100,
          websiteRelevance: Math.round(websiteRelevance * 100) / 100,
          combinedScore: Math.round(combinedScore * 100) / 100,
          target: this.config.qualityThresholds.websiteAccuracy,
          meetsTarget
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validatePhoneAccuracy(): Promise<void> {
    const testName = 'Phone Data Accuracy';
    console.log(`\n  📞 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      let totalPhones = 0;
      let validPhones = 0;
      let formattedPhones = 0;

      for (const analysis of this.enrichedDataAnalysis) {
        if (analysis.qualityMetrics.hasPhone) {
          totalPhones++;
          
          if (analysis.qualityMetrics.hasValidPhone) {
            validPhones++;
          }

          // Check phone formatting
          const phone = analysis.enrichedData.phone || '';
          const wellFormatted = /^\+?1?[\s\-\(\)]?\d{3}[\s\-\(\)]?\d{3}[\s\-]\d{4}$/.test(phone) ||
                               /^\(\d{3}\)\s?\d{3}-\d{4}$/.test(phone);
          
          if (wellFormatted) {
            formattedPhones++;
          }
        }
      }

      const phoneAccuracy = totalPhones > 0 ? (validPhones / totalPhones) * 100 : 0;
      const phoneFormatting = totalPhones > 0 ? (formattedPhones / totalPhones) * 100 : 0;
      const combinedScore = (phoneAccuracy + phoneFormatting) / 2;

      const meetsTarget = combinedScore >= this.config.qualityThresholds.phoneAccuracy;

      console.log(`    📞 Phone Accuracy: ${phoneAccuracy.toFixed(1)}% valid`);
      console.log(`    📋 Phone Formatting: ${phoneFormatting.toFixed(1)}% well-formatted`);
      console.log(`    📊 Combined Score: ${combinedScore.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: meetsTarget ? 'PASSED' : combinedScore >= 60 ? 'WARNING' : 'FAILED',
        score: Math.round(combinedScore),
        duration: performance.now() - startTime,
        details: {
          totalPhones,
          validPhones,
          formattedPhones,
          phoneAccuracy: Math.round(phoneAccuracy * 100) / 100,
          phoneFormatting: Math.round(phoneFormatting * 100) / 100,
          combinedScore: Math.round(combinedScore * 100) / 100,
          target: this.config.qualityThresholds.phoneAccuracy,
          meetsTarget
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateAddressAccuracy(): Promise<void> {
    const testName = 'Address Data Accuracy';
    console.log(`\n  🏠 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      let totalAddresses = 0;
      let validAddresses = 0;
      let completeAddresses = 0;

      for (const analysis of this.enrichedDataAnalysis) {
        if (analysis.qualityMetrics.hasAddress) {
          totalAddresses++;
          
          if (analysis.qualityMetrics.hasValidAddress) {
            validAddresses++;
          }

          // Check address completeness
          const address = analysis.enrichedData.address || '';
          const hasStreetNumber = /\d+/.test(address);
          const hasCity = /,\s*[A-Z][a-z]+/.test(address);
          const hasState = /,\s*[A-Z]{2}/.test(address) || /,\s*[A-Z][a-z]+$/.test(address);
          
          if (hasStreetNumber && hasCity && (hasState || address.split(',').length >= 3)) {
            completeAddresses++;
          }
        }
      }

      const addressAccuracy = totalAddresses > 0 ? (validAddresses / totalAddresses) * 100 : 0;
      const addressCompleteness = totalAddresses > 0 ? (completeAddresses / totalAddresses) * 100 : 0;
      const combinedScore = (addressAccuracy + addressCompleteness) / 2;

      const meetsTarget = combinedScore >= this.config.qualityThresholds.addressAccuracy;

      console.log(`    🏠 Address Accuracy: ${addressAccuracy.toFixed(1)}% valid`);
      console.log(`    📋 Address Completeness: ${addressCompleteness.toFixed(1)}% complete`);
      console.log(`    📊 Combined Score: ${combinedScore.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: meetsTarget ? 'PASSED' : combinedScore >= 50 ? 'WARNING' : 'FAILED',
        score: Math.round(combinedScore),
        duration: performance.now() - startTime,
        details: {
          totalAddresses,
          validAddresses,
          completeAddresses,
          addressAccuracy: Math.round(addressAccuracy * 100) / 100,
          addressCompleteness: Math.round(addressCompleteness * 100) / 100,
          combinedScore: Math.round(combinedScore * 100) / 100,
          target: this.config.qualityThresholds.addressAccuracy,
          meetsTarget
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Accuracy',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 2: DATA COMPLETENESS ASSESSMENT
  // ================================================================================

  private async assessDataCompleteness(): Promise<void> {
    const testName = 'Data Completeness Assessment';
    console.log(`\n  📊 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const totalRecords = this.enrichedDataAnalysis.length;
      
      if (totalRecords === 0) {
        throw new Error('No data available for completeness assessment');
      }

      const completenessMetrics = {
        hasWebsite: 0,
        hasPhone: 0,
        hasAddress: 0,
        hasBusinessName: 0,
        hasMultipleFields: 0,
        hasAllFields: 0
      };

      for (const analysis of this.enrichedDataAnalysis) {
        if (analysis.qualityMetrics.hasWebsite) completenessMetrics.hasWebsite++;
        if (analysis.qualityMetrics.hasPhone) completenessMetrics.hasPhone++;
        if (analysis.qualityMetrics.hasAddress) completenessMetrics.hasAddress++;
        if (analysis.qualityMetrics.hasBusinessName) completenessMetrics.hasBusinessName++;

        const fieldCount = [
          analysis.qualityMetrics.hasWebsite,
          analysis.qualityMetrics.hasPhone,
          analysis.qualityMetrics.hasAddress,
          analysis.qualityMetrics.hasBusinessName
        ].filter(Boolean).length;

        if (fieldCount >= 2) completenessMetrics.hasMultipleFields++;
        if (fieldCount === 4) completenessMetrics.hasAllFields++;
      }

      const completenessRates = {
        website: (completenessMetrics.hasWebsite / totalRecords) * 100,
        phone: (completenessMetrics.hasPhone / totalRecords) * 100,
        address: (completenessMetrics.hasAddress / totalRecords) * 100,
        businessName: (completenessMetrics.hasBusinessName / totalRecords) * 100,
        multipleFields: (completenessMetrics.hasMultipleFields / totalRecords) * 100,
        allFields: (completenessMetrics.hasAllFields / totalRecords) * 100
      };

      const overallCompleteness = (
        completenessRates.website + 
        completenessRates.phone + 
        completenessRates.address + 
        completenessRates.businessName
      ) / 4;

      const meetsTarget = overallCompleteness >= this.config.qualityThresholds.dataCompleteness;

      console.log(`    🌐 Website Coverage: ${completenessRates.website.toFixed(1)}%`);
      console.log(`    📞 Phone Coverage: ${completenessRates.phone.toFixed(1)}%`);
      console.log(`    🏠 Address Coverage: ${completenessRates.address.toFixed(1)}%`);
      console.log(`    🏢 Business Name Coverage: ${completenessRates.businessName.toFixed(1)}%`);
      console.log(`    📊 Overall Completeness: ${overallCompleteness.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Completeness',
        status: meetsTarget ? 'PASSED' : overallCompleteness >= 60 ? 'WARNING' : 'FAILED',
        score: Math.round(overallCompleteness),
        duration: performance.now() - startTime,
        details: {
          totalRecords,
          completenessMetrics,
          completenessRates: Object.fromEntries(
            Object.entries(completenessRates).map(([key, value]) => [key, Math.round(value * 100) / 100])
          ),
          overallCompleteness: Math.round(overallCompleteness * 100) / 100,
          target: this.config.qualityThresholds.dataCompleteness,
          meetsTarget
        },
        recommendations: meetsTarget ? undefined : [
          'Improve data source coverage',
          'Enhance business matching algorithms',
          'Add fallback data enrichment methods'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Completeness',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateFieldPopulation(): Promise<void> {
    const testName = 'Field Population Validation';
    console.log(`\n  📋 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const fieldStats = {
        populated: { website: 0, phone: 0, address: 0, businessName: 0, confidence: 0 },
        notApplicable: { website: 0, phone: 0, address: 0, businessName: 0 },
        missing: { website: 0, phone: 0, address: 0, businessName: 0, confidence: 0 }
      };

      for (const analysis of this.enrichedDataAnalysis) {
        const fields = ['website', 'phone', 'address', 'businessName'];
        
        fields.forEach(field => {
          const hasField = analysis.qualityMetrics[`has${field.charAt(0).toUpperCase() + field.slice(1)}`];
          const fieldValue = analysis.enrichedData[field];
          
          if (hasField && fieldValue && fieldValue !== 'N/A') {
            fieldStats.populated[field]++;
          } else if (fieldValue === 'N/A') {
            fieldStats.notApplicable[field]++;
          } else {
            fieldStats.missing[field]++;
          }
        });

        // Confidence score
        if (analysis.qualityMetrics.confidenceScore > 0) {
          fieldStats.populated.confidence++;
        } else {
          fieldStats.missing.confidence++;
        }
      }

      const totalRecords = this.enrichedDataAnalysis.length;
      const populationRates = Object.fromEntries(
        Object.entries(fieldStats.populated).map(([field, count]) => 
          [field, (count / totalRecords) * 100]
        )
      );

      const averagePopulation = Object.values(populationRates).reduce((sum, rate) => sum + rate, 0) / Object.keys(populationRates).length;

      this.testResults.push({
        testName,
        category: 'Completeness',
        status: averagePopulation >= 70 ? 'PASSED' : averagePopulation >= 50 ? 'WARNING' : 'FAILED',
        score: Math.round(averagePopulation),
        duration: performance.now() - startTime,
        details: {
          totalRecords,
          fieldStats,
          populationRates: Object.fromEntries(
            Object.entries(populationRates).map(([key, value]) => [key, Math.round(value * 100) / 100])
          ),
          averagePopulation: Math.round(averagePopulation * 100) / 100
        }
      });

      console.log(`    📊 Field Population Rates:`);
      Object.entries(populationRates).forEach(([field, rate]) => {
        console.log(`    ${field.padEnd(12)}: ${rate.toFixed(1)}%`);
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Completeness',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 3: DATA CONSISTENCY VALIDATION
  // ================================================================================

  private async validateDataConsistency(): Promise<void> {
    const testName = 'Data Consistency Validation';
    console.log(`\n  🔍 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      let consistencyIssues = 0;
      const issueTypes: Record<string, number> = {};

      for (const analysis of this.enrichedDataAnalysis) {
        // Check for data type consistency
        if (analysis.qualityMetrics.confidenceScore && 
            (typeof analysis.qualityMetrics.confidenceScore !== 'number' || 
             analysis.qualityMetrics.confidenceScore < 0 || 
             analysis.qualityMetrics.confidenceScore > 100)) {
          consistencyIssues++;
          issueTypes['Invalid confidence score'] = (issueTypes['Invalid confidence score'] || 0) + 1;
        }

        // Check for format consistency
        const phone = analysis.enrichedData.phone;
        if (phone && phone !== 'N/A' && !/^[\+\-\(\)\s\d]+$/.test(phone)) {
          consistencyIssues++;
          issueTypes['Invalid phone format'] = (issueTypes['Invalid phone format'] || 0) + 1;
        }

        const website = analysis.enrichedData.website;
        if (website && website !== 'N/A' && !website.startsWith('http')) {
          consistencyIssues++;
          issueTypes['Invalid website format'] = (issueTypes['Invalid website format'] || 0) + 1;
        }

        // Check for data completeness consistency
        if (analysis.enrichedData.businessName && 
            analysis.enrichedData.businessName === analysis.originalData.organization_name &&
            (analysis.enrichedData.website || analysis.enrichedData.phone || analysis.enrichedData.address)) {
          // If we have enrichment data but business name didn't change, might indicate inconsistency
          // This is a soft check
        }
      }

      const totalRecords = this.enrichedDataAnalysis.length;
      const consistencyRate = Math.max(0, 100 - (consistencyIssues / totalRecords) * 100);

      console.log(`    🔍 Consistency Issues: ${consistencyIssues}/${totalRecords}`);
      console.log(`    📊 Consistency Rate: ${consistencyRate.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Consistency',
        status: consistencyRate >= 90 ? 'PASSED' : consistencyRate >= 75 ? 'WARNING' : 'FAILED',
        score: Math.round(consistencyRate),
        duration: performance.now() - startTime,
        details: {
          totalRecords,
          consistencyIssues,
          issueTypes,
          consistencyRate: Math.round(consistencyRate * 100) / 100
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Consistency',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateConfidenceScores(): Promise<void> {
    const testName = 'Confidence Score Validation';
    console.log(`\n  📊 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const confidenceStats = {
        high: 0, // >= 80
        medium: 0, // 60-79
        low: 0, // 40-59
        veryLow: 0, // < 40
        missing: 0
      };

      let totalConfidence = 0;
      let validConfidenceCount = 0;

      for (const analysis of this.enrichedDataAnalysis) {
        const confidence = analysis.qualityMetrics.confidenceScore;
        
        if (confidence > 0) {
          validConfidenceCount++;
          totalConfidence += confidence;
          
          if (confidence >= 80) confidenceStats.high++;
          else if (confidence >= 60) confidenceStats.medium++;
          else if (confidence >= 40) confidenceStats.low++;
          else confidenceStats.veryLow++;
        } else {
          confidenceStats.missing++;
        }
      }

      const averageConfidence = validConfidenceCount > 0 ? totalConfidence / validConfidenceCount : 0;
      const highConfidenceRate = (confidenceStats.high / this.enrichedDataAnalysis.length) * 100;
      
      const meetsTarget = averageConfidence >= this.config.qualityThresholds.confidenceScore;

      console.log(`    📊 Average Confidence: ${averageConfidence.toFixed(1)}%`);
      console.log(`    🎯 High Confidence (80%+): ${highConfidenceRate.toFixed(1)}%`);
      console.log(`    📋 Confidence Distribution: High: ${confidenceStats.high}, Medium: ${confidenceStats.medium}, Low: ${confidenceStats.low}, Very Low: ${confidenceStats.veryLow}`);

      this.testResults.push({
        testName,
        category: 'Consistency',
        status: meetsTarget ? 'PASSED' : averageConfidence >= 50 ? 'WARNING' : 'FAILED',
        score: Math.round(averageConfidence),
        duration: performance.now() - startTime,
        details: {
          confidenceStats,
          averageConfidence: Math.round(averageConfidence * 100) / 100,
          highConfidenceRate: Math.round(highConfidenceRate * 100) / 100,
          target: this.config.qualityThresholds.confidenceScore,
          meetsTarget,
          validConfidenceCount
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Consistency',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 4: HEALTHCARE-SPECIFIC VALIDATION
  // ================================================================================

  private async validateHealthcarePatterns(): Promise<void> {
    const testName = 'Healthcare Pattern Validation';
    console.log(`\n  🏥 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      let patternMatches = 0;
      let totalHealthcareRecords = 0;
      const patternResults: any[] = [];

      for (const pattern of this.config.healthcarePatterns) {
        const matchingAnalysis = this.enrichedDataAnalysis.find(analysis => 
          analysis.organizationName === pattern.organizationName
        );

        if (matchingAnalysis) {
          totalHealthcareRecords++;

          const meetsConfidenceThreshold = matchingAnalysis.qualityMetrics.confidenceScore >= pattern.confidenceThreshold;
          const hasExpectedPattern = pattern.expectedWebsitePattern ? 
            (matchingAnalysis.enrichedData.website && pattern.expectedWebsitePattern.test(matchingAnalysis.enrichedData.website)) :
            true;

          const patternValid = meetsConfidenceThreshold && hasExpectedPattern;
          if (patternValid) patternMatches++;

          patternResults.push({
            organizationName: pattern.organizationName,
            expectedBusinessType: pattern.expectedBusinessType,
            confidenceScore: matchingAnalysis.qualityMetrics.confidenceScore,
            meetsConfidenceThreshold,
            hasExpectedPattern,
            patternValid,
            website: matchingAnalysis.enrichedData.website
          });
        }
      }

      const patternAccuracy = totalHealthcareRecords > 0 ? (patternMatches / totalHealthcareRecords) * 100 : 0;
      const meetsTarget = patternAccuracy >= 85;

      console.log(`    🏥 Healthcare Pattern Accuracy: ${patternAccuracy.toFixed(1)}%`);
      console.log(`    📊 Pattern Matches: ${patternMatches}/${totalHealthcareRecords}`);

      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: meetsTarget ? 'PASSED' : patternAccuracy >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(patternAccuracy),
        duration: performance.now() - startTime,
        details: {
          totalHealthcareRecords,
          patternMatches,
          patternAccuracy: Math.round(patternAccuracy * 100) / 100,
          patternResults,
          target: 85,
          meetsTarget
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateMedicalBusinessTypes(): Promise<void> {
    const testName = 'Medical Business Type Recognition';
    console.log(`\n  🏢 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const businessTypeStats = {
        'Dental Practice': 0,
        'Medical Practice': 0,
        'Healthcare Services': 0,
        'Medical Spa': 0,
        'Pain Management': 0,
        'Specialty Clinic': 0,
        'Other Healthcare': 0,
        'Non-Healthcare': 0
      };

      for (const analysis of this.enrichedDataAnalysis) {
        const orgName = analysis.organizationName.toLowerCase();
        const industry = analysis.originalData.industry?.toLowerCase() || '';
        
        if (orgName.includes('dds') || orgName.includes('dental') || orgName.includes('dentist')) {
          businessTypeStats['Dental Practice']++;
        } else if (orgName.includes('pain') || orgName.includes('spine')) {
          businessTypeStats['Pain Management']++;
        } else if (orgName.includes('spa') && (orgName.includes('medical') || orgName.includes('aesthetic'))) {
          businessTypeStats['Medical Spa']++;
        } else if (orgName.includes('specialist') || orgName.includes('specialty')) {
          businessTypeStats['Specialty Clinic']++;
        } else if (industry.includes('medical') || industry.includes('health') || industry.includes('hospital')) {
          if (orgName.includes('practice') || orgName.includes('clinic')) {
            businessTypeStats['Medical Practice']++;
          } else {
            businessTypeStats['Healthcare Services']++;
          }
        } else if (orgName.includes('health') || orgName.includes('medical') || orgName.includes('care')) {
          businessTypeStats['Other Healthcare']++;
        } else {
          businessTypeStats['Non-Healthcare']++;
        }
      }

      const totalRecords = this.enrichedDataAnalysis.length;
      const healthcareRecords = totalRecords - businessTypeStats['Non-Healthcare'];
      const healthcareClassificationRate = (healthcareRecords / totalRecords) * 100;

      console.log(`    🏥 Healthcare Classification: ${healthcareClassificationRate.toFixed(1)}%`);
      console.log(`    📊 Business Type Distribution:`);
      Object.entries(businessTypeStats).forEach(([type, count]) => {
        if (count > 0) {
          console.log(`      ${type}: ${count}`);
        }
      });

      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: healthcareClassificationRate >= 85 ? 'PASSED' : healthcareClassificationRate >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(healthcareClassificationRate),
        duration: performance.now() - startTime,
        details: {
          totalRecords,
          healthcareRecords,
          businessTypeStats,
          healthcareClassificationRate: Math.round(healthcareClassificationRate * 100) / 100,
          target: 85
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateHealthcareDataAccuracy(): Promise<void> {
    const testName = 'Healthcare Data Accuracy';
    console.log(`\n  🩺 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const healthcareAnalysis = this.enrichedDataAnalysis.filter(analysis => 
        analysis.healthcareValidation.isHealthcareBusiness
      );

      if (healthcareAnalysis.length === 0) {
        throw new Error('No healthcare records found for validation');
      }

      let accurateHealthcareRecords = 0;
      let websitesWithHealthcareTerms = 0;
      let professionalData = 0;

      for (const analysis of healthcareAnalysis) {
        // Check if healthcare business has appropriate data
        const website = analysis.enrichedData.website?.toLowerCase() || '';
        const hasHealthcareWebsite = /health|medical|dental|care|clinic|practice|doctor|physician/.test(website);
        
        if (hasHealthcareWebsite) {
          websitesWithHealthcareTerms++;
        }

        // Check for professional data indicators
        const hasProfessionalData = !!(
          analysis.qualityMetrics.hasValidWebsite ||
          analysis.qualityMetrics.hasValidPhone ||
          analysis.qualityMetrics.hasValidAddress
        );

        if (hasProfessionalData) {
          professionalData++;
        }

        // Overall accuracy for healthcare business
        if ((hasHealthcareWebsite || hasProfessionalData) && 
            analysis.qualityMetrics.confidenceScore >= 60) {
          accurateHealthcareRecords++;
        }
      }

      const healthcareAccuracy = (accurateHealthcareRecords / healthcareAnalysis.length) * 100;
      const websiteRelevance = (websitesWithHealthcareTerms / healthcareAnalysis.length) * 100;
      const dataReliability = (professionalData / healthcareAnalysis.length) * 100;

      console.log(`    🏥 Healthcare Accuracy: ${healthcareAccuracy.toFixed(1)}%`);
      console.log(`    🌐 Website Relevance: ${websiteRelevance.toFixed(1)}%`);
      console.log(`    📊 Data Reliability: ${dataReliability.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: healthcareAccuracy >= 85 ? 'PASSED' : healthcareAccuracy >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(healthcareAccuracy),
        duration: performance.now() - startTime,
        details: {
          totalHealthcareRecords: healthcareAnalysis.length,
          accurateHealthcareRecords,
          websitesWithHealthcareTerms,
          professionalData,
          healthcareAccuracy: Math.round(healthcareAccuracy * 100) / 100,
          websiteRelevance: Math.round(websiteRelevance * 100) / 100,
          dataReliability: Math.round(dataReliability * 100) / 100,
          target: 85
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Healthcare',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 5: EXPORT QUALITY VALIDATION
  // ================================================================================

  private async validateExportQuality(): Promise<void> {
    const testName = 'Export Quality Validation';
    console.log(`\n  📤 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const exportResponse = await axios.get(
        `${this.config.baseUrl}/api/jobs/${this.activeJobId}/export`,
        { responseType: 'text', timeout: 30000 }
      );

      const csvData = exportResponse.data;
      const lines = csvData.split('\n').filter((line: string) => line.trim());

      if (lines.length === 0) {
        throw new Error('Export file is empty');
      }

      const headers = lines[0].split(',');
      const dataRows = lines.slice(1);

      // Validate export structure
      const qualityChecks = {
        hasHeaders: headers.length > 0,
        hasData: dataRows.length > 0,
        properStructure: dataRows.every(row => {
          const columns = row.split(',');
          return columns.length === headers.length;
        }),
        noEmptyRows: dataRows.every(row => row.trim().length > 0),
        dataConsistency: dataRows.length === this.enrichedDataAnalysis.length
      };

      // Validate required headers
      const requiredHeaders = [
        'first_name', 'last_name', 'organization_name', 'email',
        'website', 'phone', 'address', 'confidence'
      ];

      const missingHeaders = requiredHeaders.filter(header => 
        !headers.some(h => h.toLowerCase().includes(header.toLowerCase().replace('_', '')))
      );

      qualityChecks['hasRequiredHeaders'] = missingHeaders.length === 0;

      const exportScore = Object.values(qualityChecks).filter(Boolean).length / Object.keys(qualityChecks).length * 100;

      console.log(`    📊 Export Quality Score: ${exportScore.toFixed(1)}%`);
      console.log(`    📋 Data Rows: ${dataRows.length}, Headers: ${headers.length}`);
      if (missingHeaders.length > 0) {
        console.log(`    ❌ Missing Headers: ${missingHeaders.join(', ')}`);
      }

      this.testResults.push({
        testName,
        category: 'Export',
        status: exportScore >= 90 ? 'PASSED' : exportScore >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(exportScore),
        duration: performance.now() - startTime,
        details: {
          totalRows: dataRows.length,
          headers: headers.length,
          qualityChecks,
          missingHeaders,
          exportScore: Math.round(exportScore * 100) / 100,
          sampleData: lines.slice(0, 3)
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Export',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async validateExportCompleteness(): Promise<void> {
    const testName = 'Export Completeness Validation';
    console.log(`\n  📋 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const exportResponse = await axios.get(
        `${this.config.baseUrl}/api/jobs/${this.activeJobId}/export`,
        { responseType: 'text' }
      );

      const csvData = exportResponse.data;
      const exportRecords = parse(csvData, { columns: true, skip_empty_lines: true });

      // Compare export with enriched data
      let completeRecords = 0;
      let enrichedFieldsExported = 0;
      let originalDataPreserved = 0;

      for (const exportRecord of exportRecords) {
        // Check if record has enriched data
        const hasEnrichedData = !!(
          (exportRecord.website && exportRecord.website !== 'N/A') ||
          (exportRecord.phone && exportRecord.phone !== 'N/A') ||
          (exportRecord.address && exportRecord.address !== 'N/A')
        );

        if (hasEnrichedData) {
          enrichedFieldsExported++;
        }

        // Check if original data is preserved
        const hasOriginalData = !!(
          exportRecord.first_name ||
          exportRecord.last_name ||
          exportRecord.organization_name ||
          exportRecord.email
        );

        if (hasOriginalData) {
          originalDataPreserved++;
        }

        // Check completeness
        const fieldCount = Object.values(exportRecord).filter(value => value && value !== 'N/A').length;
        if (fieldCount >= 5) { // At least 5 populated fields
          completeRecords++;
        }
      }

      const completenessRate = (completeRecords / exportRecords.length) * 100;
      const enrichmentRate = (enrichedFieldsExported / exportRecords.length) * 100;
      const preservationRate = (originalDataPreserved / exportRecords.length) * 100;

      console.log(`    📊 Export Completeness: ${completenessRate.toFixed(1)}%`);
      console.log(`    🔍 Enrichment Rate: ${enrichmentRate.toFixed(1)}%`);
      console.log(`    💾 Data Preservation: ${preservationRate.toFixed(1)}%`);

      this.testResults.push({
        testName,
        category: 'Export',
        status: completenessRate >= 80 ? 'PASSED' : completenessRate >= 60 ? 'WARNING' : 'FAILED',
        score: Math.round(completenessRate),
        duration: performance.now() - startTime,
        details: {
          totalExportRecords: exportRecords.length,
          completeRecords,
          enrichedFieldsExported,
          originalDataPreserved,
          completenessRate: Math.round(completenessRate * 100) / 100,
          enrichmentRate: Math.round(enrichmentRate * 100) / 100,
          preservationRate: Math.round(preservationRate * 100) / 100,
          target: 80
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Export',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // HELPER METHODS FOR DATA ANALYSIS
  // ================================================================================

  private async analyzeEnrichedRecord(item: any): Promise<EnrichedDataAnalysis> {
    const organizationName = item.originalData?.organization_name || 'Unknown';
    
    // Quality metrics analysis
    const qualityMetrics = {
      hasWebsite: !!(item.website && item.website !== 'N/A'),
      hasValidWebsite: !!(item.website && item.website !== 'N/A' && item.website.startsWith('http')),
      hasPhone: !!(item.phone && item.phone !== 'N/A'),
      hasValidPhone: !!(item.phone && item.phone !== 'N/A' && /[\d\-\(\)\+\s]/.test(item.phone)),
      hasAddress: !!(item.address && item.address !== 'N/A'),
      hasValidAddress: !!(item.address && item.address !== 'N/A' && item.address.length > 10),
      hasBusinessName: !!(item.businessName && item.businessName !== 'N/A'),
      confidenceScore: item.confidence || 0
    };

    // Healthcare validation
    const orgNameLower = organizationName.toLowerCase();
    const industry = (item.originalData?.industry || '').toLowerCase();
    
    const healthcareValidation = {
      isHealthcareBusiness: industry.includes('medical') || 
                           industry.includes('health') || 
                           industry.includes('hospital') ||
                           orgNameLower.includes('medical') ||
                           orgNameLower.includes('dental') ||
                           orgNameLower.includes('clinic'),
      matchesExpectedType: this.config.healthcarePatterns.some(pattern => 
        pattern.organizationName === organizationName
      ),
      hasHealthcarePatterns: /health|medical|dental|care|clinic|practice|doctor|physician|dds|md/i.test(orgNameLower)
    };

    // Calculate overall quality score
    const qualityIndicators = [
      qualityMetrics.hasValidWebsite,
      qualityMetrics.hasValidPhone,
      qualityMetrics.hasValidAddress,
      qualityMetrics.hasBusinessName
    ];
    
    const baseQualityScore = (qualityIndicators.filter(Boolean).length / qualityIndicators.length) * 100;
    const confidenceBonus = qualityMetrics.confidenceScore > 70 ? 10 : 0;
    const healthcareBonus = healthcareValidation.isHealthcareBusiness && healthcareValidation.hasHealthcarePatterns ? 5 : 0;
    
    const overallQualityScore = Math.min(100, baseQualityScore + confidenceBonus + healthcareBonus);

    return {
      organizationName,
      originalData: item.originalData,
      enrichedData: item,
      qualityMetrics,
      healthcareValidation,
      overallQualityScore: Math.round(overallQualityScore)
    };
  }

  // ================================================================================
  // REPORT GENERATION
  // ================================================================================

  private async generateQualityReport(): Promise<DataQualityReport> {
    console.log('\n📊 GENERATING DATA QUALITY REPORT');
    console.log('=================================');

    // Group test results by category
    const categories = {
      accuracy: this.createQualityCategory('Accuracy', 'Data accuracy validation'),
      completeness: this.createQualityCategory('Completeness', 'Data completeness assessment'),
      consistency: this.createQualityCategory('Consistency', 'Data consistency validation'),
      healthcare: this.createQualityCategory('Healthcare', 'Healthcare-specific validation'),
      export: this.createQualityCategory('Export', 'Export quality validation')
    };

    // Calculate overall score
    const categoryScores = Object.values(categories).map(cat => cat.score);
    const totalScore = Math.round(categoryScores.reduce((sum, score) => sum + score, 0) / categoryScores.length);

    // Determine overall status
    const criticalFailures = Object.values(categories).filter(cat => cat.status === 'FAILED').length;
    
    let overallStatus: 'HIGH_QUALITY' | 'ACCEPTABLE_QUALITY' | 'POOR_QUALITY';
    if (criticalFailures === 0 && totalScore >= 90) {
      overallStatus = 'HIGH_QUALITY';
    } else if (criticalFailures <= 1 && totalScore >= 70) {
      overallStatus = 'ACCEPTABLE_QUALITY';
    } else {
      overallStatus = 'POOR_QUALITY';
    }

    // Calculate data analysis metrics
    const highQualityRecords = this.enrichedDataAnalysis.filter(a => a.overallQualityScore >= 80).length;
    const acceptableRecords = this.enrichedDataAnalysis.filter(a => a.overallQualityScore >= 60 && a.overallQualityScore < 80).length;
    const poorQualityRecords = this.enrichedDataAnalysis.filter(a => a.overallQualityScore < 60).length;
    
    const averageConfidenceScore = this.enrichedDataAnalysis.length > 0 ?
      this.enrichedDataAnalysis.reduce((sum, a) => sum + a.qualityMetrics.confidenceScore, 0) / this.enrichedDataAnalysis.length : 0;
    
    const healthcareRecords = this.enrichedDataAnalysis.filter(a => a.healthcareValidation.isHealthcareBusiness).length;
    const accurateHealthcareRecords = this.enrichedDataAnalysis.filter(a => 
      a.healthcareValidation.isHealthcareBusiness && a.overallQualityScore >= 70
    ).length;
    const healthcareAccuracy = healthcareRecords > 0 ? (accurateHealthcareRecords / healthcareRecords) * 100 : 0;

    const dataAnalysis = {
      totalRecords: this.enrichedDataAnalysis.length,
      highQualityRecords,
      acceptableRecords,
      poorQualityRecords,
      averageConfidenceScore: Math.round(averageConfidenceScore * 100) / 100,
      healthcareAccuracy: Math.round(healthcareAccuracy * 100) / 100
    };

    // Generate recommendations and action items
    const recommendations = await this.generateQualityRecommendations(categories, overallStatus);
    const actionItems = await this.generateActionItems(categories, overallStatus);

    const report: DataQualityReport = {
      timestamp: new Date().toISOString(),
      overallStatus,
      totalScore,
      categories,
      dataAnalysis,
      recommendations,
      actionItems
    };

    // Save report
    const reportPath = path.join(__dirname, 'data-quality-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log(`📄 Data quality report saved: ${reportPath}`);

    return report;
  }

  private createQualityCategory(categoryName: string, description: string): QualityCategory {
    const tests = this.testResults.filter(test => test.category === categoryName);
    
    if (tests.length === 0) {
      return {
        name: categoryName,
        score: 0,
        status: 'FAILED',
        tests: [],
        summary: `No tests found for ${categoryName}`,
        criticalIssues: [`Missing ${categoryName} validation`]
      };
    }

    const totalScore = tests.reduce((sum, test) => sum + test.score, 0);
    const averageScore = Math.round(totalScore / tests.length);
    
    const failures = tests.filter(test => test.status === 'FAILED').length;
    const warnings = tests.filter(test => test.status === 'WARNING').length;
    
    let status: 'PASSED' | 'FAILED' | 'WARNING';
    if (failures > 0) {
      status = 'FAILED';
    } else if (warnings > 0) {
      status = 'WARNING';
    } else {
      status = 'PASSED';
    }

    const criticalIssues = tests
      .filter(test => test.status === 'FAILED')
      .map(test => test.issues || [])
      .flat();

    const summary = `${description}: ${tests.length} tests, ${averageScore}/100 average score, ${failures} failures, ${warnings} warnings`;

    return {
      name: categoryName,
      score: averageScore,
      status,
      tests,
      summary,
      criticalIssues
    };
  }

  private async generateQualityRecommendations(categories: any, overallStatus: string): Promise<string[]> {
    const recommendations: string[] = [];

    // Overall recommendations based on status
    if (overallStatus === 'HIGH_QUALITY') {
      recommendations.push('🎉 Data quality meets high standards');
      recommendations.push('📊 Monitor data quality trends over time');
      recommendations.push('🔄 Implement automated quality monitoring');
    } else if (overallStatus === 'ACCEPTABLE_QUALITY') {
      recommendations.push('⚠️ Data quality is acceptable but has room for improvement');
      recommendations.push('🎯 Focus on improving failing quality checks');
      recommendations.push('📈 Set up quality improvement initiatives');
    } else {
      recommendations.push('🚨 Critical data quality issues detected');
      recommendations.push('🔧 Immediate attention required for data accuracy');
      recommendations.push('❌ System may not be suitable for production use');
    }

    // Category-specific recommendations
    Object.entries(categories).forEach(([key, category]: [string, any]) => {
      if (category.status === 'FAILED') {
        if (key === 'accuracy') {
          recommendations.push('🎯 Improve data matching algorithms and source accuracy');
        } else if (key === 'completeness') {
          recommendations.push('📊 Enhance data source coverage and enrichment processes');
        } else if (key === 'consistency') {
          recommendations.push('🔍 Implement stronger data validation and formatting rules');
        } else if (key === 'healthcare') {
          recommendations.push('🏥 Improve healthcare-specific pattern recognition');
        } else if (key === 'export') {
          recommendations.push('📤 Fix export generation and data formatting issues');
        }
      }
    });

    // Healthcare-specific recommendations
    const healthcareCategory = categories.healthcare;
    if (healthcareCategory && healthcareCategory.score < 85) {
      recommendations.push('🏥 Enhance healthcare business type recognition');
      recommendations.push('🔍 Improve medical practice data validation');
      recommendations.push('📋 Review healthcare-specific confidence scoring');
    }

    return recommendations.filter((item, index) => recommendations.indexOf(item) === index);
  }

  private async generateActionItems(categories: any, overallStatus: string): Promise<string[]> {
    const actionItems: string[] = [];

    if (overallStatus === 'POOR_QUALITY') {
      actionItems.push('1. URGENT: Address all critical data quality failures');
      actionItems.push('2. Review and improve data matching algorithms');
      actionItems.push('3. Enhance data source validation and cleansing');
      actionItems.push('4. Re-run quality validation after fixes');
    } else if (overallStatus === 'ACCEPTABLE_QUALITY') {
      actionItems.push('1. Optimize data accuracy and completeness');
      actionItems.push('2. Address warning-level quality issues');
      actionItems.push('3. Implement quality monitoring dashboards');
    } else {
      actionItems.push('1. Maintain current data quality standards');
      actionItems.push('2. Set up automated quality monitoring');
      actionItems.push('3. Plan for continuous quality improvement');
    }

    // Add specific action items for failed categories
    Object.entries(categories).forEach(([key, category]: [string, any]) => {
      if (category.status === 'FAILED') {
        actionItems.push(`• Fix all failed tests in ${category.name}`);
      }
    });

    return actionItems;
  }

  /**
   * Display Data Quality Report Summary
   */
  displayQualitySummary(report: DataQualityReport): void {
    console.log('\n' + '='.repeat(80));
    console.log('📊 HEALTHCARE LEAD ENRICHER - DATA QUALITY REPORT');
    console.log('='.repeat(80));
    
    console.log(`\n🎯 OVERALL DATA QUALITY STATUS:`);
    console.log(`   Status: ${report.overallStatus}`);
    console.log(`   Quality Score: ${report.totalScore}/100`);
    console.log(`   Generated: ${new Date(report.timestamp).toLocaleString()}`);
    
    console.log(`\n📊 DATA ANALYSIS:`);
    console.log(`   Total Records: ${report.dataAnalysis.totalRecords}`);
    console.log(`   High Quality (80%+): ${report.dataAnalysis.highQualityRecords} (${Math.round((report.dataAnalysis.highQualityRecords / report.dataAnalysis.totalRecords) * 100)}%)`);
    console.log(`   Acceptable Quality (60-79%): ${report.dataAnalysis.acceptableRecords} (${Math.round((report.dataAnalysis.acceptableRecords / report.dataAnalysis.totalRecords) * 100)}%)`);
    console.log(`   Poor Quality (<60%): ${report.dataAnalysis.poorQualityRecords} (${Math.round((report.dataAnalysis.poorQualityRecords / report.dataAnalysis.totalRecords) * 100)}%)`);
    console.log(`   Average Confidence: ${report.dataAnalysis.averageConfidenceScore}%`);
    console.log(`   Healthcare Accuracy: ${report.dataAnalysis.healthcareAccuracy}%`);
    
    console.log(`\n📋 QUALITY CATEGORIES:`);
    Object.entries(report.categories).forEach(([key, category]) => {
      const icon = category.status === 'PASSED' ? '✅' : category.status === 'WARNING' ? '⚠️' : '❌';
      console.log(`   ${icon} ${category.name.padEnd(20)} ${category.score.toString().padStart(3)}/100`);
    });
    
    if (report.categories.accuracy.criticalIssues.length > 0 ||
        report.categories.completeness.criticalIssues.length > 0 ||
        report.categories.consistency.criticalIssues.length > 0) {
      console.log(`\n🚨 CRITICAL ISSUES:`);
      const allIssues = [
        ...report.categories.accuracy.criticalIssues,
        ...report.categories.completeness.criticalIssues,
        ...report.categories.consistency.criticalIssues
      ];
      allIssues.slice(0, 5).forEach(issue => {
        console.log(`   • ${issue}`);
      });
    }
    
    console.log(`\n💡 KEY RECOMMENDATIONS:`);
    report.recommendations.slice(0, 5).forEach(rec => {
      console.log(`   • ${rec}`);
    });
    
    console.log('\n📊 DATA QUALITY ASSESSMENT:');
    if (report.overallStatus === 'HIGH_QUALITY') {
      console.log('✅ Data quality is excellent - ready for production use');
    } else if (report.overallStatus === 'ACCEPTABLE_QUALITY') {
      console.log('⚠️ Data quality is acceptable - some improvements recommended');
    } else {
      console.log('❌ Data quality is poor - significant improvements required');
    }
    
    console.log('\n' + '='.repeat(80));
  }
}

// ================================================================================
// EXPORT AND CLI EXECUTION
// ================================================================================

export { DataQualityValidation };

// CLI execution
if (require.main === module) {
  const dataValidator = new DataQualityValidation();
  
  const args = process.argv.slice(2);
  const jobId = args.find(arg => arg.startsWith('--job-id='))?.split('=')[1];
  
  dataValidator.runDataQualityValidation(jobId)
    .then((report) => {
      dataValidator.displayQualitySummary(report);
      
      // Exit with appropriate code
      if (report.overallStatus === 'HIGH_QUALITY') {
        console.log('\n🎯 DATA QUALITY VALIDATION SUCCESSFUL');
        process.exit(0);
      } else if (report.overallStatus === 'ACCEPTABLE_QUALITY') {
        console.log('\n⚠️ DATA QUALITY VALIDATION COMPLETED WITH WARNINGS');
        process.exit(1);
      } else {
        console.log('\n❌ DATA QUALITY VALIDATION FAILED');
        process.exit(2);
      }
    })
    .catch((error) => {
      console.error('\n💥 DATA QUALITY VALIDATION FAILED:', error.message);
      process.exit(3);
    });
}