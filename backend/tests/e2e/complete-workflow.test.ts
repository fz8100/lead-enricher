/**
 * Complete End-to-End Workflow Testing
 * Tests the entire lead enrichment pipeline with real healthcare data
 */

import fs from 'fs';
import path from 'path';
import FormData from 'form-data';
import axios from 'axios';
import { WebSocket } from 'ws';
import { expect } from 'jest';

interface TestResult {
  testName: string;
  success: boolean;
  duration: number;
  details: any;
  errors?: string[];
}

interface HealthcareBusinessType {
  name: string;
  expectedPatterns: string[];
  organizationName: string;
  industry: string;
}

interface EnrichmentValidation {
  originalLead: any;
  enrichedData: any;
  matchConfidence: number;
  dataQuality: {
    hasWebsite: boolean;
    hasPhoneMatch: boolean;
    hasAddressMatch: boolean;
    hasBusinessNameMatch: boolean;
  };
}

class ComprehensiveE2ETest {
  private baseUrl = 'http://localhost:3007';
  private testResults: TestResult[] = [];
  private testFilePath = path.join(__dirname, '../../founder-test-12.csv');
  
  // Healthcare business types from the test CSV
  private healthcareBusinessTypes: HealthcareBusinessType[] = [
    {
      name: 'Dental Practice',
      expectedPatterns: ['DDS', 'dental', 'dentist'],
      organizationName: 'DR. AJAY B. SETYA, DDS',
      industry: 'medical practice'
    },
    {
      name: 'Medical Practice Management',
      expectedPatterns: ['practice', 'exchange'],
      organizationName: 'Practice Exchange',
      industry: 'medical practice'
    },
    {
      name: 'Pain Management Specialist',
      expectedPatterns: ['pain', 'spine', 'specialists'],
      organizationName: 'Southern Pain and Spine Specialists',
      industry: 'medical practice'
    },
    {
      name: 'Dental Technology',
      expectedPatterns: ['dent', 'ment'],
      organizationName: 'DentMent',
      industry: 'medical practice'
    },
    {
      name: 'Medical Spa',
      expectedPatterns: ['medical', 'spa'],
      organizationName: 'AlecXander Medical Spa',
      industry: 'medical practice'
    }
  ];

  async runComprehensiveTest(): Promise<{
    overallSuccess: boolean;
    testResults: TestResult[];
    performanceMetrics: any;
    accuracyMetrics: any;
    summary: string;
  }> {
    console.log('🔬 Starting Comprehensive End-to-End Testing...');
    console.log('📊 Testing with founder-test-12.csv (31 healthcare leads)');
    
    const startTime = Date.now();
    
    try {
      // 1. CSV Upload and Validation Test
      await this.testCsvUploadValidation();
      
      // 2. Job Processing Pipeline Test
      await this.testJobProcessingPipeline();
      
      // 3. Healthcare Business Pattern Recognition
      await this.testHealthcareBusinessPatterns();
      
      // 4. Real-time Updates and WebSocket
      await this.testRealTimeUpdates();
      
      // 5. Data Storage and Integrity
      await this.testDataStorageIntegrity();
      
      // 6. Export Generation and Validation
      await this.testExportGeneration();
      
      // 7. Performance Metrics Collection
      const performanceMetrics = await this.collectPerformanceMetrics();
      
      // 8. Accuracy Assessment
      const accuracyMetrics = await this.assessAccuracy();
      
      const totalDuration = Date.now() - startTime;
      const overallSuccess = this.testResults.every(r => r.success);
      
      const summary = this.generateTestSummary(totalDuration, overallSuccess);
      
      return {
        overallSuccess,
        testResults: this.testResults,
        performanceMetrics,
        accuracyMetrics,
        summary
      };
      
    } catch (error) {
      console.error('❌ Comprehensive test failed:', error);
      throw error;
    }
  }

