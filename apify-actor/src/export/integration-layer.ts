/**
 * Integration Layer
 * Bridges Apify Actor results with backend API for frontend compatibility
 */

import { Actor } from 'apify';
import { ActorOutput, EnrichmentResult, ExportConfiguration } from '../types/actor.types';
import { DatasetManager } from './dataset-manager';
import { ExportFormatter } from './export-formatter';
import { FileGenerator } from './file-generator';
import { logger } from '../utils/logger';

export interface BackendJobUpdate {
  jobId: number;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  progress: {
    processed: number;
    total: number;
    successCount: number;
    failureCount: number;
    currentStage: string;
  };
  results?: {
    totalRecords: number;
    enrichedRecords: number;
    averageConfidence: number;
    platformStats: {
      googleMatches: number;
      yelpMatches: number;
      multiPlatformMatches: number;
    };
  };
  error?: string;
}

export interface BackendApiConfig {
  baseUrl: string;
  apiKey?: string;
  timeout: number;
  retryAttempts: number;
  enableWebhooks: boolean;
}

export interface ExportRequest {
  jobId: number;
  format: 'csv' | 'json' | 'xlsx';
  includeOriginalData: boolean;
  includeEnrichmentData: boolean;
  includeMetadata: boolean;
  customColumns?: string[];
  filterOptions?: {
    minConfidence?: number;
    requiresManualReview?: boolean;
    platformFilter?: 'google' | 'yelp' | 'both';
  };
}

export interface ExportResponse {
  success: boolean;
  exportId: string;
  downloadUrl?: string;
  fileSize: number;
  recordCount: number;
  format: string;
  expiresAt: string;
  error?: string;
}

export class IntegrationLayer {
  private datasetManager: DatasetManager;
  private exportFormatter: ExportFormatter;
  private fileGenerator: FileGenerator;
  private backendConfig: BackendApiConfig;

  constructor(
    datasetManager: DatasetManager,
    exportFormatter: ExportFormatter,
    fileGenerator: FileGenerator,
    backendConfig: BackendApiConfig
  ) {
    this.datasetManager = datasetManager;
    this.exportFormatter = exportFormatter;
    this.fileGenerator = fileGenerator;
    this.backendConfig = backendConfig;
  }

