/**
 * Backend TypeScript Type Definitions
 * Comprehensive types for the Lead Enricher backend system
 */

/// <reference types="express" />
/// <reference types="multer" />

// Import and re-export shared types for consistency
// Note: Removed shared type imports to fix TypeScript rootDir issue
// All types are now defined locally in this file

// Import specific backend-only types (avoiding duplicates)
// export * from './anti-detection.types';  // Commented to avoid duplicates
// export * from './location.types';        // Commented to avoid duplicates
export * from './matching.types';
// export * from './scraping.types';        // Commented to avoid duplicates
export * from './workflow.types';

// Core type definitions
export type JobStatus = 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'FAILED';
export type LeadStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

// Job interface alias for backward compatibility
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

// Add ApolloLeadData interface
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

// Add JobStatsResponse interface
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

// Backend-specific interfaces 
export interface BackendJob {
  // Job properties defined locally
  id: number;
  filename: string;
  status: JobStatus;
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  createdAt: Date;
  updatedAt: Date;
  leads?: BackendLead[];
}

export interface BackendLead {
  id: number;
  jobId: number;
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
  domain?: string;
  websiteLocation?: LocationData;
  originalData?: ApolloLeadData;
  status: LeadStatus;
  createdAt: Date;
  job?: BackendJob;
  enrichments?: BackendEnrichment[];
  validations?: BackendMatchValidation[];
}

export interface BackendEnrichment {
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
  address?: string;
  phoneNumber?: string;
  website?: string;
  categories?: string[];
  businessHours?: BusinessHours;
  lead?: BackendLead;
}

export interface BackendMatchValidation {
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
  lead?: BackendLead;
}

// Additional backend-specific types (not duplicating shared types)

// Backend-specific validation details
export interface BackendValidationDetails {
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
  processingTime?: number;
  retryCount?: number;
}

// Backend-specific API types extending shared types
export interface BackendCreateJobRequest {
  file: Express.Multer.File;
  settings?: BackendScrapingSettings;
}

export interface BackendJobResponse {
  job: BackendJob;
  message: string;
}

export interface BackendJobListResponse {
  jobs: BackendJob[];
  total: number;
  page: number;
  pageSize: number;
}

// Backend-specific scraping settings
export interface BackendScrapingSettings {
  maxConcurrentRequests: number;
  requestDelayMin: number;
  requestDelayMax: number;
  confidenceThresholds: {
    high: number;
    medium: number;
    low: number;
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
  databaseBatchSize?: number;
  enableLogging?: boolean;
}

// Backend-specific job statistics extending shared interfaces
export interface BackendJobStatsResponse {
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
  systemHealth: 'healthy' | 'degraded' | 'unhealthy';
  queueSize: number;
  processingRate: number;
}

// Backend-specific WebSocket events extend shared types
// (WebSocket events are already defined in shared types)

// Use ScrapingConfig from shared types instead of duplicating

// Backend-specific Express Request interface extension
declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
      user?: Record<string, unknown>;
    }
  }
}

// Utility types are now imported from shared types

// Healthcare-specific types for matching optimization
export interface HealthcarePatterns {
  medicalTitles: string[];                    // ["Dr.", "Doctor", "MD", "DO", "DDS"]
  medicalSpecialties: Record<string, string>; // Abbreviation to full name mapping
  businessEntitySuffixes: string[];          // ["Inc", "LLC", "PC", "PA", "Associates"]
  commonMedicalTerms: string[];               // ["Medical", "Dental", "Clinic", "Practice"]
}

export interface GeographicValidation {
  maxDistanceMiles: number;
  zipCodeBoundaries: boolean;
  stateValidation: boolean;
  cityValidation: boolean;
}

// Anti-detection types
export interface UserAgentPool {
  chrome: string[];
  firefox: string[];
  safari: string[];
  rotationInterval: number;        // minutes
}

export interface SessionManagement {
  cookieJarEnabled: boolean;
  sessionTimeoutMinutes: number;
  browserFingerprintConsistency: boolean;
  referrerChainMaintenance: boolean;
}

// Advanced matching types
export interface FuzzyMatchConfig {
  nameMatchThreshold: number;      // 0.8 = 80% similarity
  addressMatchThreshold: number;
  enableSoundex: boolean;
  enableMetaphone: boolean;
  handleAbbreviations: boolean;
}

export interface ConfidenceWeights {
  phoneMatch: number;              // 40%
  nameMatch: number;               // 25%
  addressMatch: number;            // 20%
  websiteMatch: number;            // 15%
  categoryMatch: number;           // Additional validation
}

// ConfidenceLevel type definition
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'manual_review';

// Platform type definition
export type Platform = 'GOOGLE' | 'YELP';

// LocationData interface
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

// Add missing interfaces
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

export interface BusinessHours {
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  saturday?: string;
  sunday?: string;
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

// Missing interface definitions for backward compatibility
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