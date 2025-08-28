#!/usr/bin/env ts-node

/**
 * Production Test Runner
 * Executes comprehensive production tests and generates reports
 */

import { ProductionTestSuite, ProductionTestConfig } from './production-test-suite';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

async function runProductionTests() {
  console.log('🧪 Starting Production Test Suite for Lead Enricher Actor');
  console.log('=' .repeat(60));

  const config: ProductionTestConfig = {
    maxTestDuration: 300000, // 5 minutes
    expectedSuccessRate: 0.8, // 80%
    expectedResponseTime: 5000, // 5 seconds per lead
    validateExports: true,
    enableStressTest: process.env.ENABLE_STRESS_TEST === 'true'
  };

  const testSuite = new ProductionTestSuite(config);

  try {
    const startTime = Date.now();
    const { passed, results } = await testSuite.runTestSuite();
    const duration = Date.now() - startTime;

    // Generate detailed report
    const report = testSuite.generateReport();
    
    // Ensure reports directory exists
    const reportsDir = join(__dirname, '..', 'reports');
    if (!existsSync(reportsDir)) {
      mkdirSync(reportsDir, { recursive: true });
    }

    // Save test report
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-');
    const reportPath = join(reportsDir, `production-test-report-${timestamp}.md`);
    writeFileSync(reportPath, report);

    // Save JSON results
    const jsonResultsPath = join(reportsDir, `production-test-results-${timestamp}.json`);
    const jsonResults = {
      timestamp: new Date().toISOString(),
      passed,
      totalTests: results.length,
      passedTests: results.filter(r => r.passed).length,
      failedTests: results.filter(r => !r.passed).length,
      duration,
      config,
      results
    };
    writeFileSync(jsonResultsPath, JSON.stringify(jsonResults, null, 2));

    // Console output
    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST SUITE SUMMARY');
    console.log('=' .repeat(60));
    console.log(`Overall Status: ${passed ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`Total Tests: ${results.length}`);
    console.log(`Passed: ${results.filter(r => r.passed).length}`);
    console.log(`Failed: ${results.filter(r => !r.passed).length}`);
    console.log(`Duration: ${duration}ms`);
    console.log(`Success Rate: ${Math.round((results.filter(r => r.passed).length / results.length) * 100)}%`);
    
    console.log('\n📁 REPORTS GENERATED:');
    console.log(`- Markdown Report: ${reportPath}`);
    console.log(`- JSON Results: ${jsonResultsPath}`);

    // Detailed test results
    console.log('\n📋 DETAILED RESULTS:');
    console.log('-'.repeat(60));
    
    for (const result of results) {
      const status = result.passed ? '✅' : '❌';
      const duration = `${result.duration}ms`.padEnd(8);
      console.log(`${status} ${duration} ${result.testName}`);
      if (!result.passed && result.error) {
        console.log(`    Error: ${result.error}`);
      }
      console.log(`    Details: ${result.details}`);
    }

    console.log('\n' + '='.repeat(60));

    if (passed) {
      console.log('🎉 All tests passed! Actor is ready for production deployment.');
      process.exit(0);
    } else {
      console.log('🚨 Some tests failed. Please review and fix issues before production deployment.');
      process.exit(1);
    }

  } catch (error) {
    console.error('💥 Test suite execution failed:', error);
    process.exit(1);
  }
}

// Execute if run directly
if (require.main === module) {
  runProductionTests().catch(console.error);
}

export { runProductionTests };