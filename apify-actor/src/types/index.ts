/**
 * Type Definitions Index
 * Central export point for all Apify Actor types
 */

// Re-export specific types to avoid conflicts
// From shared.types (primary definitions)
export type {
  ApolloLeadData,
  User,
  JobStatus,
  LeadStatus,
  Platform,
  ConfidenceLevel,
  BusinessHours,
  MatchFactors,
  Enrichment,
  EnrichmentData,
  CrossReferenceResult,
  ConsensusScoring,
  DataQualityScoring,
  ConfidenceInterval
} from './shared.types';

// From actor.types (actor-specific types)
export type {
  ActorInput,
  ProcessingLead,
  BusinessData,
  ScrapingResult as ActorScrapingResult,
  EnrichmentResult,
  ActorOutput,
  ProxyConfig,
  AntiDetectionPattern,
  ScrapingSession,
  CostMetrics,
  ExportConfiguration,
  BackendJobUpdate,
  BackendApiConfig,
  FileGenerationOptions,
  FileResult,
  FileMetadata
} from './actor.types';

// Export schemas and constants
export { ActorInputSchema } from './actor.types';
export { HEALTHCARE_DATA_TYPES } from './shared.types';

// From scraping.types (scraping-specific types) 
export type {
  ScraperConfiguration,
  ScrapingMetrics,
  ScrapingResult
} from './scraping.types';

// Type guards for runtime validation
export function isApolloLeadData(
  obj: unknown
): obj is import('./shared.types').ApolloLeadData {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }
  
  const data = obj as Record<string, unknown>;
  return (
    (typeof data.organization_name === 'string' ||
      data.organization_name === undefined) &&
    (typeof data.organization_phone === 'string' ||
      data.organization_phone === undefined) &&
    (typeof data.city === 'string' || data.city === undefined) &&
    (typeof data.organization_state === 'string' ||
      data.organization_state === undefined)
  );
}

// Type guards for union types
export function isJobStatus(status: string): status is import('./shared.types').JobStatus {
  return ['PENDING', 'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'FAILED'].includes(status as import('./shared.types').JobStatus);
}

export function isPlatform(platform: string): platform is import('./shared.types').Platform {
  return ['GOOGLE', 'YELP'].includes(platform as import('./shared.types').Platform);
}

export function isConfidenceLevel(level: string): level is import('./shared.types').ConfidenceLevel {
  return ['high', 'medium', 'low', 'manual_review'].includes(level as import('./shared.types').ConfidenceLevel);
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
