/**
 * Apify Actor Type Definitions
 * Type-safe interfaces for the lead enricher actor
 */

import { z } from 'zod';
// Import shared types for consistency
import type { ApolloLeadData, ConfidenceLevel, Platform } from './shared.types';

// Input validation schema
export const ActorInputSchema = z
  .object({
    // Required fields
    leads: z
      .array(
        z.object({
          // Apollo CSV fields (matching backend types)
          industry: z.string().optional(),
          first_name: z.string().optional(),
          last_name: z.string().optional(),
          name: z.string().optional(),
          organization_phone: z.string().optional(),
          personal_email: z.string().optional(),
          email: z.string().optional(),
          estimated_num_employees: z.number().optional(),
          title: z.string().optional(),
          city: z.string().optional(),
          organization_name: z.string().optional(),
          organization_market_cap: z.number().optional(),
          organization_annual_revenue: z.number().optional(),
          organization_country: z.string().optional(),
          organization_postal_code: z.string().optional(),
          organization_state: z.string().optional(),
          seniority: z.string().optional(),
        })
      )
      .min(1, 'At least one lead is required'),

    // Platform settings
    enableGooglePlaces: z.boolean().default(true),
    enableYelp: z.boolean().default(true),

    // Performance settings
    maxConcurrency: z.number().min(1).max(10).default(3),
    batchSize: z.number().min(10).max(1000).default(100),
    confidenceThreshold: z.number().min(0).max(1).default(0.7),

    // Proxy settings
    proxyGroups: z.array(z.string()).default(['RESIDENTIAL']),
    maxProxyCost: z.number().min(1).max(100).default(10), // USD

    // Export settings
    exportFormats: z.array(z.enum(['csv', 'json', 'xlsx'])).default(['csv']),
    includeFailedLeads: z.boolean().default(true),

    // Timeout settings
    requestTimeoutMs: z.number().min(5000).max(60000).default(30000),
    totalTimeoutMs: z.number().min(300000).max(3600000).default(3600000), // 1 hour
  })
  .strict();

export type ActorInput = z.infer<typeof ActorInputSchema>;

// Processing lead interface (extends Apollo data)
export interface ProcessingLead {
  industry?: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  organization_phone?: string;
  personal_email?: string;
  email?: string;
  estimated_num_employees?: number;
  title?: string;
  city?: string;
  organization_name?: string;
  organization_market_cap?: number;
  organization_annual_revenue?: number;
  organization_country?: string;
  organization_postal_code?: string;
  organization_state?: string;
  seniority?: string;

  // Derived fields for processing
  domain?: string;
  normalizedPhone?: string;
  normalizedName?: string;
  searchLocation?: string;
}

// Business data from scraped sources
export interface BusinessData {
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  rating?: number;
  reviewCount?: number;
  categories?: string[];
  businessHours?: BusinessHours;
  coordinates?: {
    lat: number;
    lng: number;
  };
  photos?: string[];
  description?: string;
  priceRange?: string;
  verificationStatus?: 'verified' | 'claimed' | 'unverified';
  confidence?: number;
}

export interface BusinessHours {
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  saturday?: string;
  sunday?: string;
}

// Scraping result from individual platforms
export interface ScrapingResult {
  platform: 'google' | 'yelp';
  success: boolean;
  businessData: BusinessData;
  confidence: number;
  matchFactors: MatchFactors;
  scrapingMetadata: {
    searchQuery: string;
    searchUrl: string;
    responseTime: number;
    proxyUsed: string;
    timestamp: string;
    retryCount: number;
  };
  error?: string;
}

// Matching confidence factors
export interface MatchFactors {
  nameMatch: {
    score: number;
    originalName?: string;
    foundName?: string;
    similarity: number;
    fuzzyMatch: boolean;
  };
  locationMatch: {
    score: number;
    originalLocation?: string;
    foundLocation?: string;
    distance?: number; // km
    stateMatch: boolean;
    cityMatch: boolean;
  };
  phoneMatch?: {
    score: number;
    originalPhone?: string;
    foundPhone?: string;
    normalized: boolean;
  };
  websiteMatch?: {
    score: number;
    domainMatch: 'exact' | 'subdomain' | 'none';
    verified: boolean;
  };
  categoryMatch?: {
    score: number;
    industryAlignment: boolean;
    categories: string[];
  };
}

// Final enrichment result
export interface EnrichmentResult {
  originalLead: ProcessingLead;
  success: boolean;
  platforms: ScrapingResult[];
  overallConfidence: number;
  requiresManualReview?: boolean;
  combinedBusinessData?: BusinessData;
  recommendations?: string[];
  processedAt: string;
  error?: string;
}

