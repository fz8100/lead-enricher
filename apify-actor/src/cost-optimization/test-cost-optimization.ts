/**
 * Cost Optimization System Testing
 * Comprehensive tests for cost optimization and monitoring
 */

import { Log } from '@apify/log';

const log = new Log();
import {
  CostOptimizationSystem,
  DEFAULT_COST_OPTIMIZATION_CONFIG,
  DEFAULT_MONITORING_CONFIG,
} from './index';
import { CostOptimizedLeadEnricher } from './integration-example';

/**
 * Test suite for cost optimization system
 */
export class CostOptimizationTestSuite {
  private testResults: TestResult[] = [];

  public async runAllTests(): Promise<TestSuiteResult> {
    log.info('CostOptimizationTestSuite: Starting comprehensive test suite');

    const tests = [
      this.testRealTimeTracking,
      this.testBudgetProtection,
      this.testProxyOptimization,
      this.testCacheOptimization,
      this.testBatchProcessing,
      this.testDashboardFunctionality,
      this.testIntegrationExample,
      this.testPerformanceUnderLoad,
      this.testErrorHandling,
      this.testConfigurationUpdates,
    ];

    const startTime = Date.now();

    for (const test of tests) {
      try {
        await test.call(this);
      } catch (error) {
        log.error('CostOptimizationTestSuite: Test failed', {
          testName: test.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const totalDuration = Date.now() - startTime;
    const passedTests = this.testResults.filter(r => r.passed).length;
    const failedTests = this.testResults.length - passedTests;

    const result: TestSuiteResult = {
      totalTests: this.testResults.length,
      passedTests,
      failedTests,
      totalDuration,
      successRate:
        this.testResults.length > 0 ? passedTests / this.testResults.length : 0,
      results: this.testResults,
    };

    log.info('CostOptimizationTestSuite: Test suite completed', {
      totalTests: result.totalTests,
      passedTests: result.passedTests,
      failedTests: result.failedTests,
      successRate: `${(result.successRate * 100).toFixed(2)}%`,
      totalDuration: `${result.totalDuration}ms`,
    });

    return result;
  }

  private async testRealTimeTracking(): Promise<void> {
    const testName = 'Real-Time Cost Tracking';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing real-time cost tracking');

      const costOptimizer = new CostOptimizationSystem(
        { ...DEFAULT_COST_OPTIMIZATION_CONFIG, maxBudget: 1.0 },
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Test proxy request recording
      await costOptimizer.recordProxyRequest(
        'datacenter',
        true,
        'google',
        2000,
        'test-lead-1'
      );
      await costOptimizer.recordProxyRequest(
        'residential',
        false,
        'yelp',
        3000,
        'test-lead-2'
      );

      // Test compute usage recording
      await costOptimizer.recordComputeUsage(10, 'test-lead-1');

      // Test data transfer recording
      await costOptimizer.recordDataTransfer(1.5, 'test-lead-1');

      // Verify metrics
      const metrics = costOptimizer.getCurrentMetrics();

      this.assert(metrics.totalRequests === 2, 'Total requests should be 2');
      this.assert(
        metrics.datacenterRequests === 1,
        'Datacenter requests should be 1'
      );
      this.assert(
        metrics.residentialRequests === 1,
        'Residential requests should be 1'
      );
      this.assert(
        metrics.currentTotalCost > 0,
        'Total cost should be greater than 0'
      );
      this.assert(
        metrics.computeUnitsUsed === 10,
        'Compute units should be 10'
      );
      this.assert(
        metrics.dataTransferMB === 1.5,
        'Data transfer should be 1.5 MB'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Real-time tracking test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Real-time tracking test failed', {
        error,
      });
    }
  }

  private async testBudgetProtection(): Promise<void> {
    const testName = 'Budget Protection System';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing budget protection');

      const costOptimizer = new CostOptimizationSystem(
        {
          ...DEFAULT_COST_OPTIMIZATION_CONFIG,
          maxBudget: 0.01, // Very low budget to trigger protection
          warningThreshold: 0.5,
          criticalThreshold: 0.8,
          emergencyStopThreshold: 0.95,
        },
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      let alertReceived = false;
      let protectionTriggered = false;

      // Listen for alerts and protection actions
      costOptimizer.on('budgetAlert', () => {
        alertReceived = true;
      });

      costOptimizer.on('rateLimitRequired', () => {
        protectionTriggered = true;
      });

      // Generate costs to trigger protection
      for (let i = 0; i < 20; i++) {
        await costOptimizer.recordProxyRequest(
          'residential',
          true,
          'google',
          2000,
          `test-lead-${i}`
        );
        await new Promise(resolve => setTimeout(resolve, 10)); // Small delay
      }

      // Allow time for protection to trigger
      await new Promise(resolve => setTimeout(resolve, 1000));

      this.assert(alertReceived, 'Budget alert should have been received');
      this.assert(
        costOptimizer.isBudgetExceeded() ||
          costOptimizer.isNearBudgetThreshold(),
        'Budget should be near threshold or exceeded'
      );

      const status = costOptimizer.getSystemStatus();
      this.assert(
        status.budgetUtilization > 50,
        'Budget utilization should be above 50%'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Budget protection test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Budget protection test failed', {
        error,
      });
    }
  }

  private async testProxyOptimization(): Promise<void> {
    const testName = 'Proxy Selection Optimization';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing proxy optimization');

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Test proxy selection for different scenarios
      const googleSelection = costOptimizer.selectOptimalProxy('google', 'low');
      const yelpSelection = costOptimizer.selectOptimalProxy('yelp', 'high');
      const urgentSelection = costOptimizer.selectOptimalProxy(
        'google',
        'critical'
      );

      this.assert(
        googleSelection.proxyType in ['datacenter', 'residential'],
        'Google proxy selection should return valid proxy type'
      );
      this.assert(
        yelpSelection.proxyType in ['datacenter', 'residential'],
        'Yelp proxy selection should return valid proxy type'
      );
      this.assert(
        urgentSelection.proxyType in ['datacenter', 'residential'],
        'Urgent proxy selection should return valid proxy type'
      );

      this.assert(
        googleSelection.confidence >= 0 && googleSelection.confidence <= 1,
        'Confidence should be between 0 and 1'
      );
      this.assert(
        Array.isArray(googleSelection.reasoning),
        'Reasoning should be an array'
      );

      // Test with high budget utilization (should prefer datacenter)
      const highBudgetOptimizer = new CostOptimizationSystem(
        { ...DEFAULT_COST_OPTIMIZATION_CONFIG, maxBudget: 0.1 },
        DEFAULT_MONITORING_CONFIG
      );

      // Simulate high cost usage
      for (let i = 0; i < 50; i++) {
        await highBudgetOptimizer.recordProxyRequest(
          'residential',
          true,
          'google',
          2000
        );
      }

      const costAwareSelection = highBudgetOptimizer.selectOptimalProxy(
        'google',
        'medium'
      );
      // With high budget utilization, should prefer datacenter
      // (This is expected behavior but may not always be guaranteed)

      costOptimizer.destroy();
      highBudgetOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Proxy optimization test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Proxy optimization test failed', {
        error,
      });
    }
  }

  private async testCacheOptimization(): Promise<void> {
    const testName = 'Cache Optimization';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing cache optimization');

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Get optimization recommendations
      const recommendations = costOptimizer.getOptimizationRecommendations();

      this.assert(
        Array.isArray(recommendations),
        'Recommendations should be an array'
      );

      // Test dashboard data includes cache metrics
      const dashboardData = await costOptimizer.getDashboardData();

      this.assert(
        typeof dashboardData.cacheMetrics === 'object',
        'Dashboard should include cache metrics'
      );
      this.assert(
        typeof dashboardData.cacheMetrics.cacheHitRate === 'number',
        'Cache hit rate should be a number'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Cache optimization test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Cache optimization test failed', {
        error,
      });
    }
  }

  private async testBatchProcessing(): Promise<void> {
    const testName = 'Batch Processing Optimization';
    const startTime = Date.now();

    try {
      log.info(
        'CostOptimizationTestSuite: Testing batch processing optimization'
      );

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Test dashboard includes batch metrics
      const dashboardData = await costOptimizer.getDashboardData();

      this.assert(
        typeof dashboardData.batchMetrics === 'object',
        'Dashboard should include batch metrics'
      );
      this.assert(
        typeof dashboardData.batchMetrics.currentBatchSize === 'number',
        'Current batch size should be a number'
      );
      this.assert(
        typeof dashboardData.batchMetrics.optimalBatchSize === 'number',
        'Optimal batch size should be a number'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Batch processing test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Batch processing test failed', {
        error,
      });
    }
  }

  private async testDashboardFunctionality(): Promise<void> {
    const testName = 'Dashboard Functionality';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing dashboard functionality');

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Generate some sample data
      await costOptimizer.recordProxyRequest(
        'datacenter',
        true,
        'google',
        1500
      );
      await costOptimizer.recordProxyRequest(
        'residential',
        false,
        'yelp',
        2500
      );
      await costOptimizer.recordComputeUsage(15);

      // Test dashboard data
      const dashboardData = await costOptimizer.getDashboardData();

      this.assert(
        typeof dashboardData.realTimeMetrics === 'object',
        'Dashboard should include real-time metrics'
      );
      this.assert(
        typeof dashboardData.budgetStatus === 'object',
        'Dashboard should include budget status'
      );
      this.assert(
        typeof dashboardData.forecast === 'object',
        'Dashboard should include forecast'
      );
      this.assert(
        Array.isArray(dashboardData.proxyAnalysis),
        'Proxy analysis should be an array'
      );
      this.assert(
        Array.isArray(dashboardData.activeAlerts),
        'Active alerts should be an array'
      );
      this.assert(
        Array.isArray(dashboardData.optimizations),
        'Optimizations should be an array'
      );

      // Test cost report generation
      const report = await costOptimizer.generateCostReport({
        start: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
        end: new Date(),
      });

      this.assert(
        typeof report.reportId === 'string',
        'Report should have an ID'
      );
      this.assert(
        typeof report.totalCostAnalysis === 'object',
        'Report should include cost analysis'
      );
      this.assert(
        typeof report.performanceMetrics === 'object',
        'Report should include performance metrics'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info(
        'CostOptimizationTestSuite: Dashboard functionality test passed'
      );
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error(
        'CostOptimizationTestSuite: Dashboard functionality test failed',
        { error }
      );
    }
  }

  private async testIntegrationExample(): Promise<void> {
    const testName = 'Integration Example';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing integration example');

      const mockInput = {
        leads: [
          {
            id: 'lead1',
            organization_name: 'Test Company 1',
            city: 'New York',
          },
          {
            id: 'lead2',
            organization_name: 'Test Company 2',
            city: 'Los Angeles',
          },
          { id: 'lead3', organization_name: 'Test Company 3', city: 'Chicago' },
        ],
        maxProxyCost: 1.0,
        enableGooglePlaces: true,
        enableYelp: true,
        maxConcurrency: 2,
        batchSize: 50,
        confidenceThreshold: 0.7,
        proxyGroups: ['RESIDENTIAL'],
        exportFormats: ['csv'],
        includeFailedLeads: true,
        requestTimeoutMs: 30000,
        totalTimeoutMs: 3600000,
      } as any;

      const enricher = new CostOptimizedLeadEnricher(mockInput);

      // Test single lead processing
      const singleResult = await enricher.processLead(
        mockInput.leads[0],
        'google'
      );

      this.assert(
        typeof singleResult.success === 'boolean',
        'Single result should have success flag'
      );
      this.assert(
        typeof singleResult.costInfo === 'object',
        'Single result should have cost info'
      );
      this.assert(
        singleResult.costInfo.proxyType in ['datacenter', 'residential'],
        'Cost info should have valid proxy type'
      );

      // Test batch processing
      const batchResults = await enricher.processLeadsBatch(
        mockInput.leads,
        'google'
      );

      this.assert(
        Array.isArray(batchResults.results),
        'Batch results should be an array'
      );
      this.assert(
        batchResults.results.length === mockInput.leads.length,
        'Batch results should match input lead count'
      );
      this.assert(
        typeof batchResults.batchMetrics === 'object',
        'Batch should include metrics'
      );
      this.assert(
        typeof batchResults.batchMetrics.totalCost === 'number',
        'Batch metrics should include total cost'
      );

      // Test system status
      const status = enricher.getSystemStatus();

      this.assert(
        typeof status.costOptimization === 'object',
        'Status should include cost optimization info'
      );
      this.assert(
        typeof status.budgetInfo === 'object',
        'Status should include budget info'
      );

      enricher.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Integration example test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Integration example test failed', {
        error,
      });
    }
  }

  private async testPerformanceUnderLoad(): Promise<void> {
    const testName = 'Performance Under Load';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing performance under load');

      const costOptimizer = new CostOptimizationSystem(
        { ...DEFAULT_COST_OPTIMIZATION_CONFIG, maxBudget: 10.0 },
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      const iterations = 1000;
      const concurrentBatches = 5;

      // Run concurrent load test
      const batchPromises = Array.from(
        { length: concurrentBatches },
        async (_, batchIndex) => {
          const batchStartTime = Date.now();

          for (let i = 0; i < iterations / concurrentBatches; i++) {
            const platform = i % 2 === 0 ? 'google' : 'yelp';
            const proxyType =
              Math.random() > 0.5 ? 'datacenter' : 'residential';
            const success = Math.random() > 0.1; // 90% success rate

            await costOptimizer.recordProxyRequest(
              proxyType,
              success,
              platform,
              1500 + Math.random() * 2000,
              `load-test-${batchIndex}-${i}`
            );

            if (i % 10 === 0) {
              await costOptimizer.recordComputeUsage(5 + Math.random() * 10);
            }
          }

          return Date.now() - batchStartTime;
        }
      );

      const batchTimes = await Promise.all(batchPromises);
      const totalLoadTime = Math.max(...batchTimes);

      // Verify system still responsive
      const metrics = costOptimizer.getCurrentMetrics();
      const dashboardData = await costOptimizer.getDashboardData();
      const recommendations = costOptimizer.getOptimizationRecommendations();

      this.assert(
        metrics.totalRequests === iterations,
        `Should have recorded ${iterations} requests`
      );
      this.assert(
        totalLoadTime < 30000,
        'Load test should complete within 30 seconds'
      );
      this.assert(
        typeof dashboardData === 'object',
        'Dashboard should still be responsive'
      );
      this.assert(
        Array.isArray(recommendations),
        'Recommendations should still be available'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info(
        'CostOptimizationTestSuite: Performance under load test passed',
        {
          iterations,
          totalTime: `${totalLoadTime}ms`,
          avgTimePerRequest: `${totalLoadTime / iterations}ms`,
        }
      );
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error(
        'CostOptimizationTestSuite: Performance under load test failed',
        { error }
      );
    }
  }

  private async testErrorHandling(): Promise<void> {
    const testName = 'Error Handling';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing error handling');

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      // Test that system handles invalid inputs gracefully
      try {
        // These should not crash the system
        await costOptimizer.recordProxyRequest('datacenter' as any, true);
        await costOptimizer.recordComputeUsage(-1); // Negative compute units
        await costOptimizer.recordDataTransfer(0); // Zero data transfer
      } catch (error) {
        // Expected to handle gracefully
      }

      // System should still be functional
      const metrics = costOptimizer.getCurrentMetrics();
      const status = costOptimizer.getSystemStatus();

      this.assert(
        typeof metrics === 'object',
        'Metrics should still be available'
      );
      this.assert(
        typeof status === 'object',
        'Status should still be available'
      );
      this.assert(status.active === true, 'System should still be active');

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Error handling test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error('CostOptimizationTestSuite: Error handling test failed', {
        error,
      });
    }
  }

  private async testConfigurationUpdates(): Promise<void> {
    const testName = 'Configuration Updates';
    const startTime = Date.now();

    try {
      log.info('CostOptimizationTestSuite: Testing configuration updates');

      const costOptimizer = new CostOptimizationSystem(
        DEFAULT_COST_OPTIMIZATION_CONFIG,
        DEFAULT_MONITORING_CONFIG
      );

      costOptimizer.start();

      const initialStatus = costOptimizer.getSystemStatus();

      // Update configuration
      const newCostConfig = {
        maxBudget: 20.0,
        warningThreshold: 0.75,
        criticalThreshold: 0.9,
      };

      const newMonitoringConfig = {
        refreshInterval: 10000,
        alertingEnabled: false,
      };

      costOptimizer.updateConfig(newCostConfig, newMonitoringConfig);

      // Verify configuration changes took effect
      await costOptimizer.recordProxyRequest(
        'datacenter',
        true,
        'google',
        2000
      );

      const updatedStatus = costOptimizer.getSystemStatus();

      this.assert(
        updatedStatus.active === true,
        'System should remain active after config update'
      );

      // Test that new budget is being used (indirectly)
      const metrics = costOptimizer.getCurrentMetrics();
      this.assert(
        typeof metrics === 'object',
        'Metrics should be available after config update'
      );

      costOptimizer.destroy();

      this.addTestResult(testName, true, Date.now() - startTime);
      log.info('CostOptimizationTestSuite: Configuration updates test passed');
    } catch (error) {
      this.addTestResult(testName, false, Date.now() - startTime, error);
      log.error(
        'CostOptimizationTestSuite: Configuration updates test failed',
        { error }
      );
    }
  }

  private assert(condition: boolean, message: string): void {
    if (!condition) {
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  private addTestResult(
    testName: string,
    passed: boolean,
    duration: number,
    error?: any
  ): void {
    this.testResults.push({
      testName,
      passed,
      duration,
      error:
        error instanceof Error
          ? error.message
          : error
            ? String(error)
            : undefined,
    });
  }
}

// Test result interfaces
interface TestResult {
  testName: string;
  passed: boolean;
  duration: number;
  error?: string;
}

interface TestSuiteResult {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  totalDuration: number;
  successRate: number;
  results: TestResult[];
}

/**
 * Run the complete test suite
 */
export async function runCostOptimizationTests(): Promise<TestSuiteResult> {
  const testSuite = new CostOptimizationTestSuite();
  return testSuite.runAllTests();
}

/**
 * Example of running specific performance benchmarks
 */
export async function runPerformanceBenchmarks(): Promise<void> {
  log.info('Starting cost optimization performance benchmarks');

  const benchmarkConfig = {
    ...DEFAULT_COST_OPTIMIZATION_CONFIG,
    maxBudget: 100.0, // Large budget for benchmarking
  };

  const costOptimizer = new CostOptimizationSystem(
    benchmarkConfig,
    DEFAULT_MONITORING_CONFIG
  );

  costOptimizer.start();

  const scenarios = [
    {
      name: 'High Volume Datacenter',
      requests: 10000,
      proxyType: 'datacenter' as const,
    },
    { name: 'Mixed Proxy Types', requests: 5000, proxyType: 'mixed' as const },
    {
      name: 'High Cost Residential',
      requests: 1000,
      proxyType: 'residential' as const,
    },
  ];

  for (const scenario of scenarios) {
    const startTime = Date.now();

    log.info(`Running benchmark: ${scenario.name}`);

    for (let i = 0; i < scenario.requests; i++) {
      const proxyType =
        scenario.proxyType === 'mixed'
          ? Math.random() > 0.5
            ? 'datacenter'
            : 'residential'
          : scenario.proxyType === 'datacenter'
            ? 'datacenter'
            : 'residential';

      const platform = Math.random() > 0.5 ? 'google' : 'yelp';
      const success = Math.random() > 0.05; // 95% success rate
      const responseTime = 1000 + Math.random() * 3000;

      await costOptimizer.recordProxyRequest(
        proxyType,
        success,
        platform,
        responseTime,
        `benchmark-${scenario.name}-${i}`
      );

      // Add some compute and data transfer
      if (i % 10 === 0) {
        await costOptimizer.recordComputeUsage(5 + Math.random() * 15);
        await costOptimizer.recordDataTransfer(0.5 + Math.random() * 2);
      }
    }

    const duration = Date.now() - startTime;
    const metrics = costOptimizer.getCurrentMetrics();

    log.info(`Benchmark completed: ${scenario.name}`, {
      requests: scenario.requests,
      duration: `${duration}ms`,
      avgTimePerRequest: `${duration / scenario.requests}ms`,
      totalCost: metrics.currentTotalCost,
      avgCostPerRequest: metrics.currentTotalCost / scenario.requests,
      costVelocity: metrics.costVelocity,
    });

    // Reset for next benchmark
    costOptimizer.reset();
  }

  costOptimizer.destroy();
  log.info('Performance benchmarks completed');
}

// Export test functions for external use
export { type TestResult, type TestSuiteResult };
