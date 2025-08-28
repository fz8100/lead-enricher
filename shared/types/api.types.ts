// Shared API types between frontend and backend

// ========================================
// ENUMS - Consistent across all modules
// ========================================
export enum JobStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum LeadStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum Platform {
  GOOGLE = 'GOOGLE',
  YELP = 'YELP',
}

export enum ConfidenceLevel {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  MANUAL_REVIEW = 'manual_review',
}

export enum ScrapingErrorCode {
  RATE_LIMITED = 'RATE_LIMITED',
  BLOCKED = 'BLOCKED',
  NO_RESULTS = 'NO_RESULTS',
  PARSE_ERROR = 'PARSE_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  INVALID_SEARCH = 'INVALID_SEARCH',
  TIMEOUT = 'TIMEOUT',
  CAPTCHA = 'CAPTCHA',
  PROXY_ERROR = 'PROXY_ERROR',
}

export enum DomainMatchType {
  EXACT = 'exact',
  SUBDOMAIN = 'subdomain',
  REDIRECT = 'redirect',
  NONE = 'none',
}

// ========================================
// BASE INTERFACES
// ========================================

// Apollo CSV Lead Data - Exact structure from CSV
export interface ApolloLeadData {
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
}

// Location data extracted from website
export interface LocationData {
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  phoneNumber?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
}

// Match factors for confidence scoring
export interface MatchFactors {
  phoneMatch: {
    score: number;
    found: boolean;
    matchedPhone?: string;
  };
  nameMatch: {
    score: number;
    similarity: number;
    matchedName?: string;
  };
  addressMatch: {
    score: number;
    distance?: number;
    matchedAddress?: string;
  };
  websiteMatch: {
    score: number;
    domainMatch: boolean;
    matchedUrl?: string;
  };
  categoryMatch: {
    score: number;
    matched: boolean;
    categories?: string[];
  };
}

// Confidence scoring result
export interface ConfidenceScore {
  phoneMatch: number;      // 40% weight - 0-40 points
  nameMatch: number;       // 25% weight - 0-25 points  
  addressMatch: number;    // 20% weight - 0-20 points
  websiteMatch: number;    // 15% weight - 0-15 points
  totalScore: number;      // 0-100
  confidenceLevel: ConfidenceLevel;
}

// ========================================
// DATABASE MODELS
// ========================================

export interface Job {
  id: number;
  filename: string;
  status: JobStatus;
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  createdAt: Date;
  updatedAt: Date;
  leads?: Lead[];
}

export interface Lead {
  id: number;
  jobId: number;
  
  // Apollo CSV Fields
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
  organizationMarketCap?: number;
  organizationAnnualRevenue?: number;
  organizationCountry?: string;
  organizationPostalCode?: string;
  organizationState?: string;
  seniority?: string;
  
  // Derived fields
  domain?: string;
  websiteLocation?: LocationData;
  originalData: ApolloLeadData;
  
  // Processing status
  status: LeadStatus;
  createdAt: Date;
  
  // Relations
  job?: Job;
  enrichments?: Enrichment[];
  validations?: MatchValidation[];
}

export interface Enrichment {
  id: number;
  leadId: number;
  platform: Platform;
  listingUrl?: string;
  businessNameFound?: string;
  rating?: number;
  reviewCount?: number;
  confidenceScore: number;
  matchFactors: MatchFactors;
  scrapedAt: Date;
  lead?: Lead;
}

export interface MatchValidation {
  id: number;
  leadId: number;
  phoneMatchScore?: number;
  nameMatchScore?: number;
  addressMatchScore?: number;
  websiteMatchScore?: number;
  totalConfidence: number;
  validationDetails: MatchFactors;
  requiresManualReview: boolean;
  lead?: Lead;
}

// ========================================
// API REQUEST/RESPONSE TYPES
// ========================================

// Job Creation
export interface CreateJobRequest {
  filename: string;
}

export interface CreateJobResponse {
  success: boolean;
  data: Job;
  message: string;
}

