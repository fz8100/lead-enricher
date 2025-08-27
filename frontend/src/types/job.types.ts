/**
 * Frontend types for job management
 */

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Job status types
export type JobStatus = 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'FAILED';
export type LeadStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

// Job data structures
export interface JobData {
  id: number;
  filename: string;
  status: JobStatus;
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobDetails extends JobData {
  leads?: LeadSummary[];
  progress?: ProgressMetrics;
  errors?: ErrorSummary[];
}

export interface LeadSummary {
  id: number;
  organizationName: string;
  organizationPhone: string;
  city: string;
  state: string;
  status: LeadStatus;
  confidenceScore?: number;
  platforms?: string[];
  requiresReview: boolean;
}

export interface ProgressMetrics {
  overallProgress: number;
  processingRate: number;
  averageConfidence: number;
  estimatedTimeRemaining: number;
  successRate: number;
  errorRate: number;
}

export interface ErrorSummary {
  errorType: string;
  count: number;
  lastOccurrence: string;
  sample?: string;
}

// Progress update for real-time tracking
export interface ProgressUpdate {
  jobId: number;
  processedRecords: number;
  totalRecords: number;
  currentLead?: string;
  successfulMatches: number;
  failedMatches: number;
  averageConfidence: number;
  estimatedTimeRemaining?: number;
}

// CSV parsing results
export interface CsvParseResult {
  success: boolean;
  data?: any[];
  errors?: CsvError[];
  summary?: {
    totalRows: number;
    validRows: number;
    invalidRows: number;
    duplicates?: number;
  };
}

export interface CsvError {
  row: number;
  field?: string;
  message: string;
  severity: 'error' | 'warning';
}

// Upload response
export interface JobCreateResponse extends ApiResponse<JobData> {
  jobId: number;
}

// Configuration
export interface AppConfig {
  maxFileSize: string;
  supportedFormats: string[];
  requiredColumns: string[];
  processingSettings: {
    batchSize: number;
    delayBetweenBatches: number;
    confidenceThreshold: number;
    manualReviewThreshold: number;
  };
}