// Re-export all shared types
export * from './api.types';
export * from './validation.types';

// Common status types
export type Status = 'idle' | 'loading' | 'success' | 'error';
export type RequestStatus = 'pending' | 'fulfilled' | 'rejected';

// Generic API response wrapper
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: Date;
}

// File upload types
export interface FileUpload {
  file: File;
  progress: number;
  status: 'uploading' | 'processing' | 'completed' | 'error';
  error?: string;
}

// Table column configuration
export interface TableColumn<T = unknown> {
  key: keyof T;
  label: string;
  sortable?: boolean;
  width?: string;
  render?: (value: unknown, row: T) => React.ReactNode;
}

// Form validation
export interface ValidationError {
  field: string;
  message: string;
}

// Import enums for type guards
import { JobStatus, Platform, ConfidenceLevel, LeadStatus, ScrapingErrorCode } from './api.types';

// Type guards for runtime validation
export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === 'string' && Object.values(JobStatus).includes(value as JobStatus);
}

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && Object.values(LeadStatus).includes(value as LeadStatus);
}

export function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && Object.values(Platform).includes(value as Platform);
}

export function isConfidenceLevel(value: unknown): value is ConfidenceLevel {
  return typeof value === 'string' && Object.values(ConfidenceLevel).includes(value as ConfidenceLevel);
}

export function isScrapingErrorCode(value: unknown): value is ScrapingErrorCode {
  return typeof value === 'string' && Object.values(ScrapingErrorCode).includes(value as ScrapingErrorCode);
}

export function isApolloLeadData(obj: unknown): obj is import('./api.types').ApolloLeadData {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }
  
  const data = obj as Record<string, unknown>;
  return (
    (typeof data.organization_name === 'string' || data.organization_name === undefined) &&
    (typeof data.organization_phone === 'string' || data.organization_phone === undefined) &&
    (typeof data.email === 'string' || data.email === undefined) &&
    (typeof data.city === 'string' || data.city === undefined)
  );
}

export function isApiResponse<T = unknown>(obj: unknown): obj is ApiResponse<T> {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }
  
  const response = obj as Record<string, unknown>;
  return (
    typeof response.success === 'boolean' &&
    typeof response.timestamp === 'object' &&
    response.timestamp instanceof Date
  );
}

// Export summary: This module provides all shared types and utilities
// for the Lead Enricher application, ensuring consistency across
// backend, frontend, and apify-actor modules.