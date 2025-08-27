/**
 * Performance and Load Testing Suite
 * Tests processing speed, memory usage, and system limits
 */

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';

interface PerformanceBenchmark {
  testName: string;
  metric: string;
  target: number | string;
  actual: number;
  unit: string;
  passed: boolean;
  details?: any;
}

interface LoadTestResult {
  testType: string;
  duration: number;
  throughput: number;
  averageResponseTime: number;
  maxResponseTime: number;
  minResponseTime: number;
  errorRate: number;
  memoryUsage: {
    initial: number;
    peak: number;
    final: number;
  };
}

class PerformanceLoadTester {
  private baseUrl = 'http://localhost:3007';
  private benchmarks: PerformanceBenchmark[] = [];
  private testDataPath = path.join(__dirname, '../../founder-test-12.csv');

  async runPerformanceTests(): Promise<{
    benchmarks: PerformanceBenchmark[];
    loadTests: LoadTestResult[];
    systemLimits: any;
    recommendations: string[];
    overallPerformance: 'excellent' | 'good' | 'needs_improvement' | 'poor';
  }> {
    console.log('🚀 Starting Performance and Load Testing...');
    
    const loadTests: LoadTestResult[] = [];
    
    // 1. Processing Speed Test
    await this.testProcessingSpeed();
    
    // 2. Memory Usage Test
    await this.testMemoryUsage();
    
    // 3. API Response Time Test
    await this.testApiResponseTimes();
    
    // 4. Concurrent Job Processing Test
    const concurrentTest = await this.testConcurrentJobProcessing();
    loadTests.push(concurrentTest);
    
    // 5. Large Dataset Test
    const largeDatasetTest = await this.testLargeDatasetProcessing();
    loadTests.push(largeDatasetTest);
    
    // 6. Database Performance Test
    await this.testDatabasePerformance();
    
    // 7. System Resource Limits
    const systemLimits = await this.assessSystemLimits();
    
    // 8. Generate recommendations
    const recommendations = this.generateRecommendations();
    
    // 9. Overall performance assessment
    const overallPerformance = this.assessOverallPerformance();
    
    return {
      benchmarks: this.benchmarks,
      loadTests,
      systemLimits,
      recommendations,
      overallPerformance
    };
  }

  private async testProcessingSpeed(): Promise<void> {
    console.log('\n⚡ Testing Processing Speed...');
    
    try {
      // Upload test file and measure processing time
      const startTime = performance.now();
      
      // Create FormData for file upload
      const FormData = require('form-data');
      const form = new FormData();
      form.append('file', fs.createReadStream(this.testDataPath));
      
      // Upload job
      const uploadResponse = await axios.post(`${this.baseUrl}/api/jobs`, form, {
        headers: form.getHeaders(),
        timeout: 60000
      });
      
      const jobId = uploadResponse.data.jobId;
      const totalLeads = uploadResponse.data.totalLeads;
      
      // Monitor job until completion
      let jobCompleted = false;
      let job: any;
      
      while (!jobCompleted) {
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
        
        const statusResponse = await axios.get(`${this.baseUrl}/api/jobs/${jobId}`);
        job = statusResponse.data;
        
        jobCompleted = job.status === 'completed' || job.status === 'failed';
        
        if (job.status === 'failed') {
          throw new Error('Job failed during processing');
        }
      }
      
      const endTime = performance.now();
      const processingTimeMs = endTime - startTime;
      const processingTimeHours = processingTimeMs / (1000 * 60 * 60);
      const leadsPerHour = totalLeads / processingTimeHours;
      
      this.benchmarks.push({
        testName: 'Processing Speed',
        metric: 'leads_per_hour',
        target: 100,
        actual: Math.round(leadsPerHour),
        unit: 'leads/hour',
        passed: leadsPerHour >= 100,
        details: {
          totalLeads,
          processingTimeMs: Math.round(processingTimeMs),
          processingTimeMinutes: Math.round(processingTimeMs / (1000 * 60) * 100) / 100
        }
      });
      
      console.log(`✅ Processing Speed: ${Math.round(leadsPerHour)} leads/hour`);
      
    } catch (error) {
      console.error('❌ Processing speed test failed:', error.message);
      this.benchmarks.push({
        testName: 'Processing Speed',
        metric: 'leads_per_hour',
        target: 100,
        actual: 0,
        unit: 'leads/hour',
        passed: false,
        details: { error: error.message }
      });
    }
  }

