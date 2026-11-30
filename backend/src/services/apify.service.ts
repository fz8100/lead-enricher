/**
 * Apify Service - Handle Apify Actor integration for lead enrichment
 */

import { ApifyClient } from 'apify-client';
import { logger } from '../utils/logger';

interface ActorRunData {
  id: string;
  status: string;
  startedAt: string | Date;
  finishedAt?: string | Date;
  stats?: {
    inputBodyLen?: number;
    restartCount?: number;
    netRxBytes?: number;
    netTxBytes?: number;
    durationMillis?: number;
    runTimeMillis?: number;
    metamorph?: number;
  };
  defaultDatasetId: string;
  defaultKeyValueStoreId: string;
  defaultRequestQueueId: string;
}

export interface ApifyRunInfo {
  id: string;
  status: string;
  startedAt: string;
  finishedAt?: string;
  stats: {
    inputBodyLen: number;
    restartCount: number;
    netRxBytes: number;
    netTxBytes: number;
    durationMillis: number;
    runTimeMillis: number;
    metamorph: number;
  };
  defaultDatasetId: string;
  defaultKeyValueStoreId: string;
  defaultRequestQueueId: string;
}

export interface ApifyLogEntry {
  timestamp: string;
  level: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';
  message: string;
}

export interface ApifyDatasetItem {
  originalData: Record<string, unknown>;
  googleEnrichment?: {
    businessName?: string;
    rating?: number;
    reviewCount?: number;
    address?: string;
    phone?: string;
    website?: string;
    categories?: string[];
  };
  yelpEnrichment?: {
    businessName?: string;
    rating?: number;
    reviewCount?: number;
    address?: string;
    phone?: string;
    website?: string;
    categories?: string[];
  };
  overallConfidence: number;
  matchFactors: {
    phoneMatch?: number;
    nameMatch?: number;
    addressMatch?: number;
    websiteMatch?: number;
    categoryMatch?: number;
  };
  processedAt: string;
}

export class ApifyService {
  private client: ApifyClient;
  private actorId: string;

  constructor() {
    const token = process.env.APIFY_TOKEN;
    if (!token) {
      logger.warn('APIFY_TOKEN not provided - Apify integration will be disabled', {
        service: 'apify-service'
      });
    }

    this.client = new ApifyClient({
      token: token
    });

    // Use the lead enricher actor ID from environment or default
    this.actorId = process.env.APIFY_ACTOR_ID || 'lead-enricher-actor';
  }