  private async testCsvUploadValidation(): Promise<void> {
    const testName = 'CSV Upload and Validation';
    console.log(`\n📋 Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      // Check if test file exists
      if (!fs.existsSync(this.testFilePath)) {
        throw new Error('founder-test-12.csv not found');
      }
      
      const form = new FormData();
      form.append('file', fs.createReadStream(this.testFilePath));
      
      const response = await axios.post(`${this.baseUrl}/api/jobs`, form, {
        headers: {
          ...form.getHeaders(),
        },
        timeout: 30000
      });
      
      const jobData = response.data;
      
      // Validate response structure
      expect(jobData).toHaveProperty('jobId');
      expect(jobData).toHaveProperty('status');
      expect(jobData).toHaveProperty('totalLeads');
      expect(jobData.totalLeads).toBeGreaterThan(0);
      
      // Validate healthcare industry filtering
      const healthcareCount = await this.countHealthcareLeads(jobData.jobId);
      expect(healthcareCount).toBeGreaterThan(0);
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          jobId: jobData.jobId,
          totalLeads: jobData.totalLeads,
          healthcareLeads: healthcareCount,
          status: jobData.status
        }
      });
      
      console.log(`✅ ${testName} passed`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
      throw error;
    }
  }

  private async testJobProcessingPipeline(): Promise<void> {
    const testName = 'Job Processing Pipeline';
    console.log(`\n⚙️ Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      // Get the latest job
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];
      
      if (!latestJob) {
        throw new Error('No jobs found for testing');
      }
      
      // Monitor job progress
      let jobStatus = latestJob.status;
      let attempts = 0;
      const maxAttempts = 120; // 10 minutes timeout
      
      while (jobStatus !== 'completed' && jobStatus !== 'failed' && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
        
        const statusResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}`);
        jobStatus = statusResponse.data.status;
        attempts++;
        
        console.log(`📊 Job status: ${jobStatus}, Progress: ${statusResponse.data.processedLeads}/${statusResponse.data.totalLeads}`);
      }
      
      if (jobStatus !== 'completed') {
        throw new Error(`Job did not complete successfully. Final status: ${jobStatus}`);
      }
      
      // Validate job completion
      const finalJobResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}`);
      const finalJob = finalJobResponse.data;
      
