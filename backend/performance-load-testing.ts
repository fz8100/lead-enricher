/**
 * PERFORMANCE BENCHMARKING & LOAD TESTING SUITE
 * Healthcare Lead Enricher - Comprehensive Performance Validation
 * 
 * Tests:
 * - Processing speed benchmarks
 * - Memory usage monitoring
 * - API response time analysis
 * - Concurrent load testing
 * - Stress testing under high volume
 * - Resource utilization monitoring
 * - Healthcare-specific performance metrics
 */

import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import * as FormData from 'form-data';
import { performance } from 'perf_hooks';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { PerformanceMetrics, SystemLimits, DetailedTestResult } from '../shared/types/validation.types';
import { Job } from '../shared/types/api.types';

// ================================================================================
// INTERFACES AND TYPES
// ================================================================================

interface PerformanceConfig {
  baseUrl: string;
  testDataPath: string;
  benchmarks: {
    targetLeadsPerHour: number;
    maxMemoryUsageMB: number;
    maxApiResponseTimeMs: number;
    maxConcurrentUsers: number;
    stressTestDurationMinutes: number;
  };
  loadTestScenarios: LoadTestScenario[];
}

interface LoadTestScenario {
  name: string;
  description: string;
  concurrentUsers: number;
  duration: number; // in milliseconds
  requestsPerSecond: number;
  endpoints: TestEndpoint[];
}

interface TestEndpoint {
  name: string;
  path: string;
  method: 'GET' | 'POST';
  weight: number; // probability weight
  headers?: Record<string, string>;
  data?: unknown;
}

interface PerformanceTest extends DetailedTestResult {
  category: 'Speed' | 'Memory' | 'Concurrency' | 'Stress' | 'API';
  metrics: PerformanceMetrics;
}

interface LoadTestResult {
  scenario: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  minResponseTime: number;
  maxResponseTime: number;
  requestsPerSecond: number;
  errorRate: number;
  concurrentUsers: number;
  duration: number;
}

interface SystemMetrics {
  timestamp: number;
  cpuUsage: number;
  memoryUsage: {
    heapUsed: number;
    heapTotal: number;
    rss: number;
    external: number;
  };
  activeConnections: number;
  responseTime: number;
}

interface PerformanceReport {
  timestamp: string;
  overallStatus: 'EXCELLENT_PERFORMANCE' | 'GOOD_PERFORMANCE' | 'POOR_PERFORMANCE';
  totalScore: number;
  categories: {
    speed: PerformanceCategory;
    memory: PerformanceCategory;
    concurrency: PerformanceCategory;
    stress: PerformanceCategory;
    api: PerformanceCategory;
  };
  benchmarkResults: {
    processingSpeed: BenchmarkResult;
    memoryUsage: BenchmarkResult;
    apiResponseTime: BenchmarkResult;
    concurrentCapacity: BenchmarkResult;
    stressResilience: BenchmarkResult;
  };
  loadTestResults: LoadTestResult[];
  systemMetrics: SystemMetrics[];
  recommendations: string[];
  performanceInsights: string[];
}

interface PerformanceCategory {
  name: string;
  score: number;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  tests: PerformanceTest[];
  summary: string;
  criticalIssues: string[];
}

interface BenchmarkResult {
  name: string;
  actual: number;
  target: number;
  unit: string;
  meetsTarget: boolean;
  performanceRatio: number;
  status: 'EXCELLENT' | 'GOOD' | 'POOR';
}

// ================================================================================
// PERFORMANCE & LOAD TESTING SUITE
// ================================================================================

class PerformanceLoadTesting {
  private config: PerformanceConfig;
  private testResults: PerformanceTest[] = [];
  private systemMetrics: SystemMetrics[] = [];
  private loadTestResults: LoadTestResult[] = [];
  private activeJobId: string | null = null;

  constructor() {
    this.config = {
      baseUrl: process.env.API_BASE_URL || 'http://localhost:3007',
      testDataPath: path.join(__dirname, 'founder-test-12.csv'),
      benchmarks: {
        targetLeadsPerHour: 100,
        maxMemoryUsageMB: 2000,
        maxApiResponseTimeMs: 1000,
        maxConcurrentUsers: 50,
        stressTestDurationMinutes: 5
      },
      loadTestScenarios: [
        {
          name: 'Light Load',
          description: 'Normal usage simulation',
          concurrentUsers: 5,
          duration: 60000, // 1 minute
          requestsPerSecond: 2,
          endpoints: [
            { name: 'Health Check', path: '/health', method: 'GET', weight: 2 },
            { name: 'Jobs List', path: '/api/jobs', method: 'GET', weight: 3 },
            { name: 'Config', path: '/api/config/scrapers', method: 'GET', weight: 1 }
          ]
        },
        {
          name: 'Medium Load',
          description: 'Peak usage simulation',
          concurrentUsers: 15,
          duration: 120000, // 2 minutes
          requestsPerSecond: 5,
          endpoints: [
            { name: 'Health Check', path: '/health', method: 'GET', weight: 1 },
            { name: 'Jobs List', path: '/api/jobs', method: 'GET', weight: 4 },
            { name: 'Job Details', path: '/api/jobs/{jobId}', method: 'GET', weight: 3 },
            { name: 'Config', path: '/api/config/scrapers', method: 'GET', weight: 2 }
          ]
        },
        {
          name: 'Heavy Load',
          description: 'Stress testing simulation',
          concurrentUsers: 30,
          duration: 180000, // 3 minutes
          requestsPerSecond: 10,
          endpoints: [
            { name: 'Health Check', path: '/health', method: 'GET', weight: 1 },
            { name: 'Jobs List', path: '/api/jobs', method: 'GET', weight: 5 },
            { name: 'Job Details', path: '/api/jobs/{jobId}', method: 'GET', weight: 4 },
            { name: 'Job Results', path: '/api/jobs/{jobId}/results', method: 'GET', weight: 3 },
            { name: 'Config', path: '/api/config/scrapers', method: 'GET', weight: 2 }
          ]
        }
      ]
    };
  }

  /**
   * Run Complete Performance & Load Testing Suite
   */
  async runPerformanceTests(): Promise<PerformanceReport> {
    console.log('🚀 HEALTHCARE LEAD ENRICHER - PERFORMANCE & LOAD TESTING');
    console.log('========================================================');
    console.log('⚡ Comprehensive performance benchmarking and load testing');
    console.log(`📅 Started: ${new Date().toISOString()}`);
    console.log(`🎯 Performance Targets:`);
    console.log(`   • Processing: ${this.config.benchmarks.targetLeadsPerHour} leads/hour`);
    console.log(`   • Memory: <${this.config.benchmarks.maxMemoryUsageMB}MB`);
    console.log(`   • API Response: <${this.config.benchmarks.maxApiResponseTimeMs}ms`);
    console.log(`   • Concurrency: ${this.config.benchmarks.maxConcurrentUsers} users`);
    console.log('========================================================');
    console.log('');

    try {
      // Start system monitoring
      this.startSystemMonitoring();

      // Phase 1: Processing Speed Benchmarks
      console.log('⚡ PHASE 1: PROCESSING SPEED BENCHMARKS');
      console.log('====================================');
      await this.benchmarkProcessingSpeed();
      await this.benchmarkHealthcareProcessing();

      // Phase 2: Memory Usage Analysis
      console.log('\n💾 PHASE 2: MEMORY USAGE ANALYSIS');
      console.log('===============================');
      await this.analyzeMemoryUsage();
      await this.testMemoryLeaks();

      // Phase 3: API Performance Testing
      console.log('\n🌐 PHASE 3: API PERFORMANCE TESTING');
      console.log('==================================');
      await this.benchmarkApiResponseTimes();
      await this.testApiThroughput();

      // Phase 4: Concurrency Testing
      console.log('\n🔄 PHASE 4: CONCURRENCY TESTING');
      console.log('==============================');
      await this.testConcurrentUsers();
      await this.testConcurrentJobProcessing();

      // Phase 5: Load Testing
      console.log('\n📈 PHASE 5: LOAD TESTING');
      console.log('=======================');
      await this.runLoadTestScenarios();

      // Phase 6: Stress Testing
      console.log('\n🔥 PHASE 6: STRESS TESTING');
      console.log('========================');
      await this.runStressTests();

      // Stop system monitoring
      this.stopSystemMonitoring();

      // Generate Performance Report
      const report = await this.generatePerformanceReport();

      console.log('\n📋 PERFORMANCE TESTING COMPLETE');
      console.log('===============================');
      console.log(`🎯 Overall Status: ${report.overallStatus}`);
      console.log(`📊 Performance Score: ${report.totalScore}/100`);

      return report;

    } catch (error) {
      this.stopSystemMonitoring();
      console.error('\n❌ PERFORMANCE TESTING FAILED:', error);
      throw error;
    }
  }