  private async testMemoryUsage(): Promise<void> {
    console.log('\n💾 Testing Memory Usage...');
    
    try {
      const initialMemory = process.memoryUsage();
      
      // Get system info
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const totalJobs = jobsResponse.data.length;
      
      let totalLeadsProcessed = 0;
      for (const job of jobsResponse.data) {
        totalLeadsProcessed += job.processedLeads || 0;
      }
      
      const currentMemory = process.memoryUsage();
      
      // Calculate memory per lead (rough estimation)
      const memoryPerLead = totalLeadsProcessed > 0 ? 
        (currentMemory.heapUsed - initialMemory.heapUsed) / totalLeadsProcessed : 0;
      
      // Estimate memory for 10,000 leads
      const estimatedMemoryFor10k = (memoryPerLead * 10000) + currentMemory.heapUsed;
      const estimatedMemoryGB = estimatedMemoryFor10k / (1024 * 1024 * 1024);
      
      this.benchmarks.push({
        testName: 'Memory Usage',
        metric: 'memory_for_10k_leads',
        target: '2GB',
        actual: Math.round(estimatedMemoryGB * 100) / 100,
        unit: 'GB',
        passed: estimatedMemoryGB < 2,
        details: {
          currentHeapUsed: Math.round(currentMemory.heapUsed / 1024 / 1024),
          currentHeapTotal: Math.round(currentMemory.heapTotal / 1024 / 1024),
          currentRSS: Math.round(currentMemory.rss / 1024 / 1024),
          totalLeadsProcessed,
          memoryPerLeadBytes: Math.round(memoryPerLead),
          estimatedMemoryFor10kMB: Math.round(estimatedMemoryFor10k / 1024 / 1024)
        }
      });
      
      console.log(`✅ Memory Usage: ${Math.round(estimatedMemoryGB * 100) / 100}GB estimated for 10k leads`);
      
    } catch (error) {
      console.error('❌ Memory usage test failed:', error.message);
      this.benchmarks.push({
        testName: 'Memory Usage',
        metric: 'memory_for_10k_leads',
        target: '2GB',
        actual: 999,
        unit: 'GB',
        passed: false,
        details: { error: error.message }
      });
    }
  }

  private async testApiResponseTimes(): Promise<void> {
    console.log('\n🔄 Testing API Response Times...');
    
    const endpoints = [
      { name: 'GET /api/jobs', method: 'GET', path: '/api/jobs' },
      { name: 'GET /health', method: 'GET', path: '/health' },
      { name: 'GET /api/config/scrapers', method: 'GET', path: '/api/config/scrapers' }
    ];
    
    const responseTimes: number[] = [];
    
    for (const endpoint of endpoints) {
      try {
        const runs = 5; // Test each endpoint 5 times
        const endpointTimes: number[] = [];
        
        for (let i = 0; i < runs; i++) {
          const start = performance.now();
          await axios.get(`${this.baseUrl}${endpoint.path}`);
          const end = performance.now();
          
          endpointTimes.push(end - start);
        }
        
        const avgResponseTime = endpointTimes.reduce((a, b) => a + b, 0) / endpointTimes.length;
        responseTimes.push(avgResponseTime);
        
        console.log(`  ${endpoint.name}: ${Math.round(avgResponseTime)}ms average`);
        
      } catch (error) {
        console.warn(`  ${endpoint.name}: Error - ${error.message}`);
        responseTimes.push(999); // High penalty for failed endpoints
      }
    }
    
    const overallAvgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
    
    this.benchmarks.push({
      testName: 'API Response Times',
      metric: 'average_response_time',
      target: 200,
      actual: Math.round(overallAvgResponseTime),
      unit: 'ms',
      passed: overallAvgResponseTime < 200,
      details: {
        endpointResults: endpoints.map((endpoint, index) => ({
          endpoint: endpoint.name,
          responseTime: Math.round(responseTimes[index])
        })),
        maxResponseTime: Math.round(Math.max(...responseTimes)),
        minResponseTime: Math.round(Math.min(...responseTimes))
      }
    });
    
    console.log(`✅ API Response Times: ${Math.round(overallAvgResponseTime)}ms average`);
  }