  /**
   * Initialize integration layer
   */
  public async initialize(): Promise<void> {
    try {
      logger.info('Initializing integration layer', {
        backendUrl: this.backendConfig.baseUrl,
        timeout: this.backendConfig.timeout
      });

      await this.datasetManager.initialize();
      
      logger.info('Integration layer initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize integration layer', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Process and store enrichment results with backend synchronization
   */
  public async processEnrichmentResults(
    results: EnrichmentResult[],
    jobId?: number
  ): Promise<{
    datasetStats: any;
    backendSyncStatus: 'success' | 'partial' | 'failed';
    exportFiles?: ExportResponse[];
  }> {
    const startTime = Date.now();
    
    try {
      logger.info('Processing enrichment results', {
        resultCount: results.length,
        jobId,
        timestamp: new Date().toISOString()
      });

      // Store results in Apify dataset
      const datasetStats = await this.datasetManager.storeEnrichmentResults(results);
      
      // Prepare backend update
      const backendUpdate = this.prepareBackendUpdate(results, jobId, datasetStats);
      
      // Send update to backend
      const backendSyncStatus = await this.syncWithBackend(backendUpdate);
      
      // Generate default export files if configured
      const exportFiles = await this.generateDefaultExports(results);

      const processingTime = Date.now() - startTime;
      
      logger.info('Enrichment results processing completed', {
        datasetStats,
        backendSyncStatus,
        exportFileCount: exportFiles.length,
        processingTime
      });

      return {
        datasetStats,
        backendSyncStatus,
        exportFiles
      };

    } catch (error) {
      logger.error('Failed to process enrichment results', {
        error: error instanceof Error ? error.message : 'Unknown error',
        resultCount: results.length,
        jobId,
        processingTime: Date.now() - startTime
      });
      throw error;
    }
  }

  /**
   * Handle export request from backend/frontend
   */
  public async handleExportRequest(request: ExportRequest): Promise<ExportResponse> {
    try {
      logger.info('Processing export request', {
        jobId: request.jobId,
        format: request.format,
        filters: request.filterOptions
      });

      // Get results from dataset (in real implementation, might query by jobId)
      const allResults = await this.getResultsFromDataset(request.jobId);
      
      // Apply filters
      const filteredResults = this.applyFilters(allResults, request.filterOptions);
      
      // Create export configuration
      const exportConfig: ExportConfiguration = {
        includeOriginalData: request.includeOriginalData,
        includeEnrichmentData: request.includeEnrichmentData,
        includeMetadata: request.includeMetadata,
        format: request.format,
        columnOrder: request.customColumns
      };

      // Generate export
      const exportResult = await this.exportFormatter.exportData(filteredResults, exportConfig);
      
      // Generate file and get download URL
      const fileResult = await this.fileGenerator.generateFile(
        exportResult.content,
        `job-${request.jobId}-export.${request.format}`,
        request.format
      );

      const response: ExportResponse = {
        success: true,
        exportId: fileResult.fileId,
        downloadUrl: fileResult.downloadUrl,
        fileSize: exportResult.size,
        recordCount: exportResult.recordCount,
        format: exportResult.format,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hours
      };

      logger.info('Export request completed', response);
      return response;

    } catch (error) {
      logger.error('Export request failed', {
        request,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return {
        success: false,
        exportId: '',
        fileSize: 0,
        recordCount: 0,
        format: request.format,
        expiresAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send progress updates to backend during processing
   */
  public async updateProcessingProgress(
    jobId: number,
    processed: number,
    total: number,
    successCount: number,
    failureCount: number,
    currentStage: string
  ): Promise<void> {
    try {
      const update: BackendJobUpdate = {
        jobId,
        status: 'PROCESSING',
        progress: {
          processed,
          total,
          successCount,
          failureCount,
          currentStage
        }
      };

      await this.sendToBackend('/api/jobs/progress', update);
      
      logger.debug('Progress update sent to backend', {
        jobId,
        processed,
        total,
        currentStage
      });

    } catch (error) {
      logger.warn('Failed to send progress update to backend', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      // Don't throw - progress updates are non-critical
    }
  }

  /**
   * Send job completion notification to backend
   */
  public async notifyJobCompletion(
    jobId: number,
    results: EnrichmentResult[],
    success: boolean,
    error?: string
  ): Promise<void> {
    try {
      const update: BackendJobUpdate = {
        jobId,
        status: success ? 'COMPLETED' : 'FAILED',
        progress: {
          processed: results.length,
          total: results.length,
          successCount: results.filter(r => r.success).length,
          failureCount: results.filter(r => !r.success).length,
          currentStage: 'complete'
        }
      };

      if (success) {
        const stats = this.exportFormatter.calculateStatistics(
          results.map(r => this.convertToActorOutput(r))
        );
        
        update.results = {
          totalRecords: stats.totalRecords,
          enrichedRecords: stats.enrichedRecords,
          averageConfidence: stats.averageConfidence,
          platformStats: {
            googleMatches: stats.googleMatches,
            yelpMatches: stats.yelpMatches,
            multiPlatformMatches: stats.multiPlatformMatches
          }
        };
      } else {
        update.error = error;
      }

      await this.sendToBackend('/api/jobs/complete', update);
      
      logger.info('Job completion notification sent to backend', {
        jobId,
        success,
        recordCount: results.length
      });

    } catch (backendError) {
      logger.error('Failed to notify backend of job completion', {
        jobId,
        error: backendError instanceof Error ? backendError.message : 'Unknown error'
      });
      // Don't throw - this is a notification, not critical to actor success
    }
  }

  /**
   * Get actor run information for backend
   */
  public async getActorRunInfo(): Promise<{
    runId: string;
    startedAt: string;
    status: string;
    datasetId?: string;
    keyValueStoreId?: string;
  }> {
    const input = await Actor.getInput() || {};
    const runInfo = await Actor.getApifyClient().run(Actor.getEnv().actorRunId || '').get();
    
    return {
      runId: Actor.getEnv().actorRunId || '',
      startedAt: runInfo.startedAt || new Date().toISOString(),
      status: runInfo.status || 'RUNNING',
      datasetId: this.datasetManager.getStats().datasetId,
      keyValueStoreId: Actor.getEnv().defaultKeyValueStoreId
    };
  }

  /**
   * Store actor metadata for backend integration
   */
  public async storeActorMetadata(metadata: Record<string, any>): Promise<void> {
    try {
      const keyValueStore = await Actor.openKeyValueStore();
      await keyValueStore.setValue('actor-metadata', {
        ...metadata,
        timestamp: new Date().toISOString(),
        actorVersion: process.env.ACTOR_VERSION || '1.0.0'
      });

      logger.debug('Actor metadata stored', { metadata });
    } catch (error) {
      logger.warn('Failed to store actor metadata', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Prepare backend update from results
   */
  private prepareBackendUpdate(
    results: EnrichmentResult[],
    jobId?: number,
    datasetStats?: any
  ): BackendJobUpdate {
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;
    
    const stats = this.exportFormatter.calculateStatistics(
      results.map(r => this.convertToActorOutput(r))
    );

    return {
      jobId: jobId || 0,
      status: 'COMPLETED',
      progress: {
        processed: results.length,
        total: results.length,
        successCount,
        failureCount,
        currentStage: 'complete'
      },
      results: {
        totalRecords: stats.totalRecords,
        enrichedRecords: stats.enrichedRecords,
        averageConfidence: stats.averageConfidence,
        platformStats: {
          googleMatches: stats.googleMatches,
          yelpMatches: stats.yelpMatches,
          multiPlatformMatches: stats.multiPlatformMatches
        }
      }
    };
  }

  /**
   * Sync results with backend API
   */
  private async syncWithBackend(update: BackendJobUpdate): Promise<'success' | 'partial' | 'failed'> {
    let attempts = 0;
    const maxAttempts = this.backendConfig.retryAttempts;

    while (attempts < maxAttempts) {
      try {
        await this.sendToBackend('/api/jobs/sync', update);
        return 'success';
      } catch (error) {
        attempts++;
        logger.warn('Backend sync attempt failed', {
          attempt: attempts,
          maxAttempts,
          error: error instanceof Error ? error.message : 'Unknown error'
        });

        if (attempts >= maxAttempts) {
          return 'failed';
        }

        // Exponential backoff
        await this.delay(Math.pow(2, attempts) * 1000);
      }
    }

    return 'failed';
  }

  /**
   * Send HTTP request to backend
   */
  private async sendToBackend(endpoint: string, data: any): Promise<any> {
    const url = `${this.backendConfig.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Apify-Actor-Lead-Enricher/1.0.0'
    };

    if (this.backendConfig.apiKey) {
      headers['Authorization'] = `Bearer ${this.backendConfig.apiKey}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.backendConfig.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
        signal: controller.signal
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`Backend API error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  /**
   * Generate default export files
   */
  private async generateDefaultExports(results: EnrichmentResult[]): Promise<ExportResponse[]> {
    const exports: ExportResponse[] = [];
    const defaultFormats = ['csv', 'json'];
    
    for (const format of defaultFormats) {
      try {
        const config: ExportConfiguration = {
          includeOriginalData: true,
          includeEnrichmentData: true,
          includeMetadata: true,
          format: format as 'csv' | 'json'
        };

        const actorOutputs = results.map(r => this.convertToActorOutput(r));
        const exportResult = await this.exportFormatter.exportData(actorOutputs, config);
        
        const fileResult = await this.fileGenerator.generateFile(
          exportResult.content,
          `enrichment-results.${format}`,
          format
        );

        exports.push({
          success: true,
          exportId: fileResult.fileId,
          downloadUrl: fileResult.downloadUrl,
          fileSize: exportResult.size,
          recordCount: exportResult.recordCount,
          format: exportResult.format,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        });

      } catch (error) {
        logger.warn('Failed to generate default export', {
          format,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return exports;
  }

  /**
   * Get results from dataset (placeholder - implement based on needs)
   */
  private async getResultsFromDataset(jobId?: number): Promise<ActorOutput[]> {
    // In real implementation, this would query the dataset for specific job results
    // For now, return empty array as placeholder
    logger.warn('getResultsFromDataset not implemented - returning empty array', { jobId });
    return [];
  }

  /**
   * Apply filters to results
   */
  private applyFilters(
    results: ActorOutput[],
    filters?: ExportRequest['filterOptions']
  ): ActorOutput[] {
    if (!filters) return results;

    return results.filter(result => {
      // Confidence filter
      if (filters.minConfidence !== undefined) {
        if (!result.overall_confidence_score || result.overall_confidence_score < filters.minConfidence) {
          return false;
        }
      }

      // Manual review filter
      if (filters.requiresManualReview !== undefined) {
        if (result.requires_manual_review !== filters.requiresManualReview) {
          return false;
        }
      }

      // Platform filter
      if (filters.platformFilter) {
        switch (filters.platformFilter) {
          case 'google':
            return !!result.google_found;
          case 'yelp':
            return !!result.yelp_found;
          case 'both':
            return !!(result.google_found && result.yelp_found);
        }
      }

      return true;
    });
  }

  /**
   * Convert EnrichmentResult to ActorOutput format
   */
  private convertToActorOutput(result: EnrichmentResult): ActorOutput {
    const google = result.platforms.find(p => p.platform === 'google');
    const yelp = result.platforms.find(p => p.platform === 'yelp');

    return {
      ...result,
      // Original fields
      ...result.originalLead,
      
      // Google fields
      google_found: !!google?.success,
      google_business_name: google?.businessData?.name,
      google_rating: google?.businessData?.rating,
      google_review_count: google?.businessData?.reviewCount,
      google_address: google?.businessData?.address,
      google_phone: google?.businessData?.phone,
      google_website: google?.businessData?.website,
      google_categories: google?.businessData?.categories?.join(', '),
      google_confidence_score: google?.confidence,
      
      // Yelp fields
      yelp_found: !!yelp?.success,
      yelp_business_name: yelp?.businessData?.name,
      yelp_rating: yelp?.businessData?.rating,
      yelp_review_count: yelp?.businessData?.reviewCount,
      yelp_address: yelp?.businessData?.address,
      yelp_phone: yelp?.businessData?.phone,
      yelp_website: yelp?.businessData?.website,
      yelp_categories: yelp?.businessData?.categories?.join(', '),
      yelp_confidence_score: yelp?.confidence,

      // Processing metadata
      processing_status: result.success ? 'completed' : 'failed',
      processed_at: result.processedAt
    };
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}