/**
 * Production Apify Lead Enricher Actor - Main Entry Point
 * Simplified version for initial deployment
 *
 * @author Lead Enricher Team
 * @version 1.0.0
 * @license ISC
 */

import { Actor } from 'apify';
import { Log } from '@apify/log';
const log = new Log();
import { GooglePlacesScraperService } from './scrapers/google-places-scraper';
import { YelpBusinessScraperService } from './scrapers/yelp-business-scraper';
import { ProxyManager } from './proxy/proxy-manager';
import { DatasetManager } from './export/dataset-manager';
import { ExportFormatter } from './export/export-formatter';

// Production input interface
interface ProductionActorInput {
  leads: Array<{
    organization_name?: string;
    name?: string;
    city?: string;
    state?: string;
    organization_state?: string;
    phone?: string;
    website?: string;
    [key: string]: string | number | boolean | undefined;
  }>;
  enableGooglePlaces?: boolean;
  enableYelp?: boolean;
  maxConcurrency?: number;
  batchSize?: number;
  confidenceThreshold?: number;
  exportFormats?: string[];
  requestTimeoutMs?: number;
}

// Production result interface
interface ProductionResult {
  originalLead: ProductionLead;
  success: boolean;
  error?: string;
  googleData?: GoogleBusinessData;
  yelpData?: YelpBusinessData;
  confidence: number;
  processedAt: string;
}

interface ProductionLead {
  organization_name?: string;
  name?: string;
  city?: string;
  state?: string;
  organization_state?: string;
  phone?: string;
  website?: string;
  [key: string]: string | number | boolean | undefined;
}

interface GoogleBusinessData {
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  rating?: number;
  reviewCount?: number;
  categories?: string[];
}

interface YelpBusinessData {
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  rating?: number;
  reviewCount?: number;
  categories?: string[];
}

/**
 * Validate production environment
 */