      expect(finalJob.status).toBe('completed');
      expect(finalJob.processedLeads).toBeGreaterThan(0);
      expect(finalJob.enrichedLeads).toBeGreaterThan(0);
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          jobId: latestJob.id,
          finalStatus: finalJob.status,
          processedLeads: finalJob.processedLeads,
          enrichedLeads: finalJob.enrichedLeads,
          processingTime: finalJob.completedAt - finalJob.createdAt
        }
      });
      
      console.log(`✅ ${testName} passed`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
      throw error;
    }
  }

  private async testHealthcareBusinessPatterns(): Promise<void> {
    const testName = 'Healthcare Business Pattern Recognition';
    console.log(`\n🏥 Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      // Get enriched data for latest job
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];
      
      const enrichedDataResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}/results`);
      const enrichedData = enrichedDataResponse.data;
      
      let patternMatches = 0;
      const validationResults: any[] = [];
      
      for (const businessType of this.healthcareBusinessTypes) {
        const matchingData = enrichedData.find((item: any) => 
          item.organizationName === businessType.organizationName
        );
        
        if (matchingData) {
          const hasPatternMatch = businessType.expectedPatterns.some(pattern =>
            matchingData.organizationName.toLowerCase().includes(pattern.toLowerCase()) ||
            (matchingData.businessName && matchingData.businessName.toLowerCase().includes(pattern.toLowerCase()))
          );
          
          if (hasPatternMatch) {
            patternMatches++;
          }
          
          validationResults.push({
            businessType: businessType.name,
            organizationName: businessType.organizationName,
            found: !!matchingData,
            patternMatch: hasPatternMatch,
            enrichedData: matchingData ? {
              website: matchingData.website,
              phone: matchingData.phone,
              address: matchingData.address,
              confidence: matchingData.confidence
            } : null
          });
        }
      }
      
      const patternMatchRate = (patternMatches / this.healthcareBusinessTypes.length) * 100;
      
      // Expect at least 80% pattern recognition
      expect(patternMatchRate).toBeGreaterThanOrEqual(80);
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          totalPatterns: this.healthcareBusinessTypes.length,
          matchedPatterns: patternMatches,
          patternMatchRate: patternMatchRate,
          validationResults
        }
      });
      
      console.log(`✅ ${testName} passed - ${patternMatchRate.toFixed(1)}% pattern match rate`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
    }
  }

  private async testRealTimeUpdates(): Promise<void> {
    const testName = 'Real-time Updates and WebSocket';
    console.log(`\n🔄 Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      // Test WebSocket connection
      const ws = new WebSocket(`ws://localhost:3007`);
      
      const connectionPromise = new Promise<void>((resolve, reject) => {
        ws.on('open', () => {
          console.log('WebSocket connected successfully');
          resolve();
        });
        
        ws.on('error', (error) => {
          reject(new Error(`WebSocket connection failed: ${error.message}`));
        });
        
        setTimeout(() => {
          reject(new Error('WebSocket connection timeout'));
        }, 10000);
      });
      
      await connectionPromise;
      
      // Test message reception
      const messagePromise = new Promise<any>((resolve, reject) => {
        ws.on('message', (data) => {
          try {
            const message = JSON.parse(data.toString());
            resolve(message);
          } catch (error) {
            reject(new Error('Invalid WebSocket message format'));
          }
        });
        
        setTimeout(() => {
          reject(new Error('No WebSocket message received'));
        }, 5000);
      });
      
      // Send a test message or trigger an event
      ws.send(JSON.stringify({ type: 'ping' }));
      
      const message = await messagePromise;
      
      ws.close();
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          connectionEstablished: true,
          messageReceived: !!message,
          messageContent: message
        }
      });
      
      console.log(`✅ ${testName} passed`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
    }
  }

  private async testDataStorageIntegrity(): Promise<void> {
    const testName = 'Data Storage and Integrity';
    console.log(`\n💾 Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const jobs = jobsResponse.data;
      
      if (jobs.length === 0) {
        throw new Error('No jobs found in database');
      }
      
      const latestJob = jobs[0];
      
      // Validate job data structure
      expect(latestJob).toHaveProperty('id');
      expect(latestJob).toHaveProperty('filename');
      expect(latestJob).toHaveProperty('status');
      expect(latestJob).toHaveProperty('totalLeads');
      expect(latestJob).toHaveProperty('processedLeads');
      expect(latestJob).toHaveProperty('createdAt');
      
      // Check enriched data integrity
      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}/results`);
      const enrichedData = resultsResponse.data;
      
      expect(Array.isArray(enrichedData)).toBe(true);
      expect(enrichedData.length).toBeGreaterThan(0);
      
      // Validate enriched data structure
      const sampleData = enrichedData[0];
      const requiredFields = ['originalData', 'enrichedAt'];
      
      for (const field of requiredFields) {
        expect(sampleData).toHaveProperty(field);
      }
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          jobsInDatabase: jobs.length,
          enrichedRecords: enrichedData.length,
          dataIntegrityValidated: true,
          sampleDataStructure: Object.keys(sampleData)
        }
      });
      
      console.log(`✅ ${testName} passed`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
    }
  }

  private async testExportGeneration(): Promise<void> {
    const testName = 'Export Generation and Validation';
    console.log(`\n📤 Testing: ${testName}`);
    const startTime = Date.now();
    
    try {
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];
      
      // Test export generation
      const exportResponse = await axios.get(
        `${this.baseUrl}/api/jobs/${latestJob.id}/export`,
        { responseType: 'text' }
      );
      
      const csvData = exportResponse.data;
      
      // Validate CSV structure
      const lines = csvData.split('\n').filter(line => line.trim());
      const headers = lines[0].split(',');
      const dataRows = lines.slice(1);
      
      // Validate headers contain expected fields
      const expectedHeaders = [
        'first_name', 'last_name', 'organization_name', 'email',
        'website', 'phone', 'address', 'confidence_score'
      ];
      
      for (const expectedHeader of expectedHeaders) {
        expect(headers.some(h => h.toLowerCase().includes(expectedHeader.toLowerCase()))).toBe(true);
      }
      
      // Validate data rows
      expect(dataRows.length).toBeGreaterThan(0);
      
      this.testResults.push({
        testName,
        success: true,
        duration: Date.now() - startTime,
        details: {
          exportGenerated: true,
          csvHeaders: headers,
          dataRowCount: dataRows.length,
          totalExportSize: csvData.length
        }
      });
      
      console.log(`✅ ${testName} passed`);
      
    } catch (error) {
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        details: {},
        errors: [error.message]
      });
      
      console.log(`❌ ${testName} failed:`, error.message);
    }
  }

  private async collectPerformanceMetrics(): Promise<any> {
    console.log('\n📊 Collecting Performance Metrics...');
    
    try {
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const completedJobs = jobsResponse.data.filter((job: any) => job.status === 'completed');
      
      if (completedJobs.length === 0) {
        throw new Error('No completed jobs found for performance analysis');
      }
      
      const latestJob = completedJobs[0];
      const processingTimeMs = new Date(latestJob.completedAt).getTime() - new Date(latestJob.createdAt).getTime();
      const processingTimeHours = processingTimeMs / (1000 * 60 * 60);
      const leadsPerHour = latestJob.processedLeads / processingTimeHours;
      
      // Memory usage check (simplified)
      const memoryUsage = process.memoryUsage();
      
      return {
        processingSpeed: {
          totalLeads: latestJob.processedLeads,
          processingTimeMs,
          processingTimeHours,
          leadsPerHour: Math.round(leadsPerHour),
          target: '100-500 leads per hour',
          meets_target: leadsPerHour >= 100
        },
        memoryUsage: {
          heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
          heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
          rss: Math.round(memoryUsage.rss / 1024 / 1024),
          target: '<2GB for 10,000 leads',
          meets_target: memoryUsage.rss < (2 * 1024 * 1024 * 1024)
        },
        accuracy: {
          total_processed: latestJob.processedLeads,
          successfully_enriched: latestJob.enrichedLeads,
          enrichment_rate: Math.round((latestJob.enrichedLeads / latestJob.processedLeads) * 100),
          target: '90%+ accuracy',
          meets_target: (latestJob.enrichedLeads / latestJob.processedLeads) >= 0.90
        }
      };
      
    } catch (error) {
      console.error('❌ Performance metrics collection failed:', error);
      return { error: error.message };
    }
  }

  private async assessAccuracy(): Promise<any> {
    console.log('\n🎯 Assessing Accuracy...');
    
    try {
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];
      
      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}/results`);
      const enrichedData = resultsResponse.data;
      
      let totalValidations = 0;
      let accurateMatches = 0;
      
      const validations: EnrichmentValidation[] = [];
      
      for (const item of enrichedData) {
        totalValidations++;
        
        const dataQuality = {
          hasWebsite: !!(item.website && item.website !== 'N/A'),
          hasPhoneMatch: !!(item.phone && item.phone !== 'N/A'),
          hasAddressMatch: !!(item.address && item.address !== 'N/A'),
          hasBusinessNameMatch: !!(item.businessName && item.businessName !== 'N/A')
        };
        
        // Calculate match confidence based on data quality
        const qualityScore = Object.values(dataQuality).filter(Boolean).length / Object.keys(dataQuality).length;
        
        const validation: EnrichmentValidation = {
          originalLead: item.originalData,
          enrichedData: item,
          matchConfidence: qualityScore * 100,
          dataQuality
        };
        
        validations.push(validation);
        
        // Consider match accurate if confidence > 70% or has at least 2 quality indicators
        if (qualityScore >= 0.7 || Object.values(dataQuality).filter(Boolean).length >= 2) {
          accurateMatches++;
        }
      }
      
      const accuracyRate = (accurateMatches / totalValidations) * 100;
      
      return {
        totalValidations,
        accurateMatches,
        accuracyRate: Math.round(accuracyRate * 100) / 100,
        target: '90%+ accuracy',
        meets_target: accuracyRate >= 90,
        validations: validations.slice(0, 5), // Include first 5 for detailed analysis
        summary: {
          excellent_matches: validations.filter(v => v.matchConfidence >= 90).length,
          good_matches: validations.filter(v => v.matchConfidence >= 70 && v.matchConfidence < 90).length,
          poor_matches: validations.filter(v => v.matchConfidence < 70).length
        }
      };
      
    } catch (error) {
      console.error('❌ Accuracy assessment failed:', error);
      return { error: error.message };
    }
  }

  private async countHealthcareLeads(jobId: string): Promise<number> {
    try {
      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${jobId}/results`);
      const data = resultsResponse.data;
      
      // Count leads that are healthcare related
      return data.filter((item: any) => {
        const industry = item.originalData?.industry?.toLowerCase() || '';
        return industry.includes('medical') || 
               industry.includes('health') || 
               industry.includes('hospital') || 
               industry.includes('dental');
      }).length;
      
    } catch (error) {
      console.warn('Could not count healthcare leads:', error.message);
      return 0;
    }
  }

  private generateTestSummary(totalDuration: number, overallSuccess: boolean): string {
    const successCount = this.testResults.filter(r => r.success).length;
    const totalTests = this.testResults.length;
    const successRate = (successCount / totalTests) * 100;
    
    return `
🔬 COMPREHENSIVE END-TO-END TEST SUMMARY
=========================================

Overall Status: ${overallSuccess ? '✅ PASSED' : '❌ FAILED'}
Success Rate: ${successCount}/${totalTests} (${successRate.toFixed(1)}%)
Total Duration: ${Math.round(totalDuration / 1000)}s

Test Results:
${this.testResults.map(r => `  ${r.success ? '✅' : '❌'} ${r.testName} (${Math.round(r.duration / 1000)}s)`).join('\n')}

Healthcare Leads Tested: 31 leads from founder-test-12.csv
Business Types Validated: ${this.healthcareBusinessTypes.length} different healthcare business categories

${overallSuccess ? 
  '🚀 System is ready for production deployment!' : 
  '⚠️  System requires fixes before production deployment.'}
    `.trim();
  }
}

// Export for use in test runner
export { ComprehensiveE2ETest };

// Jest test implementation
describe('Complete Healthcare Lead Enricher E2E Test', () => {
  let tester: ComprehensiveE2ETest;
  
  beforeAll(() => {
    tester = new ComprehensiveE2ETest();
  });
  
  test('Complete workflow with founder-test-12.csv', async () => {
    const results = await tester.runComprehensiveTest();
    
    expect(results.overallSuccess).toBe(true);
    expect(results.testResults.length).toBeGreaterThan(0);
    expect(results.performanceMetrics).toBeDefined();
    expect(results.accuracyMetrics).toBeDefined();
    
    console.log(results.summary);
    
    // Log detailed results
    console.log('\n📊 PERFORMANCE METRICS:', JSON.stringify(results.performanceMetrics, null, 2));
    console.log('\n🎯 ACCURACY METRICS:', JSON.stringify(results.accuracyMetrics, null, 2));
    
  }, 900000); // 15 minutes timeout for complete test
});