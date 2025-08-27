/**
 * Scraping-specific TypeScript Type Definitions
 * Types for Google Places and Yelp scraping functionality
 */

// Scraping result interfaces
export interface ScrapingResult {
  success: boolean;
  data?: BusinessData;
  error?: ScrapingError;
  retryCount: number;
  scrapedAt: Date;
}

export interface BusinessData {
  platform: 'GOOGLE' | 'YELP';
  businessName: string;
  rating?: number;
  reviewCount?: number;
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: BusinessHours;
  listingUrl: string;
  confidence: ConfidenceAnalysis;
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

export interface ConfidenceAnalysis {
  overallScore: number;
  factors: {
    nameMatch: number;
    phoneMatch: number;
    addressMatch: number;
    categoryMatch: number;
    websiteMatch: number;
  };
  matchDetails: MatchDetails;
}

export interface MatchDetails {
  nameMatchType: 'exact' | 'fuzzy' | 'partial' | 'none';
  phoneNormalized: boolean;
  addressDistance?: number; // miles
  categoryRelevance: number;
  websiteDomainMatch: boolean;
  flags: string[]; // Any warnings or notes
}

// Error handling
export interface ScrapingError {
  code: ScrapingErrorCode;
  message: string;
  platform: 'GOOGLE' | 'YELP';
  isRetryable: boolean;
  details?: unknown;
}

export type ScrapingErrorCode = 
  | 'BLOCKED' 
  | 'RATE_LIMITED' 
  | 'NO_RESULTS' 
  | 'PARSE_ERROR' 
  | 'NETWORK_ERROR' 
  | 'INVALID_SEARCH' 
  | 'TIMEOUT';

// Search query construction
export interface SearchQuery {
  businessName: string;
  city?: string;
  state?: string;
  phoneNumber?: string;
  category?: string; // healthcare specialty
  zipCode?: string;
}

export interface GoogleSearchQuery extends SearchQuery {
  searchType: 'places' | 'local';
  useAdvancedOperators: boolean;
}

export interface YelpSearchQuery extends SearchQuery {
  priceLevel?: 1 | 2 | 3 | 4;
  radius?: number; // miles
  openNow?: boolean;
}

// Healthcare-specific matching
export interface HealthcareBusinessMatcher {
  medicalTitles: RegExp[];
  medicalSpecialties: Map<string, string>;
  businessSuffixes: string[];
  commonTerms: string[];
  