  /**
   * Start an Apify actor run with CSV data
   */
  async startActorRun(csvData: string, options: Record<string, unknown> = {}): Promise<ApifyRunInfo> {
    try {
      logger.info('Starting Apify actor run', {
        service: 'apify-service',
        actorId: this.actorId,
        dataSize: csvData.length
      });

      const input = {
        csvData: csvData,
        settings: {
          maxConcurrency: options.maxConcurrency || 3,
          requestDelay: options.requestDelay || 1000,
          timeout: options.timeout || 30000,
          enableGooglePlaces: options.enableGooglePlaces !== false,
          enableYelp: options.enableYelp !== false,
          confidenceThreshold: options.confidenceThreshold || 70
        },
        ...options
      };

      const run = await this.client.actor(this.actorId).start(input, {
        timeout: 3600000, // 1 hour timeout
        memory: 4096 // 4GB memory
        // Use latest build automatically
      });

      logger.info('Apify actor run started successfully', {
        service: 'apify-service',
        runId: run.id,
        status: run.status
      });

      return this.formatRunInfo(run);
    } catch (error) {
      logger.error('Failed to start Apify actor run', {
        service: 'apify-service',
        error: error instanceof Error ? error.message : 'Unknown error',
        actorId: this.actorId
      });
      throw new Error(`Failed to start Apify actor: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get the status of an Apify actor run
   */
  async getRunStatus(runId: string): Promise<ApifyRunInfo> {
    try {
      const run = await this.client.run(runId).get();
      
      if (!run) {
        throw new Error(`Run ${runId} not found`);
      }

      return this.formatRunInfo(run);
    } catch (error) {
      logger.error('Failed to get Apify run status', {
        service: 'apify-service',
        runId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Failed to get run status: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get logs from an Apify actor run
   */
  async getRunLogs(runId: string): Promise<ApifyLogEntry[]> {
    try {
      const logStream = await this.client.log(runId).stream();
      const logs: ApifyLogEntry[] = [];

      if (!logStream) {
        throw new Error('Failed to create log stream');
      }

      return new Promise((resolve, reject) => {
        logStream?.on('line', (line: Record<string, unknown>) => {
          try {
            const logEntry: ApifyLogEntry = {
              timestamp: (line.timestamp as string) || new Date().toISOString(),
              level: (line.level as ApifyLogEntry['level']) || 'INFO',
              message: (line.message as string) || (line.data as string) || JSON.stringify(line)
            };
            logs.push(logEntry);
          } catch (err) {
            // Skip malformed log entries
          }
        });

        logStream?.on('end', () => {
          resolve(logs);
        });

        logStream?.on('error', (error: Error) => {
          logger.error('Failed to get Apify run logs', {
            service: 'apify-service',
            runId,
            error: error.message
          });
          reject(new Error(`Failed to get run logs: ${error.message}`));
        });
      });
    } catch (error) {
      logger.error('Failed to get Apify run logs', {
        service: 'apify-service',
        runId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Failed to get run logs: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get enriched data from Apify dataset
   */
  async getDatasetItems(datasetId: string): Promise<ApifyDatasetItem[]> {
    try {
      const dataset = this.client.dataset(datasetId);
      const { items } = await dataset.listItems();
      
      logger.info('Retrieved Apify dataset items', {
        service: 'apify-service',
        datasetId,
        itemCount: items.length
      });

      // Type-safe conversion 
      return items as unknown as ApifyDatasetItem[];
    } catch (error) {
      logger.error('Failed to get Apify dataset items', {
        service: 'apify-service',
        datasetId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Failed to get dataset items: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Abort a running Apify actor
   */
  async abortRun(runId: string): Promise<void> {
    try {
      await this.client.run(runId).abort();
      
      logger.info('Apify actor run aborted', {
        service: 'apify-service',
        runId
      });
    } catch (error) {
      logger.error('Failed to abort Apify run', {
        service: 'apify-service',
        runId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Failed to abort run: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Wait for an Apify run to complete
   */
  async waitForRun(runId: string, timeoutMs: number = 3600000): Promise<ApifyRunInfo> {
    try {
      const run = await this.client.run(runId).waitForFinish({ waitSecs: timeoutMs / 1000 });
      
      logger.info('Apify actor run completed', {
        service: 'apify-service',
        runId,
        status: run.status,
        duration: run.stats?.durationMillis
      });

      return this.formatRunInfo(run);
    } catch (error) {
      logger.error('Failed to wait for Apify run completion', {
        service: 'apify-service',
        runId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw new Error(`Failed to wait for run: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Format run info for consistent response structure
   */
  private formatRunInfo(run: ActorRunData): ApifyRunInfo {
    return {
      id: run.id,
      status: run.status,
      startedAt: run.startedAt instanceof Date ? run.startedAt.toISOString() : run.startedAt,
      finishedAt: run.finishedAt ? (run.finishedAt instanceof Date ? run.finishedAt.toISOString() : run.finishedAt) : undefined,
      stats: {
        inputBodyLen: run.stats?.inputBodyLen || 0,
        restartCount: run.stats?.restartCount || 0,
        netRxBytes: run.stats?.netRxBytes || 0,
        netTxBytes: run.stats?.netTxBytes || 0,
        durationMillis: run.stats?.durationMillis || 0,
        runTimeMillis: run.stats?.runTimeMillis || 0,
        metamorph: run.stats?.metamorph || 0
      },
      defaultDatasetId: run.defaultDatasetId,
      defaultKeyValueStoreId: run.defaultKeyValueStoreId,
      defaultRequestQueueId: run.defaultRequestQueueId
    };
  }

  /**
   * Check if Apify integration is available
   */
  isAvailable(): boolean {
    return !!process.env.APIFY_TOKEN;
  }
}