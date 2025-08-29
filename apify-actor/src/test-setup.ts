/**
 * Jest Test Setup
 * Global test configuration and utilities
 */

import { jest, beforeAll, afterAll, expect } from '@jest/globals';

// Set up global test environment
beforeAll(() => {
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.APIFY_LOCAL_STORAGE_DIR = './test-storage';
  process.env.APIFY_TOKEN = 'test-token';

  // Mock console methods in tests to reduce noise
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'debug').mockImplementation(() => {});
});

afterAll(() => {
  // Restore console methods
  jest.restoreAllMocks();
});

// Global test utilities
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeValidBusinessData(): R;
      toHaveValidMatchFactors(): R;
    }
  }
}

// Custom matchers
expect.extend({
  toBeValidBusinessData(received) {
    const pass =
      received &&
      typeof received === 'object' &&
      typeof received.name === 'string' &&
      received.name.length > 0;

    if (pass) {
      return {
        message: () =>
          `expected ${JSON.stringify(received)} not to be valid business data`,
        pass: true,
      };
    } else {
      return {
        message: () =>
          `expected ${JSON.stringify(received)} to be valid business data`,
        pass: false,
      };
    }
  },

  toHaveValidMatchFactors(received) {
    const pass =
      received &&
      typeof received === 'object' &&
      (received.nameMatch ||
        received.phoneMatch ||
        received.addressMatch ||
        received.websiteMatch);

    if (pass) {
      return {
        message: () =>
          `expected ${JSON.stringify(received)} not to have valid match factors`,
        pass: true,
      };
    } else {
      return {
        message: () =>
          `expected ${JSON.stringify(received)} to have valid match factors`,
        pass: false,
      };
    }
  },
});
