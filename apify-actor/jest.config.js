/**
 * Jest Configuration for Apify Lead Enricher Actor  
 * Basic configuration for dependency testing
 */

module.exports = {
  // Test environment
  testEnvironment: 'node',
  
  // Root directory
  rootDir: '.',
  
  // Test files
  testMatch: [
    '<rootDir>/src/**/__tests__/**/*.{js}',
    '<rootDir>/src/**/*.{test,spec}.{js}',
    '<rootDir>/src/**/test-*.test.{js}'
  ],
  
  // Module file extensions
  moduleFileExtensions: ['js', 'json'],
  
  // Test timeout
  testTimeout: 30000,
  
  // Clear mocks
  clearMocks: true,
  restoreMocks: true,
  
  // Verbose output
  verbose: true,
  
  // Pass with no tests
  passWithNoTests: true
};