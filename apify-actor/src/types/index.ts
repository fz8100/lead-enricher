/**
 * Type Definitions Index
 * Central export point for all Apify Actor types
 */

// Re-export all types from different modules
export * from './actor.types';
export * from './scraping.types';
export * from './shared.types';

// Type guards for runtime validation
export function isApolloLeadData(obj: any): obj is import('./shared.types').ApolloLeadData {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (typeof obj.organization_name === 'string' || obj.organization_name === undefined) &&
    (typeof obj.organization_phone === 'string' || obj.organization_phone === undefined) &&
    (typeof obj.city === 'string' || obj.city === undefined) &&
    (typeof obj.organization_state === 'string' || obj.organization_state === undefined)
  );
}

// Import the enums directly to use in type guards
import { JobStatus, Platform, ConfidenceLevel } from './shared.types';

export function isJobStatus(status: string): status is JobStatus {
  return Object.values(JobStatus).includes(status as JobStatus);
}

export function isPlatform(platform: string): platform is Platform {
  return Object.values(Platform).includes(platform as Platform);
}

export function isConfidenceLevel(level: string): level is ConfidenceLevel {
  return Object.values(ConfidenceLevel).includes(level as ConfidenceLevel);
}

// Utility type for extracting keys
export type KeysOfUnion<T> = T extends T ? keyof T : never;

// Helper types for transformations
export type Flatten<T> = {
  [K in keyof T]: T[K];
} & {};

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type Required<T, K extends keyof T> = T & { [P in K]-?: T[P] };

// Result wrapper types
export type Result<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

// Validation helper types
export type ValidationErrors<T> = {
  [K in keyof T]?: string[];
};

export interface ValidationResponse<T> {
  isValid: boolean;
  data?: T;
  errors: ValidationErrors<T>;
}