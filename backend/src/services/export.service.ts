/**
 * Export Service
 * Generates enriched CSV files with original Apollo data plus scraped enrichments
 */

import * as Papa from 'papaparse';
import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger';
import { db } from '../models/database';
import { 
  EnrichedExportData, 
  ExportConfiguration, 
  ExportColumn,
  ExportStats
} from '../types/workflow.types';
import { ApolloLeadData } from '../types';

export class ExportService {
  private defaultConfig: ExportConfiguration = {
    includeOriginalColumns: true,
    includeEnrichmentColumns: true,
    includeMetadataColumns: true,
    format: 'csv'
  };

  /**
   * Export enriched job results as CSV with enhanced performance and error handling
   */
  public async exportJobResults(
    jobId: number, 
    config: Partial<ExportConfiguration> = {},
    onProgress?: (processed: number, total: number) => void,
    webSocketService?: any
  ): Promise<{
    csvContent: string;
    filename: string;
    filePath: string;
    totalRecords: number;
    enrichedRecords: number;
    exportStats: ExportStats;
  }> {
    const exportConfig = { ...this.defaultConfig, ...config };
    const startTime = Date.now();
    
    logger.info('Starting job export with enhanced processing', { 
      jobId, 
      config: exportConfig,
      timestamp: new Date().toISOString()
    });

    try {
      // Get job details with optimized query
      const job = await db.job.findUnique({
        where: { id: jobId },
        include: {
          leads: {
            include: {
              enrichments: true,
              matchValidations: true
            }
          }
        }
      });

      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      logger.info('Job data retrieved', {
        jobId,
        totalLeads: job.leads.length,
        enrichmentCount: job.leads.reduce((sum, lead) => sum + lead.enrichments.length, 0)
      });

      // Validate export requirements
      if (job.leads.length === 0) {
        throw new Error('No leads found for export');
      }

      if (job.leads.length > 100000) {
        logger.warn('Large export detected - consider streaming export for better performance', {
          jobId,
          leadCount: job.leads.length
        });
      }

      // Send export start notification
      if (webSocketService) {
        webSocketService.broadcastToJob(jobId, {
          type: 'export_started',
          data: {
            jobId,
            totalLeads: job.leads.length,
            format: exportConfig.format,
            timestamp: new Date().toISOString()
          }
        });
      }

      // Transform leads to export format with progress tracking
      const exportData = await this.transformLeadsToExportFormat(
        job.leads, 
        exportConfig,
        (processed: number, total: number) => {
          if (onProgress) {
            onProgress(processed, total);
          }
          // Send WebSocket progress update
          if (webSocketService) {
            webSocketService.broadcastToJob(jobId, {
              type: 'export_progress',
              data: {
                jobId,
                stage: 'data_transformation',
                processed,
                total,
                progress: Math.round((processed / total) * 100),
                timestamp: new Date().toISOString()
              }
            });
          }
        }
      );

      // Generate CSV content with memory optimization
      const csvContent = await this.generateCSVWithOptimization(exportData, exportConfig);

      // Generate filename with enhanced metadata
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const jobStatus = job.status.toLowerCase();
      const filename = `enriched-leads-${job.id}-${jobStatus}-${timestamp}.csv`;

      // Calculate detailed statistics
      const exportStats = this.calculateExportStatistics(exportData, job.leads);
      const processingTime = Date.now() - startTime;

      // Save CSV file to exports folder
      const exportsDir = path.join(process.cwd(), 'exports');
      await fs.mkdir(exportsDir, { recursive: true });
      
      const filePath = path.join(exportsDir, filename);
      await fs.writeFile(filePath, csvContent, 'utf8');

      const result = {
        csvContent,
        filename,
        filePath,
        totalRecords: job.leads.length,
        enrichedRecords: job.leads.filter(lead => lead.enrichments.length > 0).length,
        exportStats: {
          ...exportStats,
          processingTimeMs: processingTime,
          csvSizeBytes: csvContent.length,
          csvSizeMB: Math.round(csvContent.length / 1024 / 1024 * 100) / 100
        }
      };

      logger.info('Job export completed successfully', {
        jobId,
        totalRecords: result.totalRecords,
        enrichedRecords: result.enrichedRecords,
        csvSizeMB: result.exportStats.csvSizeMB,
        processingTimeMs: processingTime,
        successRate: Math.round((result.enrichedRecords / result.totalRecords) * 100),
        filePath
      });

      // Send export completion notification
      if (webSocketService) {
        webSocketService.broadcastToJob(jobId, {
          type: 'export_completed',
          data: {
            jobId,
            filename: result.filename,
            filePath: result.filePath,
            totalRecords: result.totalRecords,
            enrichedRecords: result.enrichedRecords,
            csvSizeMB: result.exportStats.csvSizeMB,
            processingTimeMs: processingTime,
            successRate: Math.round((result.enrichedRecords / result.totalRecords) * 100),
            timestamp: new Date().toISOString()
          }
        });
      }

      return result;

    } catch (error) {
      const processingTime = Date.now() - startTime;
      logger.error('Job export failed', {
        jobId,
        processingTimeMs: processingTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });

      // Send export failure notification
      if (webSocketService) {
        webSocketService.broadcastToJob(jobId, {
          type: 'export_failed',
          data: {
            jobId,
            error: error instanceof Error ? error.message : 'Unknown error',
            processingTimeMs: processingTime,
            timestamp: new Date().toISOString()
          }
        });
      }

      throw error;
    }
  }

