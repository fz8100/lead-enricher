/**
 * Apify Lead Enricher Actor - Main Entry Point
 * Production-ready Apify actor for lead enrichment with intelligent proxy rotation
 *
 * @author Lead Enricher Team
 * @version 1.0.0
 * @license ISC
 */

import { Actor } from 'apify';
import { Log } from '@apify/log';
const log = new Log();
import { logger, generateCorrelationId } from './utils/logger';

import type {
  ActorInput,
  EnrichmentResult,
  ProcessingLead,
  ScrapingResult,
  ActorOutput,
  ScrapingError,
  CostMetrics,
  ProxyConfig,
  DatasetConfig,
  GooglePlacesSearchConfig,
  YelpSearchConfig,
  ExportConfiguration,
  ProcessingStatistics,
  DatasetManager,
  ExportFormatter,
} from './types/actor.types';

// Import services
import type { GooglePlacesScraperService } from './scrapers/google-places-scraper';
import type { YelpBusinessScraperService } from './scrapers/yelp-business-scraper';
import type { ProxyManager } from './proxy';

interface ActorContext {
  readonly proxyManager: ProxyManager;
  readonly googlePlacesService: GooglePlacesScraperService;
  readonly yelpService: YelpBusinessScraperService;
  readonly datasetManager: DatasetManager;
  readonly exportFormatter: ExportFormatter;
  readonly correlationId: string;
  readonly startTime: number;
}

/**
 * Environment validation to ensure all required dependencies are available
 */
