// Lead data types
export interface Lead {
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
  leads: Lead[];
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

export interface JobResponse extends ApiResponse<ProcessingJob> {}
export interface LeadsResponse extends ApiResponse<Lead[]> {}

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
  currentRecord?: Lead;
  estimatedTimeRemaining?: number;
}

// Error types
export interface AppError {
  code: string;
  message: string;
  details?: string;
}

// WebSocket Event types
export interface WebSocketEvent {
  type: string;
  payload: any;
  timestamp: string;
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
}

// Job status enum
export enum JobStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED'
}

// Manual review types
export interface ApolloLeadData {
  organizationName: string;
  organizationPhone: string;
  city: string;
  state: string;
  industry?: string;
  website?: string;
}

export interface Enrichment {
  googleRating?: number;
  googleReviews?: number;
  yelpRating?: number;
  yelpReviews?: number;
  website?: string;
  phone?: string;
  address?: string;
  platform: Platform;
  confidence: ConfidenceLevel;
  matchFactors: MatchFactors;
}

export interface MatchFactors {
  nameMatch: number;
  phoneMatch: number;
  addressMatch: number;
  websiteMatch: number;
  overallScore: number;
}

export enum Platform {
  GOOGLE = 'GOOGLE',
  YELP = 'YELP',
  MANUAL = 'MANUAL'
}

export enum ConfidenceLevel {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  MANUAL_REVIEW = 'manual_review'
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