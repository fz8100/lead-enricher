/**
 * Export Service
 * Generates enriched CSV files with original Apollo data plus scraped enrichments
 */

import Papa from 'papaparse';
import { logger } from '../utils/logger';
import { db } from '../models/database';
import { 
  EnrichedExportData, 
  ExportConfiguration, 
  ExportColumn 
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
   * Export enriched job results as CSV
   */
  public async exportJobResults(
    jobId: number, 
    config: Partial<ExportConfiguration> = {}
  ): Promise<{
    csvContent: string;
    filename: string;
    totalRecords: number;
    enrichedRecords: number;
  }> {
    const exportConfig = { ...this.defaultConfig, ...config };
    
    logger.info('Starting job export', { jobId, config: exportConfig });

    try {
      // Get job details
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

      // Transform leads to export format
      const exportData = await this.transformLeadsToExportFormat(job.leads, exportConfig);

      // Generate CSV content
      const csvContent = this.generateCSV(exportData, exportConfig);

      // Generate filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `enriched-leads-${job.id}-${timestamp}.csv`;

      const stats = {
        csvContent,
        filename,
        totalRecords: job.leads.length,
        enrichedRecords: job.leads.filter(lead => lead.enrichments.length > 0).length
      };

      logger.info('Job export completed', {
        jobId,
        totalRecords: stats.totalRecords,
        enrichedRecords: stats.enrichedRecords,
        csvSize: csvContent.length
      });

      return stats;

    } catch (error) {
      logger.error('Job export failed', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Transform database leads to export format
   */
  private async transformLeadsToExportFormat(
    leads: any[],
    config: ExportConfiguration
  ): Promise<EnrichedExportData[]> {
    const exportData: EnrichedExportData[] = [];

    for (const lead of leads) {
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
   * Generate CSV content from export data
   */
  private generateCSV(data: EnrichedExportData[], config: ExportConfiguration): string {
    if (data.length === 0) {
      return '';
    }

    // Define column order for better readability
    const columnOrder = this.getColumnOrder(config);
    
    // Filter and order columns
    const orderedData = data.map(record => {
      const orderedRecord: any = {};
      
      for (const column of columnOrder) {
        if (record.hasOwnProperty(column)) {
          orderedRecord[column] = record[column as keyof EnrichedExportData];
        }
      }
      
      // Add any remaining columns not in predefined order
      for (const [key, value] of Object.entries(record)) {
        if (!columnOrder.includes(key)) {
          orderedRecord[key] = value;
        }
      }
      
      return orderedRecord;
    });

    // Generate CSV using PapaParse
    // Transform data before converting to CSV
    const transformedData = orderedData.map(row => {
      const transformedRow: Record<string, string> = {};
      for (const [key, value] of Object.entries(row)) {
        if (value === null || value === undefined) {
          transformedRow[key] = '';
        } else if (typeof value === 'boolean') {
          transformedRow[key] = value.toString();
        } else if (typeof value === 'string') {
          transformedRow[key] = value.replace(/"/g, '""'); // Escape quotes
        } else {
          transformedRow[key] = String(value);
        }
      }
      return transformedRow;
    });

    const csv = Papa.unparse(transformedData, {
      header: true,
      skipEmptyLines: false
    });

    return csv;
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