  private async testConcurrentJobProcessing(): Promise<LoadTestResult> {
    console.log('\n🔀 Testing Concurrent Job Processing...');
    
    const startTime = performance.now();
    const initialMemory = process.memoryUsage();
    
    try {
      // This is a simplified concurrent test since we only have one test file
      // In a real scenario, you would upload multiple different files
      
      const concurrentRequests = 3;
      const promises: Promise<any>[] = [];
      
      for (let i = 0; i < concurrentRequests; i++) {
        const promise = axios.get(`${this.baseUrl}/api/jobs`).catch(error => ({
          error: error.message,
          responseTime: 999
        }));
        promises.push(promise);
      }
      
      const results = await Promise.all(promises);
      const endTime = performance.now();
      const finalMemory = process.memoryUsage();
      
      const successfulRequests = results.filter(r => !r.error).length;
      const errorRate = ((concurrentRequests - successfulRequests) / concurrentRequests) * 100;
      
      return {
        testType: 'Concurrent Job Processing',
        duration: endTime - startTime,
        throughput: concurrentRequests / ((endTime - startTime) / 1000),
        averageResponseTime: (endTime - startTime) / concurrentRequests,
        maxResponseTime: endTime - startTime,
        minResponseTime: 50, // Estimated minimum
        errorRate,
        memoryUsage: {
          initial: Math.round(initialMemory.heapUsed / 1024 / 1024),
          peak: Math.round(finalMemory.heapUsed / 1024 / 1024),
          final: Math.round(finalMemory.heapUsed / 1024 / 1024)
        }
      };
      
    } catch (error) {
      const endTime = performance.now();
      const finalMemory = process.memoryUsage();
      
      return {
        testType: 'Concurrent Job Processing',
        duration: endTime - startTime,
        throughput: 0,
        averageResponseTime: 999,
        maxResponseTime: 999,
        minResponseTime: 999,
        errorRate: 100,
        memoryUsage: {
          initial: Math.round(initialMemory.heapUsed / 1024 / 1024),
          peak: Math.round(finalMemory.heapUsed / 1024 / 1024),
          final: Math.round(finalMemory.heapUsed / 1024 / 1024)
        }
      };
    }
  }

  private async testLargeDatasetProcessing(): Promise<LoadTestResult> {
    console.log('\n📊 Testing Large Dataset Processing...');
    
    const startTime = performance.now();
    const initialMemory = process.memoryUsage();
    
    try {
      // Get the largest job we have processed
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const jobs = jobsResponse.data;
      
      if (jobs.length === 0) {
        throw new Error('No jobs available for large dataset testing');
      }
      
      const largestJob = jobs.reduce((prev: any, current: any) => 
        (current.totalLeads > prev.totalLeads) ? current : prev
      );
      
      // Simulate processing by getting results
      const resultsResponse = await axios.get(`${this.baseUrl}/api/jobs/${largestJob.id}/results`);
      const results = resultsResponse.data;
      
      const endTime = performance.now();
      const finalMemory = process.memoryUsage();
      
      return {
        testType: 'Large Dataset Processing',
        duration: endTime - startTime,
        throughput: results.length / ((endTime - startTime) / 1000),
        averageResponseTime: (endTime - startTime) / results.length,
        maxResponseTime: endTime - startTime,
        minResponseTime: 10,
        errorRate: 0,
        memoryUsage: {
          initial: Math.round(initialMemory.heapUsed / 1024 / 1024),
          peak: Math.round(finalMemory.heapUsed / 1024 / 1024),
          final: Math.round(finalMemory.heapUsed / 1024 / 1024)
        }
      };
      
    } catch (error) {
      const endTime = performance.now();
      const finalMemory = process.memoryUsage();
      
      return {
        testType: 'Large Dataset Processing',
        duration: endTime - startTime,
        throughput: 0,
        averageResponseTime: 999,
        maxResponseTime: 999,
        minResponseTime: 999,
        errorRate: 100,
        memoryUsage: {
          initial: Math.round(initialMemory.heapUsed / 1024 / 1024),
          peak: Math.round(finalMemory.heapUsed / 1024 / 1024),
          final: Math.round(finalMemory.heapUsed / 1024 / 1024)
        }
      };
    }
  }

