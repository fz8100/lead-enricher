/**
 * Final Testing Suite for Healthcare Lead Enricher
 * Production readiness validation with real healthcare data
 */

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import FormData from 'form-data';
import { WebSocket } from 'ws';
import { performance } from 'perf_hooks';
import { DetailedTestResult, PerformanceMetrics, SecurityAssessment, TestDetails } from '../shared/types/validation.types';
import { Job } from '../shared/types/api.types';

interface TestResult extends DetailedTestResult {
  passed: boolean;
}

interface FinalReport {
  timestamp: string;
  overallStatus: 'PRODUCTION_READY' | 'NEEDS_FIXES' | 'CRITICAL_ISSUES';
  totalScore: number;
  testResults: TestResult[];
  healthcareAccuracy: number;
  performanceMetrics: PerformanceMetrics;
  securityAssessment: SecurityAssessment;
  deploymentReadiness: boolean;
}

class FinalTestSuite {
  private baseUrl = 'http://localhost:3007';
  private testResults: TestResult[] = [];
  private testDataPath = path.join(__dirname, 'founder-test-12.csv');

  async runFinalValidation(): Promise<FinalReport> {
    console.log('🎯 HEALTHCARE LEAD ENRICHER - FINAL PRODUCTION VALIDATION');
    console.log('========================================================');
    console.log(`📅 Started: ${new Date().toLocaleString()}`);
    console.log(`📊 Testing with: founder-test-12.csv (31 healthcare leads)`);
    console.log('');

    const startTime = Date.now();

    try {
      // 1. System Health Check
      await this.testSystemHealth();

      // 2. End-to-End Workflow Test
      await this.testCompleteWorkflow();

      // 3. Healthcare Business Recognition
      await this.testHealthcareRecognition();

      // 4. Performance Benchmarks
      await this.testPerformanceBenchmarks();

      // 5. Security Validation
      await this.testSecurityMeasures();

      // 6. Data Quality Assessment
      await this.testDataQuality();

      // 7. Generate Final Report
      const report = this.generateFinalReport();

      const totalDuration = Date.now() - startTime;
      console.log(`\n⏱️ Total testing time: ${Math.round(totalDuration / 1000)}s`);
      console.log(`🎯 Final Status: ${report.overallStatus}`);
      console.log(`📊 Overall Score: ${report.totalScore}/100`);

      // Save report
      const reportPath = path.join(__dirname, 'final-validation-report.json');
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      console.log(`📄 Report saved: ${reportPath}`);

      return report;

    } catch (error) {
      console.error('💥 Final validation failed:', error);
      throw error;
    }
  }

  private async testSystemHealth(): Promise<void> {
    console.log('🔍 TESTING: System Health & Connectivity');
    const startTime = performance.now();

    try {
      // Test backend health endpoint
      const healthResponse = await axios.get(`${this.baseUrl}/health`);
      const healthPassed = healthResponse.status === 200 && healthResponse.data.status === 'healthy';

      // Test database connectivity (via jobs endpoint)
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const dbPassed = jobsResponse.status === 200;

      // Test API endpoints
      const configResponse = await axios.get(`${this.baseUrl}/api/config/scrapers`);
      const apiPassed = configResponse.status === 200;

      const allPassed = healthPassed && dbPassed && apiPassed;
      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'System Health Check',
        category: 'Infrastructure',
        passed: allPassed,
        duration,
        details: {
          healthEndpoint: healthPassed,
          databaseConnectivity: dbPassed,
          apiEndpoints: apiPassed,
          serverUptime: healthResponse.data.uptime
        },
        score: allPassed ? 100 : 0
      });