  /**
   * Streaming export for large datasets
   */
  public async *streamJobResults(
    jobId: number,
    config: Partial<ExportConfiguration> = {},
    batchSize: number = 1000
  ): AsyncGenerator<{ chunk: string; progress: { processed: number; total: number } }> {
    const exportConfig = { ...this.defaultConfig, ...config };
    
    logger.info('Starting streaming job export', { jobId, batchSize });

    // Get total count first
    const totalCount = await db.lead.count({ where: { jobId } });
    
    if (totalCount === 0) {
      throw new Error('No leads found for export');
    }

    let processed = 0;
    let isFirstChunk = true;

    while (processed < totalCount) {
      const leads = await db.lead.findMany({
        where: { jobId },
        include: {
          enrichments: true,
          matchValidations: { take: 1, orderBy: { createdAt: 'desc' } }
        },
        skip: processed,
        take: batchSize,
        orderBy: { id: 'asc' }
      });

      if (leads.length === 0) break;

      const exportData = await this.transformLeadsToExportFormat(leads, exportConfig);
      
      // Generate CSV chunk
      let csvChunk: string;
      
      if (isFirstChunk) {
        // Include headers in first chunk
        csvChunk = this.generateCSV(exportData, exportConfig);
        isFirstChunk = false;
      } else {
        // Generate data rows only (no headers)
        const dataRows = Papa.unparse(exportData, {
          header: false,
          skipEmptyLines: false
        });
        csvChunk = dataRows;
      }

      processed += leads.length;

      yield {
        chunk: csvChunk,
        progress: { processed, total: totalCount }
      };
    }

    logger.info('Streaming export completed', { jobId, totalProcessed: processed });
  }

