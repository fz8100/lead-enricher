/**
 * Environment Variables Validation
 * Ensures all required environment variables are present and valid
 */

import { logger } from './logger';

interface EnvironmentConfig {
  NODE_ENV: string;
  PORT: string;
  DATABASE_URL?: string;
  FRONTEND_URL: string;
  LOG_LEVEL: string;
  
  // Scraping configuration
  MAX_CONCURRENT_REQUESTS: string;
  REQUEST_DELAY_MIN: string;
  REQUEST_DELAY_MAX: string;
  
  // Optional API keys (for future use)
  GOOGLE_PLACES_API_KEY?: string;
  YELP_API_KEY?: string;
}

const defaultConfig: Partial<EnvironmentConfig> = {
  NODE_ENV: 'development',
  PORT: '3000',
  FRONTEND_URL: 'http://localhost:5173',
  LOG_LEVEL: 'info',
  MAX_CONCURRENT_REQUESTS: '5',
  REQUEST_DELAY_MIN: '2000',
  REQUEST_DELAY_MAX: '8000',
};

export function validateEnvironment(): void {
  const errors: string[] = [];
  
  // Apply defaults for missing optional variables
  Object.entries(defaultConfig).forEach(([key, value]) => {
    if (!process.env[key]) {
      process.env[key] = value;
    }
  });

  // Validate NODE_ENV
  const validEnvironments = ['development', 'production', 'test'];
  if (!validEnvironments.includes(process.env.NODE_ENV!)) {
    errors.push(`NODE_ENV must be one of: ${validEnvironments.join(', ')}`);
  }

  // Validate PORT
  const port = parseInt(process.env.PORT!, 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    errors.push('PORT must be a valid port number (1-65535)');
  }

  // Validate FRONTEND_URL
  try {
    new URL(process.env.FRONTEND_URL!);
  } catch (error) {
    errors.push('FRONTEND_URL must be a valid URL');
  }

  // Validate LOG_LEVEL
  const validLogLevels = ['error', 'warn', 'info', 'debug'];
  if (!validLogLevels.includes(process.env.LOG_LEVEL!)) {
    errors.push(`LOG_LEVEL must be one of: ${validLogLevels.join(', ')}`);
  }

  // Validate scraping configuration
  const maxConcurrent = parseInt(process.env.MAX_CONCURRENT_REQUESTS!, 10);
  if (isNaN(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 20) {
    errors.push('MAX_CONCURRENT_REQUESTS must be a number between 1 and 20');
  }

  const delayMin = parseInt(process.env.REQUEST_DELAY_MIN!, 10);
  if (isNaN(delayMin) || delayMin < 1000 || delayMin > 30000) {
    errors.push('REQUEST_DELAY_MIN must be between 1000 and 30000 milliseconds');
  }

  const delayMax = parseInt(process.env.REQUEST_DELAY_MAX!, 10);
  if (isNaN(delayMax) || delayMax < delayMin || delayMax > 60000) {
    errors.push('REQUEST_DELAY_MAX must be greater than REQUEST_DELAY_MIN and less than 60000 milliseconds');
  }

  // Log warnings for missing optional variables
  const warnings: string[] = [];
  
  if (!process.env.DATABASE_URL) {
    warnings.push('DATABASE_URL not set, using default SQLite file');
  }

  if (!process.env.GOOGLE_PLACES_API_KEY) {
    warnings.push('GOOGLE_PLACES_API_KEY not set, will use web scraping only');
  }

  if (!process.env.YELP_API_KEY) {
    warnings.push('YELP_API_KEY not set, will use web scraping only');
  }

  // Handle validation results
  if (errors.length > 0) {
    logger.error('Environment validation failed', { errors });
    console.error('\n❌ Environment validation failed:');
    errors.forEach(error => console.error(`  - ${error}`));
    console.error('\nPlease check your .env file or environment variables.\n');
    process.exit(1);
  }

  if (warnings.length > 0) {
    logger.warn('Environment validation warnings', { warnings });
    if (process.env.NODE_ENV === 'development') {
      console.warn('\n⚠️  Environment warnings:');
      warnings.forEach(warning => console.warn(`  - ${warning}`));
      console.warn('');
    }
  }

  // Log successful validation
  logger.info('Environment validation successful', {
    environment: process.env.NODE_ENV,
    port: process.env.PORT,
    logLevel: process.env.LOG_LEVEL,
  });
}

// Helper function to get validated environment config
export function getConfig(): Required<EnvironmentConfig> {
  return {
    NODE_ENV: process.env.NODE_ENV!,
    PORT: process.env.PORT!,
    DATABASE_URL: process.env.DATABASE_URL || 'file:./lead_enricher.db',
    FRONTEND_URL: process.env.FRONTEND_URL!,
    LOG_LEVEL: process.env.LOG_LEVEL!,
    MAX_CONCURRENT_REQUESTS: process.env.MAX_CONCURRENT_REQUESTS!,
    REQUEST_DELAY_MIN: process.env.REQUEST_DELAY_MIN!,
    REQUEST_DELAY_MAX: process.env.REQUEST_DELAY_MAX!,
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY || '',
    YELP_API_KEY: process.env.YELP_API_KEY || '',
  };
}