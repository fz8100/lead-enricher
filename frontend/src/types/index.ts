/**
 * Frontend TypeScript Type Definitions
 * Comprehensive types for the Lead Enricher frontend system
 */

// Import and re-export shared types
export * from '../../../shared/types/api.types';
export * from '../../../shared/types/index';

// Import frontend-specific types
export * from './job.types';

// Re-export specific types for frontend use
export type { Lead, Job, Enrichment, MatchValidation } from '../../../shared/types/api.types';

// Frontend-specific lead data interface
export interface FrontendLead {
  id: string;
  name: string;
  email: string;
  clinicName?: string;
  provider?: string;
  location?: string;
  domain?: string;
  googleRating?: number;
  googleReviews?: number;
  yelpRating?: number;
  yelpReviews?: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
}

// Job/Task types for processing
export interface ProcessingJob {
  id: string;
  fileName: string;
  totalRecords: number;
  processedRecords: number;
  failedRecords: number;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
  progress: number;
  startTime?: string;
  endTime?: string;
  estimatedTimeRemaining?: number;
  leads: import('../../../shared/types/api.types').Lead[];
}

// CSV Upload types
export interface CsvUpload {
  file: File;
  headers: string[];
  preview: Record<string, string>[];
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
}

export type JobResponse = ApiResponse<ProcessingJob>;
export type LeadsResponse = ApiResponse<import('../../../shared/types/api.types').Lead[]>;

// Component prop types
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}

// Form types
export interface UploadFormData {
  file: File;
  nameColumn: string;
  emailColumn: string;
  clinicNameColumn?: string;
  providerColumn?: string;
  locationColumn?: string;
}

// Progress tracking
export interface ProgressUpdate {
  jobId: string;
  progress: number;
  processedRecords: number;
  currentRecord?: import('../../../shared/types/api.types').Lead;
  estimatedTimeRemaining?: number;
}

// Error types
export interface AppError {
  code: string;
  message: string;
  details?: string;
}

// WebSocket Event types
export interface WebSocketEvent<T = Record<string, unknown>> {
  type: string;
  payload: T;
  timestamp: string;
}

// Apify Event types
export interface ApifyProgressData {
  runId: string;
  status: string;
  phase: string;
  message: string;
  processedRecords?: number;
  totalRecords?: number;
  estimatedTimeRemaining?: number;
}

export interface ApifyProgressEvent extends WebSocketEvent<ApifyProgressData> {
  type: 'apify_progress';
  jobId: string;
  data: ApifyProgressData;
}

export interface ApifyStatusData {
  runId: string;
  oldStatus: string;
  newStatus: string;
  phase: string;
  message?: string;
}

export interface ApifyErrorData {
  runId: string;
  error: {
    type: string;
    message: string;
    details?: string;
  };
}

export interface ApifyStatusEvent extends WebSocketEvent<ApifyStatusData> {
  type: 'apify_status_change';
  jobId: string;
  data: ApifyStatusData;
}

export interface ApifyErrorEvent extends WebSocketEvent<ApifyErrorData> {
  type: 'apify_error';
  jobId: string;
  data: ApifyErrorData;
}

export interface ProgressUpdateEvent extends WebSocketEvent {
  type: 'progress_update';
  jobId: string;
  data: ProgressUpdate;
}

export interface ErrorNotificationEvent extends WebSocketEvent {
  type: 'error_notification';
  data: {
    jobId: string;
    error: AppError;
  };
}

export interface JobStatusEvent extends WebSocketEvent {
  type: 'job_status_change';
  jobId: string;
  status: ProcessingJob['status'];
  message?: string;
}

export interface JobProgressResponse {
  jobId: string;
  status: ProcessingJob['status'];
  progress: number;
  processedRecords: number;
  totalRecords: number;
  currentPhase?: string;
  estimatedTimeRemaining?: number;
  apifyRunId?: string;
  apifyStatus?: string;
  apifyPhase?: string;
}

// Frontend-specific interfaces extending shared types
export interface FrontendEnrichment extends Omit<import('../../../shared/types/api.types').Enrichment, 'id' | 'leadId' | 'scrapedAt'> {
  // Frontend-specific enrichment properties
  googleRating?: number;
  googleReviews?: number;
  yelpRating?: number;
  yelpReviews?: number;
  website?: string;
  phone?: string;
  address?: string;
  platform: import('../../../shared/types/api.types').Platform;
  confidence: import('../../../shared/types/api.types').ConfidenceLevel;
  matchFactors: FrontendMatchFactors;
}

export interface FrontendMatchFactors {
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
  overallScore: number;
}

// Extend Platform enum for frontend-specific use
export enum ExtendedPlatform {
  GOOGLE = 'GOOGLE',
  YELP = 'YELP',
  MANUAL = 'MANUAL'
}

// Header props interface
export interface HeaderProps {
  title?: string;
}

// Job progress interface
export interface JobProgress {
  current: number;
  total: number;
  percentage: number;
}

// Utility types for better type safety
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type RequireAtLeastOne<T, Keys extends keyof T = keyof T> = 
  Pick<T, Exclude<keyof T, Keys>> & 
  { [K in Keys]-?: Required<Pick<T, K>> & Partial<Pick<T, Keys>> }[Keys];