async function validateEnvironment(): Promise<void> {
  const requiredEnvVars = ['APIFY_TOKEN'];

  const missingVars = requiredEnvVars.filter(
    (varName: string) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(', ')}`
    );
  }

  // Validate Node.js version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0] ?? '0', 10);

  if (majorVersion < 18) {
    throw new Error(
      `Node.js version ${nodeVersion} is not supported. Minimum required: 18.x`
    );
  }

  log.debug('Environment validation passed', {
    nodeVersion,
    apifyToken: process.env.APIFY_TOKEN ? '***configured***' : 'missing',
  });
}

/**
 * Validate and transform raw input with comprehensive error reporting
 */
async function validateAndTransformInput(
  rawInput: unknown
): Promise<ActorInput> {
  if (rawInput === null || rawInput === undefined) {
    throw new Error('Actor input is required but was not provided');
  }

  if (typeof rawInput !== 'object') {
    throw new Error(
      `Invalid input type. Expected object, got ${typeof rawInput}`
    );
  }

  // TODO: Implement actual validation using Zod schema from ActorInputSchema
  // This would be implemented by the validation utility service

  // For now, perform basic validation
  const input = rawInput as Partial<ActorInput>;

  if (!input.leads || !Array.isArray(input.leads) || input.leads.length === 0) {
    throw new Error('Input must contain a non-empty leads array');
  }

  // Apply defaults
  const validatedInput: ActorInput = {
    leads: input.leads,
    enableGooglePlaces: input.enableGooglePlaces ?? true,
    enableYelp: input.enableYelp ?? true,
    maxConcurrency: Math.min(Math.max(input.maxConcurrency ?? 3, 1), 10),
    batchSize: Math.min(Math.max(input.batchSize ?? 100, 10), 1000),
    confidenceThreshold: Math.min(
      Math.max(input.confidenceThreshold ?? 0.7, 0),
      1
    ),
    proxyGroups: input.proxyGroups ?? ['RESIDENTIAL'],
    maxProxyCost: Math.min(Math.max(input.maxProxyCost ?? 10, 1), 100),
    exportFormats: input.exportFormats ?? ['csv'],
    includeFailedLeads: input.includeFailedLeads ?? true,
    requestTimeoutMs: Math.min(
      Math.max(input.requestTimeoutMs ?? 30000, 5000),
      60000
    ),
    totalTimeoutMs: Math.min(
      Math.max(input.totalTimeoutMs ?? 3600000, 300000),
      3600000
    ),
  };

  // Validate lead structure
  for (let i = 0; i < validatedInput.leads.length; i++) {
    const lead = validatedInput.leads[i];
    if (!lead || typeof lead !== 'object') {
      throw new Error(`Lead at index ${i} is invalid: must be an object`);
    }

    if (!lead.organization_name && !lead.name) {
      throw new Error(
        `Lead at index ${i} is missing required field: organization_name or name`
      );
    }
  }

  log.debug('Input validation completed', {
    leadsCount: validatedInput.leads.length,
    platforms: {
      google: validatedInput.enableGooglePlaces,
      yelp: validatedInput.enableYelp,
    },
    performance: {
      maxConcurrency: validatedInput.maxConcurrency,
      batchSize: validatedInput.batchSize,
    },
  });

  return validatedInput;
}

/**
 * Main actor entry point with comprehensive error handling
 * and production-ready logging
 */
Actor.main(async (): Promise<void> => {
  const startTime = Date.now();
  const correlationId = generateCorrelationId();

  // Initialize logger first to capture all events
  log.setLevel(log.LEVELS.INFO);

  try {
    // Use enhanced logger for healthcare compliance
    logger.actorStart({
      correlationId,
      version: '1.0.0',
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'production',
    });

    logger.info('🚀 Starting Lead Enricher Actor', {
      correlationId,
      version: '1.0.0',
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'production',
    });

    // Validate environment variables
    await validateEnvironment();

    // Get and validate input with detailed error reporting
    const rawInput = await Actor.getInput();
    const validatedInput = await validateAndTransformInput(rawInput);

    log.info('📋 Input validated successfully', {
      correlationId,
      leadsCount: validatedInput.leads?.length || 0,
      enableGoogle: validatedInput.enableGooglePlaces,
      enableYelp: validatedInput.enableYelp,
      maxConcurrency: validatedInput.maxConcurrency,
      exportFormats: validatedInput.exportFormats,
    });

    // Initialize actor services with error handling
    const context = await initializeActorContext(validatedInput, correlationId);

    // Process leads with comprehensive monitoring
    const results = await processLeadsWithEnrichment(
      validatedInput,
      context,
      correlationId
    );

    // Export results with validation
    await exportResults(results, validatedInput, context, correlationId);

    const duration = Date.now() - startTime;
    const successCount = results.filter(
      (r: EnrichmentResult) => r.success
    ).length;
    const failureCount = results.filter(
      (r: EnrichmentResult) => !r.success
    ).length;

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
      averageTimePerLead:
        results.length > 0 ? Math.round(duration / results.length) : 0,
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

    // Store error details for debugging
    try {
      await Actor.setValue('error-details.json', errorDetails);
    } catch (storeError) {
      log.error('Failed to store error details', {
        originalError: errorDetails,
        storeError:
          storeError instanceof Error ? storeError.message : 'Unknown',
      });
    }

    // Re-throw to ensure Apify marks the run as failed
    throw error;
  } finally {
    const totalDuration = Date.now() - startTime;
    log.info('🏁 Actor execution finished', {
      correlationId,
      totalDuration: `${totalDuration}ms`,
    });
  }
});

/**
 * Initialize all actor services and dependencies with comprehensive error handling
 */
async function initializeActorContext(
  input: ActorInput,
  correlationId: string
): Promise<ActorContext> {
  const startTime = Date.now();

  log.info('🔧 Initializing actor services', { correlationId });

  try {
    // TODO: These would be implemented by other specialized agents
    // For now, we'll create placeholder implementations that throw errors
    // indicating they need to be implemented

    // Initialize proxy manager with intelligent rotation
    const proxyManager = createProxyManager({
      useDatacenterFirst: true,
      escalateToResidential: true,
      maxCostThreshold: input.maxProxyCost,
      sessionPersistence: true,
    });

    // Initialize dataset manager
    const datasetManager = createDatasetManager({
      batchSize: input.batchSize,
      enableRealTimeUpdates: true,
    });

    // Initialize scrapers with proxy manager
    const googlePlacesService = createGooglePlacesService(proxyManager, {
      maxRetries: 3,
      timeoutMs: input.requestTimeoutMs,
      confidenceThreshold: input.confidenceThreshold,
    });

    const yelpService = createYelpService(proxyManager, {
      maxRetries: 3,
      timeoutMs: input.requestTimeoutMs,
      confidenceThreshold: input.confidenceThreshold,
    });

    // Initialize export formatter
    const exportFormatter = createExportFormatter({
      defaultFormats: input.exportFormats,
      includeMetadata: true,
    });

    const initDuration = Date.now() - startTime;
    log.info('✅ Actor services initialized successfully', {
      correlationId,
      initDuration: `${initDuration}ms`,
    });

    return {
      proxyManager,
      googlePlacesService,
      yelpService,
      datasetManager,
      exportFormatter,
      correlationId,
      startTime,
    };
  } catch (error) {
    const initDuration = Date.now() - startTime;
    log.error('❌ Failed to initialize actor services', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
      initDuration: `${initDuration}ms`,
    });
    throw error;
  }
}

/**
 * Placeholder factory functions - these would be implemented by other agents
 */
function createProxyManager(config: ProxyConfig): ProxyManager {
  throw new Error(
    'ProxyManager implementation required - should be implemented by AGENT 2'
  );
}

function createDatasetManager(config: DatasetConfig): DatasetManager {
  throw new Error(
    'DatasetManager implementation required - should be implemented by AGENT 4'
  );
}

function createGooglePlacesService(
  proxyManager: ProxyManager,
  config: GooglePlacesSearchConfig
): GooglePlacesScraperService {
  throw new Error(
    'GooglePlacesScraperService implementation required - should be implemented by specialized agent'
  );
}

function createYelpService(
  proxyManager: ProxyManager,
  config: YelpSearchConfig
): YelpBusinessScraperService {
  throw new Error(
    'YelpBusinessScraperService implementation required - should be implemented by specialized agent'
  );
}

function createExportFormatter(config: ExportConfiguration): ExportFormatter {
  throw new Error(
    'ExportFormatter implementation required - should be implemented by AGENT 4'
  );
}

/**
 * Process leads with enrichment from multiple platforms
 * Includes comprehensive error handling, progress tracking, and cost monitoring
 */
async function processLeadsWithEnrichment(
  input: ActorInput,
  context: ActorContext,
  correlationId: string
): Promise<EnrichmentResult[]> {
  const { googlePlacesService, yelpService, datasetManager } = context;
  const processingStartTime = Date.now();

  log.info('📊 Starting lead enrichment process', {
    correlationId,
    totalLeads: input.leads.length,
    maxConcurrency: input.maxConcurrency,
    platforms: {
      google: input.enableGooglePlaces,
      yelp: input.enableYelp,
    },
  });

  const leads = input.leads;
  const results: EnrichmentResult[] = [];
  const concurrency = input.maxConcurrency;
  let processedCount = 0;
  let successCount = 0;
  let errorCount = 0;

  try {
    // Process leads in batches with progress tracking
    for (let i = 0; i < leads.length; i += concurrency) {
      const batch = leads.slice(i, i + concurrency);
      const batchNumber = Math.floor(i / concurrency) + 1;
      const totalBatches = Math.ceil(leads.length / concurrency);
      const batchStartTime = Date.now();

      log.info(`🔄 Processing batch ${batchNumber}/${totalBatches}`, {
        correlationId,
        batchSize: batch.length,
        progress: {
          current: Math.min(i + concurrency, leads.length),
          total: leads.length,
          percentage: Math.round(
            (Math.min(i + concurrency, leads.length) / leads.length) * 100
          ),
        },
      });

      // Process batch in parallel with individual error handling
      const batchPromises = batch.map(
        async (lead: ProcessingLead, index: number) => {
          const leadIndex = i + index + 1;
          try {
            const result = await processSingleLead(
              lead,
              input,
              context,
              leadIndex,
              leads.length,
              correlationId
            );
            return { success: true as const, result };
          } catch (error) {
            log.warning('Lead processing failed', {
              correlationId,
              leadIndex,
              organizationName: lead.organization_name,
              error: error instanceof Error ? error.message : 'Unknown error',
            });

            const errorResult: EnrichmentResult = {
              originalLead: lead,
              success: false,
              error:
                error instanceof Error ? error.message : 'Processing failed',
              platforms: [],
              overallConfidence: 0,
              processedAt: new Date().toISOString(),
            };

            return { success: false as const, result: errorResult };
          }
        }
      );

      const batchResults = await Promise.allSettled(batchPromises);

      // Process batch results with detailed logging
      for (let j = 0; j < batchResults.length; j++) {
        const batchResult = batchResults[j];

        if (batchResult?.status === 'fulfilled') {
          const { result } = batchResult.value;
          results.push(result);

          if (result.success) {
            successCount++;
          } else {
            errorCount++;
          }

          // Save to dataset in real-time
          try {
            await datasetManager.pushData(result);
          } catch (datasetError) {
            log.warning('Failed to save result to dataset', {
              correlationId,
              leadIndex: i + j + 1,
              error:
                datasetError instanceof Error
                  ? datasetError.message
                  : 'Unknown error',
            });
          }
        } else {
          errorCount++;
          log.error('❌ Batch result settlement failed', {
            correlationId,
            batchIndex: j,
            error:
              batchResult.reason instanceof Error
                ? batchResult.reason.message
                : 'Unknown error',
          });

          // Create fallback error result
          const fallbackResult: EnrichmentResult = {
            originalLead: batch[j] ??
              batch[0] ?? { organization_name: 'Unknown' },
            success: false,
            error: 'Result settlement failed',
            platforms: [],
            overallConfidence: 0,
            processedAt: new Date().toISOString(),
          };

          results.push(fallbackResult);
        }
      }

      processedCount += batch.length;
      const batchDuration = Date.now() - batchStartTime;

      log.info('📊 Batch completed', {
        correlationId,
        batchNumber,
        batchDuration: `${batchDuration}ms`,
        avgTimePerLead: `${Math.round(batchDuration / batch.length)}ms`,
        progress: {
          processed: processedCount,
          total: leads.length,
          successful: successCount,
          failed: errorCount,
          successRate: Math.round((successCount / processedCount) * 100),
        },
      });

      // Intelligent delay between batches based on performance and errors
      if (i + concurrency < leads.length) {
        const delay = calculateBatchDelay(
          batchResults,
          errorCount,
          processedCount
        );
        if (delay > 0) {
          log.debug(`⏳ Waiting ${delay}ms before next batch`, {
            correlationId,
          });
          await new Promise((resolve: (value: unknown) => void) =>
            setTimeout(resolve, delay)
          );
        }
      }
    }

    const totalDuration = Date.now() - processingStartTime;
    log.info('✅ Lead enrichment process completed', {
      correlationId,
      totalDuration: `${totalDuration}ms`,
      avgTimePerLead: `${Math.round(totalDuration / leads.length)}ms`,
      results: {
        total: results.length,
        successful: successCount,
        failed: errorCount,
        successRate: Math.round((successCount / results.length) * 100),
      },
    });

    return results;
  } catch (error) {
    const totalDuration = Date.now() - processingStartTime;
    log.error('❌ Lead enrichment process failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
      duration: `${totalDuration}ms`,
      processedCount,
      successCount,
      errorCount,
    });

    throw error;
  }
}

/**
 * Process a single lead with enrichment from enabled platforms
 * Includes detailed error handling, timeout management, and progress tracking
 */
async function processSingleLead(
  lead: ProcessingLead,
  input: ActorInput,
  context: ActorContext,
  currentIndex: number,
  totalLeads: number,
  correlationId: string
): Promise<EnrichmentResult> {
  const { googlePlacesService, yelpService } = context;
  const leadStartTime = Date.now();

  log.debug(`🔍 Processing lead ${currentIndex}/${totalLeads}`, {
    correlationId,
    leadIndex: currentIndex,
    organizationName: lead.organization_name,
    city: lead.city,
    state: lead.organization_state,
  });

  const enrichmentResult: EnrichmentResult = {
    originalLead: lead,
    success: false,
    platforms: [],
    overallConfidence: 0,
    processedAt: new Date().toISOString(),
  };

  try {
    // Create timeout wrapper for the entire lead processing
    const leadProcessingPromise = processLeadWithPlatforms(
      lead,
      input,
      googlePlacesService,
      yelpService,
      currentIndex,
      correlationId
    );

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      setTimeout(() => {
        reject(
          new Error(`Lead processing timeout after ${input.requestTimeoutMs}ms`)
        );
      }, input.requestTimeoutMs);
    });

    const platformResults = await Promise.race([
      leadProcessingPromise,
      timeoutPromise,
    ]);

    // Process successful results
    for (const result of platformResults) {
      if (result !== null) {
        enrichmentResult.platforms.push(result);
      }
    }

    // Calculate overall confidence and success
    if (enrichmentResult.platforms.length > 0) {
      enrichmentResult.success = true;
      enrichmentResult.overallConfidence = calculateOverallConfidence(
        enrichmentResult.platforms
      );

      // Flag for manual review if confidence is low
      enrichmentResult.requiresManualReview =
        enrichmentResult.overallConfidence < input.confidenceThreshold;

      // Generate recommendations based on results
      enrichmentResult.recommendations =
        generateRecommendations(enrichmentResult);
    } else {
      enrichmentResult.error = 'No enrichment data found from any platform';
    }

    const processingDuration = Date.now() - leadStartTime;
    log.debug(`✅ Lead ${currentIndex} processed`, {
      correlationId,
      leadIndex: currentIndex,
      success: enrichmentResult.success,
      platformsFound: enrichmentResult.platforms.length,
      confidence: Math.round(enrichmentResult.overallConfidence * 100),
      duration: `${processingDuration}ms`,
    });

    return enrichmentResult;
  } catch (error) {
    const processingDuration = Date.now() - leadStartTime;
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';

    enrichmentResult.error = errorMessage;

    log.error('❌ Lead processing failed', {
      correlationId,
      leadIndex: currentIndex,
      organizationName: lead.organization_name,
      error: errorMessage,
      duration: `${processingDuration}ms`,
    });

    return enrichmentResult;
  }
}

/**
 * Process lead with all enabled platforms in parallel
 */
async function processLeadWithPlatforms(
  lead: ProcessingLead,
  input: ActorInput,
  googlePlacesService: GooglePlacesScraperService,
  yelpService: YelpBusinessScraperService,
  leadIndex: number,
  correlationId: string
): Promise<(ScrapingResult | null)[]> {
  const scrapingPromises: Promise<ScrapingResult | null>[] = [];

  // Add Google Places scraping if enabled
  if (input.enableGooglePlaces) {
    scrapingPromises.push(
      googlePlacesService.searchBusiness(lead).catch((error: unknown) => {
        log.warning('Google Places scraping failed', {
          correlationId,
          leadIndex,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        return null;
      })
    );
  }

  // Add Yelp scraping if enabled
  if (input.enableYelp) {
    scrapingPromises.push(
      yelpService.searchBusiness(lead).catch((error: unknown) => {
        log.warning('Yelp scraping failed', {
          correlationId,
          leadIndex,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        return null;
      })
    );
  }

  // Wait for all scraping attempts to complete
  const results = await Promise.allSettled(scrapingPromises);

  return results.map((result: PromiseSettledResult<ScrapingResult | null>) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return null;
  });
}

/**
 * Generate recommendations based on enrichment results
 */
function generateRecommendations(result: EnrichmentResult): string[] {
  const recommendations: string[] = [];

  if (result.overallConfidence < 0.5) {
    recommendations.push(
      'Manual review recommended due to low confidence score'
    );
  }

  if (result.platforms.length === 1) {
    recommendations.push(
      'Consider enabling additional platforms for better validation'
    );
  }

  const hasPhoneMatch = result.platforms.some(
    (p: ScrapingResult) =>
      p.matchFactors.phoneMatch && p.matchFactors.phoneMatch.score > 0.8
  );

  if (!hasPhoneMatch) {
    recommendations.push('Phone number validation may be needed');
  }

  return recommendations;
}

/**
 * Export enriched results in specified formats with comprehensive error handling
 */
async function exportResults(
  results: EnrichmentResult[],
  input: ActorInput,
  context: ActorContext,
  correlationId: string
): Promise<void> {
  const { exportFormatter } = context;
  const exportStartTime = Date.now();

  log.info('📤 Exporting enrichment results', {
    correlationId,
    resultCount: results.length,
    formats: input.exportFormats,
  });

  try {
    // Prepare export data with validation
    const exportData = exportFormatter.formatResults(results, {
      includeOriginalData: true,
      includeEnrichmentData: true,
      includeMetadata: true,
    });

    // Generate different export formats
    const exportPromises = input.exportFormats.map(async (format: string) => {
      try {
        const formatStartTime = Date.now();
        const exportContent = await exportFormatter.generateExport(
          exportData,
          format
        );
        const timestamp = new Date()
          .toISOString()
          .slice(0, 19)
          .replace(/[:.]/g, '-');
        const filename = `enriched-leads-${timestamp}-${correlationId.slice(-8)}.${format}`;

        // Save as key-value store for easy download
        await Actor.setValue(filename, exportContent);

        const formatDuration = Date.now() - formatStartTime;
        log.info(`✅ ${format.toUpperCase()} export saved`, {
          correlationId,
          filename,
          duration: `${formatDuration}ms`,
          size:
            typeof exportContent === 'string'
              ? exportContent.length
              : JSON.stringify(exportContent).length,
        });

        return { format, filename, success: true, duration: formatDuration };
      } catch (error) {
        log.error(`❌ ${format.toUpperCase()} export failed`, {
          correlationId,
          format,
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        return {
          format,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    });

    const exportResults = await Promise.allSettled(exportPromises);

    // Log export summary
    const successfulExports = exportResults.filter(
      (
        r: PromiseSettledResult<{
          format: string;
          success: boolean;
          error?: string;
        }>
      ) => r.status === 'fulfilled' && r.value.success
    ).length;

    log.info('📊 Export summary', {
      correlationId,
      successful: successfulExports,
      total: input.exportFormats.length,
      successRate: Math.round(
        (successfulExports / input.exportFormats.length) * 100
      ),
    });

    // Store final statistics with detailed metrics
    const stats = generateProcessingStats(results, correlationId);
    await Actor.setValue('processing-stats.json', stats);

    const exportDuration = Date.now() - exportStartTime;
    log.info('✅ Processing statistics generated', {
      correlationId,
      exportDuration: `${exportDuration}ms`,
      statsGenerated: true,
    });
  } catch (error) {
    const exportDuration = Date.now() - exportStartTime;
    log.error('❌ Export process failed', {
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
      duration: `${exportDuration}ms`,
    });
    throw error;
  }
}

/**
 * Calculate overall confidence from multiple platforms
 */
function calculateOverallConfidence(platformResults: ScrapingResult[]): number {
  if (platformResults.length === 0) return 0;

  // Weighted average with preference for Google Places (higher trust)
  let totalWeight = 0;
  let weightedScore = 0;

  for (const result of platformResults) {
    const weight = result.platform === 'google' ? 0.6 : 0.4;
    totalWeight += weight;
    weightedScore += result.confidence * weight;
  }

  return totalWeight > 0 ? weightedScore / totalWeight : 0;
}

/**
 * Calculate intelligent delay between batches based on error rate and processing performance
 */
function calculateBatchDelay(
  batchResults: PromiseSettledResult<{
    success: boolean;
    result: EnrichmentResult;
  }>[],
  totalErrors: number,
  totalProcessed: number
): number {
  const baseDelay = 1000; // 1 second base delay
  const maxDelay = 10000; // Maximum 10 seconds

  // Calculate current error rate
  const currentBatchErrors = batchResults.filter(
    (r: PromiseSettledResult<{ success: boolean; result: EnrichmentResult }>) =>
      r.status === 'rejected' ||
      (r.status === 'fulfilled' && !r.value?.result?.success)
  ).length;
  const currentBatchErrorRate =
    batchResults.length > 0 ? currentBatchErrors / batchResults.length : 0;

  // Calculate overall error rate
  const overallErrorRate =
    totalProcessed > 0 ? totalErrors / totalProcessed : 0;

  // Apply multipliers based on error rates
  let multiplier = 1;

  if (currentBatchErrorRate > 0.5) {
    multiplier += 2; // High error rate in current batch
  } else if (currentBatchErrorRate > 0.25) {
    multiplier += 1; // Medium error rate
  }

  if (overallErrorRate > 0.3) {
    multiplier += 1; // High overall error rate
  }

  // Add some randomization to avoid synchronized requests
  const randomFactor = 0.8 + Math.random() * 0.4; // Random between 0.8 and 1.2

  const delay = Math.round(baseDelay * multiplier * randomFactor);
  return Math.min(delay, maxDelay);
}

/**
 * Generate comprehensive processing statistics with detailed metrics
 */
function generateProcessingStats(
  results: EnrichmentResult[],
  correlationId: string
): ProcessingStatistics {
  const total = results.length;
  const successful = results.filter((r: EnrichmentResult) => r.success).length;
  const failed = results.filter((r: EnrichmentResult) => !r.success).length;
  const requiresReview = results.filter(
    (r: EnrichmentResult) => r.requiresManualReview
  ).length;

  const platforms = results.flatMap((r: EnrichmentResult) => r.platforms);
  const googleResults = platforms.filter(
    (p: ScrapingResult) => p.platform === 'google'
  );
  const yelpResults = platforms.filter(
    (p: ScrapingResult) => p.platform === 'yelp'
  );

  const avgConfidence =
    successful > 0
      ? results
          .filter((r: EnrichmentResult) => r.success)
          .reduce(
            (sum: number, r: EnrichmentResult) => sum + r.overallConfidence,
            0
          ) / successful
      : 0;

  // Calculate detailed confidence distribution
  const confidenceRanges = {
    veryHigh: results.filter(
      (r: EnrichmentResult) => r.overallConfidence >= 0.9
    ).length,
    high: results.filter(
      (r: EnrichmentResult) =>
        r.overallConfidence >= 0.85 && r.overallConfidence < 0.9
    ).length,
    medium: results.filter(
      (r: EnrichmentResult) =>
        r.overallConfidence >= 0.7 && r.overallConfidence < 0.85
    ).length,
    low: results.filter(
      (r: EnrichmentResult) =>
        r.overallConfidence >= 0.5 && r.overallConfidence < 0.7
    ).length,
    veryLow: results.filter((r: EnrichmentResult) => r.overallConfidence < 0.5)
      .length,
  };

  // Calculate platform-specific metrics
  const platformMetrics = {
    google: {
      count: googleResults.length,
      avgRating:
        googleResults.length > 0
          ? googleResults.reduce(
              (sum: number, r: ScrapingResult) =>
                sum + (r.businessData.rating ?? 0),
              0
            ) / googleResults.length
          : 0,
      avgConfidence:
        googleResults.length > 0
          ? googleResults.reduce(
              (sum: number, r: ScrapingResult) => sum + r.confidence,
              0
            ) / googleResults.length
          : 0,
    },
    yelp: {
      count: yelpResults.length,
      avgRating:
        yelpResults.length > 0
          ? yelpResults.reduce(
              (sum: number, r: ScrapingResult) =>
                sum + (r.businessData.rating ?? 0),
              0
            ) / yelpResults.length
          : 0,
      avgConfidence:
        yelpResults.length > 0
          ? yelpResults.reduce(
              (sum: number, r: ScrapingResult) => sum + r.confidence,
              0
            ) / yelpResults.length
          : 0,
    },
  };

  // Calculate error breakdown
  const errorResults = results.filter((r: EnrichmentResult) => !r.success);
  const errorBreakdown = errorResults.reduce(
    (acc: Record<string, number>, r: EnrichmentResult) => {
      const errorType = r.error
        ? (r.error.split(':')[0] ?? 'Unknown')
        : 'Unknown';
      acc[errorType] = (acc[errorType] ?? 0) + 1;
      return acc;
    },
    {}
  );

  return {
    metadata: {
      correlationId,
      processedAt: new Date().toISOString(),
      version: '1.0.0',
    },
    summary: {
      totalLeads: total,
      successfulEnrichments: successful,
      failedEnrichments: failed,
      successRate: total > 0 ? Math.round((successful / total) * 100) : 0,
      requiresManualReview: requiresReview,
      manualReviewRate:
        total > 0 ? Math.round((requiresReview / total) * 100) : 0,
    },
    platforms: platformMetrics,
    confidence: {
      average: Math.round(avgConfidence * 100) / 100,
      distribution: confidenceRanges,
      thresholds: {
        autoAccept: confidenceRanges.veryHigh + confidenceRanges.high,
        reviewRequired: confidenceRanges.medium + confidenceRanges.low,
        rejected: confidenceRanges.veryLow,
      },
    },
    errors: {
      total: failed,
      breakdown: errorBreakdown,
      rate: total > 0 ? Math.round((failed / total) * 100) : 0,
    },
    quality: {
      bothPlatformsFound: results.filter(
        (r: EnrichmentResult) => r.platforms.length >= 2
      ).length,
      singlePlatformOnly: results.filter(
        (r: EnrichmentResult) => r.platforms.length === 1
      ).length,
      noPlatformData: results.filter(
        (r: EnrichmentResult) => r.platforms.length === 0
      ).length,
    },
  };
}