// Output format for dataset
export interface ActorOutput extends EnrichmentResult {
  // Flattened fields for easy CSV export
  // Original Apollo fields (matching exactOptionalPropertyTypes requirements)
  industry?: string | undefined;
  first_name?: string | undefined;
  last_name?: string | undefined;
  name?: string | undefined;
  organization_phone?: string | undefined;
  personal_email?: string | undefined;
  email?: string | undefined;
  estimated_num_employees?: number | undefined;
  title?: string | undefined;
  city?: string | undefined;
  organization_name?: string | undefined;
  organization_market_cap?: number | undefined;
  organization_annual_revenue?: number | undefined;
  organization_country?: string | undefined;
  organization_postal_code?: string | undefined;
  organization_state?: string | undefined;
  seniority?: string | undefined;

  // Google Places enrichment
  google_found?: boolean | undefined;
  google_business_name?: string | undefined;
  google_rating?: number | undefined;
  google_review_count?: number | undefined;
  google_address?: string | undefined;
  google_phone?: string | undefined;
  google_website?: string | undefined;
  google_categories?: string | undefined;
  google_confidence_score?: number | undefined;
  google_listing_url?: string | undefined;

  // Yelp enrichment
  yelp_found?: boolean | undefined;
  yelp_business_name?: string | undefined;
  yelp_rating?: number | undefined;
  yelp_review_count?: number | undefined;
  yelp_address?: string | undefined;
  yelp_phone?: string | undefined;
  yelp_website?: string | undefined;
  yelp_categories?: string | undefined;
  yelp_confidence_score?: number | undefined;
  yelp_listing_url?: string | undefined;

  // Matching metadata
  overall_confidence_score?: number | undefined;
  match_strategy?:
    | 'single_platform'
    | 'multi_platform'
    | 'cross_validated'
    | undefined;
  requires_manual_review?: boolean | undefined;
  name_match_score?: number | undefined;
  location_match_score?: number | undefined;
  phone_match_score?: number | undefined;
  website_match_score?: number | undefined;
  category_match_score?: number | undefined;

  // Processing metadata
  processing_status: 'completed' | 'partial' | 'failed';
  processing_duration_ms?: number | undefined;
  proxy_cost_usd?: number | undefined;
  processed_at: string;
}

// Proxy configuration
export interface ProxyConfig {
  useDatacenterFirst: boolean;
  escalateToResidential: boolean;
  maxCostThreshold: number;
  sessionPersistence: boolean;
  groups?: string[];
  country?: string;
  session?: string;
}

// Anti-detection patterns
export interface AntiDetectionPattern {
  name: string;
  pattern: RegExp | string;
  action: 'retry' | 'switch_proxy' | 'delay' | 'abort';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
}

// Session management
export interface ScrapingSession {
  id: string;
  platform: 'google' | 'yelp';
  proxyUrl: string;
  userAgent: string;
  cookies: Record<string, string>;
  requestCount: number;
  successRate: number;
  lastActivity: string;
  status: 'active' | 'blocked' | 'expired' | 'cooling_down';
}

// Error types
export interface ScrapingError extends Error {
  code:
    | 'RATE_LIMITED'
    | 'BLOCKED'
    | 'CAPTCHA'
    | 'TIMEOUT'
    | 'PROXY_ERROR'
    | 'PARSE_ERROR';
  platform: Platform;
  retryable: boolean;
  retryAfter?: number;
  details?: Record<string, unknown>;
}

// Cost tracking
export interface CostMetrics {
  datacenterRequests: number;
  residentialRequests: number;
  totalCostUSD: number;
  isNearThreshold: boolean;
  costPerRequest: {
    datacenter: number;
    residential: number;
  };
  projectedTotalCost: number;
}

// Export configuration
export interface ExportConfiguration {
  includeOriginalData?: boolean;
  includeEnrichmentData?: boolean;
  includeMetadata?: boolean;
  format?: 'csv' | 'json' | 'xlsx';
  columnOrder?: string[] | undefined;
  defaultFormats?: string[];
}

// Backend integration types
export interface BackendJobUpdate {
  jobId: number;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  progress: {
    processed: number;
    total: number;
    successCount: number;
    failureCount: number;
    currentStage: string;
  };
  results?: {
    totalRecords: number;
    enrichedRecords: number;
    averageConfidence: number;
    platformStats: {
      googleMatches: number;
      yelpMatches: number;
      multiPlatformMatches: number;
    };
  };
  error?: string;
  [key: string]: unknown;
}

export interface BackendApiConfig {
  baseUrl: string;
  apiKey?: string;
  timeout: number;
  retryAttempts: number;
  enableWebhooks: boolean;
}

// File generation types
export interface FileGenerationOptions {
  compression?: 'gzip' | 'none';
  encoding?: 'utf8' | 'base64';
  contentType?: string;
  expirationHours?: number;
  publicAccess?: boolean;
}

export interface FileResult {
  fileId: string;
  fileName: string;
  downloadUrl: string;
  size: number;
  contentType: string;
  expiresAt: string;
  checksum: string;
}

