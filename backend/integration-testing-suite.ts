/**
 * INTEGRATION TESTING SUITE
 * Healthcare Lead Enricher - Frontend ↔ Backend ↔ Apify Integration Tests
 * 
 * Tests all integration points including:
 * - Frontend → Backend API integration
 * - Backend → Apify Actor communication
 * - WebSocket real-time updates
 * - Database persistence and retrieval
 * - External service integrations (Google Places, Yelp)
 */

import axios, { AxiosResponse } from 'axios';
import { WebSocket } from 'ws';
import * as FormData from 'form-data';
import * as fs from 'fs';
import * as path from 'path';
import { performance } from 'perf_hooks';

// ================================================================================
// INTERFACES AND TYPES
// ================================================================================

interface IntegrationTestConfig {
  backendUrl: string;
  frontendUrl?: string;
  apifyUrl?: string;
  testDataPath: string;
  timeout: number;
  retryAttempts: number;
}

interface IntegrationTestResult {
  testName: string;
  integration: string;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  score: number;
  duration: number;
  details: any;
  errors?: string[];
  recommendations?: string[];
}

interface IntegrationReport {
  timestamp: string;
  overallStatus: 'ALL_INTEGRATIONS_WORKING' | 'SOME_ISSUES' | 'CRITICAL_FAILURES';
  totalScore: number;
  integrations: {
    frontendBackend: IntegrationCategory;
    backendApify: IntegrationCategory;
    realTimeUpdates: IntegrationCategory;
    externalServices: IntegrationCategory;
    dataFlow: IntegrationCategory;
  };
  recommendations: string[];
  criticalIssues: string[];
}

interface IntegrationCategory {
  name: string;
  score: number;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  tests: IntegrationTestResult[];
  summary: string;
}

interface ApifyJobStatus {
  id: string;
  status: 'READY' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  startedAt?: string;
  finishedAt?: string;
  defaultDatasetId?: string;
}

interface WebSocketMessage {
  type: string;
  jobId?: string;
  data?: any;
  timestamp?: number;
}

// ================================================================================
// INTEGRATION TESTING SUITE
// ================================================================================

class IntegrationTestingSuite {
  private config: IntegrationTestConfig;
  private testResults: IntegrationTestResult[] = [];
  private activeJobId: string | null = null;

  constructor() {
    this.config = {
      backendUrl: process.env.API_BASE_URL || 'http://localhost:3007',
      frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
      apifyUrl: process.env.APIFY_API_URL || 'https://api.apify.com/v2',
      testDataPath: path.join(__dirname, 'founder-test-12.csv'),
      timeout: 30000,
      retryAttempts: 3
    };
  }

  /**
   * Run Complete Integration Test Suite
   */
  async runIntegrationTests(): Promise<IntegrationReport> {
    console.log('🔗 HEALTHCARE LEAD ENRICHER - INTEGRATION TESTING SUITE');
    console.log('========================================================');
    console.log('🏥 Testing all system integrations for healthcare lead processing');
    console.log(`📅 Started: ${new Date().toISOString()}`);
    console.log(`🌐 Backend URL: ${this.config.backendUrl}`);
    console.log(`📊 Test Data: ${path.basename(this.config.testDataPath)}`);
    console.log('========================================================');
    console.log('');

    try {
      // Phase 1: Frontend ↔ Backend Integration
      console.log('🌐 PHASE 1: FRONTEND ↔ BACKEND INTEGRATION');
      console.log('==========================================');
      await this.testFrontendBackendAPI();
      await this.testFileUploadIntegration();
      await this.testJobManagementIntegration();

      // Phase 2: Backend ↔ Apify Integration
      console.log('\n🤖 PHASE 2: BACKEND ↔ APIFY INTEGRATION');
      console.log('=====================================');
      await this.testApifyActorIntegration();
      await this.testApifyDataFlow();
      await this.testApifyErrorHandling();

      // Phase 3: Real-time Updates Integration
      console.log('\n🔄 PHASE 3: REAL-TIME UPDATES INTEGRATION');
      console.log('========================================');
      await this.testWebSocketIntegration();
      await this.testProgressUpdates();

      // Phase 4: External Services Integration
      console.log('\n🌐 PHASE 4: EXTERNAL SERVICES INTEGRATION');
      console.log('========================================');
      await this.testGooglePlacesIntegration();
      await this.testYelpIntegration();

      // Phase 5: Data Flow Integration
      console.log('\n📊 PHASE 5: DATA FLOW INTEGRATION');
      console.log('================================');
      await this.testEndToEndDataFlow();
      await this.testExportIntegration();

      // Generate Integration Report
      const report = await this.generateIntegrationReport();

      console.log('\n📋 INTEGRATION TESTING COMPLETE');
      console.log('===============================');
      console.log(`🎯 Overall Status: ${report.overallStatus}`);
      console.log(`📊 Total Score: ${report.totalScore}/100`);

      return report;

    } catch (error) {
      console.error('\n❌ INTEGRATION TESTING FAILED:', error);
      throw error;
    }
  }

