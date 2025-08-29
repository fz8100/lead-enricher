/**
 * Dataset Manager
 * Handles Apify dataset operations for lead enrichment results
 */

import { Actor } from 'apify';
import { logger } from '../utils/logger';
import {
  ActorOutput,
  EnrichmentResult,
  ScrapingResult,
  BusinessData,
  DatasetConfig,
  DatasetStats,
} from '../types/actor.types';

export class DatasetManager {
  private dataset: Awaited<ReturnType<typeof Actor.openDataset>> | null = null;
  private config: DatasetConfig;
  private stats: DatasetStats;

  constructor(config: Partial<DatasetConfig> = {}) {
    this.config = {
      batchSize: 100,
      maxRetries: 3,
      enableCompression: true,
      validateData: true,
      ...config,
    };

    this.stats = {
      totalRecords: 0,
      successfulWrites: 0,
      failedWrites: 0,
      processingTime: 0,
      datasetId: '',
    };
  }

  /**
   * Initialize the dataset connection
   */
  public async initialize(): Promise<void> {
    try {
      this.dataset = await Actor.openDataset();
      this.stats.datasetId = this.dataset?.id || 'default';

      logger.info('Dataset manager initialized', {
        datasetId: this.stats.datasetId,
        batchSize: this.config.batchSize,
      });
    } catch (error) {
      logger.error('Failed to initialize dataset', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error('Dataset initialization failed');
    }
  }

  /**
   * Store enrichment results in dataset with batching
   */
  public async storeEnrichmentResults(
    results: EnrichmentResult[]
  ): Promise<DatasetStats> {
    const startTime = Date.now();

    try {
      logger.info('Storing enrichment results', {
        totalResults: results.length,
        batchSize: this.config.batchSize,
      });

      // Process in batches to avoid memory issues and improve performance
      for (let i = 0; i < results.length; i += this.config.batchSize) {
        const batch = results.slice(i, i + this.config.batchSize);
        await this.processBatch(batch, i / this.config.batchSize + 1);
      }

      this.stats.processingTime = Date.now() - startTime;
      this.stats.totalRecords = results.length;

      logger.info('All enrichment results stored successfully', {
        ...this.stats,
        successRate: this.calculateSuccessRate(),
      });

      return { ...this.stats };
    } catch (error) {
      const processingTime = Date.now() - startTime;
      logger.error('Failed to store enrichment results', {
        error: error instanceof Error ? error.message : 'Unknown error',
        processingTime,
        totalResults: results.length,
        successfulWrites: this.stats.successfulWrites,
        failedWrites: this.stats.failedWrites,
      });
      throw error;
    }
  }

  /**
   * Store individual enrichment result
   */
  public async storeResult(result: EnrichmentResult): Promise<void> {
    let retryCount = 0;

    while (retryCount < this.config.maxRetries) {
      try {
        const outputData = this.transformToOutputFormat(result);

        if (this.config.validateData) {
          this.validateOutputData(outputData);
        }

        await this.dataset.pushData(outputData);
        this.stats.successfulWrites++;

        logger.debug('Result stored successfully', {
          organizationName: result.originalLead.organization_name,
          overallConfidence: result.overallConfidence,
          platforms: result.platforms.length,
        });

        return;
      } catch (error) {
        retryCount++;
        logger.warn('Failed to store result, retrying', {
          organizationName: result.originalLead.organization_name,
          retryCount,
          maxRetries: this.config.maxRetries,
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        if (retryCount >= this.config.maxRetries) {
          this.stats.failedWrites++;
          logger.error('Max retries exceeded for storing result', {
            organizationName: result.originalLead.organization_name,
            finalError:
              error instanceof Error ? error.message : 'Unknown error',
          });
          throw error;
        }

        // Exponential backoff
        await this.delay(Math.pow(2, retryCount) * 1000);
      }
    }
  }

  /**
   * Process a batch of enrichment results
   */
  private async processBatch(
    batch: EnrichmentResult[],
    batchNumber: number
  ): Promise<void> {
    try {
      logger.debug('Processing batch', {
        batchNumber,
        batchSize: batch.length,
      });

      const outputBatch = batch
        .map(result => {
          try {
            const outputData = this.transformToOutputFormat(result);
            if (this.config.validateData) {
              this.validateOutputData(outputData);
            }
            return outputData;
          } catch (error) {
            logger.error('Failed to transform result in batch', {
              organizationName: result.originalLead.organization_name,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
            this.stats.failedWrites++;
            return null;
          }
        })
        .filter(Boolean) as ActorOutput[];

      if (outputBatch.length > 0) {
        await this.dataset.pushData(outputBatch);
        this.stats.successfulWrites += outputBatch.length;
      }

      logger.debug('Batch processed successfully', {
        batchNumber,
        successfulRecords: outputBatch.length,
        failedRecords: batch.length - outputBatch.length,
      });
    } catch (error) {
      logger.error('Failed to process batch', {
        batchNumber,
        batchSize: batch.length,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Fall back to individual record processing
      logger.info('Falling back to individual record processing for batch', {
        batchNumber,
      });
      for (const result of batch) {
        try {
          await this.storeResult(result);
        } catch (individualError) {
          // Already logged in storeResult
          continue;
        }
      }
    }
  }

  /**
   * Transform enrichment result to actor output format
   */
  private transformToOutputFormat(result: EnrichmentResult): ActorOutput {
    const original = result.originalLead;
    const google = result.platforms.find(p => p.platform === 'google');
    const yelp = result.platforms.find(p => p.platform === 'yelp');

    const output: ActorOutput = {
      // Copy all enrichment result fields
      ...result,

      // Original Apollo fields - handle undefined values properly
      ...(original.industry !== undefined && { industry: original.industry }),
      ...(original.first_name !== undefined && {
        first_name: original.first_name,
      }),
      ...(original.last_name !== undefined && {
        last_name: original.last_name,
      }),
      ...(original.name !== undefined && { name: original.name }),
      ...(original.organization_phone !== undefined && {
        organization_phone: original.organization_phone,
      }),
      ...(original.personal_email !== undefined && {
        personal_email: original.personal_email,
      }),
      ...(original.email !== undefined && { email: original.email }),
      ...(original.estimated_num_employees !== undefined && {
        estimated_num_employees: original.estimated_num_employees,
      }),
      ...(original.title !== undefined && { title: original.title }),
      ...(original.city !== undefined && { city: original.city }),
      ...(original.organization_name !== undefined && {
        organization_name: original.organization_name,
      }),
      ...(original.organization_market_cap !== undefined && {
        organization_market_cap: original.organization_market_cap,
      }),
      ...(original.organization_annual_revenue !== undefined && {
        organization_annual_revenue: original.organization_annual_revenue,
      }),
      ...(original.organization_country !== undefined && {
        organization_country: original.organization_country,
      }),
      ...(original.organization_postal_code !== undefined && {
        organization_postal_code: original.organization_postal_code,
      }),
      ...(original.organization_state !== undefined && {
        organization_state: original.organization_state,
      }),
      ...(original.seniority !== undefined && {
        seniority: original.seniority,
      }),

      // Google Places enrichment - handle optional properties properly
      ...(google?.success && { google_found: true }),
      ...(google?.businessData.name && {
        google_business_name: google.businessData.name,
      }),
      ...(google?.businessData.rating !== undefined && {
        google_rating: google.businessData.rating,
      }),
      ...(google?.businessData.reviewCount !== undefined && {
        google_review_count: google.businessData.reviewCount,
      }),
      ...(google?.businessData.address && {
        google_address: google.businessData.address,
      }),
      ...(google?.businessData.phone && {
        google_phone: google.businessData.phone,
      }),
      ...(google?.businessData.website && {
        google_website: google.businessData.website,
      }),
      ...(google?.businessData.categories?.length && {
        google_categories: google.businessData.categories.join(', '),
      }),
      ...(google?.confidence !== undefined && {
        google_confidence_score: google.confidence,
      }),
      ...(this.generateGoogleListingUrl(google?.businessData) && {
        google_listing_url: this.generateGoogleListingUrl(google?.businessData),
      }),

      // Yelp enrichment - handle optional properties properly
      ...(yelp?.success && { yelp_found: true }),
      ...(yelp?.businessData.name && {
        yelp_business_name: yelp.businessData.name,
      }),
      ...(yelp?.businessData.rating !== undefined && {
        yelp_rating: yelp.businessData.rating,
      }),
      ...(yelp?.businessData.reviewCount !== undefined && {
        yelp_review_count: yelp.businessData.reviewCount,
      }),
      ...(yelp?.businessData.address && {
        yelp_address: yelp.businessData.address,
      }),
      ...(yelp?.businessData.phone && { yelp_phone: yelp.businessData.phone }),
      ...(yelp?.businessData.website && {
        yelp_website: yelp.businessData.website,
      }),
      ...(yelp?.businessData.categories?.length && {
        yelp_categories: yelp.businessData.categories.join(', '),
      }),
      ...(yelp?.confidence !== undefined && {
        yelp_confidence_score: yelp.confidence,
      }),
      ...(this.generateYelpListingUrl(yelp?.businessData) && {
        yelp_listing_url: this.generateYelpListingUrl(yelp?.businessData),
      }),

      // Matching metadata - handle optional properties properly
      ...(result.overallConfidence !== undefined && {
        overall_confidence_score: result.overallConfidence,
      }),
      ...(this.determineMatchStrategy(result.platforms) && {
        match_strategy: this.determineMatchStrategy(result.platforms),
      }),
      ...(result.requiresManualReview !== undefined && {
        requires_manual_review: result.requiresManualReview,
      }),
      ...(this.calculateAverageNameMatchScore(result.platforms) !==
        undefined && {
        name_match_score: this.calculateAverageNameMatchScore(result.platforms),
      }),
      ...(this.calculateAverageLocationMatchScore(result.platforms) !==
        undefined && {
        location_match_score: this.calculateAverageLocationMatchScore(
          result.platforms
        ),
      }),
      ...(this.calculateAveragePhoneMatchScore(result.platforms) !==
        undefined && {
        phone_match_score: this.calculateAveragePhoneMatchScore(
          result.platforms
        ),
      }),
      ...(this.calculateAverageWebsiteMatchScore(result.platforms) !==
        undefined && {
        website_match_score: this.calculateAverageWebsiteMatchScore(
          result.platforms
        ),
      }),
      ...(this.calculateAverageCategoryMatchScore(result.platforms) !==
        undefined && {
        category_match_score: this.calculateAverageCategoryMatchScore(
          result.platforms
        ),
      }),

      // Processing metadata - required fields
      processing_status: result.success ? 'completed' : 'failed',
      processed_at: result.processedAt,

      // Optional processing metadata
      ...(this.calculateProxyCost(result.platforms) > 0 && {
        proxy_cost_usd: this.calculateProxyCost(result.platforms),
      }),
    };

    return output;
  }

  /**
   * Validate output data structure
   */
  private validateOutputData(data: ActorOutput): void {
    const requiredFields = [
      'organization_name',
      'processed_at',
      'processing_status',
    ];

    for (const field of requiredFields) {
      if (!data[field as keyof ActorOutput]) {
        throw new Error(`Required field missing: ${field}`);
      }
    }

    // Validate confidence scores
    if (data.overall_confidence_score !== undefined) {
      if (
        data.overall_confidence_score < 0 ||
        data.overall_confidence_score > 100
      ) {
        throw new Error('overall_confidence_score must be between 0 and 100');
      }
    }

    // Validate ratings
    if (
      data.google_rating !== undefined &&
      (data.google_rating < 0 || data.google_rating > 5)
    ) {
      throw new Error('google_rating must be between 0 and 5');
    }

    if (
      data.yelp_rating !== undefined &&
      (data.yelp_rating < 0 || data.yelp_rating > 5)
    ) {
      throw new Error('yelp_rating must be between 0 and 5');
    }
  }

  /**
   * Generate Google listing URL
   */
  private generateGoogleListingUrl(
    businessData?: BusinessData
  ): string | undefined {
    if (!businessData?.name || !businessData?.address) {
      return undefined;
    }

    const query = encodeURIComponent(
      `${businessData.name} ${businessData.address}`
    );
    return `https://www.google.com/search?q=${query}`;
  }

  /**
   * Generate Yelp listing URL
   */
  private generateYelpListingUrl(
    businessData?: BusinessData
  ): string | undefined {
    if (!businessData?.name || !businessData?.address) {
      return undefined;
    }

    const name = encodeURIComponent(
      businessData.name.replace(/\s+/g, '-').toLowerCase()
    );
    const location = encodeURIComponent(
      businessData.address.split(',')[0] || ''
    );
    return `https://www.yelp.com/biz/${name}-${location}`;
  }

  /**
   * Determine match strategy based on platforms found
   */
  private determineMatchStrategy(
    platforms: ScrapingResult[]
  ): 'single_platform' | 'multi_platform' | 'cross_validated' {
    const successfulPlatforms = platforms.filter(p => p.success);

    if (successfulPlatforms.length === 0) {
      return 'single_platform';
    } else if (successfulPlatforms.length === 1) {
      return 'single_platform';
    } else {
      // Check if data is consistent between platforms
      const names = successfulPlatforms.map(p =>
        p.businessData.name?.toLowerCase().trim()
      );
      const phones = successfulPlatforms.map(p =>
        p.businessData.phone?.replace(/\D/g, '')
      );

      const nameMatch =
        names.length > 1 && names.every(name => name === names[0]);
      const phoneMatch =
        phones.length > 1 && phones.every(phone => phone === phones[0]);

      return nameMatch || phoneMatch ? 'cross_validated' : 'multi_platform';
    }
  }

  /**
   * Calculate average match scores
   */
  private calculateAverageNameMatchScore(
    platforms: ScrapingResult[]
  ): number | undefined {
    const scores = platforms
      .filter(p => p.matchFactors?.nameMatch?.score !== undefined)
      .map(p => p.matchFactors.nameMatch.score);

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : undefined;
  }

  private calculateAverageLocationMatchScore(
    platforms: ScrapingResult[]
  ): number | undefined {
    const scores = platforms
      .filter(p => p.matchFactors?.locationMatch?.score !== undefined)
      .map(p => p.matchFactors.locationMatch.score);

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : undefined;
  }

  private calculateAveragePhoneMatchScore(
    platforms: ScrapingResult[]
  ): number | undefined {
    const scores = platforms
      .filter(p => p.matchFactors?.phoneMatch?.score !== undefined)
      .map(p => p.matchFactors.phoneMatch.score);

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : undefined;
  }

  private calculateAverageWebsiteMatchScore(
    platforms: ScrapingResult[]
  ): number | undefined {
    const scores = platforms
      .filter(p => p.matchFactors?.websiteMatch?.score !== undefined)
      .map(p => p.matchFactors.websiteMatch.score);

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : undefined;
  }

  private calculateAverageCategoryMatchScore(
    platforms: ScrapingResult[]
  ): number | undefined {
    const scores = platforms
      .filter(p => p.matchFactors?.categoryMatch?.score !== undefined)
      .map(p => p.matchFactors.categoryMatch.score);

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : undefined;
  }

  /**
   * Calculate proxy cost (estimated)
   */
  private calculateProxyCost(
    platforms: import('../types/actor.types').ScrapingResult[]
  ): number {
    // Estimate based on typical proxy costs - residential proxy usage
    const residentialCost = 0.01; // $0.01 per request

    let totalCost = 0;
    for (const platform of platforms) {
      const requests = platform.scrapingMetadata?.retryCount || 1;
      // Assume residential proxy usage for complex platforms
      totalCost += requests * residentialCost;
    }

    return Math.round(totalCost * 1000) / 1000; // Round to 3 decimal places
  }

  /**
   * Calculate success rate
   */
  private calculateSuccessRate(): number {
    const total = this.stats.successfulWrites + this.stats.failedWrites;
    return total > 0
      ? Math.round((this.stats.successfulWrites / total) * 100)
      : 0;
  }

  /**
   * Get dataset statistics
   */
  public getStats(): DatasetStats {
    return { ...this.stats };
  }

  /**
   * Clear dataset (for testing)
   */
  public async clear(): Promise<void> {
    if (this.dataset) {
      logger.warn('Clearing dataset', { datasetId: this.stats.datasetId });
      // Note: Apify doesn't have a clear method, but we can track this for testing
      this.stats = {
        totalRecords: 0,
        successfulWrites: 0,
        failedWrites: 0,
        processingTime: 0,
        datasetId: this.stats.datasetId,
      };
    }
  }

  /**
   * Close dataset connection
   */
  public async close(): Promise<void> {
    if (this.dataset) {
      logger.info('Closing dataset connection', {
        datasetId: this.stats.datasetId,
        finalStats: this.stats,
      });
      this.dataset = null;
    }
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