export interface FileMetadata {
  originalName: string;
  size: number;
  contentType: string;
  encoding: string;
  compression: string;
  checksum: string;
  createdAt: string;
  expiresAt: string;
  downloadCount: number;
  lastAccessed?: string;
}

// Dataset management types
export interface DatasetConfig {
  batchSize: number;
  maxRetries?: number;
  enableCompression?: boolean;
  validateData?: boolean;
  enableRealTimeUpdates?: boolean;
}

export interface DatasetStats {
  totalRecords: number;
  successfulWrites: number;
  failedWrites: number;
  processingTime: number;
  datasetId: string;
  [key: string]: unknown;
}

// Dataset Manager interface
export interface DatasetManager {
  pushData(data: EnrichmentResult): Promise<void>;
  getStats(): Promise<DatasetStats>;
}

// Export Formatter interface
export interface ExportFormatter {
  formatResults(
    results: EnrichmentResult[],
    options: ExportConfiguration
  ): unknown;
  generateExport(data: unknown, format: string): Promise<string>;
}

// Export formatting types
export interface FormattingOptions {
  delimiter?: string;
  quoteStrings?: boolean;
  escapeFormulaInjection?: boolean;
  includeHeaders?: boolean;
  dateFormat?: 'iso' | 'us' | 'eu';
  numberFormat?: 'decimal' | 'integer';
  booleanFormat?: 'true_false' | 'yes_no' | '1_0';
}

export interface ExportResult {
  content: string;
  format: string;
  size: number;
  recordCount: number;
  columnCount: number;
  exportedAt: string;
}

export interface ExportStatistics {
  totalRecords: number;
  enrichedRecords: number;
  googleMatches: number;
  yelpMatches: number;
  multiPlatformMatches: number;
  highConfidenceRecords: number;
  mediumConfidenceRecords: number;
  lowConfidenceRecords: number;
  averageConfidence: number;
  processingTime: number;
}

// API integration types
export interface ExportRequest {
  jobId: number;
  format: 'csv' | 'json' | 'xlsx';
  includeOriginalData: boolean;
  includeEnrichmentData: boolean;
  includeMetadata: boolean;
  customColumns?: string[];
  filterOptions?: {
    minConfidence?: number;
    requiresManualReview?: boolean;
    platformFilter?: 'google' | 'yelp' | 'both';
  };
}

export interface ExportResponse {
  success: boolean;
  exportId: string;
  downloadUrl?: string;
  fileSize: number;
  recordCount: number;
  format: string;
  expiresAt: string;
  error?: string;
  [key: string]: unknown;
}

// Search query types
export interface SearchQuery {
  businessName: string;
  location: string;
  phone?: string;
  category?: string;
  website?: string;
}

// Platform-specific search configurations
export interface GooglePlacesSearchConfig {
  maxRetries: number;
  timeoutMs: number;
  confidenceThreshold: number;
  useTextSearch?: boolean;
  useNearbySearch?: boolean;
  radius?: number; // meters
}

export interface YelpSearchConfig {
  maxRetries: number;
  timeoutMs: number;
  confidenceThreshold: number;
  categories?: string[];
  radius?: number; // meters
  sortBy?: 'best_match' | 'rating' | 'review_count' | 'distance';
}

// Performance metrics
export interface PerformanceMetrics {
  startTime: string;
  endTime?: string;
  totalDuration?: number;
  leadsProcessed: number;
  successfulEnrichments: number;
  failedEnrichments: number;
  avgProcessingTime: number;
  requestsPerMinute: number;
  proxyRotations: number;
  errorRate: number;
  platforms: {
    google: {
      requests: number;
      successes: number;
      avgResponseTime: number;
    };
    yelp: {
      requests: number;
      successes: number;
      avgResponseTime: number;
    };
  };
}

// Processing statistics for final report
export interface ProcessingStatistics {
  metadata: {
    correlationId: string;
    processedAt: string;
    version: string;
  };
  summary: {
    totalLeads: number;
    successfulEnrichments: number;
    failedEnrichments: number;
    successRate: number;
    requiresManualReview: number;
    manualReviewRate: number;
  };
  platforms: {
    google: {
      count: number;
      avgRating: number;
      avgConfidence: number;
    };
    yelp: {
      count: number;
      avgRating: number;
      avgConfidence: number;
    };
  };
  confidence: {
    average: number;
    distribution: {
      veryHigh: number;
      high: number;
      medium: number;
      low: number;
      veryLow: number;
    };
    thresholds: {
      autoAccept: number;
      reviewRequired: number;
      rejected: number;
    };
  };
  errors: {
    total: number;
    breakdown: Record<string, number>;
    rate: number;
  };
  quality: {
    bothPlatformsFound: number;
    singlePlatformOnly: number;
    noPlatformData: number;
  };
}
