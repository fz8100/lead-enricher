/**
 * Workflow Processing Types
 * Comprehensive types for job processing orchestration and workflow management
 */

import { JobStatus, LeadStatus, Platform, ApolloLeadData, LocationData } from './index';

// Re-export JobStatus for websocket service
export { JobStatus } from './index';

// Export configuration and statistics interfaces
export interface ExportConfiguration {
  includeOriginalColumns: boolean;
  includeEnrichmentColumns: boolean;
  includeMetadataColumns: boolean;
  format: 'csv' | 'json' | 'xlsx';
}

export interface ExportColumn {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
  required: boolean;
  description?: string;
}

export interface ExportStats {
  totalRecords: number;
  enrichedRecords: number;
  googleEnrichments: number;
  yelpEnrichments: number;
  bothPlatforms: number;
  highConfidenceRecords: number;
  mediumConfidenceRecords: number;
  lowConfidenceRecords: number;
  requiresReviewRecords: number;
  errorRecords: number;
  averageConfidence: number;
  confidenceDistribution: {
    '90-100': number;
    '80-89': number;
    '70-79': number;
    '60-69': number;
    '50-59': number;
    'below-50': number;
  };
  platformBreakdown: {
    googleOnly: number;
    yelpOnly: number;
    bothPlatforms: number;
    noEnrichment: number;
  };
  processingTimeMs?: number;
  csvSizeBytes?: number;
  csvSizeMB?: number;
}

export interface EnrichedExportData {
  // Original Apollo fields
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

  // Google Places enrichment fields
  google_rating?: number;
  google_review_count?: number;
  google_confidence_score?: number;
  google_listing_url?: string;
  google_business_name?: string;
  google_address?: string;
  google_phone?: string;
  google_website?: string;
  google_categories?: string;

  // Yelp enrichment fields
  yelp_rating?: number;
  yelp_review_count?: number;
  yelp_confidence_score?: number;
  yelp_listing_url?: string;
  yelp_business_name?: string;
  yelp_address?: string;
  yelp_phone?: string;
  yelp_website?: string;
  yelp_categories?: string;

  // Metadata and matching fields
  overall_confidence_score?: number;
  match_strategy?: string;
  requires_manual_review?: boolean;
  phone_match_score?: number;
  name_match_score?: number;
  address_match_score?: number;
  website_match_score?: number;
  category_match_score?: number;
  processed_at?: string;
  website_location?: string;
  extracted_domain?: string;

  // Allow for additional dynamic fields
  [key: string]: string | number | boolean | undefined;
}

// Workflow Stage Types
export type WorkflowStage = 
  | 'parsing' 
  | 'domain_extraction' 
  | 'website_scraping' 
  | 'google_places' 
  | 'yelp' 
  | 'matching' 
  | 'storage'
  | 'complete'
  | 'error';

export interface WorkflowConfig {
  maxConcurrentJobs: number;
  maxConcurrentRequests: number;
  requestDelayMin: number;
  requestDelayMax: number;
  retrySettings: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelay: number;
  };
  confidenceThresholds: {
    high: number;      // 85-100: Auto-accept
    medium: number;    // 70-84: Accept with logging
    low: number;       // 50-69: Flag for manual review
  };
  timeouts: {
    websiteScraping: number;
    googlePlacesSearch: number;
    yelpSearch: number;
    overallJobTimeout: number;
  };
}

// Progress Event Types
export interface ProgressEvent {
  jobId: number;
  stage: WorkflowStage;
  currentLead: string;
  processedCount: number;
  totalCount: number;
  successCount: number;
  failureCount: number;
  processingRate: number;           // leads per minute
  estimatedTimeRemaining: number;   // seconds
  timestamp: Date;
}

export interface StageProgress {
  stage: WorkflowStage;
  startTime: Date;
  endTime?: Date;
  status: 'pending' | 'running' | 'completed' | 'failed';
  processedCount: number;
  successCount: number;
  failureCount: number;
  errors: string[];
}

export interface JobProgress {
  jobId: number;
  overallStatus: JobStatus;
  stages: Record<WorkflowStage, StageProgress>;
  currentStage: WorkflowStage;
  startTime: Date;
  endTime?: Date;
  totalLeads: number;
  processedLeads: number;
  successfulEnrichments: number;
  failedEnrichments: number;
  averageProcessingTime: number;    // seconds per lead
  estimatedTimeRemaining: number;
}

