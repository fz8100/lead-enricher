/**
 * Export Module Index
 * Centralized exports for the export and integration system
 */

// Core export classes
export { DatasetManager } from './dataset-manager';
export { ExportFormatter } from './export-formatter';
export { FileGenerator } from './file-generator';
export { IntegrationLayer } from './integration-layer';

// Import classes for factory function
import { DatasetManager } from './dataset-manager';
import { ExportFormatter } from './export-formatter';
import { FileGenerator } from './file-generator';
import { IntegrationLayer } from './integration-layer';

// Import types for function signatures
import type {
  DatasetConfig,
  BackendApiConfig,
  FileGenerationOptions,
  FormattingOptions,
  EnrichmentResult
} from '../types/actor.types';

// Type exports for convenience
export type {
  DatasetConfig,
  DatasetStats,
  FormattingOptions,
  ExportResult,
  ExportStatistics,
  FileGenerationOptions,
  FileResult,
  FileMetadata,
  BackendJobUpdate,
  BackendApiConfig,
  ExportRequest,
  ExportResponse,
  ExportConfiguration,
  ActorOutput,
  EnrichmentResult
} from '../types/actor.types';

/**
 * Create a complete export system with all components
 */
export function createExportSystem(config: {
  dataset?: Partial<DatasetConfig>;
  backend?: BackendApiConfig;
  fileGeneration?: Partial<FileGenerationOptions>;
}) {
  const datasetManager = new DatasetManager(config.dataset);
  const exportFormatter = new ExportFormatter();
  const fileGenerator = new FileGenerator();
  
  let integrationLayer: IntegrationLayer | undefined;
  
  if (config.backend) {
    integrationLayer = new IntegrationLayer(
      datasetManager,
      exportFormatter,
      fileGenerator,
      config.backend
    );
  }

  return {
    datasetManager,
    exportFormatter,
    fileGenerator,
    integrationLayer,
    
    /**
     * Initialize all components
     */
    async initialize() {
      await datasetManager.initialize();
      await fileGenerator.initialize();
      if (integrationLayer) {
        await integrationLayer.initialize();
      }
    },
    
    /**
     * Process and export enrichment results
     */
    async processResults(results: EnrichmentResult[], jobId?: number) {
      if (integrationLayer) {
        return integrationLayer.processEnrichmentResults(results, jobId);
      } else {
        // Basic processing without backend integration
        return {
          datasetStats: await datasetManager.storeEnrichmentResults(results),
          backendSyncStatus: 'skipped' as const,
          exportFiles: []
        };
      }
    }
  };
}

/**
 * Default export configurations
 */
export const DEFAULT_EXPORT_CONFIGS = {
  dataset: {
    batchSize: 100,
    maxRetries: 3,
    enableCompression: true,
    validateData: true
  } as DatasetConfig,
  
  backend: {
    baseUrl: process.env.BACKEND_URL || 'http://localhost:3000',
    timeout: 30000,
    retryAttempts: 3,
    enableWebhooks: true
  } as BackendApiConfig,
  
  fileGeneration: {
    compression: 'none',
    encoding: 'utf8',
    expirationHours: 24,
    publicAccess: false
  } as FileGenerationOptions,
  
  formatting: {
    delimiter: ',',
    quoteStrings: true,
    escapeFormulaInjection: true,
    includeHeaders: true,
    dateFormat: 'iso',
    numberFormat: 'decimal',
    booleanFormat: 'true_false'
  } as FormattingOptions
};