  normalizeBusinessName(name: string): string;
  extractSpecialty(name: string): string | null;
  isHealthcareCategory(category: string): boolean;
}

// Anti-detection configuration
export interface AntiDetectionConfig {
  userAgents: UserAgentPool;
  requestDelays: DelayConfig;
  sessionManagement: SessionConfig;
  proxyRotation?: ProxyConfig;
}

export interface UserAgentPool {
  agents: string[];
  rotationStrategy: 'random' | 'sequential' | 'weighted';
  refreshInterval: number; // minutes
}

export interface DelayConfig {
  minDelay: number; // milliseconds
  maxDelay: number; // milliseconds
  baseDelay: number;
  backoffMultiplier: number;
  jitter: boolean;
}

export interface SessionConfig {
  cookiePersistence: boolean;
  sessionTimeout: number; // minutes
  maxRequestsPerSession: number;
  browserHeaders: boolean;
}

export interface ProxyConfig {
  enabled: boolean;
  proxies: string[];
  rotationInterval: number;
  healthCheck: boolean;
}

// Scraper service interfaces
export interface GoogleScraperService {
  searchBusiness(query: GoogleSearchQuery): Promise<ScrapingResult>;
  parseBusinessData(html: string, query: SearchQuery): Promise<BusinessData | null>;
  buildSearchUrl(query: GoogleSearchQuery): string;
  validateResult(data: BusinessData, originalQuery: SearchQuery): ConfidenceAnalysis;
}

export interface YelpScraperService {
  searchBusiness(query: YelpSearchQuery): Promise<ScrapingResult>;
  parseBusinessData(html: string, query: SearchQuery): Promise<BusinessData | null>;
  buildSearchUrl(query: YelpSearchQuery): string;
  validateResult(data: BusinessData, originalQuery: SearchQuery): ConfidenceAnalysis;
  handlePagination(html: string): Promise<BusinessData[]>;
}

// Job processing interfaces
export interface JobProcessor {
  processJob(jobId: number): Promise<void>;
  processLead(lead: LeadRecord, jobId: number): Promise<ProcessingResult>;
  updateProgress(jobId: number, progress: JobProgress): Promise<void>;
  handleError(error: ProcessingError): Promise<void>;
}

export interface LeadRecord {
  id: number;
  organizationName: string;
  organizationPhone?: string;
  city?: string;
  organizationState?: string;
  email?: string;
  industry?: string;
  organizationPostalCode?: string;
}

export interface ProcessingResult {
  leadId: number;
  googleResult?: ScrapingResult;
  yelpResult?: ScrapingResult;
  overallConfidence: number;
  requiresManualReview: boolean;
  processingTime: number; // milliseconds
}

export interface ProcessingError {
  leadId: number;
  error: string;
  platform?: 'GOOGLE' | 'YELP' | 'PROCESSING';
  retryable: boolean;
  timestamp: Date;
}

export interface JobProgress {
  processedRecords: number;
  totalRecords: number;
  successfulMatches: number;
  failedMatches: number;
  averageConfidence: number;
  currentLead?: string;
  estimatedTimeRemaining?: number;
  errorRate: number;
}

// HTTP client configuration
export interface ScrapingHttpClient {
  get(url: string, options?: RequestOptions): Promise<HttpResponse>;
  post(url: string, data: unknown, options?: RequestOptions): Promise<HttpResponse>;
  setHeaders(headers: Record<string, string>): void;
  setCookies(cookies: string[]): void;
  setTimeout(timeout: number): void;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  timeout?: number;
  retries?: number;
  proxy?: string;
  userAgent?: string;
  referer?: string;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  data: string;
  headers: Record<string, string>;
  cookies?: string[];
  responseTime: number;
}

// Utility types for data normalization
export interface DataNormalizer {
  normalizePhoneNumber(phone: string): string;
  normalizeBusinessName(name: string): string;
  normalizeAddress(address: string): string;
  extractDomain(email: string): string | null;
  parseBusinessHours(hoursText: string): BusinessHours | null;
}

export interface FuzzyMatcher {
  calculateSimilarity(str1: string, str2: string): number;
  findBestMatch(query: string, candidates: string[]): {
    match: string;
    score: number;
    index: number;
  } | null;
  isStrongMatch(similarity: number): boolean;
  handleMedicalAbbreviations(name: string): string;
}

// Configuration and settings
export interface ScrapingConfiguration {
  maxConcurrentRequests: number;
  requestTimeout: number;
  maxRetries: number;
  confidenceThresholds: {
    high: number; // 85+
    medium: number; // 70-84
    low: number; // 50-69
  };
  antiDetection: AntiDetectionConfig;
  healthcareMatching: HealthcareMatchingConfig;
}

export interface HealthcareMatchingConfig {
  enableSpecialtyDetection: boolean;
  medicalTitleWeight: number;
  phoneMatchWeight: number;
  addressMatchWeight: number;
  categoryMatchWeight: number;
  fuzzyMatchThreshold: number;
}

// Real-time progress tracking
export interface ProgressTracker {
  updateJobProgress(jobId: number, progress: JobProgress): Promise<void>;
  notifyProgress(jobId: number, data: JobProgressEvent): void;
  notifyError(jobId: number, error: ProcessingError): void;
  getJobStatus(jobId: number): Promise<JobStatusResponse>;
}

export interface JobProgressEvent {
  type: 'progress_update';
  jobId: number;
  progress: JobProgress;
  timestamp: Date;
}

export interface JobStatusResponse {
  jobId: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'FAILED';
  progress: JobProgress;
  startedAt?: Date;
  completedAt?: Date;
  lastUpdated: Date;
}

// Export types for external use
export * from '../types/index';