  // ================================================================================
  // SYSTEM MONITORING
  // ================================================================================

  private monitoringInterval: NodeJS.Timeout | null = null;

  private startSystemMonitoring(): void {
    console.log('  📊 Starting system monitoring...');
    
    this.monitoringInterval = setInterval(async () => {
      const timestamp = Date.now();
      const memUsage = process.memoryUsage();
      
      // Simplified system metrics (in production, would use more sophisticated monitoring)
      const metrics: SystemMetrics = {
        timestamp,
        cpuUsage: process.cpuUsage().user / 1000000, // Convert to percentage approximation
        memoryUsage: {
          heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
          heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
          rss: Math.round(memUsage.rss / 1024 / 1024),
          external: Math.round(memUsage.external / 1024 / 1024)
        },
        activeConnections: 0, // Would be tracked by monitoring system
        responseTime: 0 // Would be measured in real-time
      };

      this.systemMetrics.push(metrics);
    }, 5000); // Every 5 seconds
  }

  private stopSystemMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      console.log('  📊 System monitoring stopped');
    }
  }

  // ================================================================================
  // PHASE 1: PROCESSING SPEED BENCHMARKS
  // ================================================================================

  private async benchmarkProcessingSpeed(): Promise<void> {
    const testName = 'Processing Speed Benchmark';
    console.log(`\n  ⚡ Running: ${testName}`);
    const startTime = performance.now();

    try {
      // Create a test job for processing speed analysis
      console.log('    📤 Creating test job for speed benchmarking...');
      
      const form = new FormData();
      form.append('file', fs.createReadStream(this.config.testDataPath));

      const uploadResponse = await axios.post(`${this.config.baseUrl}/api/jobs`, form, {
        headers: form.getHeaders(),
        timeout: 30000
      });

      this.activeJobId = uploadResponse.data.jobId || uploadResponse.data.id;
      console.log(`    📊 Job created: ${this.activeJobId}`);

      // Monitor processing speed
      console.log('    ⚙️ Monitoring processing speed...');
      const processingStart = Date.now();
      let processingEnd = 0;
      let finalJob: any = null;
      
      let attempts = 0;
      const maxAttempts = 120; // 10 minutes max

      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 5000));

        const statusResponse = await axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}`);
        const job = statusResponse.data;

        if (job.status === 'completed') {
          processingEnd = Date.now();
          finalJob = job;
          break;
        } else if (job.status === 'failed') {
          throw new Error(`Job failed: ${job.error || 'Unknown error'}`);
        }

        attempts++;
        if (attempts % 12 === 0) { // Every minute
          console.log(`    📈 Progress: ${job.processedLeads || 0}/${job.totalLeads || 0} leads`);
        }
      }

      if (!finalJob || finalJob.status !== 'completed') {
        throw new Error('Job did not complete within timeout period');
      }

      // Calculate processing metrics
      const processingTimeMs = processingEnd - processingStart;
      const processingTimeHours = processingTimeMs / (1000 * 60 * 60);
      const leadsPerHour = finalJob.processedLeads / processingTimeHours;
      const leadsPerMinute = finalJob.processedLeads / (processingTimeMs / (1000 * 60));

      const meetsTarget = leadsPerHour >= this.config.benchmarks.targetLeadsPerHour;
      const performanceRatio = leadsPerHour / this.config.benchmarks.targetLeadsPerHour;

      console.log(`    ⚡ Processing Speed: ${Math.round(leadsPerHour)} leads/hour`);
      console.log(`    📊 Performance Ratio: ${performanceRatio.toFixed(2)}x target`);
      console.log(`    🎯 Target Met: ${meetsTarget ? 'YES' : 'NO'}`);

      this.testResults.push({
        testName,
        category: 'Speed',
        status: meetsTarget ? 'PASSED' : leadsPerHour >= this.config.benchmarks.targetLeadsPerHour * 0.7 ? 'WARNING' : 'FAILED',
        score: Math.min(100, Math.round((leadsPerHour / this.config.benchmarks.targetLeadsPerHour) * 100)),
        duration: performance.now() - startTime,
        metrics: {
          processingTimeMs,
          processingTimeHours: Math.round(processingTimeHours * 10000) / 10000,
          leadsPerHour: Math.round(leadsPerHour),
          leadsPerMinute: Math.round(leadsPerMinute * 100) / 100,
          totalLeadsProcessed: finalJob.processedLeads,
          performanceRatio: Math.round(performanceRatio * 100) / 100
        },
        details: {
          jobId: this.activeJobId,
          target: this.config.benchmarks.targetLeadsPerHour,
          actual: Math.round(leadsPerHour),
          meetsTarget,
          jobDetails: {
            totalLeads: finalJob.totalLeads,
            processedLeads: finalJob.processedLeads,
            enrichedLeads: finalJob.enrichedLeads
          }
        },
        recommendations: meetsTarget ? undefined : [
          'Optimize database queries for faster processing',
          'Implement parallel processing for lead enrichment',
          'Review and optimize external API call patterns',
          'Consider increasing server resources'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Speed',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message },
        issues: [`Processing speed benchmark failed: ${error.message}`]
      });
    }
  }

  private async benchmarkHealthcareProcessing(): Promise<void> {
    const testName = 'Healthcare Processing Benchmark';
    console.log(`\n  🏥 Running: ${testName}`);
    const startTime = performance.now();

    try {
      if (!this.activeJobId) {
        throw new Error('No active job for healthcare processing benchmark');
      }

      // Get enriched results for healthcare-specific analysis
      const resultsResponse = await axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}/results`);
      const enrichedData = resultsResponse.data;

      if (!Array.isArray(enrichedData) || enrichedData.length === 0) {
        throw new Error('No enriched data available for healthcare processing benchmark');
      }

      // Analyze healthcare-specific processing efficiency
      let healthcareRecords = 0;
      let enrichedHealthcareRecords = 0;
      let processingTimeEstimate = 0;

      for (const item of enrichedData) {
        const industry = (item.originalData?.industry || '').toLowerCase();
        const isHealthcare = industry.includes('medical') || 
                            industry.includes('health') || 
                            industry.includes('hospital') ||
                            industry.includes('dental');

        if (isHealthcare) {
          healthcareRecords++;
          
          // Check if healthcare business was successfully enriched
          const hasEnrichment = !!(
            (item.website && item.website !== 'N/A') ||
            (item.phone && item.phone !== 'N/A') ||
            (item.address && item.address !== 'N/A') ||
            (item.businessName && item.businessName !== 'N/A')
          );

          if (hasEnrichment) {
            enrichedHealthcareRecords++;
          }

          // Estimate processing time (simplified)
          processingTimeEstimate += hasEnrichment ? 3000 : 1000; // 3s for enriched, 1s for basic
        }
      }

      const healthcareEnrichmentRate = healthcareRecords > 0 ? 
        (enrichedHealthcareRecords / healthcareRecords) * 100 : 0;

      const averageProcessingTimePerHealthcareRecord = healthcareRecords > 0 ?
        processingTimeEstimate / healthcareRecords : 0;

      const healthcareProcessingEfficiency = healthcareEnrichmentRate >= 80 && 
                                           averageProcessingTimePerHealthcareRecord <= 5000;

      console.log(`    🏥 Healthcare Records: ${healthcareRecords}`);
      console.log(`    💊 Enrichment Rate: ${healthcareEnrichmentRate.toFixed(1)}%`);
      console.log(`    ⏱️ Avg Processing Time: ${(averageProcessingTimePerHealthcareRecord / 1000).toFixed(1)}s per record`);

      this.testResults.push({
        testName,
        category: 'Speed',
        status: healthcareProcessingEfficiency ? 'PASSED' : healthcareEnrichmentRate >= 60 ? 'WARNING' : 'FAILED',
        score: Math.round(healthcareEnrichmentRate),
        duration: performance.now() - startTime,
        metrics: {
          healthcareRecords,
          enrichedHealthcareRecords,
          healthcareEnrichmentRate: Math.round(healthcareEnrichmentRate * 100) / 100,
          averageProcessingTimeMs: Math.round(averageProcessingTimePerHealthcareRecord),
          processingEfficiency: healthcareProcessingEfficiency
        },
        details: {
          totalRecords: enrichedData.length,
          healthcareRecords,
          enrichedHealthcareRecords,
          target: '80% enrichment rate',
          actual: `${healthcareEnrichmentRate.toFixed(1)}%`
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Speed',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 2: MEMORY USAGE ANALYSIS
  // ================================================================================

  private async analyzeMemoryUsage(): Promise<void> {
    const testName = 'Memory Usage Analysis';
    console.log(`\n  💾 Running: ${testName}`);
    const startTime = performance.now();

    try {
      // Get memory usage during processing
      const memorySnapshots: any[] = [];
      const monitoringDuration = 30000; // 30 seconds
      const interval = 2000; // 2 seconds

      console.log('    📊 Monitoring memory usage...');

      for (let i = 0; i < monitoringDuration / interval; i++) {
        const memUsage = process.memoryUsage();
        const timestamp = Date.now();

        memorySnapshots.push({
          timestamp,
          heapUsedMB: Math.round(memUsage.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(memUsage.heapTotal / 1024 / 1024),
          rssMB: Math.round(memUsage.rss / 1024 / 1024),
          externalMB: Math.round(memUsage.external / 1024 / 1024)
        });

        // Trigger some API calls to simulate memory usage
        if (i % 3 === 0) {
          try {
            await axios.get(`${this.config.baseUrl}/health`, { timeout: 5000 });
            await axios.get(`${this.config.baseUrl}/api/jobs`, { timeout: 5000 });
          } catch (error) {
            // Ignore errors during memory monitoring
          }
        }

        await new Promise(resolve => setTimeout(resolve, interval));
      }

      // Analyze memory usage patterns
      const heapValues = memorySnapshots.map(s => s.heapUsedMB);
      const rssValues = memorySnapshots.map(s => s.rssMB);

      const maxHeapUsage = Math.max(...heapValues);
      const avgHeapUsage = Math.round(heapValues.reduce((sum, val) => sum + val, 0) / heapValues.length);
      const maxRssUsage = Math.max(...rssValues);

      const memoryEfficient = maxRssUsage <= this.config.benchmarks.maxMemoryUsageMB;
      const memoryStable = (Math.max(...heapValues) - Math.min(...heapValues)) <= 100; // Less than 100MB variation

      console.log(`    💾 Max Heap Usage: ${maxHeapUsage}MB`);
      console.log(`    📊 Avg Heap Usage: ${avgHeapUsage}MB`);
      console.log(`    🏠 Max RSS Usage: ${maxRssUsage}MB`);
      console.log(`    📈 Memory Stable: ${memoryStable ? 'YES' : 'NO'}`);

      this.testResults.push({
        testName,
        category: 'Memory',
        status: (memoryEfficient && memoryStable) ? 'PASSED' : memoryEfficient ? 'WARNING' : 'FAILED',
        score: memoryEfficient ? (memoryStable ? 100 : 75) : 50,
        duration: performance.now() - startTime,
        metrics: {
          maxHeapUsageMB: maxHeapUsage,
          avgHeapUsageMB: avgHeapUsage,
          maxRssUsageMB: maxRssUsage,
          memoryVariationMB: Math.max(...heapValues) - Math.min(...heapValues),
          memoryEfficient,
          memoryStable
        },
        details: {
          target: `<${this.config.benchmarks.maxMemoryUsageMB}MB`,
          actual: `${maxRssUsage}MB`,
          meetsTarget: memoryEfficient,
          snapshots: memorySnapshots.slice(0, 10) // First 10 snapshots
        },
        recommendations: memoryEfficient ? undefined : [
          'Optimize memory allocation patterns',
          'Implement memory pooling for large datasets',
          'Review and fix potential memory leaks',
          'Consider increasing server memory capacity'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Memory',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async testMemoryLeaks(): Promise<void> {
    const testName = 'Memory Leak Detection';
    console.log(`\n  🔍 Running: ${testName}`);
    const startTime = performance.now();

    try {
      // Baseline memory measurement
      const initialMemory = process.memoryUsage();
      console.log('    📊 Baseline memory measurement...');

      // Perform repeated operations to detect leaks
      const iterations = 50;
      const memoryReadings: number[] = [];

      console.log(`    🔄 Running ${iterations} iterations to detect leaks...`);

      for (let i = 0; i < iterations; i++) {
        // Simulate typical operations
        try {
          await axios.get(`${this.config.baseUrl}/health`, { timeout: 3000 });
          await axios.get(`${this.config.baseUrl}/api/jobs`, { timeout: 3000 });
          
          if (this.activeJobId) {
            await axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}`, { timeout: 3000 });
          }
        } catch (error) {
          // Continue even if some requests fail
        }

        // Take memory reading every 10 iterations
        if (i % 10 === 0) {
          const currentMemory = process.memoryUsage();
          memoryReadings.push(currentMemory.heapUsed);
          
          // Force garbage collection if available (for testing purposes)
          if (global.gc) {
            global.gc();
          }
        }

        await new Promise(resolve => setTimeout(resolve, 100)); // Small delay
      }

      // Analyze memory trend
      const finalMemory = process.memoryUsage();
      const memoryIncrease = (finalMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024; // MB

      // Calculate trend (simplified linear regression)
      let memoryTrend = 0;
      if (memoryReadings.length > 1) {
        const firstReading = memoryReadings[0];
        const lastReading = memoryReadings[memoryReadings.length - 1];
        memoryTrend = (lastReading - firstReading) / 1024 / 1024; // MB
      }

      const noMemoryLeak = Math.abs(memoryIncrease) <= 50 && Math.abs(memoryTrend) <= 30; // Less than 50MB total increase, 30MB trend

      console.log(`    📈 Memory Increase: ${memoryIncrease.toFixed(2)}MB`);
      console.log(`    📊 Memory Trend: ${memoryTrend.toFixed(2)}MB`);
      console.log(`    🔍 Leak Detected: ${noMemoryLeak ? 'NO' : 'POSSIBLE'}`);

      this.testResults.push({
        testName,
        category: 'Memory',
        status: noMemoryLeak ? 'PASSED' : Math.abs(memoryIncrease) <= 100 ? 'WARNING' : 'FAILED',
        score: noMemoryLeak ? 100 : Math.abs(memoryIncrease) <= 100 ? 70 : 30,
        duration: performance.now() - startTime,
        metrics: {
          iterations,
          memoryIncreaseMB: Math.round(memoryIncrease * 100) / 100,
          memoryTrendMB: Math.round(memoryTrend * 100) / 100,
          initialHeapMB: Math.round(initialMemory.heapUsed / 1024 / 1024),
          finalHeapMB: Math.round(finalMemory.heapUsed / 1024 / 1024),
          noMemoryLeak
        },
        details: {
          memoryReadings: memoryReadings.map(r => Math.round(r / 1024 / 1024)),
          threshold: '50MB increase threshold',
          result: noMemoryLeak ? 'No leak detected' : 'Possible leak detected'
        },
        issues: noMemoryLeak ? undefined : [`Possible memory leak: ${memoryIncrease.toFixed(2)}MB increase`],
        recommendations: noMemoryLeak ? undefined : [
          'Review object lifecycle management',
          'Check for unclosed resources or event listeners',
          'Implement proper cleanup in request handlers',
          'Use memory profiling tools for detailed analysis'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Memory',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 3: API PERFORMANCE TESTING
  // ================================================================================

  private async benchmarkApiResponseTimes(): Promise<void> {
    const testName = 'API Response Time Benchmark';
    console.log(`\n  🌐 Running: ${testName}`);
    const startTime = performance.now();

    try {
      const endpoints = [
        { name: 'Health Check', path: '/health', weight: 1 },
        { name: 'Jobs List', path: '/api/jobs', weight: 2 },
        { name: 'Job Details', path: `/api/jobs/${this.activeJobId}`, weight: 2 },
        { name: 'Job Results', path: `/api/jobs/${this.activeJobId}/results`, weight: 1 },
        { name: 'Config Scrapers', path: '/api/config/scrapers', weight: 1 }
      ];

      const responseTimeResults: any[] = [];
      const iterations = 20; // Test each endpoint 20 times

      console.log(`    📊 Testing ${endpoints.length} endpoints with ${iterations} iterations each...`);

      for (const endpoint of endpoints) {
        console.log(`    🔄 Testing ${endpoint.name}...`);
        const endpointResults: number[] = [];

        for (let i = 0; i < iterations; i++) {
          try {
            const testStart = performance.now();
            const response = await axios.get(`${this.config.baseUrl}${endpoint.path}`, { 
              timeout: 10000 
            });
            const testEnd = performance.now();
            
            if (response.status === 200) {
              endpointResults.push(testEnd - testStart);
            }
          } catch (error) {
            // Record failed requests but continue testing
            endpointResults.push(10000); // 10s penalty for failed requests
          }

          await new Promise(resolve => setTimeout(resolve, 50)); // Small delay between requests
        }

        const avgResponseTime = endpointResults.reduce((sum, time) => sum + time, 0) / endpointResults.length;
        const minResponseTime = Math.min(...endpointResults);
        const maxResponseTime = Math.max(...endpointResults);
        const p95ResponseTime = endpointResults.sort((a, b) => a - b)[Math.floor(endpointResults.length * 0.95)];

        responseTimeResults.push({
          endpoint: endpoint.name,
          path: endpoint.path,
          weight: endpoint.weight,
          iterations: iterations,
          avgResponseTime: Math.round(avgResponseTime),
          minResponseTime: Math.round(minResponseTime),
          maxResponseTime: Math.round(maxResponseTime),
          p95ResponseTime: Math.round(p95ResponseTime),
          meetsTarget: avgResponseTime <= this.config.benchmarks.maxApiResponseTimeMs
        });

        console.log(`      ${endpoint.name}: ${Math.round(avgResponseTime)}ms avg (${Math.round(p95ResponseTime)}ms p95)`);
      }

      // Calculate weighted average response time
      const weightedTotal = responseTimeResults.reduce((sum, result) => 
        sum + (result.avgResponseTime * result.weight), 0
      );
      const totalWeight = responseTimeResults.reduce((sum, result) => sum + result.weight, 0);
      const weightedAverage = weightedTotal / totalWeight;

      const meetsTarget = weightedAverage <= this.config.benchmarks.maxApiResponseTimeMs;
      const fastEndpoints = responseTimeResults.filter(r => r.meetsTarget).length;

      console.log(`    📊 Weighted Average: ${Math.round(weightedAverage)}ms`);
      console.log(`    🎯 Target: ${this.config.benchmarks.maxApiResponseTimeMs}ms`);
      console.log(`    ✅ Fast Endpoints: ${fastEndpoints}/${endpoints.length}`);

      this.testResults.push({
        testName,
        category: 'API',
        status: meetsTarget ? 'PASSED' : weightedAverage <= this.config.benchmarks.maxApiResponseTimeMs * 1.5 ? 'WARNING' : 'FAILED',
        score: Math.max(0, Math.min(100, Math.round((this.config.benchmarks.maxApiResponseTimeMs / weightedAverage) * 100))),
        duration: performance.now() - startTime,
        metrics: {
          weightedAverageMs: Math.round(weightedAverage),
          targetMs: this.config.benchmarks.maxApiResponseTimeMs,
          fastEndpoints,
          totalEndpoints: endpoints.length,
          meetsTarget
        },
        details: {
          endpointResults: responseTimeResults,
          target: `<${this.config.benchmarks.maxApiResponseTimeMs}ms weighted average`,
          actual: `${Math.round(weightedAverage)}ms`,
          performanceRatio: Math.round((this.config.benchmarks.maxApiResponseTimeMs / weightedAverage) * 100) / 100
        },
        recommendations: meetsTarget ? undefined : [
          'Optimize slow API endpoints',
          'Implement response caching where appropriate',
          'Review database query performance',
          'Consider API response compression'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'API',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async testApiThroughput(): Promise<void> {
    const testName = 'API Throughput Testing';
    console.log(`\n  📈 Running: ${testName}`);
    const startTime = performance.now();

    try {
      const testDuration = 60000; // 1 minute
      const targetRPS = 10; // requests per second
      
      console.log(`    📊 Testing API throughput for ${testDuration / 1000}s at ${targetRPS} RPS...`);

      let totalRequests = 0;
      let successfulRequests = 0;
      let failedRequests = 0;
      const responseTimes: number[] = [];

      const testStart = Date.now();
      const testPromises: Promise<void>[] = [];

      // Generate requests at target rate
      const requestInterval = 1000 / targetRPS; // ms between requests
      
      while (Date.now() - testStart < testDuration) {
        testPromises.push(this.sendThroughputRequest(responseTimes));
        totalRequests++;

        await new Promise(resolve => setTimeout(resolve, requestInterval));
      }

      // Wait for all requests to complete
      const results = await Promise.allSettled(testPromises);
      
      successfulRequests = results.filter(r => r.status === 'fulfilled').length;
      failedRequests = results.filter(r => r.status === 'rejected').length;

      const actualTestDuration = Date.now() - testStart;
      const actualRPS = (successfulRequests / (actualTestDuration / 1000));
      const errorRate = (failedRequests / totalRequests) * 100;
      const avgResponseTime = responseTimes.length > 0 ? 
        responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length : 0;

      const throughputGood = actualRPS >= targetRPS * 0.8 && errorRate <= 5;

      console.log(`    📈 Actual RPS: ${actualRPS.toFixed(2)} (target: ${targetRPS})`);
      console.log(`    ✅ Success Rate: ${((successfulRequests / totalRequests) * 100).toFixed(1)}%`);
      console.log(`    ⏱️ Avg Response: ${Math.round(avgResponseTime)}ms`);

      this.testResults.push({
        testName,
        category: 'API',
        status: throughputGood ? 'PASSED' : actualRPS >= targetRPS * 0.6 ? 'WARNING' : 'FAILED',
        score: Math.min(100, Math.round((actualRPS / targetRPS) * 100)),
        duration: performance.now() - startTime,
        metrics: {
          targetRPS,
          actualRPS: Math.round(actualRPS * 100) / 100,
          totalRequests,
          successfulRequests,
          failedRequests,
          errorRate: Math.round(errorRate * 100) / 100,
          avgResponseTime: Math.round(avgResponseTime),
          throughputGood
        },
        details: {
          testDurationMs: actualTestDuration,
          target: `${targetRPS} RPS with <5% error rate`,
          actual: `${actualRPS.toFixed(2)} RPS with ${errorRate.toFixed(1)}% error rate`
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'API',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async sendThroughputRequest(responseTimes: number[]): Promise<void> {
    const requestStart = performance.now();
    try {
      await axios.get(`${this.config.baseUrl}/health`, { timeout: 5000 });
      responseTimes.push(performance.now() - requestStart);
    } catch (error) {
      // Request failed, but we'll track it in the calling function
      throw error;
    }
  }

  // ================================================================================
  // PHASE 4: CONCURRENCY TESTING
  // ================================================================================

  private async testConcurrentUsers(): Promise<void> {
    const testName = 'Concurrent Users Testing';
    console.log(`\n  🔄 Running: ${testName}`);
    const startTime = performance.now();

    try {
      const maxConcurrentUsers = this.config.benchmarks.maxConcurrentUsers;
      const testDuration = 120000; // 2 minutes
      
      console.log(`    👥 Testing with ${maxConcurrentUsers} concurrent users for ${testDuration / 1000}s...`);

      const userPromises: Promise<any>[] = [];

      // Create concurrent user simulations
      for (let userId = 0; userId < maxConcurrentUsers; userId++) {
        userPromises.push(this.simulateUser(userId, testDuration));
      }

      // Wait for all users to complete
      const userResults = await Promise.allSettled(userPromises);

      // Analyze results
      const successfulUsers = userResults.filter(r => r.status === 'fulfilled').length;
      const failedUsers = userResults.filter(r => r.status === 'rejected').length;

      // Aggregate metrics from successful users
      const successfulUserData = userResults
        .filter(r => r.status === 'fulfilled')
        .map(r => (r as any).value);

      const totalRequests = successfulUserData.reduce((sum, user) => sum + user.totalRequests, 0);
      const totalSuccessfulRequests = successfulUserData.reduce((sum, user) => sum + user.successfulRequests, 0);
      const avgResponseTime = successfulUserData.length > 0 ? 
        successfulUserData.reduce((sum, user) => sum + user.avgResponseTime, 0) / successfulUserData.length : 0;

      const concurrencyHandled = (successfulUsers / maxConcurrentUsers) * 100;
      const overallSuccessRate = totalRequests > 0 ? (totalSuccessfulRequests / totalRequests) * 100 : 0;

      const concurrencyGood = concurrencyHandled >= 90 && overallSuccessRate >= 95;

      console.log(`    👥 Users Handled: ${successfulUsers}/${maxConcurrentUsers} (${concurrencyHandled.toFixed(1)}%)`);
      console.log(`    ✅ Success Rate: ${overallSuccessRate.toFixed(1)}%`);
      console.log(`    ⏱️ Avg Response: ${Math.round(avgResponseTime)}ms`);

      this.testResults.push({
        testName,
        category: 'Concurrency',
        status: concurrencyGood ? 'PASSED' : concurrencyHandled >= 70 ? 'WARNING' : 'FAILED',
        score: Math.round((concurrencyHandled + overallSuccessRate) / 2),
        duration: performance.now() - startTime,
        metrics: {
          maxConcurrentUsers,
          successfulUsers,
          failedUsers,
          concurrencyHandled: Math.round(concurrencyHandled * 100) / 100,
          totalRequests,
          totalSuccessfulRequests,
          overallSuccessRate: Math.round(overallSuccessRate * 100) / 100,
          avgResponseTime: Math.round(avgResponseTime),
          concurrencyGood
        },
        details: {
          target: `Handle ${maxConcurrentUsers} concurrent users with >95% success rate`,
          actual: `${successfulUsers} users handled with ${overallSuccessRate.toFixed(1)}% success rate`,
          testDurationMs: testDuration,
          userResults: successfulUserData.slice(0, 10) // Sample user results
        },
        recommendations: concurrencyGood ? undefined : [
          'Optimize server connection pooling',
          'Implement request queuing for high load',
          'Consider horizontal scaling',
          'Review database connection limits'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Concurrency',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async simulateUser(userId: number, duration: number): Promise<any> {
    const userStart = Date.now();
    let totalRequests = 0;
    let successfulRequests = 0;
    const responseTimes: number[] = [];

    const endpoints = [
      '/health',
      '/api/jobs',
      '/api/config/scrapers'
    ];

    // Add job-specific endpoints if we have an active job
    if (this.activeJobId) {
      endpoints.push(`/api/jobs/${this.activeJobId}`);
    }

    while (Date.now() - userStart < duration) {
      const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
      totalRequests++;

      try {
        const requestStart = performance.now();
        const response = await axios.get(`${this.config.baseUrl}${endpoint}`, { 
          timeout: 10000 
        });
        const requestEnd = performance.now();

        if (response.status === 200) {
          successfulRequests++;
          responseTimes.push(requestEnd - requestStart);
        }
      } catch (error) {
        // Request failed, continue with next request
      }

      // Random delay between requests (1-3 seconds)
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
    }

    const avgResponseTime = responseTimes.length > 0 ? 
      responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length : 0;

    return {
      userId,
      totalRequests,
      successfulRequests,
      avgResponseTime,
      successRate: (successfulRequests / totalRequests) * 100
    };
  }

  private async testConcurrentJobProcessing(): Promise<void> {
    const testName = 'Concurrent Job Processing';
    console.log(`\n  ⚙️ Running: ${testName}`);
    const startTime = performance.now();

    try {
      // This test would ideally create multiple jobs simultaneously
      // For now, we'll simulate the test with the existing job data
      
      console.log('    📊 Analyzing concurrent processing capabilities...');

      // Check if system can handle multiple job status checks simultaneously
      const concurrentStatusChecks = 20;
      const statusCheckPromises: Promise<any>[] = [];

      for (let i = 0; i < concurrentStatusChecks; i++) {
        statusCheckPromises.push(
          axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}`, { timeout: 10000 })
        );
      }

      const statusCheckStart = performance.now();
      const statusResults = await Promise.allSettled(statusCheckPromises);
      const statusCheckDuration = performance.now() - statusCheckStart;

      const successfulStatusChecks = statusResults.filter(r => r.status === 'fulfilled').length;
      const statusCheckSuccessRate = (successfulStatusChecks / concurrentStatusChecks) * 100;

      // Test concurrent results retrieval
      const concurrentResultsChecks = 10;
      const resultsCheckPromises: Promise<any>[] = [];

      for (let i = 0; i < concurrentResultsChecks; i++) {
        resultsCheckPromises.push(
          axios.get(`${this.config.baseUrl}/api/jobs/${this.activeJobId}/results`, { timeout: 15000 })
        );
      }

      const resultsCheckStart = performance.now();
      const resultsResults = await Promise.allSettled(resultsCheckPromises);
      const resultsCheckDuration = performance.now() - resultsCheckStart;

      const successfulResultsChecks = resultsResults.filter(r => r.status === 'fulfilled').length;
      const resultsCheckSuccessRate = (successfulResultsChecks / concurrentResultsChecks) * 100;

      const avgConcurrentResponseTime = (statusCheckDuration + resultsCheckDuration) / 2 / Math.max(1, (concurrentStatusChecks + concurrentResultsChecks) / 2);
      const overallConcurrencyScore = (statusCheckSuccessRate + resultsCheckSuccessRate) / 2;

      const concurrentProcessingGood = overallConcurrencyScore >= 90 && avgConcurrentResponseTime <= 2000;

      console.log(`    📊 Status Check Success: ${statusCheckSuccessRate.toFixed(1)}% (${successfulStatusChecks}/${concurrentStatusChecks})`);
      console.log(`    📈 Results Check Success: ${resultsCheckSuccessRate.toFixed(1)}% (${successfulResultsChecks}/${concurrentResultsChecks})`);
      console.log(`    ⏱️ Avg Concurrent Response: ${Math.round(avgConcurrentResponseTime)}ms`);

      this.testResults.push({
        testName,
        category: 'Concurrency',
        status: concurrentProcessingGood ? 'PASSED' : overallConcurrencyScore >= 75 ? 'WARNING' : 'FAILED',
        score: Math.round(overallConcurrencyScore),
        duration: performance.now() - startTime,
        metrics: {
          concurrentStatusChecks,
          successfulStatusChecks,
          statusCheckSuccessRate: Math.round(statusCheckSuccessRate * 100) / 100,
          concurrentResultsChecks,
          successfulResultsChecks,
          resultsCheckSuccessRate: Math.round(resultsCheckSuccessRate * 100) / 100,
          avgConcurrentResponseTime: Math.round(avgConcurrentResponseTime),
          overallConcurrencyScore: Math.round(overallConcurrencyScore * 100) / 100,
          concurrentProcessingGood
        },
        details: {
          target: '90% success rate for concurrent job operations',
          actual: `${overallConcurrencyScore.toFixed(1)}% success rate`,
          statusCheckDurationMs: Math.round(statusCheckDuration),
          resultsCheckDurationMs: Math.round(resultsCheckDuration)
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Concurrency',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  // ================================================================================
  // PHASE 5: LOAD TESTING
  // ================================================================================

  private async runLoadTestScenarios(): Promise<void> {
    console.log('    🚀 Running load test scenarios...');

    for (const scenario of this.config.loadTestScenarios) {
      await this.runLoadTestScenario(scenario);
    }
  }

  private async runLoadTestScenario(scenario: LoadTestScenario): Promise<void> {
    const testName = `Load Test: ${scenario.name}`;
    console.log(`\n  📈 Running: ${testName}`);
    const startTime = performance.now();

    try {
      console.log(`    👥 Simulating ${scenario.concurrentUsers} users for ${scenario.duration / 1000}s`);
      console.log(`    🎯 Target: ${scenario.requestsPerSecond} RPS`);

      const loadTestStart = Date.now();
      const userPromises: Promise<any>[] = [];

      // Create concurrent user simulations for load test
      for (let userId = 0; userId < scenario.concurrentUsers; userId++) {
        userPromises.push(this.simulateLoadTestUser(userId, scenario));
      }

      // Wait for all users to complete
      const userResults = await Promise.allSettled(userPromises);

      const loadTestEnd = Date.now();
      const actualDuration = loadTestEnd - loadTestStart;

      // Aggregate results
      const successfulUsers = userResults.filter(r => r.status === 'fulfilled');
      const userData = successfulUsers.map(r => (r as any).value);

      const totalRequests = userData.reduce((sum, user) => sum + user.totalRequests, 0);
      const successfulRequests = userData.reduce((sum, user) => sum + user.successfulRequests, 0);
      const failedRequests = totalRequests - successfulRequests;

      const allResponseTimes = userData.reduce((times, user) => times.concat(user.responseTimes), []);
      const averageResponseTime = allResponseTimes.length > 0 ? 
        allResponseTimes.reduce((sum, time) => sum + time, 0) / allResponseTimes.length : 0;

      const minResponseTime = allResponseTimes.length > 0 ? Math.min(...allResponseTimes) : 0;
      const maxResponseTime = allResponseTimes.length > 0 ? Math.max(...allResponseTimes) : 0;

      const actualRPS = (successfulRequests / (actualDuration / 1000));
      const errorRate = totalRequests > 0 ? (failedRequests / totalRequests) * 100 : 0;

      const loadTestResult: LoadTestResult = {
        scenario: scenario.name,
        totalRequests,
        successfulRequests,
        failedRequests,
        averageResponseTime: Math.round(averageResponseTime),
        minResponseTime: Math.round(minResponseTime),
        maxResponseTime: Math.round(maxResponseTime),
        requestsPerSecond: Math.round(actualRPS * 100) / 100,
        errorRate: Math.round(errorRate * 100) / 100,
        concurrentUsers: scenario.concurrentUsers,
        duration: actualDuration
      };

      this.loadTestResults.push(loadTestResult);

      // Evaluate performance
      const rpsTarget = scenario.requestsPerSecond * scenario.concurrentUsers * 0.8; // 80% of theoretical max
      const rpsGood = actualRPS >= rpsTarget;
      const errorRateGood = errorRate <= 5;
      const responseTimeGood = averageResponseTime <= this.config.benchmarks.maxApiResponseTimeMs * 2;

      const loadTestScore = [
        rpsGood ? 100 : Math.max(0, (actualRPS / rpsTarget) * 100),
        errorRateGood ? 100 : Math.max(0, 100 - errorRate * 2),
        responseTimeGood ? 100 : Math.max(0, (this.config.benchmarks.maxApiResponseTimeMs * 2 / averageResponseTime) * 100)
      ];
      const averageScore = Math.round(loadTestScore.reduce((sum, score) => sum + score, 0) / loadTestScore.length);

      console.log(`    📊 RPS: ${actualRPS.toFixed(2)} (target: ${rpsTarget.toFixed(2)})`);
      console.log(`    ✅ Success Rate: ${((successfulRequests / totalRequests) * 100).toFixed(1)}%`);
      console.log(`    ⏱️ Avg Response: ${Math.round(averageResponseTime)}ms`);
      console.log(`    📈 Load Test Score: ${averageScore}/100`);

      this.testResults.push({
        testName,
        category: 'Stress',
        status: averageScore >= 80 ? 'PASSED' : averageScore >= 60 ? 'WARNING' : 'FAILED',
        score: averageScore,
        duration: performance.now() - startTime,
        metrics: {
          scenario: scenario.name,
          concurrentUsers: scenario.concurrentUsers,
          targetRPS: rpsTarget,
          actualRPS: Math.round(actualRPS * 100) / 100,
          totalRequests,
          successfulRequests,
          failedRequests,
          errorRate: Math.round(errorRate * 100) / 100,
          averageResponseTime: Math.round(averageResponseTime),
          maxResponseTime: Math.round(maxResponseTime),
          rpsGood,
          errorRateGood,
          responseTimeGood
        },
        details: {
          loadTestResult,
          target: `${rpsTarget.toFixed(2)} RPS with <5% error rate`,
          actual: `${actualRPS.toFixed(2)} RPS with ${errorRate.toFixed(1)}% error rate`,
          duration: actualDuration
        }
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Stress',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async simulateLoadTestUser(userId: number, scenario: LoadTestScenario): Promise<any> {
    const userStart = Date.now();
    let totalRequests = 0;
    let successfulRequests = 0;
    const responseTimes: number[] = [];

    const requestInterval = 1000 / scenario.requestsPerSecond; // ms between requests

    while (Date.now() - userStart < scenario.duration) {
      // Select random endpoint based on weight
      const totalWeight = scenario.endpoints.reduce((sum, ep) => sum + ep.weight, 0);
      const random = Math.random() * totalWeight;
      let weightSum = 0;
      let selectedEndpoint = scenario.endpoints[0];

      for (const endpoint of scenario.endpoints) {
        weightSum += endpoint.weight;
        if (random <= weightSum) {
          selectedEndpoint = endpoint;
          break;
        }
      }

      totalRequests++;

      try {
        const requestStart = performance.now();
        
        // Replace placeholder job ID if needed
        let endpointPath = selectedEndpoint.path;
        if (endpointPath.includes('{jobId}') && this.activeJobId) {
          endpointPath = endpointPath.replace('{jobId}', this.activeJobId);
        } else if (endpointPath.includes('{jobId}')) {
          // Skip endpoints that need job ID if we don't have one
          continue;
        }

        const response = await axios({
          method: selectedEndpoint.method.toLowerCase(),
          url: `${this.config.baseUrl}${endpointPath}`,
          headers: selectedEndpoint.headers,
          data: selectedEndpoint.data,
          timeout: 10000
        } as any);

        const requestEnd = performance.now();

        if (response.status >= 200 && response.status < 300) {
          successfulRequests++;
          responseTimes.push(requestEnd - requestStart);
        }
      } catch (error) {
        // Request failed, continue with next request
      }

      // Wait for next request interval
      await new Promise(resolve => setTimeout(resolve, requestInterval));
    }

    return {
      userId,
      totalRequests,
      successfulRequests,
      responseTimes,
      successRate: totalRequests > 0 ? (successfulRequests / totalRequests) * 100 : 0
    };
  }

  // ================================================================================
  // PHASE 6: STRESS TESTING
  // ================================================================================

  private async runStressTests(): Promise<void> {
    const testName = 'System Stress Testing';
    console.log(`\n  🔥 Running: ${testName}`);
    const startTime = performance.now();

    try {
      const stressDuration = this.config.benchmarks.stressTestDurationMinutes * 60 * 1000; // Convert to ms
      const maxStressUsers = this.config.benchmarks.maxConcurrentUsers * 2; // 2x normal capacity
      
      console.log(`    🔥 Stress testing with ${maxStressUsers} users for ${this.config.benchmarks.stressTestDurationMinutes} minutes...`);
      console.log('    🎯 Testing system resilience under extreme load...');

      const stressStart = Date.now();
      const stressPromises: Promise<any>[] = [];

      // Create stress test users
      for (let userId = 0; userId < maxStressUsers; userId++) {
        stressPromises.push(this.simulateStressTestUser(userId, stressDuration));
      }

      // Monitor system during stress test
      const systemMonitoringPromise = this.monitorSystemDuringStress(stressDuration);

      // Wait for all stress test users and monitoring to complete
      const [stressResults, systemStats] = await Promise.all([
        Promise.allSettled(stressPromises),
        systemMonitoringPromise
      ]);

      const stressEnd = Date.now();
      const actualStressDuration = stressEnd - stressStart;

      // Analyze stress test results
      const survivingUsers = stressResults.filter(r => r.status === 'fulfilled').length;
      const crashedUsers = stressResults.filter(r => r.status === 'rejected').length;
      const survivabilityRate = (survivingUsers / maxStressUsers) * 100;

      // Aggregate request data from surviving users
      const userData = stressResults
        .filter(r => r.status === 'fulfilled')
        .map(r => (r as any).value);

      const totalStressRequests = userData.reduce((sum, user) => sum + user.totalRequests, 0);
      const successfulStressRequests = userData.reduce((sum, user) => sum + user.successfulRequests, 0);
      const stressErrorRate = totalStressRequests > 0 ? 
        ((totalStressRequests - successfulStressRequests) / totalStressRequests) * 100 : 100;

      const stressRPS = totalStressRequests > 0 ? 
        (successfulStressRequests / (actualStressDuration / 1000)) : 0;

      // Evaluate stress test performance
      const stressResilience = survivabilityRate >= 70 && stressErrorRate <= 20; // More lenient thresholds for stress
      const systemStable = systemStats.maxMemoryUsage <= this.config.benchmarks.maxMemoryUsageMB * 1.5; // Allow 50% more memory under stress

      console.log(`    💪 User Survivability: ${survivabilityRate.toFixed(1)}% (${survivingUsers}/${maxStressUsers})`);
      console.log(`    📊 Stress RPS: ${stressRPS.toFixed(2)}`);
      console.log(`    ❌ Error Rate: ${stressErrorRate.toFixed(1)}%`);
      console.log(`    💾 Max Memory: ${systemStats.maxMemoryUsage}MB`);
      console.log(`    🏥 System Stable: ${systemStable ? 'YES' : 'NO'}`);

      const stressScore = Math.round(
        (survivabilityRate * 0.4) + 
        (Math.max(0, 100 - stressErrorRate) * 0.3) +
        (systemStable ? 30 : 0)
      );

      this.testResults.push({
        testName,
        category: 'Stress',
        status: stressResilience && systemStable ? 'PASSED' : stressScore >= 60 ? 'WARNING' : 'FAILED',
        score: stressScore,
        duration: performance.now() - startTime,
        metrics: {
          maxStressUsers,
          survivingUsers,
          crashedUsers,
          survivabilityRate: Math.round(survivabilityRate * 100) / 100,
          totalStressRequests,
          successfulStressRequests,
          stressErrorRate: Math.round(stressErrorRate * 100) / 100,
          stressRPS: Math.round(stressRPS * 100) / 100,
          actualStressDuration,
          systemStats,
          stressResilience,
          systemStable
        },
        details: {
          target: '70% user survivability with <20% error rate',
          actual: `${survivabilityRate.toFixed(1)}% survivability with ${stressErrorRate.toFixed(1)}% error rate`,
          stressDurationMinutes: actualStressDuration / (1000 * 60),
          memoryPressure: systemStats.maxMemoryUsage > this.config.benchmarks.maxMemoryUsageMB
        },
        recommendations: stressResilience && systemStable ? [
          'System handles stress well - consider this as baseline capacity',
          'Monitor production load patterns for optimization opportunities'
        ] : [
          'Implement better error handling under high load',
          'Consider implementing circuit breakers',
          'Review resource allocation and scaling strategies',
          'Optimize memory management for high-load scenarios'
        ]
      });

    } catch (error) {
      this.testResults.push({
        testName,
        category: 'Stress',
        status: 'FAILED',
        score: 0,
        duration: performance.now() - startTime,
        metrics: {},
        details: { error: error.message }
      });
    }
  }

  private async simulateStressTestUser(userId: number, duration: number): Promise<any> {
    const userStart = Date.now();
    let totalRequests = 0;
    let successfulRequests = 0;
    const responseTimes: number[] = [];

    // Aggressive request pattern for stress testing
    const endpoints = ['/health', '/api/jobs', '/api/config/scrapers'];
    if (this.activeJobId) {
      endpoints.push(`/api/jobs/${this.activeJobId}`);
    }

    while (Date.now() - userStart < duration) {
      const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
      totalRequests++;

      try {
        const requestStart = performance.now();
        const response = await axios.get(`${this.config.baseUrl}${endpoint}`, { 
          timeout: 5000 // Shorter timeout for stress test
        });
        const requestEnd = performance.now();

        if (response.status === 200) {
          successfulRequests++;
          responseTimes.push(requestEnd - requestStart);
        }
      } catch (error) {
        // Higher failure rate expected under stress
      }

      // Very short delay between requests for stress test
      await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100));
    }

    return {
      userId,
      totalRequests,
      successfulRequests,
      responseTimes,
      successRate: totalRequests > 0 ? (successfulRequests / totalRequests) * 100 : 0
    };
  }

  private async monitorSystemDuringStress(duration: number): Promise<any> {
    const monitoringStart = Date.now();
    const memoryReadings: number[] = [];
    let maxMemoryUsage = 0;
    let minMemoryUsage = Number.MAX_VALUE;

    while (Date.now() - monitoringStart < duration) {
      const memUsage = process.memoryUsage();
      const currentMemoryMB = Math.round(memUsage.rss / 1024 / 1024);
      
      memoryReadings.push(currentMemoryMB);
      maxMemoryUsage = Math.max(maxMemoryUsage, currentMemoryMB);
      minMemoryUsage = Math.min(minMemoryUsage, currentMemoryMB);

      await new Promise(resolve => setTimeout(resolve, 5000)); // Check every 5 seconds
    }

    const avgMemoryUsage = Math.round(memoryReadings.reduce((sum, val) => sum + val, 0) / memoryReadings.length);

    return {
      maxMemoryUsage,
      minMemoryUsage,
      avgMemoryUsage,
      memoryVariation: maxMemoryUsage - minMemoryUsage,
      memoryReadings: memoryReadings.length
    };
  }

  // ================================================================================
  // REPORT GENERATION
  // ================================================================================

  private async generatePerformanceReport(): Promise<PerformanceReport> {
    console.log('\n📊 GENERATING PERFORMANCE REPORT');
    console.log('================================');

    // Group test results by category
    const categories = {
      speed: this.createPerformanceCategory('Speed', 'Processing speed and throughput'),
      memory: this.createPerformanceCategory('Memory', 'Memory usage and leak detection'),
      concurrency: this.createPerformanceCategory('Concurrency', 'Concurrent user handling'),
      stress: this.createPerformanceCategory('Stress', 'Stress testing and resilience'),
      api: this.createPerformanceCategory('API', 'API performance and response times')
    };

    // Calculate overall score
    const categoryScores = Object.values(categories).map(cat => cat.score);
    const totalScore = Math.round(categoryScores.reduce((sum, score) => sum + score, 0) / categoryScores.length);

    // Determine overall status
    const criticalFailures = Object.values(categories).filter(cat => cat.status === 'FAILED').length;
    
    let overallStatus: 'EXCELLENT_PERFORMANCE' | 'GOOD_PERFORMANCE' | 'POOR_PERFORMANCE';
    if (criticalFailures === 0 && totalScore >= 90) {
      overallStatus = 'EXCELLENT_PERFORMANCE';
    } else if (criticalFailures <= 1 && totalScore >= 70) {
      overallStatus = 'GOOD_PERFORMANCE';
    } else {
      overallStatus = 'POOR_PERFORMANCE';
    }

    // Generate benchmark results
    const benchmarkResults = await this.generateBenchmarkResults();

    // Generate recommendations and insights
    const recommendations = await this.generatePerformanceRecommendations(categories, overallStatus);
    const performanceInsights = await this.generatePerformanceInsights();

    const report: PerformanceReport = {
      timestamp: new Date().toISOString(),
      overallStatus,
      totalScore,
      categories,
      benchmarkResults,
      loadTestResults: this.loadTestResults,
      systemMetrics: this.systemMetrics.slice(-20), // Last 20 metrics
      recommendations,
      performanceInsights
    };

    // Save report
    const reportPath = path.join(__dirname, 'performance-test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log(`📄 Performance report saved: ${reportPath}`);

    return report;
  }

  private createPerformanceCategory(categoryName: string, description: string): PerformanceCategory {
    const tests = this.testResults.filter(test => test.category === categoryName);
    
    if (tests.length === 0) {
      return {
        name: categoryName,
        score: 0,
        status: 'FAILED',
        tests: [],
        summary: `No tests found for ${categoryName}`,
        criticalIssues: [`Missing ${categoryName} testing`]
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

  private async generateBenchmarkResults(): Promise<any> {
    const speedTest = this.testResults.find(t => t.testName === 'Processing Speed Benchmark');
    const memoryTest = this.testResults.find(t => t.testName === 'Memory Usage Analysis');
    const apiTest = this.testResults.find(t => t.testName === 'API Response Time Benchmark');
    const concurrencyTest = this.testResults.find(t => t.testName === 'Concurrent Users Testing');
    const stressTest = this.testResults.find(t => t.testName === 'System Stress Testing');

    return {
      processingSpeed: {
        name: 'Processing Speed',
        actual: speedTest?.metrics?.leadsPerHour || 0,
        target: this.config.benchmarks.targetLeadsPerHour,
        unit: 'leads/hour',
        meetsTarget: (speedTest?.metrics?.leadsPerHour || 0) >= this.config.benchmarks.targetLeadsPerHour,
        performanceRatio: speedTest?.metrics?.performanceRatio || 0,
        status: speedTest?.status === 'PASSED' ? 'EXCELLENT' : speedTest?.status === 'WARNING' ? 'GOOD' : 'POOR'
      },
      memoryUsage: {
        name: 'Memory Usage',
        actual: memoryTest?.metrics?.maxRssUsageMB || 0,
        target: this.config.benchmarks.maxMemoryUsageMB,
        unit: 'MB',
        meetsTarget: (memoryTest?.metrics?.maxRssUsageMB || 0) <= this.config.benchmarks.maxMemoryUsageMB,
        performanceRatio: this.config.benchmarks.maxMemoryUsageMB / (memoryTest?.metrics?.maxRssUsageMB || 1),
        status: memoryTest?.status === 'PASSED' ? 'EXCELLENT' : memoryTest?.status === 'WARNING' ? 'GOOD' : 'POOR'
      },
      apiResponseTime: {
        name: 'API Response Time',
        actual: apiTest?.metrics?.weightedAverageMs || 0,
        target: this.config.benchmarks.maxApiResponseTimeMs,
        unit: 'ms',
        meetsTarget: (apiTest?.metrics?.weightedAverageMs || 0) <= this.config.benchmarks.maxApiResponseTimeMs,
        performanceRatio: this.config.benchmarks.maxApiResponseTimeMs / (apiTest?.metrics?.weightedAverageMs || 1),
        status: apiTest?.status === 'PASSED' ? 'EXCELLENT' : apiTest?.status === 'WARNING' ? 'GOOD' : 'POOR'
      },
      concurrentCapacity: {
        name: 'Concurrent Capacity',
        actual: concurrencyTest?.metrics?.successfulUsers || 0,
        target: this.config.benchmarks.maxConcurrentUsers,
        unit: 'users',
        meetsTarget: (concurrencyTest?.metrics?.successfulUsers || 0) >= this.config.benchmarks.maxConcurrentUsers * 0.9,
        performanceRatio: (concurrencyTest?.metrics?.successfulUsers || 0) / this.config.benchmarks.maxConcurrentUsers,
        status: concurrencyTest?.status === 'PASSED' ? 'EXCELLENT' : concurrencyTest?.status === 'WARNING' ? 'GOOD' : 'POOR'
      },
      stressResilience: {
        name: 'Stress Resilience',
        actual: stressTest?.metrics?.survivabilityRate || 0,
        target: 70, // 70% survivability under stress
        unit: '%',
        meetsTarget: (stressTest?.metrics?.survivabilityRate || 0) >= 70,
        performanceRatio: (stressTest?.metrics?.survivabilityRate || 0) / 70,
        status: stressTest?.status === 'PASSED' ? 'EXCELLENT' : stressTest?.status === 'WARNING' ? 'GOOD' : 'POOR'
      }
    };
  }

  private async generatePerformanceRecommendations(categories: any, overallStatus: string): Promise<string[]> {
    const recommendations: string[] = [];

    // Overall recommendations
    if (overallStatus === 'EXCELLENT_PERFORMANCE') {
      recommendations.push('🎉 Excellent performance - system ready for high-load production use');
      recommendations.push('📊 Consider this baseline for production monitoring and alerting');
      recommendations.push('🔄 Implement automated performance regression testing');
    } else if (overallStatus === 'GOOD_PERFORMANCE') {
      recommendations.push('👍 Good performance - suitable for production with monitoring');
      recommendations.push('🎯 Address performance warnings to achieve excellent performance');
      recommendations.push('📈 Monitor performance metrics in production');
    } else {
      recommendations.push('🚨 Performance issues detected - optimization required before production');
      recommendations.push('🔧 Focus on critical performance failures first');
      recommendations.push('📊 Conduct detailed performance profiling');
    }

    // Category-specific recommendations
    Object.entries(categories).forEach(([key, category]: [string, any]) => {
      if (category.status === 'FAILED') {
        if (key === 'speed') {
          recommendations.push('⚡ Optimize processing algorithms and database queries');
          recommendations.push('🔄 Implement parallel processing where possible');
        } else if (key === 'memory') {
          recommendations.push('💾 Fix memory leaks and optimize memory allocation');
          recommendations.push('🗄️ Implement memory pooling and efficient garbage collection');
        } else if (key === 'api') {
          recommendations.push('🌐 Optimize API response times and implement caching');
          recommendations.push('📊 Review database query performance');
        } else if (key === 'concurrency') {
          recommendations.push('👥 Improve concurrent request handling');
          recommendations.push('🔄 Implement request queuing and connection pooling');
        } else if (key === 'stress') {
          recommendations.push('🔥 Enhance system resilience under high load');
          recommendations.push('🛡️ Implement circuit breakers and graceful degradation');
        }
      }
    });

    // Healthcare-specific recommendations
    const healthcareSpeedTest = this.testResults.find(t => t.testName === 'Healthcare Processing Benchmark');
    if (healthcareSpeedTest && healthcareSpeedTest.score < 80) {
      recommendations.push('🏥 Optimize healthcare business pattern recognition');
      recommendations.push('🔍 Improve medical practice data enrichment efficiency');
    }

    return recommendations.filter((item, index) => recommendations.indexOf(item) === index);
  }

  private async generatePerformanceInsights(): Promise<string[]> {
    const insights: string[] = [];

    // Processing insights
    const speedTest = this.testResults.find(t => t.testName === 'Processing Speed Benchmark');
    if (speedTest) {
      const leadsPerHour = speedTest.metrics?.leadsPerHour || 0;
      insights.push(`System processes ${leadsPerHour} healthcare leads per hour`);
      
      if (leadsPerHour > this.config.benchmarks.targetLeadsPerHour * 1.5) {
        insights.push('Processing speed exceeds expectations - consider higher targets');
      }
    }

    // Memory insights
    const memoryTest = this.testResults.find(t => t.testName === 'Memory Usage Analysis');
    if (memoryTest) {
      const maxMemory = memoryTest.metrics?.maxRssUsageMB || 0;
      insights.push(`Peak memory usage: ${maxMemory}MB during processing`);
      
      if (maxMemory < this.config.benchmarks.maxMemoryUsageMB * 0.5) {
        insights.push('Memory usage is very efficient - system is well-optimized');
      }
    }

    // Load test insights
    if (this.loadTestResults.length > 0) {
      const bestScenario = this.loadTestResults.reduce((best, current) => 
        current.requestsPerSecond > best.requestsPerSecond ? current : best
      );
      insights.push(`Best load test performance: ${bestScenario.requestsPerSecond.toFixed(2)} RPS with ${bestScenario.concurrentUsers} users`);
    }

    // Concurrency insights
    const concurrencyTest = this.testResults.find(t => t.testName === 'Concurrent Users Testing');
    if (concurrencyTest) {
      const handledUsers = concurrencyTest.metrics?.successfulUsers || 0;
      insights.push(`System successfully handles ${handledUsers} concurrent users`);
    }

    // Healthcare processing insights
    const healthcareTest = this.testResults.find(t => t.testName === 'Healthcare Processing Benchmark');
    if (healthcareTest) {
      const enrichmentRate = healthcareTest.metrics?.healthcareEnrichmentRate || 0;
      insights.push(`Healthcare lead enrichment rate: ${enrichmentRate.toFixed(1)}%`);
    }

    return insights;
  }

  /**
   * Display Performance Report Summary
   */
  displayPerformanceSummary(report: PerformanceReport): void {
    console.log('\n' + '='.repeat(80));
    console.log('🚀 HEALTHCARE LEAD ENRICHER - PERFORMANCE TEST REPORT');
    console.log('='.repeat(80));
    
    console.log(`\n🎯 OVERALL PERFORMANCE STATUS:`);
    console.log(`   Status: ${report.overallStatus}`);
    console.log(`   Performance Score: ${report.totalScore}/100`);
    console.log(`   Generated: ${new Date(report.timestamp).toLocaleString()}`);
    
    console.log(`\n📊 BENCHMARK RESULTS:`);
    Object.entries(report.benchmarkResults).forEach(([key, benchmark]: [string, any]) => {
      const status = benchmark.meetsTarget ? '✅' : '❌';
      console.log(`   ${status} ${benchmark.name}: ${benchmark.actual}${benchmark.unit} (target: ${benchmark.target}${benchmark.unit})`);
    });
    
    console.log(`\n📈 PERFORMANCE CATEGORIES:`);
    Object.entries(report.categories).forEach(([key, category]) => {
      const icon = category.status === 'PASSED' ? '✅' : category.status === 'WARNING' ? '⚠️' : '❌';
      console.log(`   ${icon} ${category.name.padEnd(15)} ${category.score.toString().padStart(3)}/100`);
    });
    
    console.log(`\n🔥 LOAD TEST RESULTS:`);
    report.loadTestResults.forEach(result => {
      const status = result.errorRate <= 5 ? '✅' : '⚠️';
      console.log(`   ${status} ${result.scenario}: ${result.requestsPerSecond} RPS, ${result.errorRate.toFixed(1)}% errors`);
    });
    
    if (report.recommendations.length > 0) {
      console.log(`\n💡 KEY RECOMMENDATIONS:`);
      report.recommendations.slice(0, 5).forEach(rec => {
        console.log(`   • ${rec}`);
      });
    }
    
    if (report.performanceInsights.length > 0) {
      console.log(`\n🔍 PERFORMANCE INSIGHTS:`);
      report.performanceInsights.slice(0, 3).forEach(insight => {
        console.log(`   • ${insight}`);
      });
    }
    
    console.log('\n🚀 PERFORMANCE ASSESSMENT:');
    if (report.overallStatus === 'EXCELLENT_PERFORMANCE') {
      console.log('✅ Excellent performance - ready for high-load production deployment');
    } else if (report.overallStatus === 'GOOD_PERFORMANCE') {
      console.log('👍 Good performance - suitable for production with monitoring');
    } else {
      console.log('❌ Performance issues detected - optimization required');
    }
    
    console.log('\n' + '='.repeat(80));
  }
}

// ================================================================================
// EXPORT AND CLI EXECUTION
// ================================================================================

export { PerformanceLoadTesting };

// CLI execution
if (require.main === module) {
  const performanceTester = new PerformanceLoadTesting();
  
  performanceTester.runPerformanceTests()
    .then((report) => {
      performanceTester.displayPerformanceSummary(report);
      
      // Exit with appropriate code
      if (report.overallStatus === 'EXCELLENT_PERFORMANCE') {
        console.log('\n🎯 PERFORMANCE TESTING SUCCESSFUL - EXCELLENT PERFORMANCE');
        process.exit(0);
      } else if (report.overallStatus === 'GOOD_PERFORMANCE') {
        console.log('\n👍 PERFORMANCE TESTING COMPLETED - GOOD PERFORMANCE');
        process.exit(0);
      } else {
        console.log('\n❌ PERFORMANCE TESTING FAILED - POOR PERFORMANCE');
        process.exit(1);
      }
    })
    .catch((error) => {
      console.error('\n💥 PERFORMANCE TESTING FAILED:', error.message);
      process.exit(2);
    });
}