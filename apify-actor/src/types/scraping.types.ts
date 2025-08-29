/**
 * Scraping-specific Type Definitions
 * Enhanced types for web scraping operations with Puppeteer
 */

import { Page, Browser, ElementHandle } from 'puppeteer';
import { ProcessingLead, BusinessData, MatchFactors } from './actor.types';
import { Platform, ConfidenceLevel } from './shared.types';

// Base scraper interface
export interface BaseScraper {
  platform: Platform;
  searchBusiness(lead: ProcessingLead): Promise<ScrapingResult>;
  validateResult(result: ScrapingResult): boolean;
  calculateConfidence(businessData: BusinessData, lead: ProcessingLead): number;
}

// Scraping result
export interface ScrapingResult {
  platform: Platform;
  success: boolean;
  businessData: BusinessData;
  confidence: number;
  matchFactors: MatchFactors;
  scrapingMetadata: ScrapingMetadata;
  error?: string;
}

export interface ScrapingMetadata {
  searchQuery: string;
  searchUrl: string;
  responseTime: number;
  proxyUsed: string;
  timestamp: string;
  retryCount: number;
  pageLoadTime?: number;
  elementsFound?: number;
  domParsingTime?: number;
}

// Page interaction types
export interface PageInteraction {
  page: Page;
  waitForSelector(
    selector: string,
    timeout?: number
  ): Promise<ElementHandle | null>;
  click(selector: string): Promise<void>;
  type(selector: string, text: string): Promise<void>;
  waitForNavigation(options?: Record<string, unknown>): Promise<void>;
  screenshot(filename: string): Promise<void>;
}

// Search query builders
export interface SearchQueryBuilder {
  buildGoogleQuery(lead: ProcessingLead): GoogleSearchQuery;
  buildYelpQuery(lead: ProcessingLead): YelpSearchQuery;
  normalizeBusinessName(name: string): string;
  normalizeLocation(city?: string, state?: string): string;
}

export interface GoogleSearchQuery {
  query: string;
  location: string;
  type: 'textSearch' | 'nearbySearch' | 'findPlace';
  radius?: number;
  fields?: string[];
}

export interface YelpSearchQuery {
  term: string;
  location: string;
  categories?: string;
  radius?: number;
  sortBy?: string;
  limit?: number;
}

// DOM parsing types
export interface DOMParser {
  parseGooglePlaceResult(page: Page): Promise<BusinessData[]>;
  parseYelpResult(page: Page): Promise<BusinessData[]>;
  extractBusinessHours(page: Page, selector: string): Promise<BusinessHours>;
  extractReviews(page: Page, limit?: number): Promise<Review[]>;
}

export interface Review {
  author: string;
  rating: number;
  text: string;
  date: string;
  helpful?: number;
}

export interface BusinessHours {
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  saturday?: string;
  sunday?: string;
  timezone?: string;
}

// Anti-detection types
export interface AntiDetectionConfig {
  userAgentRotation: boolean;
  viewportRandomization: boolean;
  requestDelayRange: [number, number];
  mouseMovementSimulation: boolean;
  javascriptEnabled: boolean;
  resourceBlocking: {
    images: boolean;
    stylesheets: boolean;
    fonts: boolean;
    media: boolean;
  };
}

export interface SessionManager {
  createSession(platform: Platform): Promise<ScrapingSession>;
  getSession(sessionId: string): ScrapingSession | null;
  rotateSession(sessionId: string): Promise<ScrapingSession>;
  closeSession(sessionId: string): Promise<void>;
  isSessionHealthy(sessionId: string): boolean;
}

export interface ScrapingSession {
  id: string;
  platform: Platform;
  browser: Browser;
  page: Page;
  proxyConfig: ProxyConfiguration;
  userAgent: string;
  cookies: any[];
  requestCount: number;
  successCount: number;
  errorCount: number;
  lastActivity: Date;
  status: SessionStatus;
  metrics: SessionMetrics;
}

export interface SessionMetrics {
  avgResponseTime: number;
  successRate: number;
  detectionCount: number;
  captchaSolved: number;
  proxyRotations: number;
  totalCost: number;
}

export type SessionStatus =
  | 'active'
  | 'blocked'
  | 'rate_limited'
  | 'expired'
  | 'cooling_down';

// Proxy configuration
export interface ProxyConfiguration {
  url: string;
  username?: string;
  password?: string;
  type: 'datacenter' | 'residential';
  country?: string;
  state?: string;
  city?: string;
  cost: number;
  session?: string;
}