async function validateProductionEnvironment(): Promise<void> {
  const requiredEnvVars = ['APIFY_TOKEN'];
  const missingVars = requiredEnvVars.filter(
    (varName: string) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(', ')}`
    );
  }
}

/**
 * Validate and transform input
 */
function validateInput(rawInput: unknown): ProductionActorInput {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new Error('Invalid input: must be an object');
  }

  const input = rawInput as Partial<ProductionActorInput>;

  if (!input.leads || !Array.isArray(input.leads) || input.leads.length === 0) {
    throw new Error('Input must contain a non-empty leads array');
  }

  return {
    leads: input.leads,
    enableGooglePlaces: input.enableGooglePlaces ?? true,
    enableYelp: input.enableYelp ?? true,
    maxConcurrency: Math.min(Math.max(input.maxConcurrency ?? 3, 1), 10),
    batchSize: Math.min(Math.max(input.batchSize ?? 100, 10), 1000),
    confidenceThreshold: Math.min(
      Math.max(input.confidenceThreshold ?? 0.7, 0),
      1
    ),
    exportFormats: input.exportFormats ?? ['csv'],
    requestTimeoutMs: Math.min(
      Math.max(input.requestTimeoutMs ?? 30000, 5000),
      60000
    ),
  };
}

/**
 * Main production actor entry point
 */
Actor.main(async (): Promise<void> => {
  const startTime = Date.now();
  const correlationId = `actor_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  log.setLevel(log.LEVELS.INFO);

  try {
    log.info('🚀 Starting Production Lead Enricher Actor', {
      correlationId,
      version: '1.0.0',
      nodeVersion: process.version,
    });

    // Validate environment
    await validateProductionEnvironment();

    // Get and validate input
    const rawInput = await Actor.getInput();
    const validatedInput = validateInput(rawInput);

    log.info('📋 Input validated successfully', {
      correlationId,
      leadsCount: validatedInput.leads.length,
      enableGoogle: validatedInput.enableGooglePlaces,
      enableYelp: validatedInput.enableYelp,
    });

    // Initialize services
    const proxyManager = new ProxyManager({
      useDatacenterFirst: true,
      escalateToResidential: true,
      maxCostThreshold: 10,
      sessionPersistence: true,
    });

    const datasetManager = new DatasetManager({
      batchSize: validatedInput.batchSize,
      enableRealTimeUpdates: true,
    });

    const exportFormatter = new ExportFormatter();

    let googleScraper: GooglePlacesScraperService | undefined;
    let yelpScraper: YelpBusinessScraperService | undefined;

    if (validatedInput.enableGooglePlaces) {
      // TODO: Fix constructor parameters - needs Browser, Page, AntiDetectionConfig
      // googleScraper = new GooglePlacesScraperService(browser, page, antiDetectionConfig);
    }

    if (validatedInput.enableYelp) {
      // TODO: Fix constructor parameters - needs Browser, Page, AntiDetectionConfig  
      // yelpScraper = new YelpBusinessScraperService(browser, page, antiDetectionConfig);
    }

    // Process leads
    const results: ProductionResult[] = [];
    const concurrency = validatedInput.maxConcurrency;

    for (let i = 0; i < validatedInput.leads.length; i += concurrency) {
      const batch = validatedInput.leads.slice(i, i + concurrency);
      const batchNumber = Math.floor(i / concurrency) + 1;
      const totalBatches = Math.ceil(validatedInput.leads.length / concurrency);

      log.info(`🔄 Processing batch ${batchNumber}/${totalBatches}`, {
        correlationId,
        batchSize: batch.length,
      });

      const batchPromises = batch.map(async (lead, index) => {
        const leadIndex = i + index + 1;

        try {
          const result: ProductionResult = {
            originalLead: lead,
            success: false,
            confidence: 0,
            processedAt: new Date().toISOString(),
          };

          // Process with Google Places if enabled
          if (googleScraper) {
            try {
              const googleResult = await googleScraper.searchBusiness(lead);
              if (googleResult) {
                result.googleData = googleResult.businessData;
                result.confidence = Math.max(
                  result.confidence,
                  googleResult.confidence
                );
                result.success = true;
              }
            } catch (error) {
              log.warning('Google Places scraping failed', {
                correlationId,
                leadIndex,
                error: error instanceof Error ? error.message : 'Unknown error',
              });
            }
          }

          // Process with Yelp if enabled
          if (yelpScraper) {
            try {
              const yelpResult = await yelpScraper.searchBusiness(lead);
              if (yelpResult) {
                result.yelpData = yelpResult.businessData;
                result.confidence = Math.max(
                  result.confidence,
                  yelpResult.confidence
                );
                result.success = true;
              }
            } catch (error) {
              log.warning('Yelp scraping failed', {
                correlationId,
                leadIndex,
                error: error instanceof Error ? error.message : 'Unknown error',
              });
            }
          }

          if (!result.success) {
            result.error = 'No enrichment data found from any platform';
          }

          return result;
        } catch (error) {
          return {
            originalLead: lead,
            success: false,
            error: error instanceof Error ? error.message : 'Processing failed',
            confidence: 0,
            processedAt: new Date().toISOString(),
          };
        }
      });

      const batchResults = await Promise.allSettled(batchPromises);

      for (const batchResult of batchResults) {
        if (batchResult.status === 'fulfilled') {
          results.push(batchResult.value);

          // Save to dataset in real-time
          try {
            await datasetManager.storeResult(batchResult.value as any);
          } catch (datasetError) {
            log.warning('Failed to save result to dataset', {
              correlationId,
              error:
                datasetError instanceof Error
                  ? datasetError.message
                  : 'Unknown error',
            });
          }
        }
      }

      // Small delay between batches
      if (i + concurrency < validatedInput.leads.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Export results
    for (const format of validatedInput.exportFormats) {
      try {
        const exportContent = await exportFormatter.exportData(
          results as any,
          {
            includeOriginalData: true,
            includeEnrichmentData: true,
            includeMetadata: true,
            format: format as 'csv' | 'json' | 'xlsx',
          }
        );
        const timestamp = new Date()
          .toISOString()
          .slice(0, 19)
          .replace(/[:.]/g, '-');
        const filename = `enriched-leads-${timestamp}-${correlationId.slice(-8)}.${format}`;

        await Actor.setValue(filename, exportContent);

        log.info(`✅ ${format.toUpperCase()} export saved`, {
          correlationId,
          filename,
        });
      } catch (error) {
        log.error(`❌ ${format.toUpperCase()} export failed`, {
          correlationId,
          format,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const duration = Date.now() - startTime;
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.filter(r => !r.success).length;

    log.info('✅ Lead enrichment completed successfully', {
      correlationId,
      totalProcessed: results.length,
      successful: successCount,
      failed: failureCount,
      successRate:
        results.length > 0
          ? Math.round((successCount / results.length) * 100)
          : 0,
      duration: `${duration}ms`,
    });

    // Store final metrics
    await Actor.setValue('execution-metrics.json', {
      correlationId,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration,
      totalLeads: results.length,
      successfulEnrichments: successCount,
      failedEnrichments: failureCount,
      successRate: results.length > 0 ? successCount / results.length : 0,
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorDetails = {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      duration,
      timestamp: new Date().toISOString(),
    };

    log.error('❌ Actor execution failed', errorDetails);

    try {
      await Actor.setValue('error-details.json', errorDetails);
    } catch (storeError) {
      log.error('Failed to store error details', { storeError });
    }

    throw error;
  } finally {
    const totalDuration = Date.now() - startTime;
    log.info('🏁 Actor execution finished', {
      correlationId,
      totalDuration: `${totalDuration}ms`,
    });
  }
});
