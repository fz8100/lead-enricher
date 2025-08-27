/**
 * Test Runner for Healthcare Matching System
 * Runs standalone tests without requiring the full backend server
 */

import { runHealthcareMatchingTests } from './tests/matching-system.test';

async function main() {
  console.log('🚀 Starting Healthcare Lead Enricher Matching System Tests');
  console.log('📅 Test Date:', new Date().toISOString());
  console.log('🔧 Environment: Test Mode');
  console.log('');

  try {
    await runHealthcareMatchingTests();
    console.log('\n✅ All tests completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Test execution failed:', error);
    process.exit(1);
  }
}

// Handle uncaught errors gracefully
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('💥 Unhandled Rejection:', reason);
  process.exit(1);
});

// Run the tests
main();