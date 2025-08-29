/**
 * Frontend types for job management
 */

// API Response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Local type definitions (to avoid cross-directory imports)
export type LeadStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'requires_review';

export interface Lead {
  id: number;
  organizationName: string;
  organizationPhone: string;
  city: string;
  state: string;
  status: LeadStatus;
  confidenceScore?: number;
  requiresReview: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Job {
  id: number;
  filename: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  createdAt: Date;
  updatedAt: Date;
  leads?: Lead[];
}

// Apify-specific types
export type ApifyRunStatus = 'READY' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'TIMED-OUT' | 'ABORTED';
export type ApifyJobPhase = 'INITIALIZING' | 'UPLOADING' | 'SCRAPING' | 'PROCESSING' | 'COMPLETED';

export interface ApifyRunInfo {
  id: string;
  actorId: string;
  status: ApifyRunStatus;
  startedAt: string;
  finishedAt?: string;
  buildId?: string;
  exitCode?: number;
  defaultDatasetId?: string;
  defaultKeyValueStoreId?: string;
  usageTotalUsd?: number;
  stats?: {
    inputBodyLen?: number;
    outputBodyLen?: number;
    memAvgBytes?: number;
    memMaxBytes?: number;
    memCurrentBytes?: number;
    cpuAvgUsage?: number;
    cpuMaxUsage?: number;
    cpuCurrentUsage?: number;
    netRxBytes?: number;
    netTxBytes?: number;
    durationMillis?: number;
    runTimeSecs?: number;
    metamorph?: number;
    resurrect?: number;
  };
  meta?: {
    origin?: string;
    clientIp?: string;
    userAgent?: string;
  };
}

export interface ApifyProgress {
  phase: ApifyJobPhase;
  message: string;
  processedRecords?: number;
  totalRecords?: number;
  estimatedTimeRemaining?: number;
  errorCount?: number;
  successCount?: number;
  currentRecord?: string;
}

// Frontend job data extending local job interface
export interface FrontendJobData extends Omit<Job, 'createdAt' | 'updatedAt' | 'leads'> {
  createdAt: string; // Frontend uses string dates
  updatedAt: string; // Frontend uses string dates
  apifyRunId?: string;
  apifyStatus?: ApifyRunStatus;
  apifyProgress?: ApifyProgress;
  leads?: Lead[]; // Re-add leads with proper typing
}

export interface FrontendJobDetails extends Omit<FrontendJobData, 'leads'> {
  leads?: LeadSummary[];
  progress?: ProgressMetrics;
  errors?: ErrorSummary[];
  apifyRunInfo?: ApifyRunInfo;
  apifyLogs?: ApifyLogEntry[];
}

export interface ApifyLogEntry {
  time: string;
  level: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'OFF';
  message: string;
  data?: Record<string, unknown>;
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
  apifyRunId?: string;
  apifyStatus?: ApifyRunStatus;
  apifyProgress?: ApifyProgress;
}

// CSV parsing results
export interface CsvParseResult<T = Record<string, unknown>> {
  success: boolean;
  data?: T[];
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

// Frontend job creation response extending shared response
export interface FrontendJobCreateResponse extends ApiResponse<FrontendJobData> {
  jobId: number;
  apifyRunId?: string;
  apifyActorTaskId?: string;
}

// Export aliases for commonly used types
export type JobData = FrontendJobData;
export type JobDetails = FrontendJobDetails;
export type JobCreateResponse = FrontendJobCreateResponse;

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