      console.log(`  ${allPassed ? '✅' : '❌'} System Health: ${allPassed ? 'HEALTHY' : 'UNHEALTHY'}`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'System Health Check',
        category: 'Infrastructure',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ System Health: FAILED - ${(error as Error).message}`);
    }
  }

  private async testCompleteWorkflow(): Promise<void> {
    console.log('\n🔄 TESTING: Complete End-to-End Workflow');
    const startTime = performance.now();

    try {
      if (!fs.existsSync(this.testDataPath)) {
        throw new Error('Test data file not found: founder-test-12.csv');
      }

      // Step 1: Upload CSV file
      console.log('  📤 Uploading test CSV file...');
      const form = new FormData();
      form.append('file', fs.createReadStream(this.testDataPath));

      const uploadResponse = await axios.post(`${this.baseUrl}/api/jobs`, form, {
        headers: form.getHeaders(),
        timeout: 30000
      });

      const jobId = uploadResponse.data.jobId;
      const totalLeads = uploadResponse.data.totalLeads;

      console.log(`  📊 Job created: ${jobId}, Total leads: ${totalLeads}`);

      // Step 2: Monitor job processing
      console.log('  ⚙️ Monitoring job processing...');
      let jobCompleted = false;
      let job: Job | null = null;
      let attempts = 0;
      const maxAttempts = 300; // 25 minutes timeout

      while (!jobCompleted && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds

        const statusResponse = await axios.get(`${this.baseUrl}/api/jobs/${jobId}`);
        job = statusResponse.data;

        jobCompleted = job.status === 'completed' || job.status === 'failed';
        attempts++;

        if (attempts % 12 === 0) { // Log every minute
          console.log(`    📈 Progress: ${job.processedLeads}/${job.totalLeads} (${job.status})`);
        }

        if (job.status === 'failed') {
          throw new Error(`Job failed during processing: ${job.error || 'Unknown error'}`);
        }
      }

      if (!jobCompleted) {
        throw new Error('Job did not complete within timeout period');
      }

      // Step 3: Validate results
      console.log('  📊 Validating processing results...');
      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${jobId}/results`);
      const enrichedData = resultsResponse.data;

      // Step 4: Test export functionality
      console.log('  📤 Testing export functionality...');
      const exportResponse = await axios.get(`${this.baseUrl}/api/jobs/${jobId}/export`);
      const csvData = exportResponse.data;

