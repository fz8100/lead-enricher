/**
 * Test Runner for Healthcare Matching System
 * Runs standalone tests without requiring the full backend server
 */

import { runHealthcareMatchingTests } from './tests/matching-system.test';
import { logger } from './utils/logger';

async function main() {
  logger.info('Starting Healthcare Lead Enricher Matching System Tests', {
    testDate: new Date().toISOString(),
    environment: 'Test Mode'
  });

  try {
    await runHealthcareMatchingTests();
    logger.info('All matching system tests completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Test execution failed', {
      error: error instanceof Error ? error.message : String(error)
    });
    process.exit(1);
  }
}

// Handle uncaught errors gracefully
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', {
    error: error instanceof Error ? error.message : String(error)
  });
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection', {
    reason: reason instanceof Error ? reason.message : String(reason)
  });
  process.exit(1);
});

// Run the tests
main();