/**
 * Shared Type Definitions
 * Backend-compatible interfaces for consistency across apify-actor and backend systems
 */

// Apollo CSV Data Structure (exact field names from Apollo.io export)
export interface ApolloLeadData {
  industry?: string; // "medical practice", "hospital & health care"
  first_name?: string; // Contact's first name
  last_name?: string; // Contact's last name
  name?: string; // Full contact name
  organization_phone?: string; // Business phone number (crucial for matching)
  personal_email?: string; // Personal email (usually @gmail, @yahoo)
  email?: string; // Business email (primary source for domain)
  estimated_num_employees?: number; // Business size indicator
  title?: string; // "Owner", "Founder", "CEO", "Practice Manager"
  city?: string; // Business city
  organization_name?: string; // Primary business name for matching
  organization_market_cap?: number; // Market cap if available
  organization_annual_revenue?: number; // Revenue data
  organization_country?: string; // "United States"
  organization_postal_code?: string; // ZIP code for geographic validation
  organization_state?: string; // State for location matching
  seniority?: string; // "founder", "owner", "manager", "director"
}

// User interface compatible with backend logging requirements
export interface User {
  id: string;
  email?: string;
  type?: string;
}

// Type definitions compatible with backend (avoiding shared types import issues)
export type JobStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED';
export type LeadStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type Platform = 'GOOGLE' | 'YELP';
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'manual_review';

// Healthcare data types for compliance logging (compatible with backend)
export const HEALTHCARE_DATA_TYPES = {
  LEAD_DATA: 'lead_data',
  BUSINESS_INFO: 'business_info',
  CONTACT_DATA: 'contact_data',
  SCRAPING_RESULT: 'scraping_result',
  USER_ACTION: 'user_action',
  SYSTEM_ACCESS: 'system_access',
} as const;

export type HealthcareDataType =
  (typeof HEALTHCARE_DATA_TYPES)[keyof typeof HEALTHCARE_DATA_TYPES];

// Backend-compatible location data interface
export interface LocationData {
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
}

// Core database-like interfaces for consistency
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
}

export interface Lead {
  id: number;
  jobId: number;

  // Apollo CSV Fields (matching backend camelCase conversion)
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
  originalData?: ApolloLeadData;

  // Processing status
  status: LeadStatus;
  createdAt: Date;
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
  matchFactors?: MatchFactors;
  scrapedAt: Date;

  // Additional scraped data
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: BusinessHours;
}

// Location and business data structures
export interface LocationData {
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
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

// Matching and validation structures
export interface MatchFactors {
  phoneMatch?: {
    score: number;
    originalPhone?: string;
    foundPhone?: string;
    normalized: boolean;
  };
  nameMatch?: {
    score: number;
    originalName?: string;
    foundName?: string;
    fuzzyMatch: boolean;
    healthcarePatterns: boolean;
  };
  addressMatch?: {
    score: number;
    originalAddress?: string;
    foundAddress?: string;
    distanceKm?: number;
  };
  websiteMatch?: {
    score: number;
    domainMatch: 'exact' | 'subdomain' | 'none';
    redirectValidated: boolean;
  };
  categoryMatch?: {
    score: number;
    apolloIndustry?: string;
    foundCategories: string[];
    healthcareMatch: boolean;
  };
}

export interface MatchValidation {
  id: number;
  leadId: number;
  phoneMatchScore?: number;
  nameMatchScore?: number;
  addressMatchScore?: number;
  websiteMatchScore?: number;
  categoryMatchScore?: number;
  totalConfidence: number;
  validationDetails?: ValidationDetails;
  requiresManualReview: boolean;
  createdAt: Date;
}

export interface ValidationDetails {
  matchingStrategy: string;
  confidenceBreakdown: {
    phone: number;
    name: number;
    address: number;
    website: number;
    category: number;
  };
  flags: string[];
  manualReviewReasons?: string[];
}

// Configuration interfaces matching backend
export interface ScrapingSettings {
  maxConcurrentRequests: number;
  requestDelayMin: number; // milliseconds
  requestDelayMax: number; // milliseconds
  confidenceThresholds: {
    high: number; // 85-100: Auto-accept
    medium: number; // 70-84: Auto-accept with logging
    low: number; // 50-69: Flag for manual review
  };
  retrySettings: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelay: number;
  };
  userAgentRotation: boolean;
  sessionTimeoutMinutes: number;
  enableGooglePlaces: boolean;
  enableYelp: boolean;
}

// API Response interfaces
export interface JobResponse {
  job: Job;
  message: string;
}

export interface JobListResponse {
  jobs: Job[];
  total: number;
  page: number;
  pageSize: number;
}

export interface JobProgressResponse {
  jobId: number;
  status: JobStatus;
  progress: {
    processedRecords: number;
    totalRecords: number;
    percentage: number;
    successfulMatches: number;
    failedMatches: number;
    averageConfidence: number;
    currentLead?: string;
    estimatedTimeRemaining?: number;
  };
  lastUpdated: Date;
}

export interface JobStatsResponse {
  jobId: number;
  accuracy: {
    overallSuccessRate: number;
    highConfidenceMatches: number;
    mediumConfidenceMatches: number;
    lowConfidenceMatches: number;
    manualReviewRequired: number;
  };
  platform: {
    googleSuccessRate: number;
    yelpSuccessRate: number;
    bothPlatformsFound: number;
  };
  performance: {
    averageProcessingTime: number;
    requestsPerMinute: number;
    errorRate: number;
  };
}

// Export CSV types
export interface EnrichedLeadExport extends ApolloLeadData {
  // Original Apollo fields remain unchanged