// Processing Context Types
export interface ProcessingContext {
  jobId: number;
  lead: ProcessingLead;
  config: WorkflowConfig;
  startTime: Date;
  currentStage: WorkflowStage;
  progress: StageProgress[];
  errors: ProcessingError[];
  retryCount: number;
}

export interface ProcessingLead {
  id: number;
  jobId: number;
  
  // CamelCase versions for processing (converted from ApolloLeadData)
  industry?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  organizationPhone?: string;
  personalEmail?: string;
  email?: string;
  estimatedNumEmployees?: number;
  title?: string;
  city?: string;
  organizationName?: string;
  organizationMarketCap?: bigint;
  organizationAnnualRevenue?: bigint;
  organizationCountry?: string;
  organizationPostalCode?: string;
  organizationState?: string;
  seniority?: string;
  
  // Processing fields
  domain?: string;
  status: LeadStatus;
  websiteLocation?: LocationData;
  originalData: ApolloLeadData;
}

export interface ProcessingError {
  leadId: number;
  stage: WorkflowStage;
  errorType: 'scraping_blocked' | 'no_match_found' | 'validation_failed' | 'timeout' | 'network_error';
  message: string;
  platform?: Platform;
  timestamp: Date;
  canRetry: boolean;
  retryCount: number;
}

// Domain Extraction Types
export interface DomainExtractionResult {
  leadId: number;
  email?: string;
  domain?: string;
  domainType: 'business' | 'personal' | 'generic' | 'unknown';
  confidence: number;
  extractionMethod: 'email_domain' | 'organization_website' | 'manual_search';
}

// Website Scraping Types
export interface WebsiteScrapingResult {
  leadId: number;
  domain: string;
  success: boolean;
  location?: LocationData;
  contactInfo?: {
    phone?: string;
    email?: string;
    address?: string;
  };
  businessInfo?: {
    name?: string;
    description?: string;
    services?: string[];
  };
  scrapingMethod: 'direct_parsing' | 'structured_data' | 'ai_extraction';
  timestamp: Date;
  errors?: string[];
}

// Platform Scraping Types
export interface PlatformSearchQuery {
  businessName: string;
  city?: string;
  state?: string;
  zipCode?: string;
  phone?: string;
  categories?: string[];
}

export interface GooglePlacesResult {
  leadId: number;
  placeId?: string;
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: Record<string, string>;
  photoUrls?: string[];
  listingUrl?: string;
  confidence: number;
  searchQuery: PlatformSearchQuery;
  timestamp: Date;
}

export interface YelpResult {
  leadId: number;
  yelpId?: string;
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: Record<string, string>;
  photoUrls?: string[];
  listingUrl?: string;
  confidence: number;
  searchQuery: PlatformSearchQuery;
  timestamp: Date;
}

// Business Matching Types
export interface MatchingFactors {
  phoneMatch?: {
    score: number;
    originalPhone?: string;
    foundPhone?: string;
    normalized: boolean;
    similarity: number;
  };
  nameMatch?: {
    score: number;
    originalName?: string;
    foundName?: string;
    fuzzyScore: number;
    healthcarePatterns: boolean;
    exactMatch: boolean;
  };
  addressMatch?: {
    score: number;
    originalAddress?: string;
    foundAddress?: string;
    distanceKm?: number;
    zipCodeMatch: boolean;
    cityMatch: boolean;
    stateMatch: boolean;
  };
  websiteMatch?: {
    score: number;
    domainMatch: 'exact' | 'subdomain' | 'related' | 'none';
    redirectValidated: boolean;
  };
  categoryMatch?: {
    score: number;
    apolloIndustry?: string;
    foundCategories: string[];
    healthcareMatch: boolean;
    industryAlignment: number;
  };
}

export interface BusinessMatch {
  leadId: number;
  platform: Platform;
  googleResult?: GooglePlacesResult;
  yelpResult?: YelpResult;
  matchingFactors: MatchingFactors;
  overallConfidence: number;
  confidenceLevel: 'high' | 'medium' | 'low' | 'manual_review';
  requiresManualReview: boolean;
  matchStrategy: 'phone_primary' | 'name_location' | 'website_domain' | 'multi_factor';
  validationFlags: string[];
  timestamp: Date;
}