// Job List
export interface JobListResponse {
  success: boolean;
  data: Job[];
  total: number;
}

// Job Details
export interface JobDetailsResponse {
  success: boolean;
  data: Job & {
    leads: Lead[];
    enrichments: Enrichment[];
  };
}

// Job Progress
export interface JobProgressResponse {
  success: boolean;
  data: {
    jobId: number;
    status: JobStatus;
    totalRecords: number;
    processedRecords: number;
    successfulMatches: number;
    failedMatches: number;
    progressPercentage: number;
    estimatedTimeRemaining?: number;
    currentLead?: {
      name: string;
      organizationName?: string;
    };
    recentErrors: ErrorLog[];
  };
}

// Job Control Operations
export interface JobControlResponse {
  success: boolean;
  message: string;
  data: {
    jobId: number;
    newStatus: JobStatus;
  };
}

// Export Response
export interface ExportResponse {
  success: boolean;
  data: {
    downloadUrl: string;
    filename: string;
    recordCount: number;
  };
}

// Error Response
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: Date;
}

// ========================================
// WEBSOCKET EVENTS
// ========================================

// Progress Update Event
export interface ProgressUpdateEvent {
  type: 'progress_update';
  data: {
    jobId: number;
    processedRecords: number;
    totalRecords: number;
    currentLead?: {
      name: string;
      organizationName?: string;
      platform?: Platform;
    };
    successfulMatches: number;
    failedMatches: number;
    averageConfidence: number;
    status: JobStatus;
  };
}

// Error Event
export interface ErrorEvent {
  type: 'error';
  data: {
    jobId: number;
    leadId?: number;
    errorType: 'scraping_blocked' | 'no_match_found' | 'validation_failed' | 'network_error';
    message: string;
    platform?: Platform;
    timestamp: Date;
  };
}

// Job Status Change Event
export interface JobStatusEvent {
  type: 'job_status_change';
  data: {
    jobId: number;
    oldStatus: JobStatus;
    newStatus: JobStatus;
    message?: string;
    timestamp: Date;
  };
}

// Match Found Event
export interface MatchFoundEvent {
  type: 'match_found';
  data: {
    jobId: number;
    leadId: number;
    platform: Platform;
    businessName: string;
    rating?: number;
    reviewCount?: number;
    confidenceScore: number;
    requiresReview: boolean;
  };
}

// Union type for all WebSocket events
export type WebSocketEvent = ProgressUpdateEvent | ErrorEvent | JobStatusEvent | MatchFoundEvent;

// ========================================
// UTILITY TYPES
// ========================================

// Error Log
export interface ErrorLog {
  id: string;
  jobId: number;
  leadId?: number;
  errorType: string;
  message: string;
  platform?: Platform;
  timestamp: Date;
  resolved: boolean;
}

// Processing Statistics
export interface ProcessingStats {
  totalJobs: number;
  activeJobs: number;
  completedJobs: number;
  failedJobs: number;
  totalLeadsProcessed: number;
  averageAccuracy: number;
  averageProcessingTime: number;
}

// Configuration Settings
export interface ScrapingConfig {
  delayMin: number;
  delayMax: number;
  retryAttempts: number;
  confidenceThreshold: number;
  manualReviewThreshold: number;
  enableGoogleScraping: boolean;
  enableYelpScraping: boolean;
  maxConcurrentJobs: number;
}

// Health Check Response
export interface HealthCheckResponse {
  status: 'healthy' | 'unhealthy';
  timestamp: Date;
  version: string;
  database: 'connected' | 'disconnected';
  services: {
    websocket: 'active' | 'inactive';
    scraping: 'active' | 'inactive';
  };
}

// Pagination Parameters
export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// Paginated Response
export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

// CSV Export Configuration
export interface ExportConfig {
  includeOriginalData: boolean;
  includeEnrichmentData: boolean;
  includeConfidenceScores: boolean;
  includeMatchDetails: boolean;
  format: 'csv' | 'xlsx' | 'json';
  onlySuccessfulMatches: boolean;
  minimumConfidence?: number;
}