  // Added enrichment columns
  google_rating?: number;
  google_review_count?: number;
  google_confidence_score?: number;
  google_listing_url?: string;
  google_business_name?: string;

  yelp_rating?: number;
  yelp_review_count?: number;
  yelp_confidence_score?: number;
  yelp_listing_url?: string;
  yelp_business_name?: string;

  // Overall matching confidence
  overall_confidence_score?: number;
  requires_manual_review?: boolean;

  // Processing metadata
  processed_at?: string;
  processing_status: string;
}

// WebSocket event types for real-time updates
export interface ProgressUpdateEvent {
  type: 'progress_update';
  jobId: number;
  data: JobProgressResponse['progress'];
}

export interface ErrorNotificationEvent {
  type: 'error_notification';
  jobId: number;
  data: {
    leadId: number;
    errorType: 'scraping_blocked' | 'no_match_found' | 'validation_failed';
    message: string;
    platform?: Platform;
    timestamp: Date;
  };
}

export interface JobStatusEvent {
  type: 'job_status';
  jobId: number;
  status: JobStatus;
  message?: string;
}

export type WebSocketEvent =
  | ProgressUpdateEvent
  | ErrorNotificationEvent
  | JobStatusEvent;

// Healthcare-specific patterns for matching optimization
export interface HealthcarePatterns {
  medicalTitles: string[]; // ["Dr.", "Doctor", "MD", "DO", "DDS"]
  medicalSpecialties: Record<string, string>; // Abbreviation to full name mapping
  businessEntitySuffixes: string[]; // ["Inc", "LLC", "PC", "PA", "Associates"]
  commonMedicalTerms: string[]; // ["Medical", "Dental", "Clinic", "Practice"]
}

export interface GeographicValidation {
  maxDistanceMiles: number;
  zipCodeBoundaries: boolean;
  stateValidation: boolean;
  cityValidation: boolean;
}

// Utility interfaces
export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface SortParams {
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

export interface FilterParams {
  status?: JobStatus | LeadStatus;
  platform?: Platform;
  confidenceMin?: number;
  confidenceMax?: number;
  dateFrom?: Date;
  dateTo?: Date;
}

// Anti-detection and session management
export interface UserAgentPool {
  chrome: string[];
  firefox: string[];
  safari: string[];
  rotationInterval: number; // minutes
}

export interface SessionManagement {
  cookieJarEnabled: boolean;
  sessionTimeoutMinutes: number;
  browserFingerprintConsistency: boolean;
  referrerChainMaintenance: boolean;
}

// Advanced matching configuration
export interface FuzzyMatchConfig {
  nameMatchThreshold: number; // 0.8 = 80% similarity
  addressMatchThreshold: number;
  enableSoundex: boolean;
  enableMetaphone: boolean;
  handleAbbreviations: boolean;
}

export interface ConfidenceWeights {
  phoneMatch: number; // 40%
  nameMatch: number; // 25%
  addressMatch: number; // 20%
  websiteMatch: number; // 15%
  categoryMatch: number; // Additional validation
}

// ConfidenceLevel is now imported as enum from shared types

// API Error interface
export interface ApiError {
  error: string;
  message: string;
  status: number;
  timestamp: string;
  path?: string;
  code?: string;
  details?: unknown;
  requestId?: string;
}

// Configuration response interface
export interface ConfigResponse {
  settings: ScrapingSettings;
  lastUpdated: Date;
}

// Missing types for accuracy modules
export interface MatchingContext {
  leadId: number;
  platform: Platform;
  apolloData: ApolloLeadData;
  listingData: ListingData;
}

export interface ListingData {
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  phoneNumber?: string;
  address?: string;
  website?: string;
  categories?: string[];
  businessHours?: BusinessHours;
}

export interface NameMatchDetails {
  score: number;
  originalName?: string;
  foundName?: string;
  fuzzyMatch: boolean;
  healthcarePatterns: boolean;
}

export interface PhoneMatchDetails {
  score: number;
  originalPhone?: string;
  foundPhone?: string;
  normalized: boolean;
}

export interface AddressMatchDetails {
  score: number;
  originalAddress?: string;
  foundAddress?: string;
  distanceKm?: number;
}

// EnrichmentData type (different from Enrichment interface)
export interface EnrichmentData {
  platform: Platform;
  businessName: string;
  rating?: number;
  reviewCount?: number;
  phoneNumber?: string;
  address?: string;
  website?: string;
  categories?: string[];
  businessHours?: Record<string, string>;
  confidence: number;
  lastUpdated: Date;
}

export interface CrossReferenceResult {
  googleData?: EnrichmentData;
  yelpData?: EnrichmentData;
  consensus: ConsensusScoring;
  dataQuality: DataQualityScoring;
  confidenceInterval: ConfidenceInterval;
  validationFlags: string[];
}

export interface ConsensusScoring {
  overallConsensus: number;
  fieldConsensus: {
    businessName: number;
    phoneNumber: number;
    address: number;
    website: number;
    categories: number;
  };
  conflictFlags: string[];
  agreementLevel: 'high' | 'medium' | 'low' | 'conflicting';
}

export interface DataQualityScoring {
  completeness: number;
  accuracy: number;
  consistency: number;
  freshness: number;
  overall: number;
  qualityFlags: string[];
}

export interface ConfidenceInterval {
  lower: number;
  upper: number;
  mean: number;
  standardDeviation: number;
  sampleSize: number;
  reliability: 'very_high' | 'high' | 'medium' | 'low' | 'unreliable';
}