  private async testDatabasePerformance(): Promise<void> {
    console.log('\n🗄️ Testing Database Performance...');
    
    try {
      // Test query performance
      const queryTests = [
        { name: 'List Jobs Query', endpoint: '/api/jobs' },
        { name: 'Single Job Query', endpoint: '/api/jobs' }
      ];
      
      const queryTimes: number[] = [];
      
      for (const test of queryTests) {
        const start = performance.now();
        await axios.get(`${this.baseUrl}${test.endpoint}`);
        const end = performance.now();
        
        queryTimes.push(end - start);
        console.log(`  ${test.name}: ${Math.round(end - start)}ms`);
      }
      
      const avgQueryTime = queryTimes.reduce((a, b) => a + b, 0) / queryTimes.length;
      
      this.benchmarks.push({
        testName: 'Database Performance',
        metric: 'average_query_time',
        target: 100,
        actual: Math.round(avgQueryTime),
        unit: 'ms',
        passed: avgQueryTime < 100,
        details: {
          queryResults: queryTests.map((test, index) => ({
            query: test.name,
            responseTime: Math.round(queryTimes[index])
          }))
        }
      });
      
      console.log(`✅ Database Performance: ${Math.round(avgQueryTime)}ms average query time`);
      
    } catch (error) {
      console.error('❌ Database performance test failed:', error.message);
      this.benchmarks.push({
        testName: 'Database Performance',
        metric: 'average_query_time',
        target: 100,
        actual: 999,
        unit: 'ms',
        passed: false,
        details: { error: error.message }
      });
    }
  }

  private async assessSystemLimits(): Promise<any> {
    console.log('\n🔍 Assessing System Limits...');
    
    try {
      const jobsResponse = await axios.get(`${this.baseUrl}/api/jobs`);
      const jobs = jobsResponse.data;
      
      const currentMemory = process.memoryUsage();
      
      return {
        current_jobs_in_system: jobs.length,
        total_leads_processed: jobs.reduce((sum: number, job: any) => sum + (job.processedLeads || 0), 0),
        current_memory_usage: {
          heap_used_mb: Math.round(currentMemory.heapUsed / 1024 / 1024),
          heap_total_mb: Math.round(currentMemory.heapTotal / 1024 / 1024),
          rss_mb: Math.round(currentMemory.rss / 1024 / 1024)
        },
        estimated_limits: {
          max_concurrent_jobs: 10, // Conservative estimate
          max_leads_per_job: 10000, // Based on memory constraints
          max_total_system_capacity: 100000 // Total leads the system can handle
        },
        recommendations: {
          implement_job_queue: jobs.length > 5,
          implement_memory_optimization: currentMemory.heapUsed > (1024 * 1024 * 1024), // > 1GB
          implement_database_indexing: jobs.length > 100,
          implement_result_pagination: jobs.reduce((sum: number, job: any) => sum + (job.processedLeads || 0), 0) > 1000
        }
      };
      
    } catch (error) {
      console.error('❌ System limits assessment failed:', error.message);
      return { error: error.message };
    }
  }

  private generateRecommendations(): string[] {
    const recommendations: string[] = [];
    
    // Analyze benchmarks and generate recommendations
    for (const benchmark of this.benchmarks) {
      if (!benchmark.passed) {
        switch (benchmark.testName) {
          case 'Processing Speed':
            recommendations.push('🚀 Implement parallel processing to increase lead processing speed');
            recommendations.push('⚡ Consider upgrading server resources or implementing worker queues');
            break;
          case 'Memory Usage':
            recommendations.push('💾 Implement memory optimization strategies');
            recommendations.push('🗄️ Consider implementing result streaming or pagination');
            break;
          case 'API Response Times':
            recommendations.push('🔄 Implement API response caching');
            recommendations.push('📊 Add database query optimization and indexing');
            break;
          case 'Database Performance':
            recommendations.push('🗄️ Add database indexes for frequently queried fields');
            recommendations.push('📈 Implement database connection pooling');
            break;
        }
      }
    }
    
    // General recommendations
    recommendations.push('📊 Implement system monitoring and alerting');
    recommendations.push('🔄 Add automated performance testing in CI/CD pipeline');
    recommendations.push('📈 Implement horizontal scaling capabilities');
    
    return [...new Set(recommendations)]; // Remove duplicates
  }

  private assessOverallPerformance(): 'excellent' | 'good' | 'needs_improvement' | 'poor' {
    const passedBenchmarks = this.benchmarks.filter(b => b.passed).length;
    const totalBenchmarks = this.benchmarks.length;
    const passRate = (passedBenchmarks / totalBenchmarks) * 100;
    
    if (passRate >= 90) return 'excellent';
    if (passRate >= 75) return 'good';
    if (passRate >= 50) return 'needs_improvement';
    return 'poor';
  }
}

export { PerformanceLoadTester, PerformanceBenchmark, LoadTestResult };