// Detection patterns
export interface DetectionPattern {
  name: string;
  selectors: string[];
  textPatterns: string[];
  urlPatterns: string[];
  action: DetectionAction;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export type DetectionAction =
  | 'retry'
  | 'switch_proxy'
  | 'switch_session'
  | 'delay'
  | 'captcha_solve'
  | 'abort';

// Error handling
export interface ScrapingError extends Error {
  code: ScrapingErrorCode;
  platform: Platform;
  url?: string;
  selector?: string;
  retryable: boolean;
  retryAfter?: number;
  proxyRelated: boolean;
  sessionId?: string;
  details: Record<string, unknown>;
}

export type ScrapingErrorCode =
  | 'PAGE_LOAD_TIMEOUT'
  | 'ELEMENT_NOT_FOUND'
  | 'CAPTCHA_DETECTED'
  | 'RATE_LIMITED'
  | 'PROXY_ERROR'
  | 'NETWORK_ERROR'
  | 'PARSING_ERROR'
  | 'BLOCKED_REQUEST'
  | 'INVALID_RESPONSE'
  | 'BROWSER_CRASH';

// Google Places specific types
export interface GooglePlacesResult {
  placeId: string;
  name: string;
  formattedAddress: string;
  phoneNumber?: string;
  website?: string;
  rating?: number;
  userRatingsTotal?: number;
  businessStatus?: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
  types: string[];
  geometry: {
    location: {
      lat: number;
      lng: number;
    };
  };
  photos?: GooglePhoto[];
  reviews?: GoogleReview[];
  openingHours?: GoogleOpeningHours;
}

export interface GooglePhoto {
  photoReference: string;
  height: number;
  width: number;
  htmlAttributions: string[];
}

export interface GoogleReview {
  authorName: string;
  authorUrl?: string;
  profilePhotoUrl?: string;
  rating: number;
  relativeTimeDescription: string;
  text: string;
  time: number;
}

export interface GoogleOpeningHours {
  openNow: boolean;
  periods: Array<{
    open: { day: number; time: string };
    close?: { day: number; time: string };
  }>;
  weekdayText: string[];
}

// Yelp specific types
export interface YelpBusinessResult {
  id: string;
  name: string;
  imageUrl?: string;
  url: string;
  reviewCount: number;
  categories: YelpCategory[];
  rating: number;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  transactions: string[];
  price?: string;
  location: YelpLocation;
  phone: string;
  displayPhone: string;
  distance?: number;
  isClosed: boolean;
  hours?: YelpHour[];
  photos?: string[];
  reviews?: YelpReview[];
}

export interface YelpCategory {
  alias: string;
  title: string;
}

export interface YelpLocation {
  address1: string;
  address2?: string;
  address3?: string;
  city: string;
  zipCode: string;
  country: string;
  state: string;
  displayAddress: string[];
  crossStreets?: string;
}

export interface YelpHour {
  hoursType: string;
  open: Array<{
    isOvernight: boolean;
    start: string;
    end: string;
    day: number;
  }>;
}

export interface YelpReview {
  id: string;
  rating: number;
  user: {
    id: string;
    profileUrl?: string;
    imageUrl?: string;
    name: string;
  };
  text: string;
  timeCreated: string;
  url: string;
}

// Validation types
export interface ValidationRule {
  field: keyof BusinessData;
  required: boolean;
  validator: (value: any) => boolean;
  errorMessage: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  score: number; // 0-1
}

// Performance monitoring
export interface ScrapingMetrics {
  sessionId: string;
  platform: Platform;
  startTime: number;
  endTime?: number;
  requestCount: number;
  successCount: number;
  errorCount: number;
  avgResponseTime: number;
  proxyRotations: number;
  detectionEvents: DetectionEvent[];
  costUSD: number;
}

export interface DetectionEvent {
  timestamp: number;
  type: DetectionPattern['name'];
  action: DetectionAction;
  recovered: boolean;
  details: Record<string, unknown>;
}

// Configuration types
export interface ScraperConfiguration {
  maxRetries: number;
  timeoutMs: number;
  confidenceThreshold: number;
  antiDetection: AntiDetectionConfig;
  proxy: {
    datacenterFirst: boolean;
    escalateToResidential: boolean;
    maxCostThreshold: number;
  };
  performance: {
    maxConcurrency: number;
    requestDelay: [number, number];
    sessionRotation: number; // requests
  };
}