  /**
   * Transform database leads to export format with progress tracking
   */
  private async transformLeadsToExportFormat(
    leads: any[],
    config: ExportConfiguration,
    onProgress?: (processed: number, total: number) => void
  ): Promise<EnrichedExportData[]> {
    const exportData: EnrichedExportData[] = [];
    const total = leads.length;

    for (let i = 0; i < leads.length; i++) {
      const lead = leads[i];
      
      try {
        // Start with original Apollo data
        const originalData: ApolloLeadData = lead.originalData 
          ? JSON.parse(lead.originalData)
          : this.reconstructOriginalData(lead);

        // Create export record
        const exportRecord: EnrichedExportData = {
          ...originalData,
          processing_status: lead.status || 'COMPLETED'
        };

        // Add enrichment data
        if (config.includeEnrichmentColumns) {
          this.addEnrichmentData(exportRecord, lead.enrichments);
        }

        // Add metadata
        if (config.includeMetadataColumns) {
          this.addMetadata(exportRecord, lead);
        }

        exportData.push(exportRecord);

        // Progress callback
        if (onProgress && (i + 1) % 100 === 0) {
          onProgress(i + 1, total);
        }

      } catch (error) {
        logger.error('Failed to transform lead to export format', {
          leadId: lead.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        // Add basic record even if transformation fails
        exportData.push({
          organization_name: lead.organizationName || 'Unknown',
          processing_status: 'ERROR'
        });
      }
    }

    // Final progress callback
    if (onProgress) {
      onProgress(total, total);
    }

    return exportData;
  }

  /**
   * Add enrichment data from Google Places and Yelp
   */
  private addEnrichmentData(exportRecord: EnrichedExportData, enrichments: any[]): void {
    for (const enrichment of enrichments) {
      try {
        const platform = enrichment.platform.toLowerCase();
        
        // Add basic enrichment data
        (exportRecord as any)[`${platform}_rating`] = enrichment.rating;
        (exportRecord as any)[`${platform}_review_count`] = enrichment.reviewCount;
        (exportRecord as any)[`${platform}_confidence_score`] = enrichment.confidenceScore;
        (exportRecord as any)[`${platform}_listing_url`] = enrichment.listingUrl;
        (exportRecord as any)[`${platform}_business_name`] = enrichment.businessNameFound;
        
        // Add additional data if available
        if (enrichment.address) {
          (exportRecord as any)[`${platform}_address`] = enrichment.address;
        }
        if (enrichment.phoneNumber) {
          (exportRecord as any)[`${platform}_phone`] = enrichment.phoneNumber;
        }
        if (enrichment.website) {
          (exportRecord as any)[`${platform}_website`] = enrichment.website;
        }
        if (enrichment.categories) {
          const categories = typeof enrichment.categories === 'string' 
            ? enrichment.categories 
            : JSON.stringify(enrichment.categories);
          (exportRecord as any)[`${platform}_categories`] = categories;
        }

      } catch (error) {
        logger.error('Failed to add enrichment data', {
          enrichmentId: enrichment.id,
          platform: enrichment.platform,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  }

  /**
   * Add metadata columns
   */
  private addMetadata(exportRecord: EnrichedExportData, lead: any): void {
    // Overall confidence calculation
    if (lead.matchValidations && lead.matchValidations.length > 0) {
      const totalConfidence = lead.matchValidations.reduce((sum: number, mv: any) => 
        sum + (mv.totalConfidence || 0), 0);
      const avgConfidence = totalConfidence / lead.matchValidations.length;
      
      exportRecord.overall_confidence_score = Math.round(avgConfidence);
      
      // Check if any validation requires manual review
      exportRecord.requires_manual_review = lead.matchValidations.some((mv: any) => 
        mv.requiresManualReview);

      // Add individual match scores
      const validation = lead.matchValidations[0]; // Use first validation
      if (validation) {
        exportRecord.phone_match_score = validation.phoneMatchScore;
        exportRecord.name_match_score = validation.nameMatchScore;
        exportRecord.address_match_score = validation.addressMatchScore;
        exportRecord.website_match_score = validation.websiteMatchScore;
        exportRecord.category_match_score = validation.categoryMatchScore;
      }
    }

    // Processing metadata
    exportRecord.processed_at = new Date().toISOString();
    
    // Website location if available
    if (lead.websiteLocation) {
      exportRecord.website_location = typeof lead.websiteLocation === 'string' 
        ? lead.websiteLocation 
        : JSON.stringify(lead.websiteLocation);
    }

    // Extracted domain
    if (lead.domain) {
      exportRecord.extracted_domain = lead.domain;
    }

    // Determine match strategy based on enrichments
    if (lead.enrichments && lead.enrichments.length > 0) {
      const hasGoogle = lead.enrichments.some((e: any) => e.platform === 'GOOGLE');
      const hasYelp = lead.enrichments.some((e: any) => e.platform === 'YELP');
      
      if (hasGoogle && hasYelp) {
        exportRecord.match_strategy = 'multi_platform';
      } else if (hasGoogle) {
        exportRecord.match_strategy = 'google_only';
      } else if (hasYelp) {
        exportRecord.match_strategy = 'yelp_only';
      }
    }
  }

  /**
   * Reconstruct original Apollo data from database fields
   */
  private reconstructOriginalData(lead: any): ApolloLeadData {
    return {
      industry: lead.industry,
      first_name: lead.firstName,
      last_name: lead.lastName,
      name: lead.name,
      organization_phone: lead.organizationPhone,
      personal_email: lead.personalEmail,
      email: lead.email,
      estimated_num_employees: lead.estimatedNumEmployees,
      title: lead.title,
      city: lead.city,
      organization_name: lead.organizationName,
      organization_market_cap: lead.organizationMarketCap,
      organization_annual_revenue: lead.organizationAnnualRevenue,
      organization_country: lead.organizationCountry,
      organization_postal_code: lead.organizationPostalCode,
      organization_state: lead.organizationState,
      seniority: lead.seniority
    };
  }

  /**
   * Generate CSV content from export data with memory optimization
   */
  private async generateCSVWithOptimization(data: EnrichedExportData[], config: ExportConfiguration): Promise<string> {
    if (data.length === 0) {
      return '';
    }

    logger.debug('Starting CSV generation with optimization', {
      recordCount: data.length,
      memoryBefore: Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
    });

    // For large datasets, process in chunks to avoid memory issues
    if (data.length > 10000) {
      return this.generateLargeCSV(data, config);
    }

    return this.generateCSV(data, config);
  }

  /**
   * Generate CSV for large datasets using streaming approach
   */
  private generateLargeCSV(data: EnrichedExportData[], config: ExportConfiguration): string {
    logger.info('Generating large CSV with streaming approach', { recordCount: data.length });

    const columnOrder = this.getColumnOrder(config);
    const chunks: string[] = [];
    
    // Generate headers
    const headers = Papa.unparse([columnOrder.reduce((acc, col) => ({ ...acc, [col]: col }), {})], {
      header: true,
      skipEmptyLines: false
    }).split('\n')[0];
    
    chunks.push(headers);

    // Process in chunks of 1000 records
    const chunkSize = 1000;
    for (let i = 0; i < data.length; i += chunkSize) {
      const chunk = data.slice(i, i + chunkSize);
      const orderedChunk = this.orderAndTransformData(chunk, columnOrder);
      
      const csvChunk = Papa.unparse(orderedChunk, {
        header: false,
        skipEmptyLines: false
      });
      
      chunks.push(csvChunk);
      
      // Force garbage collection hint for large datasets
      if (global.gc && i % 5000 === 0) {
        global.gc();
      }
    }

    const result = chunks.join('\n');
    
    logger.info('Large CSV generation completed', {
      recordCount: data.length,
      finalSize: Math.round(result.length / 1024 / 1024 * 100) / 100,
      chunks: chunks.length - 1
    });

    return result;
  }

  /**
   * Generate CSV content from export data
   */
  private generateCSV(data: EnrichedExportData[], config: ExportConfiguration): string {
    if (data.length === 0) {
      return '';
    }

    // Define column order for better readability
    const columnOrder = this.getColumnOrder(config);
    
    // Transform and order data
    const transformedData = this.orderAndTransformData(data, columnOrder);

    const csv = Papa.unparse(transformedData, {
      header: true,
      skipEmptyLines: false
    });

    return csv;
  }

  /**
   * Order and transform data for CSV generation
   */
  private orderAndTransformData(data: EnrichedExportData[], columnOrder: string[]): Record<string, string>[] {
    return data.map(record => {
      const orderedRecord: Record<string, string> = {};
      
      // Add columns in predefined order
      for (const column of columnOrder) {
        if (record.hasOwnProperty(column)) {
          const value = record[column as keyof EnrichedExportData];
          orderedRecord[column] = this.transformValueForCSV(value);
        } else {
          orderedRecord[column] = '';
        }
      }
      
      // Add any remaining columns not in predefined order
      for (const [key, value] of Object.entries(record)) {
        if (!columnOrder.includes(key)) {
          orderedRecord[key] = this.transformValueForCSV(value);
        }
      }
      
      return orderedRecord;
    });
  }

  /**
   * Transform a value for CSV export
   */
  private transformValueForCSV(value: any): string {
    if (value === null || value === undefined) {
      return '';
    } else if (typeof value === 'boolean') {
      return value.toString();
    } else if (typeof value === 'number') {
      return value.toString();
    } else if (typeof value === 'string') {
      // Escape quotes and handle newlines
      return value.replace(/"/g, '""').replace(/\r?\n/g, ' ');
    } else if (typeof value === 'object') {
      // Handle dates and objects
      if (value instanceof Date) {
        return value.toISOString();
      }
      return JSON.stringify(value).replace(/"/g, '""');
    } else {
      return String(value);
    }
  }

  /**
   * Calculate detailed export statistics
   */
  private calculateExportStatistics(exportData: EnrichedExportData[], originalLeads: any[]): ExportStats {
    const stats = {
      totalRecords: exportData.length,
      enrichedRecords: 0,
      googleEnrichments: 0,
      yelpEnrichments: 0,
      bothPlatforms: 0,
      highConfidenceRecords: 0,
      mediumConfidenceRecords: 0,
      lowConfidenceRecords: 0,
      requiresReviewRecords: 0,
      errorRecords: 0,
      averageConfidence: 0,
      confidenceDistribution: {
        '90-100': 0,
        '80-89': 0,
        '70-79': 0,
        '60-69': 0,
        '50-59': 0,
        'below-50': 0
      },
      platformBreakdown: {
        googleOnly: 0,
        yelpOnly: 0,
        bothPlatforms: 0,
        noEnrichment: 0
      }
    };

    let totalConfidence = 0;
    let recordsWithConfidence = 0;

    for (const record of exportData) {
      // Check error status
      if (record.processing_status === 'ERROR') {
        stats.errorRecords++;
        continue;
      }

      // Check enrichment status
      const hasGoogle = !!(record.google_rating || record.google_business_name);
      const hasYelp = !!(record.yelp_rating || record.yelp_business_name);

      if (hasGoogle || hasYelp) {
        stats.enrichedRecords++;

        if (hasGoogle) stats.googleEnrichments++;
        if (hasYelp) stats.yelpEnrichments++;
        if (hasGoogle && hasYelp) {
          stats.bothPlatforms++;
          stats.platformBreakdown.bothPlatforms++;
        } else if (hasGoogle) {
          stats.platformBreakdown.googleOnly++;
        } else if (hasYelp) {
          stats.platformBreakdown.yelpOnly++;
        }
      } else {
        stats.platformBreakdown.noEnrichment++;
      }

      // Check confidence scores
      const confidence = record.overall_confidence_score;
      if (typeof confidence === 'number') {
        totalConfidence += confidence;
        recordsWithConfidence++;

        if (confidence >= 85) {
          stats.highConfidenceRecords++;
        } else if (confidence >= 70) {
          stats.mediumConfidenceRecords++;
        } else if (confidence >= 50) {
          stats.lowConfidenceRecords++;
        }

        // Confidence distribution
        if (confidence >= 90) stats.confidenceDistribution['90-100']++;
        else if (confidence >= 80) stats.confidenceDistribution['80-89']++;
        else if (confidence >= 70) stats.confidenceDistribution['70-79']++;
        else if (confidence >= 60) stats.confidenceDistribution['60-69']++;
        else if (confidence >= 50) stats.confidenceDistribution['50-59']++;
        else stats.confidenceDistribution['below-50']++;
      }

      // Check manual review requirement
      if (record.requires_manual_review === true) {
        stats.requiresReviewRecords++;
      }
    }

    // Calculate average confidence
    stats.averageConfidence = recordsWithConfidence > 0 
      ? Math.round(totalConfidence / recordsWithConfidence) 
      : 0;

    return stats;
  }

  /**
   * Define column order for export
   */
  private getColumnOrder(config: ExportConfiguration): string[] {
    const columns: string[] = [];

    if (config.includeOriginalColumns) {
      // Original Apollo columns first
      columns.push(
        'industry',
        'first_name',
        'last_name',
        'name',
        'organization_phone',
        'personal_email',
        'email',
        'estimated_num_employees',
        'title',
        'city',
        'organization_name',
        'organization_market_cap',
        'organization_annual_revenue',
        'organization_country',
        'organization_postal_code',
        'organization_state',
        'seniority'
      );
    }

    if (config.includeEnrichmentColumns) {
      // Google Places enrichments
      columns.push(
        'google_rating',
        'google_review_count',
        'google_confidence_score',
        'google_listing_url',
        'google_business_name',
        'google_address',
        'google_phone',
        'google_website',
        'google_categories'
      );

      // Yelp enrichments
      columns.push(
        'yelp_rating',
        'yelp_review_count',
        'yelp_confidence_score',
        'yelp_listing_url',
        'yelp_business_name',
        'yelp_address',
        'yelp_phone',
        'yelp_website',
        'yelp_categories'
      );
    }

    if (config.includeMetadataColumns) {
      // Overall matching metadata
      columns.push(
        'overall_confidence_score',
        'match_strategy',
        'requires_manual_review',
        'phone_match_score',
        'name_match_score',
        'address_match_score',
        'website_match_score',
        'category_match_score',
        'processing_status',
        'processed_at',
        'website_location',
        'extracted_domain'
      );
    }

    return columns;
  }

  /**
   * Export job statistics
   */
  public async exportJobStatistics(jobId: number): Promise<{
    csvContent: string;
    filename: string;
  }> {
    logger.info('Exporting job statistics', { jobId });

    try {
      const job = await db.job.findUnique({
        where: { id: jobId },
        include: {
          leads: {
            include: {
              enrichments: true,
              matchValidations: true
            }
          }
        }
      });

      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      // Calculate statistics
      const stats = this.calculateJobStatistics(job);

      // Convert to CSV format
      const csvData = Object.entries(stats).map(([key, value]) => ({
        Metric: key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()),
        Value: typeof value === 'number' ? value : String(value)
      }));

      const csvContent = Papa.unparse(csvData, { header: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `job-statistics-${jobId}-${timestamp}.csv`;

      logger.info('Job statistics export completed', { jobId });

      return { csvContent, filename };

    } catch (error) {
      logger.error('Job statistics export failed', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Calculate comprehensive job statistics
   */
  private calculateJobStatistics(job: any): Record<string, any> {
    const leads = job.leads || [];
    const totalLeads = leads.length;
    
    const enrichedLeads = leads.filter((lead: any) => lead.enrichments.length > 0);
    const googleEnrichments = leads.flatMap((lead: any) => 
      lead.enrichments.filter((e: any) => e.platform === 'GOOGLE'));
    const yelpEnrichments = leads.flatMap((lead: any) => 
      lead.enrichments.filter((e: any) => e.platform === 'YELP'));

    const matchValidations = leads.flatMap((lead: any) => lead.matchValidations);

    return {
      // Basic counts
      totalLeads,
      enrichedLeads: enrichedLeads.length,
      unenrichedLeads: totalLeads - enrichedLeads.length,
      
      // Platform specific
      googleMatches: googleEnrichments.length,
      yelpMatches: yelpEnrichments.length,
      bothPlatforms: leads.filter((lead: any) => 
        lead.enrichments.some((e: any) => e.platform === 'GOOGLE') &&
        lead.enrichments.some((e: any) => e.platform === 'YELP')
      ).length,

      // Success rates
      overallSuccessRate: totalLeads > 0 ? Math.round((enrichedLeads.length / totalLeads) * 100) : 0,
      googleSuccessRate: totalLeads > 0 ? Math.round((googleEnrichments.length / totalLeads) * 100) : 0,
      yelpSuccessRate: totalLeads > 0 ? Math.round((yelpEnrichments.length / totalLeads) * 100) : 0,

      // Confidence distribution
      highConfidenceMatches: matchValidations.filter((mv: any) => mv.totalConfidence >= 85).length,
      mediumConfidenceMatches: matchValidations.filter((mv: any) => mv.totalConfidence >= 70 && mv.totalConfidence < 85).length,
      lowConfidenceMatches: matchValidations.filter((mv: any) => mv.totalConfidence >= 50 && mv.totalConfidence < 70).length,
      manualReviewRequired: matchValidations.filter((mv: any) => mv.requiresManualReview).length,

      // Average scores
      averageConfidence: matchValidations.length > 0 ? 
        Math.round(matchValidations.reduce((sum: number, mv: any) => sum + mv.totalConfidence, 0) / matchValidations.length) : 0,
      averageGoogleRating: googleEnrichments.length > 0 ? 
        Math.round((googleEnrichments.reduce((sum: number, e: any) => sum + (e.rating || 0), 0) / googleEnrichments.length) * 10) / 10 : 0,
      averageYelpRating: yelpEnrichments.length > 0 ? 
        Math.round((yelpEnrichments.reduce((sum: number, e: any) => sum + (e.rating || 0), 0) / yelpEnrichments.length) * 10) / 10 : 0,

      // Job metadata
      jobStatus: job.status,
      jobCreatedAt: job.createdAt,
      jobCompletedAt: job.updatedAt,
      processingDuration: job.updatedAt && job.createdAt ? 
        Math.round((new Date(job.updatedAt).getTime() - new Date(job.createdAt).getTime()) / 1000 / 60) : 0
    };
  }

  /**
   * Get export statistics
   */
  public getExportStats(data: EnrichedExportData[]): {
    totalRecords: number;
    enrichedRecords: number;
    googleEnrichments: number;
    yelpEnrichments: number;
    highConfidenceRecords: number;
    requiresReviewRecords: number;
  } {
    return {
      totalRecords: data.length,
      enrichedRecords: data.filter(record => 
        record.google_rating || record.yelp_rating).length,
      googleEnrichments: data.filter(record => 
        record.google_rating || record.google_business_name).length,
      yelpEnrichments: data.filter(record => 
        record.yelp_rating || record.yelp_business_name).length,
      highConfidenceRecords: data.filter(record => 
        (record.overall_confidence_score || 0) >= 85).length,
      requiresReviewRecords: data.filter(record => 
        record.requires_manual_review === true).length
    };
  }
}