// Data Storage Types
export interface EnrichmentData {
  leadId: number;
  platform: Platform;
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  listingUrl?: string;
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: Record<string, string>;
  confidenceScore: number;
  matchFactors: MatchingFactors;
  scrapedAt: Date;
}

export interface StorageResult {
  leadId: number;
  enrichmentsSaved: number;
  validationSaved: boolean;
  errors?: string[];
  timestamp: Date;
}

// Workflow Orchestration Types
export interface ProcessingWorkflow {
  csvParsing: (jobId: number, csvContent: string) => Promise<ProcessingLead[]>;
  domainExtraction: (leads: ProcessingLead[]) => Promise<DomainExtractionResult[]>;
  websiteScraping: (leads: ProcessingLead[]) => Promise<WebsiteScrapingResult[]>;
  googlePlacesSearch: (leads: ProcessingLead[]) => Promise<GooglePlacesResult[]>;
  yelpSearch: (leads: ProcessingLead[]) => Promise<YelpResult[]>;
  businessMatching: (leads: ProcessingLead[], googleResults: GooglePlacesResult[], yelpResults: YelpResult[]) => Promise<BusinessMatch[]>;
  dataStorage: (matches: BusinessMatch[]) => Promise<StorageResult[]>;
  progressTracking: (event: ProgressEvent) => Promise<void>;
}


// Performance Monitoring Types
export interface PerformanceMetrics {
  jobId: number;
  startTime: Date;
  endTime?: Date;
  totalLeads: number;
  processedLeads: number;
  successfulEnrichments: number;
  failedEnrichments: number;
  
  // Stage timing
  stageTimings: Record<WorkflowStage, {
    startTime: Date;
    endTime?: Date;
    duration?: number;
    successCount: number;
    failureCount: number;
  }>;
  
  // Performance stats
  averageProcessingTime: number;    // seconds per lead
  requestsPerMinute: number;
  errorRate: number;
  memoryUsage: number;             // MB
  
  // Platform-specific success rates
  googleSuccessRate: number;
  yelpSuccessRate: number;
  bothPlatformsFound: number;
  
  // Confidence distribution
  highConfidenceMatches: number;
  mediumConfidenceMatches: number;
  lowConfidenceMatches: number;
  manualReviewRequired: number;
}

// Error Recovery Types
export interface RetryStrategy {
  maxRetries: number;
  backoffType: 'fixed' | 'exponential' | 'linear';
  baseDelay: number;
  maxDelay: number;
  jitter: boolean;
  retryableErrors: string[];
}

export interface RecoveryAction {
  type: 'retry' | 'skip' | 'manual_intervention' | 'fallback';
  stage: WorkflowStage;
  leadId: number;
  reason: string;
  timestamp: Date;
}

// WebSocket Event Types
export interface WebSocketProgressEvent {
  type: 'progress_update';
  jobId: number;
  data: ProgressEvent;
}

export interface WebSocketErrorEvent {
  type: 'error_notification';
  jobId: number;
  data: ProcessingError;
}

export interface WebSocketStatusEvent {
  type: 'job_status';
  jobId: number;
  status: JobStatus;
  stage?: WorkflowStage;
  message?: string;
}

export interface WebSocketStageCompleteEvent {
  type: 'stage_complete';
  jobId: number;
  stage: WorkflowStage;
  results: {
    successCount: number;
    failureCount: number;
    duration: number;
  };
}

export type WorkflowWebSocketEvent = 
  | WebSocketProgressEvent 
  | WebSocketErrorEvent 
  | WebSocketStatusEvent 
  | WebSocketStageCompleteEvent;

// Health Check Types
export interface ServiceHealthStatus {
  service: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  lastCheck: Date;
  responseTime?: number;
  errorRate?: number;
  details?: Record<string, unknown>;
}

export interface WorkflowHealthCheck {
  overall: ServiceHealthStatus;
  services: {
    database: ServiceHealthStatus;
    websiteScraping: ServiceHealthStatus;
    googlePlaces: ServiceHealthStatus;
    yelpScraping: ServiceHealthStatus;
    websocket: ServiceHealthStatus;
  };
  activeJobs: number;
  queuedJobs: number;
  systemResources: {
    memoryUsage: number;
    cpuUsage: number;
    diskUsage: number;
  };
}