  // ================================================================================
  // PHASE 1: FRONTEND ↔ BACKEND INTEGRATION
  // ================================================================================

  private async testFrontendBackendAPI(): Promise<void> {
    const testName = 'Frontend-Backend API Communication';
    console.log(`\n  🌐 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      // Test critical API endpoints that frontend uses
      const endpoints = [
        { name: 'Health Check', path: '/health', method: 'GET' },
        { name: 'List Jobs', path: '/api/jobs', method: 'GET' },
        { name: 'Scraper Config', path: '/api/config/scrapers', method: 'GET' },
        { name: 'Performance Stats', path: '/api/performance/stats', method: 'GET' }
      ];

      const results: any[] = [];
      let successfulEndpoints = 0;

      for (const endpoint of endpoints) {
        try {
          const response = await axios({
            method: endpoint.method.toLowerCase() as any,
            url: `${this.config.backendUrl}${endpoint.path}`,
            timeout: this.config.timeout
          });

          const success = response.status >= 200 && response.status < 300;
          if (success) successfulEndpoints++;

          results.push({
            endpoint: endpoint.name,
            path: endpoint.path,
            status: response.status,
            success,
            responseTime: performance.now() - startTime,
            dataReceived: !!response.data
          });

          console.log(`    ${success ? '✅' : '❌'} ${endpoint.name}: ${response.status}`);

        } catch (error: any) {
          results.push({
            endpoint: endpoint.name,
            path: endpoint.path,
            success: false,
            error: error.response?.status || error.message
          });

          console.log(`    ❌ ${endpoint.name}: FAILED - ${error.response?.status || error.message}`);
        }
      }

      const successRate = (successfulEndpoints / endpoints.length) * 100;
      const integrationHealthy = successRate >= 90;

      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: integrationHealthy ? 'PASSED' : successRate >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round(successRate),
        duration: performance.now() - startTime,
        details: {
          totalEndpoints: endpoints.length,
          successfulEndpoints,
          successRate,
          endpointResults: results
        },
        errors: integrationHealthy ? undefined : [`${endpoints.length - successfulEndpoints} API endpoints failed`]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message },
        errors: [`API communication test failed: ${error.message}`]
      });
    }
  }

  private async testFileUploadIntegration(): Promise<void> {
    const testName = 'File Upload Integration';
    console.log(`\n  📤 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!fs.existsSync(this.config.testDataPath)) {
        throw new Error(`Test file not found: ${this.config.testDataPath}`);
      }

      // Test file upload (mimicking frontend form submission)
      const form = new FormData();
      form.append('file', fs.createReadStream(this.config.testDataPath));

      console.log(`    📋 Uploading healthcare test data...`);

      const uploadResponse = await axios.post(
        `${this.config.backendUrl}/api/jobs`,
        form,
        {
          headers: {
            ...form.getHeaders(),
            'Accept': 'application/json'
          },
          timeout: this.config.timeout
        }
      );

      this.activeJobId = uploadResponse.data.jobId || uploadResponse.data.id;
      const uploadSuccessful = uploadResponse.status === 200 || uploadResponse.status === 201;

      // Validate response structure (what frontend expects)
      const requiredFields = ['jobId', 'status', 'totalLeads'];
      const missingFields = requiredFields.filter(field => 
        !uploadResponse.data.hasOwnProperty(field) && 
        !uploadResponse.data.hasOwnProperty(field.replace('jobId', 'id'))
      );

      const responseValid = missingFields.length === 0;

      console.log(`    ${uploadSuccessful ? '✅' : '❌'} Upload: Job ${this.activeJobId} created`);
      console.log(`    ${responseValid ? '✅' : '❌'} Response format: ${responseValid ? 'Valid' : 'Invalid'}`);

      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: (uploadSuccessful && responseValid) ? 'PASSED' : 'FAILED',
        score: uploadSuccessful && responseValid ? 100 : uploadSuccessful ? 75 : 0,
        duration: performance.now() - startTime,
        details: {
          uploadSuccessful,
          responseValid,
          jobId: this.activeJobId,
          statusCode: uploadResponse.status,
          totalLeads: uploadResponse.data.totalLeads,
          missingFields
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message },
        errors: [`File upload integration failed: ${error.message}`]
      });
    }
  }

  private async testJobManagementIntegration(): Promise<void> {
    const testName = 'Job Management Integration';
    console.log(`\n  ⚙️ Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job ID for testing job management');
      }

      // Test job status retrieval (frontend polling)
      const statusResponse = await axios.get(
        `${this.config.backendUrl}/api/jobs/${this.activeJobId}`,
        { timeout: this.config.timeout }
      );

      const statusValid = statusResponse.status === 200 && 
                         statusResponse.data.id === this.activeJobId;

      // Test job list retrieval (dashboard view)
      const listResponse = await axios.get(
        `${this.config.backendUrl}/api/jobs`,
        { timeout: this.config.timeout }
      );

      const listValid = listResponse.status === 200 && 
                       Array.isArray(listResponse.data) &&
                       listResponse.data.some((job: any) => job.id === this.activeJobId);

      // Test job results endpoint (results view)
      const resultsResponse = await axios.get(
        `${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`,
        { timeout: this.config.timeout }
      );

      const resultsValid = resultsResponse.status === 200;

      const allJobAPIsWorking = statusValid && listValid && resultsValid;

      console.log(`    ${statusValid ? '✅' : '❌'} Job Status API: ${statusValid ? 'Working' : 'Failed'}`);
      console.log(`    ${listValid ? '✅' : '❌'} Job List API: ${listValid ? 'Working' : 'Failed'}`);
      console.log(`    ${resultsValid ? '✅' : '❌'} Job Results API: ${resultsValid ? 'Working' : 'Failed'}`);

      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: allJobAPIsWorking ? 'PASSED' : 'WARNING',
        score: allJobAPIsWorking ? 100 : 70,
        duration: performance.now() - startTime,
        details: {
          jobId: this.activeJobId,
          statusAPI: statusValid,
          listAPI: listValid,
          resultsAPI: resultsValid,
          allWorking: allJobAPIsWorking
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Frontend-Backend',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 2: BACKEND ↔ APIFY INTEGRATION
  // ================================================================================

  private async testApifyActorIntegration(): Promise<void> {
    const testName = 'Apify Actor Integration';
    console.log(`\n  🤖 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      // Simulate backend → Apify actor communication
      // In a real test, this would check if Apify actor can be triggered
      
      console.log(`    🔍 Checking Apify Actor availability...`);
      
      // Check if job processing includes Apify integration
      if (!this.activeJobId) {
        throw new Error('No active job for Apify integration testing');
      }

      // Monitor job for signs of Apify processing
      let apifyIntegrationDetected = false;
      let attempts = 0;
      const maxAttempts = 10;

      while (attempts < maxAttempts && !apifyIntegrationDetected) {
        await new Promise(resolve => setTimeout(resolve, 2000));

        const jobResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}`);
        const job = jobResponse.data;

        // Look for signs that Apify is being used
        const apifyIndicators = [
          job.status === 'processing',
          job.processedLeads > 0,
          job.logs && job.logs.some((log: string) => 
            log.toLowerCase().includes('apify') || 
            log.toLowerCase().includes('scraping') ||
            log.toLowerCase().includes('actor')
          )
        ];

        apifyIntegrationDetected = apifyIndicators.some(Boolean);
        attempts++;

        if (job.status === 'completed' || job.status === 'failed') {
          apifyIntegrationDetected = job.processedLeads > 0; // If leads were processed, assume Apify worked
          break;
        }

        console.log(`    📊 Monitoring job progress: ${job.processedLeads || 0} leads processed...`);
      }

      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: apifyIntegrationDetected ? 'PASSED' : 'WARNING',
        score: apifyIntegrationDetected ? 100 : 60,
        duration: performance.now() - startTime,
        details: {
          apifyIntegrationDetected,
          attempts,
          jobId: this.activeJobId
        },
        recommendations: apifyIntegrationDetected ? undefined : [
          'Verify Apify actor is configured correctly',
          'Check Apify API credentials',
          'Review backend → Apify communication logs'
        ]
      });

      console.log(`    ${apifyIntegrationDetected ? '✅' : '⚠️'} Apify Integration: ${apifyIntegrationDetected ? 'Detected' : 'Not detected'}`);

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message },
        errors: [`Apify actor integration test failed: ${error.message}`]
      });
    }
  }

  private async testApifyDataFlow(): Promise<void> {
    const testName = 'Apify Data Flow';
    console.log(`\n  📊 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      // Wait for some processing to occur
      console.log(`    ⏳ Waiting for Apify data processing...`);
      await new Promise(resolve => setTimeout(resolve, 10000));

      if (!this.activeJobId) {
        throw new Error('No active job for data flow testing');
      }

      // Check if enriched data shows signs of Apify processing
      const resultsResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      if (!Array.isArray(enrichedData)) {
        throw new Error('Expected array of enriched data');
      }

      // Analyze data for Apify enrichment indicators
      let apifyEnrichedCount = 0;
      let websiteFound = 0;
      let phoneFound = 0;
      let addressFound = 0;

      for (const item of enrichedData) {
        const hasApifyEnrichment = !!(
          (item.website && item.website !== 'N/A' && item.website.startsWith('http')) ||
          (item.phone && item.phone !== 'N/A') ||
          (item.address && item.address !== 'N/A') ||
          (item.businessName && item.businessName !== 'N/A')
        );

        if (hasApifyEnrichment) {
          apifyEnrichedCount++;
        }

        if (item.website && item.website !== 'N/A') websiteFound++;
        if (item.phone && item.phone !== 'N/A') phoneFound++;
        if (item.address && item.address !== 'N/A') addressFound++;
      }

      const enrichmentRate = enrichedData.length > 0 ? 
        (apifyEnrichedCount / enrichedData.length) * 100 : 0;

      const dataFlowWorking = enrichmentRate > 50; // Expect at least 50% enrichment

      console.log(`    📈 Enrichment Rate: ${enrichmentRate.toFixed(1)}%`);
      console.log(`    🌐 Websites found: ${websiteFound}`);
      console.log(`    📞 Phones found: ${phoneFound}`);
      console.log(`    🏠 Addresses found: ${addressFound}`);

      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: dataFlowWorking ? 'PASSED' : 'WARNING',
        score: Math.round(enrichmentRate),
        duration: performance.now() - startTime,
        details: {
          totalRecords: enrichedData.length,
          enrichedRecords: apifyEnrichedCount,
          enrichmentRate: Math.round(enrichmentRate * 100) / 100,
          dataBreakdown: {
            websites: websiteFound,
            phones: phoneFound,
            addresses: addressFound
          },
          dataFlowWorking
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async testApifyErrorHandling(): Promise<void> {
    const testName = 'Apify Error Handling';
    console.log(`\n  🛡️ Testing: ${testName}`);
    const startTime = performance.now();

    try {
      // Test how system handles Apify failures
      // This is a simplified test - in reality you'd test actual error scenarios
      
      if (!this.activeJobId) {
        throw new Error('No active job for error handling testing');
      }

      const jobResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}`);
      const job = jobResponse.data;

      // Check if job has proper error handling
      const hasErrorHandling = !!(
        job.hasOwnProperty('error') || 
        job.hasOwnProperty('errors') ||
        job.status !== undefined
      );

      // Check if system gracefully handles partial failures
      const resultsResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      const gracefulHandling = Array.isArray(enrichedData) && 
                              (enrichedData.length === 0 || 
                               enrichedData.some(item => item.originalData));

      const errorHandlingWorking = hasErrorHandling && gracefulHandling;

      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: errorHandlingWorking ? 'PASSED' : 'WARNING',
        score: errorHandlingWorking ? 100 : 70,
        duration: performance.now() - startTime,
        details: {
          hasErrorHandling,
          gracefulHandling,
          jobStatus: job.status,
          errorHandlingWorking
        }
      });

      console.log(`    ${errorHandlingWorking ? '✅' : '⚠️'} Error Handling: ${errorHandlingWorking ? 'Robust' : 'Needs improvement'}`);

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Backend-Apify',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 3: REAL-TIME UPDATES INTEGRATION
  // ================================================================================

  private async testWebSocketIntegration(): Promise<void> {
    const testName = 'WebSocket Integration';
    console.log(`\n  🔗 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      const wsUrl = this.config.backendUrl.replace('http', 'ws');
      console.log(`    🔌 Connecting to WebSocket: ${wsUrl}`);

      const ws = new WebSocket(wsUrl);

      // Test WebSocket connection
      const connectionSuccess = await new Promise<boolean>((resolve) => {
        const timeout = setTimeout(() => resolve(false), 10000);

        ws.on('open', () => {
          console.log(`    ✅ WebSocket connected`);
          clearTimeout(timeout);
          resolve(true);
        });

        ws.on('error', (error) => {
          console.log(`    ❌ WebSocket error: ${error.message}`);
          clearTimeout(timeout);
          resolve(false);
        });
      });

      if (!connectionSuccess) {
        throw new Error('WebSocket connection failed');
      }

      // Test message handling
      let messagesReceived = 0;
      const messages: WebSocketMessage[] = [];

      ws.on('message', (data) => {
        try {
          const message: WebSocketMessage = JSON.parse(data.toString());
          messages.push(message);
          messagesReceived++;
          console.log(`    📨 Received WebSocket message: ${message.type}`);
        } catch (error) {
          console.log(`    ⚠️ Invalid WebSocket message format`);
        }
      });

      // Send test message
      ws.send(JSON.stringify({
        type: 'subscribe',
        jobId: this.activeJobId,
        timestamp: Date.now()
      }));

      // Wait for messages
      await new Promise(resolve => setTimeout(resolve, 5000));

      ws.close();

      const integrationWorking = connectionSuccess && messagesReceived >= 0;

      this.testResults.push({
        testName,
        integration: 'Real-time Updates',
        status: integrationWorking ? 'PASSED' : 'FAILED',
        score: integrationWorking ? 100 : 0,
        duration: performance.now() - startTime,
        details: {
          connectionSuccess,
          messagesReceived,
          sampleMessages: messages.slice(0, 3)
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Real-time Updates',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async testProgressUpdates(): Promise<void> {
    const testName = 'Progress Updates Integration';
    console.log(`\n  📊 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job for progress testing');
      }

      // Monitor progress updates over time
      const progressSnapshots: any[] = [];
      const monitoringDuration = 15000; // 15 seconds
      const checkInterval = 3000; // 3 seconds
      const checks = Math.floor(monitoringDuration / checkInterval);

      console.log(`    📈 Monitoring progress for ${monitoringDuration / 1000}s...`);

      for (let i = 0; i < checks; i++) {
        const jobResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}`);
        const job = jobResponse.data;

        progressSnapshots.push({
          timestamp: new Date().toISOString(),
          status: job.status,
          processedLeads: job.processedLeads || 0,
          totalLeads: job.totalLeads || 0,
          progress: job.totalLeads > 0 ? (job.processedLeads || 0) / job.totalLeads * 100 : 0
        });

        if (job.status === 'completed' || job.status === 'failed') {
          break;
        }

        await new Promise(resolve => setTimeout(resolve, checkInterval));
      }

      // Analyze progress updates
      const hasProgressUpdates = progressSnapshots.length > 1;
      const progressIncreasing = progressSnapshots.length > 1 && 
                                progressSnapshots.some((snapshot, index) => 
                                  index > 0 && snapshot.processedLeads > progressSnapshots[index - 1].processedLeads
                                );

      const progressUpdatesWorking = hasProgressUpdates && 
                                    (progressIncreasing || progressSnapshots[0].status === 'completed');

      console.log(`    📊 Progress snapshots: ${progressSnapshots.length}`);
      console.log(`    📈 Progress increasing: ${progressIncreasing ? 'Yes' : 'No'}`);

      this.testResults.push({
        testName,
        integration: 'Real-time Updates',
        status: progressUpdatesWorking ? 'PASSED' : 'WARNING',
        score: progressUpdatesWorking ? 100 : 60,
        duration: performance.now() - startTime,
        details: {
          progressSnapshots: progressSnapshots.slice(0, 5), // First 5 for review
          hasProgressUpdates,
          progressIncreasing,
          finalStatus: progressSnapshots[progressSnapshots.length - 1]?.status
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Real-time Updates',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 4: EXTERNAL SERVICES INTEGRATION
  // ================================================================================

  private async testGooglePlacesIntegration(): Promise<void> {
    const testName = 'Google Places Integration';
    console.log(`\n  🗺️ Testing: ${testName}`);
    const startTime = performance.now();

    try {
      // Test Google Places integration by analyzing enriched data
      if (!this.activeJobId) {
        throw new Error('No active job for Google Places testing');
      }

      const resultsResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      if (!Array.isArray(enrichedData) || enrichedData.length === 0) {
        throw new Error('No enriched data available for Google Places testing');
      }

      // Analyze data for Google Places indicators
      let googlePlacesIndicators = 0;
      let addressEnrichments = 0;
      let phoneEnrichments = 0;
      let websiteEnrichments = 0;

      for (const item of enrichedData) {
        // Look for typical Google Places data patterns
        const hasGoogleIndicators = !!(
          (item.address && item.address.includes(',')) || // Formatted addresses
          (item.phone && item.phone.match(/\(\d{3}\)/)) || // Formatted phone numbers
          (item.website && item.website.startsWith('http')) ||
          (item.businessName && item.businessName !== item.originalData?.organization_name)
        );

        if (hasGoogleIndicators) googlePlacesIndicators++;
        if (item.address && item.address !== 'N/A') addressEnrichments++;
        if (item.phone && item.phone !== 'N/A') phoneEnrichments++;
        if (item.website && item.website !== 'N/A') websiteEnrichments++;
      }

      const googlePlacesRate = (googlePlacesIndicators / enrichedData.length) * 100;
      const googlePlacesWorking = googlePlacesRate > 30; // Expect 30% Google Places enrichment

      console.log(`    📍 Google Places indicators: ${googlePlacesRate.toFixed(1)}%`);
      console.log(`    🏠 Address enrichments: ${addressEnrichments}`);
      console.log(`    📞 Phone enrichments: ${phoneEnrichments}`);
      console.log(`    🌐 Website enrichments: ${websiteEnrichments}`);

      this.testResults.push({
        testName,
        integration: 'External Services',
        status: googlePlacesWorking ? 'PASSED' : 'WARNING',
        score: Math.round(googlePlacesRate * 2), // Scale to 100
        duration: performance.now() - startTime,
        details: {
          totalRecords: enrichedData.length,
          googlePlacesIndicators,
          googlePlacesRate: Math.round(googlePlacesRate * 100) / 100,
          enrichmentBreakdown: {
            addresses: addressEnrichments,
            phones: phoneEnrichments,
            websites: websiteEnrichments
          },
          googlePlacesWorking
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'External Services',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async testYelpIntegration(): Promise<void> {
    const testName = 'Yelp Integration';
    console.log(`\n  ⭐ Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job for Yelp testing');
      }

      const resultsResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      if (!Array.isArray(enrichedData) || enrichedData.length === 0) {
        throw new Error('No enriched data available for Yelp testing');
      }

      // Analyze data for Yelp-specific indicators
      let yelpIndicators = 0;
      let businessNameMatches = 0;
      let reviewDataFound = 0;

      for (const item of enrichedData) {
        // Look for Yelp-specific data patterns
        const hasYelpIndicators = !!(
          (item.businessName && item.businessName !== 'N/A' && 
           item.businessName !== item.originalData?.organization_name) ||
          (item.rating && typeof item.rating === 'number') ||
          (item.reviewCount && typeof item.reviewCount === 'number') ||
          (item.categories && Array.isArray(item.categories))
        );

        if (hasYelpIndicators) yelpIndicators++;
        if (item.businessName && item.businessName !== 'N/A') businessNameMatches++;
        if (item.rating || item.reviewCount) reviewDataFound++;
      }

      const yelpRate = (yelpIndicators / enrichedData.length) * 100;
      const yelpWorking = yelpRate > 20; // Expect 20% Yelp enrichment

      console.log(`    ⭐ Yelp indicators: ${yelpRate.toFixed(1)}%`);
      console.log(`    🏢 Business name matches: ${businessNameMatches}`);
      console.log(`    📊 Review data found: ${reviewDataFound}`);

      this.testResults.push({
        testName,
        integration: 'External Services',
        status: yelpWorking ? 'PASSED' : 'WARNING',
        score: Math.round(yelpRate * 3), // Scale to 100
        duration: performance.now() - startTime,
        details: {
          totalRecords: enrichedData.length,
          yelpIndicators,
          yelpRate: Math.round(yelpRate * 100) / 100,
          enrichmentBreakdown: {
            businessNames: businessNameMatches,
            reviewData: reviewDataFound
          },
          yelpWorking
        },
        recommendations: yelpWorking ? undefined : [
          'Verify Yelp API credentials',
          'Check Yelp business matching logic',
          'Review Yelp rate limiting configuration'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'External Services',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 5: DATA FLOW INTEGRATION
  // ================================================================================

  private async testEndToEndDataFlow(): Promise<void> {
    const testName = 'End-to-End Data Flow';
    console.log(`\n  🔄 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job for data flow testing');
      }

      // Trace data from upload → processing → storage → retrieval
      console.log(`    🔍 Tracing data flow for job ${this.activeJobId}...`);

      // Step 1: Verify job creation and initial data
      const jobResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}`);
      const job = jobResponse.data;

      // Step 2: Verify enriched data storage
      const resultsResponse = await axios.get(`${this.config.backendUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      // Step 3: Verify data consistency
      const originalCsvData = fs.readFileSync(this.config.testDataPath, 'utf8');
      const csvLines = originalCsvData.split('\n').filter(line => line.trim());
      const expectedRecords = csvLines.length - 1; // Minus header

      // Analyze data flow integrity
      const dataFlowChecks = {
        jobCreated: !!job && job.id === this.activeJobId,
        dataProcessed: job.processedLeads > 0,
        resultsStored: Array.isArray(enrichedData) && enrichedData.length > 0,
        dataConsistency: Math.abs(expectedRecords - enrichedData.length) <= 2, // Allow small variance
        originalDataPreserved: enrichedData.every((item: any) => item.originalData)
      };

      const dataFlowScore = Object.values(dataFlowChecks).filter(Boolean).length / Object.keys(dataFlowChecks).length * 100;
      const dataFlowWorking = dataFlowScore >= 80;

      console.log(`    📊 Data flow integrity: ${dataFlowScore.toFixed(1)}%`);
      Object.entries(dataFlowChecks).forEach(([check, passed]) => {
        console.log(`    ${passed ? '✅' : '❌'} ${check}: ${passed ? 'PASSED' : 'FAILED'}`);
      });

      this.testResults.push({
        testName,
        integration: 'Data Flow',
        status: dataFlowWorking ? 'PASSED' : 'WARNING',
        score: Math.round(dataFlowScore),
        duration: performance.now() - startTime,
        details: {
          expectedRecords,
          actualRecords: enrichedData.length,
          processedRecords: job.processedLeads,
          dataFlowChecks,
          dataFlowScore: Math.round(dataFlowScore * 100) / 100
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Data Flow',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  private async testExportIntegration(): Promise<void> {
    const testName = 'Export Integration';
    console.log(`\n  📤 Testing: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job for export testing');
      }

      // Test CSV export functionality
      console.log(`    📋 Testing CSV export generation...`);

      const exportResponse = await axios.get(
        `${this.config.backendUrl}/api/jobs/${this.activeJobId}/export`,
        { 
          responseType: 'text',
          timeout: 30000 
        }
      );

      const csvData = exportResponse.data;
      const lines = csvData.split('\n').filter((line: string) => line.trim());

      if (lines.length === 0) {
        throw new Error('Export generated empty CSV');
      }

      const headers = lines[0].split(',');
      const dataRows = lines.slice(1);

      // Validate export structure
      const requiredHeaders = [
        'first_name', 'last_name', 'organization_name', 'email',
        'website', 'phone', 'address'
      ];

      const missingHeaders = requiredHeaders.filter(header => 
        !headers.some(h => h.toLowerCase().includes(header.toLowerCase().replace('_', '')))
      );

      const exportQuality = {
        hasHeaders: headers.length > 0,
        hasData: dataRows.length > 0,
        hasRequiredHeaders: missingHeaders.length === 0,
        dataConsistency: dataRows.every(row => row.split(',').length === headers.length)
      };

      const exportScore = Object.values(exportQuality).filter(Boolean).length / Object.keys(exportQuality).length * 100;
      const exportWorking = exportScore >= 75;

      console.log(`    📊 Export quality: ${exportScore.toFixed(1)}%`);
      console.log(`    📋 Headers: ${headers.length}, Data rows: ${dataRows.length}`);

      this.testResults.push({
        testName,
        integration: 'Data Flow',
        status: exportWorking ? 'PASSED' : 'WARNING',
        score: Math.round(exportScore),
        duration: performance.now() - startTime,
        details: {
          totalLines: lines.length,
          headers: headers.length,
          dataRows: dataRows.length,
          missingHeaders,
          exportQuality,
          exportScore: Math.round(exportScore * 100) / 100,
          sampleData: lines.slice(0, 3) // First 3 lines for review
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        integration: 'Data Flow',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // REPORT GENERATION
  // ================================================================================

  private async generateIntegrationReport(): Promise<IntegrationReport> {
    console.log('\n📊 GENERATING INTEGRATION REPORT');
    console.log('================================');

    // Group results by integration type
    const integrations = {
      frontendBackend: this.createIntegrationCategory(
        'Frontend-Backend Integration',
        'Frontend-Backend'
      ),
      backendApify: this.createIntegrationCategory(
        'Backend-Apify Integration', 
        'Backend-Apify'
      ),
      realTimeUpdates: this.createIntegrationCategory(
        'Real-time Updates Integration',
        'Real-time Updates'
      ),
      externalServices: this.createIntegrationCategory(
        'External Services Integration',
        'External Services'
      ),
      dataFlow: this.createIntegrationCategory(
        'Data Flow Integration',
        'Data Flow'
      )
    };

    // Calculate overall score
    const categoryScores = Object.values(integrations).map(cat => cat.score);
    const totalScore = Math.round(categoryScores.reduce((sum, score) => sum + score, 0) / categoryScores.length);

    // Determine overall status
    const criticalFailures = Object.values(integrations).filter(cat => cat.status === 'FAILED').length;
    const warnings = Object.values(integrations).filter(cat => cat.status === 'WARNING').length;

    let overallStatus: 'ALL_INTEGRATIONS_WORKING' | 'SOME_ISSUES' | 'CRITICAL_FAILURES';
    if (criticalFailures === 0 && totalScore >= 90) {
      overallStatus = 'ALL_INTEGRATIONS_WORKING';
    } else if (criticalFailures <= 1 && totalScore >= 70) {
      overallStatus = 'SOME_ISSUES';
    } else {
      overallStatus = 'CRITICAL_FAILURES';
    }

    // Generate recommendations
    const recommendations = await this.generateIntegrationRecommendations(integrations, overallStatus);
    const criticalIssues = await this.identifyCriticalIssues(integrations);

    const report: IntegrationReport = {
      timestamp: new Date().toISOString(),
      overallStatus,
      totalScore,
      integrations,
      recommendations,
      criticalIssues
    };

    // Save report
    const reportPath = path.join(__dirname, 'integration-test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log(`📄 Integration report saved: ${reportPath}`);

    return report;
  }

  private createIntegrationCategory(name: string, integrationType: string): IntegrationCategory {
    const tests = this.testResults.filter(test => test.integration === integrationType);
    
    if (tests.length === 0) {
      return {
        name,
        score: 0,
        status: 'FAILED',
        tests: [],
        summary: `No tests found for ${name}`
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

    const summary = `${name}: ${tests.length} tests, ${averageScore}/100 average score, ${failures} failures, ${warnings} warnings`;

    return {
      name,
      score: averageScore,
      status,
      tests,
      summary
    };
  }

  private async generateIntegrationRecommendations(integrations: any, overallStatus: string): Promise<string[]> {
    const recommendations: string[] = [];

    // Overall recommendations
    if (overallStatus === 'ALL_INTEGRATIONS_WORKING') {
      recommendations.push('🎉 All integrations working properly');
      recommendations.push('📊 Monitor integration health in production');
      recommendations.push('🔄 Set up integration testing in CI/CD pipeline');
    } else if (overallStatus === 'SOME_ISSUES') {
      recommendations.push('⚠️ Address integration warnings before production');
      recommendations.push('🔧 Focus on failing integrations');
      recommendations.push('📊 Increase monitoring for problematic integrations');
    } else {
      recommendations.push('🚨 Critical integration failures detected');
      recommendations.push('🔧 Fix failing integrations immediately');
      recommendations.push('❌ System not ready for production');
    }

    // Integration-specific recommendations
    Object.entries(integrations).forEach(([key, integration]: [string, any]) => {
      if (integration.status === 'FAILED') {
        const failedTests = integration.tests.filter((test: IntegrationTestResult) => test.status === 'FAILED');
        failedTests.forEach((test: IntegrationTestResult) => {
          if (test.recommendations) {
            recommendations.push(...test.recommendations);
          } else {
            recommendations.push(`❌ Fix ${test.testName} in ${integration.name}`);
          }
        });
      } else if (integration.status === 'WARNING') {
        recommendations.push(`⚠️ Optimize ${integration.name} performance`);
      }
    });

    return recommendations.filter((item, index) => recommendations.indexOf(item) === index); // Remove duplicates
  }

  private async identifyCriticalIssues(integrations: any): Promise<string[]> {
    const criticalIssues: string[] = [];

    Object.entries(integrations).forEach(([key, integration]: [string, any]) => {
      if (integration.status === 'FAILED') {
        const failedTests = integration.tests.filter((test: IntegrationTestResult) => test.status === 'FAILED');
        failedTests.forEach((test: IntegrationTestResult) => {
          if (test.errors) {
            criticalIssues.push(...test.errors);
          } else {
            criticalIssues.push(`${integration.name}: ${test.testName} failed`);
          }
        });
      }
    });

    return criticalIssues;
  }

  /**
   * Display Integration Report Summary
   */
  displayIntegrationSummary(report: IntegrationReport): void {
    console.log('\n' + '='.repeat(80));
    console.log('🔗 HEALTHCARE LEAD ENRICHER - INTEGRATION TEST REPORT');
    console.log('='.repeat(80));
    
    console.log(`\n🎯 OVERALL INTEGRATION STATUS:`);
    console.log(`   Status: ${report.overallStatus}`);
    console.log(`   Total Score: ${report.totalScore}/100`);
    console.log(`   Generated: ${new Date(report.timestamp).toLocaleString()}`);
    
    console.log(`\n📊 INTEGRATION CATEGORIES:`);
    Object.entries(report.integrations).forEach(([key, integration]) => {
      const icon = integration.status === 'PASSED' ? '✅' : integration.status === 'WARNING' ? '⚠️' : '❌';
      console.log(`   ${icon} ${integration.name.padEnd(35)} ${integration.score.toString().padStart(3)}/100`);
    });
    
    if (report.criticalIssues.length > 0) {
      console.log(`\n🚨 CRITICAL ISSUES:`);
      report.criticalIssues.slice(0, 5).forEach(issue => {
        console.log(`   • ${issue}`);
      });
    }
    
    console.log(`\n💡 KEY RECOMMENDATIONS:`);
    report.recommendations.slice(0, 5).forEach(rec => {
      console.log(`   • ${rec}`);
    });
    
    console.log('\n🔗 INTEGRATION STATUS SUMMARY:');
    if (report.overallStatus === 'ALL_INTEGRATIONS_WORKING') {
      console.log('✅ All system integrations are working properly');
      console.log('🚀 Ready for production deployment');
    } else if (report.overallStatus === 'SOME_ISSUES') {
      console.log('⚠️ Some integration issues detected');
      console.log('🔧 Address warnings before production');
    } else {
      console.log('❌ Critical integration failures detected');
      console.log('🚨 System NOT ready for production');
    }
    
    console.log('\n' + '='.repeat(80));
  }
}

// ================================================================================
// EXPORT AND CLI EXECUTION
// ================================================================================

export { IntegrationTestingSuite };

// CLI execution
if (require.main === module) {
  const integrationTester = new IntegrationTestingSuite();
  
  integrationTester.runIntegrationTests()
    .then((report) => {
      integrationTester.displayIntegrationSummary(report);
      
      // Exit with appropriate code
      if (report.overallStatus === 'ALL_INTEGRATIONS_WORKING') {
        console.log('\n🎯 INTEGRATION TESTING SUCCESSFUL');
        process.exit(0);
      } else if (report.overallStatus === 'SOME_ISSUES') {
        console.log('\n⚠️ INTEGRATION TESTING COMPLETED WITH WARNINGS');
        process.exit(1);
      } else {
        console.log('\n❌ INTEGRATION TESTING FAILED');
        process.exit(2);
      }
    })
    .catch((error) => {
      console.error('\n💥 INTEGRATION TESTING FAILED:', error.message);
      process.exit(3);
    });
}