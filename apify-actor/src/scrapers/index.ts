/**
 * Scrapers Module Index
 * Exports all scraper classes and utilities for easy importing
 */

// Base scraper and interfaces
export { BaseScraper } from './base-scraper';
export type { 
  SearchQuery, 
  ConfidenceAnalysis, 
  MatchDetails, 
  BusinessHours 
} from './base-scraper';

// Platform-specific scrapers
export { GooglePlacesScraperService } from './google-places-scraper';
export type { GoogleSearchQuery } from './google-places-scraper';

export { YelpBusinessScraperService } from './yelp-business-scraper';
export type { YelpSearchQuery } from './yelp-business-scraper';

// Factory and management
export { ScraperFactory } from './scraper-factory';
export type { 
  ScraperPlatform, 
  ScraperOptions, 
  ScraperStats, 
  ScraperHealthStatus 
} from './scraper-factory';

// Re-export types from scraping types
export type {
  ScrapingResult,
  ScrapingMetadata,
  AntiDetectionConfig,
  ScraperConfiguration
} from '../types/scraping.types';