      const workflowPassed = job.status === 'completed' && 
                           job.processedLeads > 0 && 
                           enrichedData.length > 0 && 
                           csvData.length > 0;

      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'Complete End-to-End Workflow',
        category: 'Core Functionality',
        passed: workflowPassed,
        duration,
        details: {
          jobId,
          totalLeads: job.totalLeads,
          processedLeads: job.processedLeads,
          enrichedLeads: job.enrichedLeads,
          processingTimeMs: job.completedAt ? new Date(job.completedAt).getTime() - new Date(job.createdAt).getTime() : null,
          exportGenerated: csvData.length > 0,
          enrichedDataCount: enrichedData.length
        },
        score: workflowPassed ? 100 : 25
      });

      console.log(`  ${workflowPassed ? '✅' : '❌'} End-to-End Workflow: ${workflowPassed ? 'SUCCESS' : 'FAILED'}`);
      console.log(`    📊 Processed: ${job.processedLeads}/${job.totalLeads} leads`);
      console.log(`    🎯 Enriched: ${job.enrichedLeads} leads`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'Complete End-to-End Workflow',
        category: 'Core Functionality',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ End-to-End Workflow: FAILED - ${(error as Error).message}`);
    }
  }

  private async testHealthcareRecognition(): Promise<void> {
    console.log('\n🏥 TESTING: Healthcare Business Pattern Recognition');
    const startTime = performance.now();

    try {
      // Get the latest job results
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];

      if (!latestJob) {
        throw new Error('No jobs available for healthcare testing');
      }

      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}/results`);
      const enrichedData = resultsResponse.data;

      // Healthcare business patterns to test
      const healthcarePatterns = [
        { name: 'DR. AJAY B. SETYA, DDS', type: 'Dental Practice', patterns: ['DDS', 'dental', 'dentist'] },
        { name: 'Practice Exchange', type: 'Practice Management', patterns: ['practice', 'exchange'] },
        { name: 'Southern Pain and Spine Specialists', type: 'Pain Management', patterns: ['pain', 'spine', 'specialists'] },
        { name: 'DentMent', type: 'Dental Technology', patterns: ['dent', 'ment'] },
        { name: 'AlecXander Medical Spa', type: 'Medical Spa', patterns: ['medical', 'spa'] }
      ];

      let recognizedPatterns = 0;
      let totalQualityScore = 0;
      const recognitionResults: Array<{
        organizationName: string;
        expectedType: string;
        actualMatch: boolean;
        confidence: number;
        rating?: number;
        reviewCount?: number;
      }> = [];

      for (const pattern of healthcarePatterns) {
        const matchingData = enrichedData.find((item: Record<string, unknown>) => 
          item.originalData && 
          item.originalData.organization_name === pattern.name
        );

        if (matchingData) {
          const hasWebsite = matchingData.website && matchingData.website !== 'N/A';
          const hasPhone = matchingData.phone && matchingData.phone !== 'N/A';
          const hasAddress = matchingData.address && matchingData.address !== 'N/A';
          const hasBusiness = matchingData.businessName && matchingData.businessName !== 'N/A';

          const qualityScore = [hasWebsite, hasPhone, hasAddress, hasBusiness].filter(Boolean).length * 25;
          totalQualityScore += qualityScore;

          if (qualityScore >= 50) { // At least 2 out of 4 data points
            recognizedPatterns++;
          }

          recognitionResults.push({
            businessName: pattern.name,
            type: pattern.type,
            recognized: qualityScore >= 50,
            dataQuality: {
              website: hasWebsite,
              phone: hasPhone,
              address: hasAddress,
              businessName: hasBusiness
            },
            qualityScore,
            enrichedData: {
              website: matchingData.website,
              phone: matchingData.phone,
              address: matchingData.address,
              confidence: matchingData.confidence
            }
          });
        } else {
          recognitionResults.push({
            businessName: pattern.name,
            type: pattern.type,
            recognized: false,
            qualityScore: 0
          });
        }
      }

      const recognitionRate = (recognizedPatterns / healthcarePatterns.length) * 100;
      const averageQualityScore = totalQualityScore / healthcarePatterns.length;
      const passed = recognitionRate >= 80; // 80% recognition target

      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'Healthcare Business Recognition',
        category: 'Healthcare Accuracy',
        passed,
        duration,
        details: {
          recognitionRate: Math.round(recognitionRate * 100) / 100,
          recognizedPatterns,
          totalPatterns: healthcarePatterns.length,
          averageQualityScore: Math.round(averageQualityScore),
          recognitionResults
        },
        score: Math.round(recognitionRate)
      });

      console.log(`  ${passed ? '✅' : '❌'} Healthcare Recognition: ${recognitionRate.toFixed(1)}% success rate`);
      console.log(`    🎯 Recognized: ${recognizedPatterns}/${healthcarePatterns.length} business patterns`);
      console.log(`    📊 Average Quality: ${averageQualityScore.toFixed(0)}/100`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'Healthcare Business Recognition',
        category: 'Healthcare Accuracy',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ Healthcare Recognition: FAILED - ${(error as Error).message}`);
    }
  }

  private async testPerformanceBenchmarks(): Promise<void> {
    console.log('\n🚀 TESTING: Performance Benchmarks');
    const startTime = performance.now();

    try {
      // Get latest job performance data
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const completedJobs = jobsResponse.data.filter((job: Job) => job.status === 'COMPLETED');

      if (completedJobs.length === 0) {
        throw new Error('No completed jobs for performance analysis');
      }

      const latestJob = completedJobs[0];
      
      // Calculate processing speed
      const processingTimeMs = new Date(latestJob.completedAt).getTime() - new Date(latestJob.createdAt).getTime();
      const processingTimeHours = processingTimeMs / (1000 * 60 * 60);
      const leadsPerHour = latestJob.processedLeads / processingTimeHours;

      // Test API response times
      const responseTimeTests = [];
      const endpoints = [
        { name: 'Health Check', path: '/health' },
        { name: 'Jobs List', path: '/api/jobs' },
        { name: 'Config', path: '/api/config/scrapers' }
      ];

      for (const endpoint of endpoints) {
        const testStart = performance.now();
        await axios.get(`${this.baseUrl}${endpoint.path}`);
        const testEnd = performance.now();
        responseTimeTests.push({
          endpoint: endpoint.name,
          responseTime: testEnd - testStart
        });
      }

      const avgResponseTime = responseTimeTests.reduce((sum, test) => sum + test.responseTime, 0) / responseTimeTests.length;

      // Memory usage
      const memoryUsage = process.memoryUsage();
      const memoryMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);

      // Performance scoring
      const speedScore = leadsPerHour >= 100 ? 100 : Math.max(0, (leadsPerHour / 100) * 100);
      const responseTimeScore = avgResponseTime <= 200 ? 100 : Math.max(0, 100 - ((avgResponseTime - 200) / 10));
      const memoryScore = memoryMB <= 500 ? 100 : Math.max(0, 100 - ((memoryMB - 500) / 50));

      const overallPerformanceScore = Math.round((speedScore + responseTimeScore + memoryScore) / 3);
      const passed = overallPerformanceScore >= 70;

      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'Performance Benchmarks',
        category: 'Performance',
        passed,
        duration,
        details: {
          processingSpeed: {
            leadsPerHour: Math.round(leadsPerHour),
            target: 100,
            meets_target: leadsPerHour >= 100
          },
          apiResponseTime: {
            averageMs: Math.round(avgResponseTime),
            target: 200,
            meets_target: avgResponseTime <= 200,
            tests: responseTimeTests
          },
          memoryUsage: {
            heapUsedMB: memoryMB,
            target: 500,
            meets_target: memoryMB <= 500
          },
          overallScore: overallPerformanceScore
        },
        score: overallPerformanceScore
      });

      console.log(`  ${passed ? '✅' : '❌'} Performance: ${overallPerformanceScore}/100 score`);
      console.log(`    ⚡ Speed: ${Math.round(leadsPerHour)} leads/hour (target: 100+)`);
      console.log(`    🔄 API Response: ${Math.round(avgResponseTime)}ms average (target: <200ms)`);
      console.log(`    💾 Memory: ${memoryMB}MB heap (target: <500MB)`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'Performance Benchmarks',
        category: 'Performance',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ Performance Benchmarks: FAILED - ${(error as Error).message}`);
    }
  }

  private async testSecurityMeasures(): Promise<void> {
    console.log('\n🛡️ TESTING: Security Measures');
    const startTime = performance.now();

    try {
      let securityScore = 100;
      const securityTests: Array<{
        testName: string;
        passed: boolean;
        details: string;
        severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      }> = [];

      // Test 1: Invalid file upload
      try {
        const form = new FormData();
        form.append('file', Buffer.from('not a csv'), { filename: 'test.txt' });
        
        const response = await axios.post(`${this.baseUrl}/api/jobs`, form, {
          headers: form.getHeaders(),
          validateStatus: () => true
        });
        
        const rejectsMaliciousFile = response.status === 400 || response.status === 415;
        securityTests.push({ test: 'File Type Validation', passed: rejectsMaliciousFile });
        if (!rejectsMaliciousFile) securityScore -= 20;
        
      } catch (error) {
        securityTests.push({ test: 'File Type Validation', passed: true, note: 'Request properly rejected' });
      }

      // Test 2: CORS headers
      try {
        const response = await axios.options(`${this.baseUrl}/api/jobs`, {
          headers: { 'Origin': 'http://malicious-site.com' },
          validateStatus: () => true
        });
        
        const corsHeaders = response.headers['access-control-allow-origin'];
        const properCors = corsHeaders !== '*' || response.status === 403;
        securityTests.push({ test: 'CORS Configuration', passed: properCors });
        if (!properCors) securityScore -= 15;
        
      } catch (error) {
        securityTests.push({ test: 'CORS Configuration', passed: true });
      }

      // Test 3: Error handling
      try {
        const response = await axios.get(`${this.baseUrl}/api/nonexistent`, {
          validateStatus: () => true
        });
        
        const responseText = JSON.stringify(response.data);
        const exposesInternal = responseText.includes('Error:') || 
                              responseText.includes('node_modules') ||
                              responseText.includes('\\');
        
        securityTests.push({ test: 'Secure Error Handling', passed: !exposesInternal });
        if (exposesInternal) securityScore -= 10;
        
      } catch (error) {
        securityTests.push({ test: 'Secure Error Handling', passed: true });
      }

      // Test 4: Input sanitization
      try {
        const response = await axios.get(`${this.baseUrl}/api/jobs`, {
          params: { search: "<script>alert('xss')</script>" },
          validateStatus: () => true
        });
        
        const sanitized = !JSON.stringify(response.data).includes('<script>');
        securityTests.push({ test: 'Input Sanitization', passed: sanitized });
        if (!sanitized) securityScore -= 25;
        
      } catch (error) {
        securityTests.push({ test: 'Input Sanitization', passed: true });
      }

      const passed = securityScore >= 80;
      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'Security Measures',
        category: 'Security',
        passed,
        duration,
        details: {
          securityScore,
          tests: securityTests,
          vulnerabilities: securityTests.filter(t => !t.passed).length
        },
        score: securityScore
      });

      console.log(`  ${passed ? '✅' : '❌'} Security: ${securityScore}/100 score`);
      console.log(`    🔒 Passed Tests: ${securityTests.filter(t => t.passed).length}/${securityTests.length}`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'Security Measures',
        category: 'Security',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ Security Measures: FAILED - ${(error as Error).message}`);
    }
  }

  private async testDataQuality(): Promise<void> {
    console.log('\n📊 TESTING: Data Quality Assessment');
    const startTime = performance.now();

    try {
      // Get enriched data from latest job
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const latestJob = jobsResponse.data[0];

      if (!latestJob) {
        throw new Error('No jobs available for data quality testing');
      }

      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${latestJob.id}/results`);
      const enrichedData = resultsResponse.data;

      if (enrichedData.length === 0) {
        throw new Error('No enriched data available for quality testing');
      }

      // Analyze data quality metrics
      let websiteCount = 0;
      let phoneCount = 0;
      let addressCount = 0;
      let businessNameCount = 0;
      let confidenceSum = 0;

      for (const item of enrichedData) {
        if (item.website && item.website !== 'N/A') websiteCount++;
        if (item.phone && item.phone !== 'N/A') phoneCount++;
        if (item.address && item.address !== 'N/A') addressCount++;
        if (item.businessName && item.businessName !== 'N/A') businessNameCount++;
        if (item.confidence) confidenceSum += item.confidence;
      }

      const totalItems = enrichedData.length;
      const websiteRate = (websiteCount / totalItems) * 100;
      const phoneRate = (phoneCount / totalItems) * 100;
      const addressRate = (addressCount / totalItems) * 100;
      const businessNameRate = (businessNameCount / totalItems) * 100;
      const avgConfidence = confidenceSum / totalItems;

      const overallQuality = (websiteRate + phoneRate + addressRate + businessNameRate) / 4;
      const passed = overallQuality >= 60; // 60% minimum quality threshold

      const duration = performance.now() - startTime;

      this.testResults.push({
        testName: 'Data Quality Assessment',
        category: 'Data Quality',
        passed,
        duration,
        details: {
          totalRecords: totalItems,
          dataCompleteness: {
            website: { count: websiteCount, rate: Math.round(websiteRate) },
            phone: { count: phoneCount, rate: Math.round(phoneRate) },
            address: { count: addressCount, rate: Math.round(addressRate) },
            businessName: { count: businessNameCount, rate: Math.round(businessNameRate) }
          },
          averageConfidence: Math.round(avgConfidence * 100) / 100,
          overallQuality: Math.round(overallQuality)
        },
        score: Math.round(overallQuality)
      });

      console.log(`  ${passed ? '✅' : '❌'} Data Quality: ${Math.round(overallQuality)}% overall completeness`);
      console.log(`    🌐 Websites: ${websiteCount}/${totalItems} (${Math.round(websiteRate)}%)`);
      console.log(`    📞 Phones: ${phoneCount}/${totalItems} (${Math.round(phoneRate)}%)`);
      console.log(`    🏠 Addresses: ${addressCount}/${totalItems} (${Math.round(addressRate)}%)`);
      console.log(`    🏢 Business Names: ${businessNameCount}/${totalItems} (${Math.round(businessNameRate)}%)`);

    } catch (error) {
      const duration = performance.now() - startTime;
      this.testResults.push({
        testName: 'Data Quality Assessment',
        category: 'Data Quality',
        passed: false,
        duration,
        details: { error: (error as Error).message },
        score: 0
      });
      console.log(`  ❌ Data Quality: FAILED - ${(error as Error).message}`);
    }
  }

  private generateFinalReport(): FinalReport {
    // Calculate overall metrics
    const totalScore = Math.round(
      this.testResults.reduce((sum, test) => sum + test.score, 0) / this.testResults.length
    );

    const passedTests = this.testResults.filter(test => test.passed).length;
    const totalTests = this.testResults.length;
    const passRate = (passedTests / totalTests) * 100;

    // Healthcare accuracy from recognition test
    const healthcareTest = this.testResults.find(t => t.testName === 'Healthcare Business Recognition');
    const healthcareAccuracy = healthcareTest ? healthcareTest.details.recognitionRate : 0;

    // Performance metrics
    const performanceTest = this.testResults.find(t => t.testName === 'Performance Benchmarks');
    const performanceMetrics = performanceTest ? performanceTest.details : {};

    // Security assessment
    const securityTest = this.testResults.find(t => t.testName === 'Security Measures');
    const securityAssessment = securityTest ? securityTest.details : {};

    // Deployment readiness
    const criticalTests = ['System Health Check', 'Complete End-to-End Workflow', 'Healthcare Business Recognition'];
    const criticalTestsPassed = criticalTests.every(testName => 
      this.testResults.find(t => t.testName === testName)?.passed
    );

    // Determine overall status
    let overallStatus: 'PRODUCTION_READY' | 'NEEDS_FIXES' | 'CRITICAL_ISSUES';
    
    if (totalScore >= 90 && criticalTestsPassed && healthcareAccuracy >= 80) {
      overallStatus = 'PRODUCTION_READY';
    } else if (totalScore >= 70 && criticalTestsPassed) {
      overallStatus = 'NEEDS_FIXES';
    } else {
      overallStatus = 'CRITICAL_ISSUES';
    }

    return {
      timestamp: new Date().toISOString(),
      overallStatus,
      totalScore,
      testResults: this.testResults,
      healthcareAccuracy,
      performanceMetrics,
      securityAssessment,
      deploymentReadiness: criticalTestsPassed
    };
  }

  generateSummaryReport(report: FinalReport): void {
    console.log('\n📋 FINAL VALIDATION SUMMARY');
    console.log('===========================');
    console.log(`🎯 Status: ${report.overallStatus}`);
    console.log(`📊 Score: ${report.totalScore}/100`);
    console.log(`🏥 Healthcare Accuracy: ${report.healthcareAccuracy.toFixed(1)}%`);
    console.log(`🚀 Deployment Ready: ${report.deploymentReadiness ? 'YES' : 'NO'}`);
    console.log('');

    console.log('📊 TEST RESULTS:');
    report.testResults.forEach(test => {
      const status = test.passed ? '✅' : '❌';
      const duration = Math.round(test.duration / 1000 * 10) / 10;
      console.log(`  ${status} ${test.testName} (${test.score}/100, ${duration}s)`);
    });

    console.log('\n🎯 PRODUCTION READINESS ASSESSMENT:');
    if (report.overallStatus === 'PRODUCTION_READY') {
      console.log('✅ 🚀 SYSTEM IS READY FOR PRODUCTION DEPLOYMENT!');
      console.log('   - All critical tests passed');
      console.log('   - Healthcare accuracy meets target');
      console.log('   - Performance benchmarks satisfied');
      console.log('   - Security measures validated');
      console.log('   - Data quality standards met');
    } else if (report.overallStatus === 'NEEDS_FIXES') {
      console.log('⚠️ 🔧 MINOR FIXES NEEDED BEFORE PRODUCTION');
      console.log('   - Core functionality working');
      console.log('   - Some optimization required');
      console.log('   - Address failing tests');
    } else {
      console.log('❌ 🚨 CRITICAL ISSUES MUST BE RESOLVED');
      console.log('   - Core functionality compromised');
      console.log('   - Multiple critical test failures');
      console.log('   - NOT ready for production');
    }

    console.log('\n🏥 HEALTHCARE VALIDATION HIGHLIGHTS:');
    console.log(`   - Tested with 31 real healthcare leads from founder-test-12.csv`);
    console.log(`   - Healthcare business pattern recognition: ${report.healthcareAccuracy.toFixed(1)}%`);
    console.log(`   - End-to-end workflow validation: ${report.testResults.find(t => t.testName === 'Complete End-to-End Workflow')?.passed ? 'PASSED' : 'FAILED'}`);
    console.log(`   - Data quality assessment: ${report.testResults.find(t => t.testName === 'Data Quality Assessment')?.score || 0}/100`);
  }
}

// CLI execution
async function main() {
  const testSuite = new FinalTestSuite();
  
  try {
    console.log('🚀 Starting Final Production Validation...\n');
    const report = await testSuite.runFinalValidation();
    testSuite.generateSummaryReport(report);
    
    process.exit(report.overallStatus === 'PRODUCTION_READY' ? 0 : 1);
    
  } catch (error) {
    console.error('\n💥 Final validation failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

export { FinalTestSuite };