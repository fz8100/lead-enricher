/**
 * Job Processor Service
 * Orchestrates the complete workflow: CSV parsing → domain extraction → website scraping → platform scraping → business matching → result storage
 */

import { logger } from '../utils/logger';
import { db } from '../models/database';
// import { CSVParser } from '../utils/csvParser'; // Unused import
import { WebSocketService } from './websocket.service';
import { DomainExtractionService } from './domain-extraction.service';
import { WebsiteScrapingService } from './website-scraping.service';
import { GooglePlacesService } from './google-places.service';
import { YelpService } from './yelp.service';
import { BusinessMatchingService } from './business-matching.service';
import { ExportService } from './export.service';
import { ApifyService, ApifyDatasetItem } from './apify.service';

import { 
  WorkflowStage,
  ProcessingLead,
  ProgressEvent,
  ProcessingError,
  // JobProgress, // Unused import
  // PerformanceMetrics, // Unused import
  WorkflowConfig,
  GooglePlacesResult,
  YelpResult,
  BusinessMatch,
  EnrichmentData,
  StorageResult
} from '../types/workflow.types';
import { JobStatus, LeadStatus } from '../types';

interface JobProcessorState {
  isProcessing: boolean;
  currentJobId?: number;
  currentStage: WorkflowStage;
  startTime: Date;
  processedLeads: number;
  totalLeads: number;
  errors: ProcessingError[];
}

export class JobProcessorService {
  private state: JobProcessorState = {
    isProcessing: false,
    currentStage: 'parsing',
    startTime: new Date(),
    processedLeads: 0,
    totalLeads: 0,
    errors: []
  };

  private config: WorkflowConfig = {
    maxConcurrentJobs: 1,
    maxConcurrentRequests: 5,
    requestDelayMin: 500,
    requestDelayMax: 1500,
    retrySettings: {
      maxRetries: 2,
      backoffMultiplier: 2,
      initialDelay: 1000
    },
    confidenceThresholds: {
      high: 85,
      medium: 70,
      low: 50
    },
    timeouts: {
      websiteScraping: 10000,
      googlePlacesSearch: 15000,
      yelpSearch: 15000,
      overallJobTimeout: 3600000 // 1 hour
    }
  };

  // Performance optimization settings
  private performanceConfig = {
    maxConcurrentLeads: 3,
    batchSize: 10,
    enableStreamingProcessing: true,
    enableIntelligentBatching: true,
    enableMemoryOptimization: true,
    healthcareFastTrack: true,
    targetLeadsPerHour: 100
  };

  // Service instances
  private domainExtractor = new DomainExtractionService();
  private websiteScraper = new WebsiteScrapingService();
  private googlePlaces = new GooglePlacesService();
  private yelp = new YelpService();
  private businessMatcher = new BusinessMatchingService();
  private exportService = new ExportService();
  private apifyService = new ApifyService();
  private webSocketService: WebSocketService | null = null;

  /**
   * Constructor - accepts WebSocketService dependency
   */
  constructor(webSocketService?: WebSocketService) {
    if (webSocketService) {
      this.webSocketService = webSocketService;
    }
  }

  /**
   * Set WebSocket service (for late initialization)
   */
  public setWebSocketService(webSocketService: WebSocketService): void {
    this.webSocketService = webSocketService;
  }

  /**
   * Process a job through the complete workflow
   */
  public async processJob(jobId: number): Promise<void> {
    if (this.state.isProcessing && this.state.currentJobId !== jobId) {
      throw new Error('Another job is currently being processed');
    }

    this.initializeJobState(jobId);
    
    logger.info('Starting job processing', { jobId });

    try {
      // Update job status to IN_PROGRESS
      await this.updateJobStatus(jobId, 'IN_PROGRESS');

      // Check if Apify service is available and use it preferentially
      if (this.apifyService.isAvailable()) {
        logger.info('Using Apify actor for job processing', { jobId });
        await this.processJobWithApify(jobId);
      } else {
        logger.info('Using local scraping workflow for job processing', { jobId });
        // Execute traditional workflow stages
        const leads = await this.executeWorkflow(jobId);
        // Complete the job
        await this.completeJob(jobId, leads);
      }

      logger.info('Job processing completed successfully', { 
        jobId, 
        totalLeads: this.state.totalLeads,
        processedLeads: this.state.processedLeads,
        duration: Date.now() - this.state.startTime.getTime()
      });

    } catch (error) {
      logger.error('Job processing failed', {
        jobId,
        stage: this.state.currentStage,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      await this.handleJobFailure(jobId, error);
      throw error;

    } finally {
      this.resetJobState();
    }
  }

  /**
   * Process job using Apify actor
   */
  private async processJobWithApify(jobId: number): Promise<void> {
    this.updateCurrentStage('parsing');

    try {
      // Get job and CSV data
      const job = await db.job.findUnique({ 
        where: { id: jobId },
        include: { leads: true }
      });

      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      // Convert leads back to CSV format for Apify
      const processingLeads: ProcessingLead[] = job.leads.map(lead => ({
        id: lead.id,
        jobId: lead.jobId,
        industry: lead.industry ?? undefined,
        firstName: lead.firstName ?? undefined,
        lastName: lead.lastName ?? undefined,
        name: lead.name ?? undefined,
        organizationPhone: lead.organizationPhone ?? undefined,
        personalEmail: lead.personalEmail ?? undefined,
        email: lead.email ?? undefined,
        estimatedNumEmployees: lead.estimatedNumEmployees ?? undefined,
        title: lead.title ?? undefined,
        city: lead.city ?? undefined,
        organizationName: lead.organizationName ?? undefined,
        organizationMarketCap: lead.organizationMarketCap ?? undefined,
        organizationAnnualRevenue: lead.organizationAnnualRevenue ?? undefined,
        organizationCountry: lead.organizationCountry ?? undefined,
        organizationPostalCode: lead.organizationPostalCode ?? undefined,
        organizationState: lead.organizationState ?? undefined,
        seniority: lead.seniority ?? undefined,
        domain: lead.domain ?? undefined,
        status: lead.status as LeadStatus,
        websiteLocation: lead.websiteLocation ? JSON.parse(lead.websiteLocation) : undefined,
        originalData: lead.originalData ? JSON.parse(lead.originalData) : {}
      }));
      
      const csvData = await this.prepareCSVDataForApify(processingLeads);
      
      logger.info('Starting Apify actor run', { 
        jobId, 
        leadCount: job.leads.length,
        csvSize: csvData.length 
      });

      // Start Apify actor
      this.updateCurrentStage('website_scraping');
      const runInfo = await this.apifyService.startActorRun(csvData, {
        maxConcurrency: this.config.maxConcurrentRequests,
        requestDelay: this.config.requestDelayMin,
        timeout: this.config.timeouts.overallJobTimeout,
        confidenceThreshold: this.config.confidenceThresholds.medium
      });

      // Store Apify run info in job
      await db.job.update({
        where: { id: jobId },
        data: { 
          apifyRunId: runInfo.id,
          apifyDatasetId: runInfo.defaultDatasetId 
        }
      });

      // Monitor Apify run progress
      await this.monitorApifyRun(jobId, runInfo.id);

      // Retrieve results from Apify dataset
      this.updateCurrentStage('matching');
      const enrichedData = await this.apifyService.getDatasetItems(runInfo.defaultDatasetId);

      // Process and store enriched results
      await this.processApifyResults(jobId, enrichedData);

      this.state.processedLeads = enrichedData.length;
      this.state.totalLeads = job.leads.length;

    } catch (error) {
      logger.error('Apify job processing failed', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Prepare CSV data for Apify actor
   */
  private async prepareCSVDataForApify(leads: ProcessingLead[]): Promise<string> {
    const csvRows = leads.map(lead => {
      const originalData = lead.originalData || {};
      return {
        'First Name': lead.firstName || originalData.first_name || '',
        'Last Name': lead.lastName || originalData.last_name || '',
        'Name': lead.name || originalData.name || '',
        'Organization Name': lead.organizationName || originalData.organization_name || '',
        'Organization Phone': lead.organizationPhone || originalData.organization_phone || '',
        'Email': lead.email || originalData.email || '',
        'Personal Email': lead.personalEmail || originalData.personal_email || '',
        'Title': lead.title || originalData.title || '',
        'City': lead.city || originalData.city || '',
        'State': lead.organizationState || originalData.organization_state || '',
        'Country': lead.organizationCountry || originalData.organization_country || '',
        'Domain': lead.domain || '',
        'Industry': lead.industry || originalData.industry || ''
      };
    });

    // Convert to CSV format
    const headers = Object.keys(csvRows[0] || {});
    const csvContent = [
      headers.join(','),
      ...csvRows.map(row => headers.map(header => `"${(row as Record<string, unknown>)[header] || ''}"`).join(','))
    ].join('\n');

    return csvContent;
  }

  /**
   * Monitor Apify run progress
   */
  private async monitorApifyRun(jobId: number, runId: string): Promise<void> {
    const startTime = Date.now();
    const maxWaitTime = this.config.timeouts.overallJobTimeout;

    while (Date.now() - startTime < maxWaitTime) {
      const runStatus = await this.apifyService.getRunStatus(runId);
      
      logger.info('Apify run status update', {
        jobId,
        runId,
        status: runStatus.status,
        duration: runStatus.stats?.durationMillis
      });

      // Send progress update to frontend
      await this.sendProgressUpdate(jobId, 'website_scraping', 0, 0, {
        currentItem: `Apify status: ${runStatus.status}`
      });

      if (runStatus.status === 'SUCCEEDED') {
        logger.info('Apify run completed successfully', { jobId, runId });
        return;
      }

      if (runStatus.status === 'FAILED' || runStatus.status === 'TIMED-OUT' || runStatus.status === 'ABORTED') {
        throw new Error(`Apify run ${runStatus.status.toLowerCase()}: ${runId}`);
      }

      // Wait before next status check
      await new Promise(resolve => setTimeout(resolve, 10000)); // Check every 10 seconds
    }

    throw new Error(`Apify run timeout exceeded: ${runId}`);
  }

  /**
   * Get progress percentage based on Apify status
   */
  private getApifyProgressPercentage(status: string): number {
    switch (status) {
      case 'READY': return 10;
      case 'RUNNING': return 50;
      case 'SUCCEEDED': return 100;
      case 'FAILED':
      case 'TIMED-OUT':
      case 'ABORTED': return 0;
      default: return 25;
    }
  }

  /**
   * Process and store Apify enrichment results
   */
  private async processApifyResults(jobId: number, enrichedData: ApifyDatasetItem[]): Promise<void> {
    logger.info('Processing Apify enrichment results', { 
      jobId, 
      resultCount: enrichedData.length 
    });

    let successfulMatches = 0;
    let failedMatches = 0;

    for (const enrichedItem of enrichedData) {
      try {
        // Find the corresponding lead
        const originalData = enrichedItem.originalData as Record<string, string>;
        
        
        
        const lead = await db.lead.findFirst({
          where: {
            jobId,
            OR: [
              // Match by email
              ...(originalData["Email"] && [{ email: originalData["Email"] as string }]),
              // Match by organization phone
              ...(originalData["Organization Phone"] && [{ organizationPhone: originalData["Organization Phone"] as string }]),
              // Match by name combination
              ...(originalData["Name"] && originalData["Organization Name"] && [{
                AND: [
                  { name: originalData["Name"] as string },
                  { organizationName: originalData["Organization Name"] as string }
                ]
              }]),
              // Match by first+last+organization
              ...(originalData["First Name"] && originalData["Last Name"] && originalData["Organization Name"] && [{
                AND: [
                  { firstName: originalData["First Name"] as string },
                  { lastName: originalData["Last Name"] as string },
                  { organizationName: originalData["Organization Name"] as string }
                ]
              }])
            ].flat()
          }
        });

        if (lead) {
          // Update lead with enriched data
          await db.lead.update({
            where: { id: lead.id },
            data: {
              status: enrichedItem.overallConfidence >= this.config.confidenceThresholds.medium ? 'COMPLETED' : 'PROCESSING',
              updatedAt: new Date()
            }
          });

          // Store enrichment data
          await db.enrichment.create({
            data: {
              leadId: lead.id,
              source: 'apify',
              platform: 'GOOGLE', // Default platform, could be determined from enrichment data
              confidenceScore: enrichedItem.overallConfidence,
              data: JSON.stringify({
                googleEnrichment: enrichedItem.googleEnrichment,
                yelpEnrichment: enrichedItem.yelpEnrichment,
                overallConfidence: enrichedItem.overallConfidence,
                matchFactors: enrichedItem.matchFactors,
                processedAt: enrichedItem.processedAt
              })
            }
          });

          successfulMatches++;
        } else {
          logger.warn('Could not find lead for enriched data', { 
            jobId, 
            originalEmail: originalData.email as string 
          });
          failedMatches++;
        }
      } catch (error) {
        logger.error('Failed to process enriched result', {
          jobId,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        failedMatches++;
      }
    }

    // Update job statistics
    await db.job.update({
      where: { id: jobId },
      data: {
        processedRecords: enrichedData.length,
        successfulMatches,
        failedMatches,
        status: 'COMPLETED',
        completedAt: new Date()
      }
    });

    logger.info('Apify results processed successfully', {
      jobId,
      total: enrichedData.length,
      successful: successfulMatches,
      failed: failedMatches
    });
  }

  /**
   * Execute the complete workflow with performance optimizations
   */
  private async executeWorkflow(jobId: number): Promise<ProcessingLead[]> {
    const startTime = Date.now();
    
    // Stage 1: CSV Parsing and Lead Creation (streaming)
    const leads = await this.executeCsvParsingStage(jobId);
    
    // Stage 2: Domain Extraction (concurrent processing)
    await this.executeDomainExtractionStage(leads);
    
    // Stage 3: Website Scraping (concurrent with intelligent batching)
    await this.executeWebsiteScrapingStage(leads);
    
    // Stage 4 & 5: Parallel Google Places and Yelp Search
    const [googleResults, yelpResults] = await Promise.all([
      this.executeGooglePlacesStage(leads),
      this.executeYelpStage(leads)
    ]);
    
    // Stage 6: Business Matching (concurrent processing)
    const matches = await this.executeBusinessMatchingStage(leads, googleResults, yelpResults);
    
    // Stage 7: Data Storage (batch operations)
    await this.executeDataStorageStage(matches);

    const duration = Date.now() - startTime;
    const leadsPerHour = Math.round((leads.length / duration) * 3600000);
    
    logger.info('Workflow completed with performance metrics', {
      jobId,
      totalLeads: leads.length,
      duration: `${(duration / 1000).toFixed(2)}s`,
      leadsPerHour,
      targetAchieved: leadsPerHour >= this.performanceConfig.targetLeadsPerHour
    });

    return leads;
  }

  /**
   * Stage 1: CSV Parsing and Lead Creation
   */
  private async executeCsvParsingStage(jobId: number): Promise<ProcessingLead[]> {
    this.updateCurrentStage('parsing');
    
    logger.info('Starting CSV parsing stage', { jobId });

    try {
      // Get job and CSV data
      const job = await db.job.findUnique({ where: { id: jobId } });
      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      // For this implementation, we'll assume CSV content is stored or available
      // In a real implementation, you'd retrieve the original CSV file
      const leads = await db.lead.findMany({
        where: { jobId },
        include: { enrichments: true, matchValidations: true }
      });

      const processingLeads: ProcessingLead[] = leads.map(lead => ({
        id: lead.id,
        jobId: lead.jobId,
        industry: lead.industry || undefined,
        firstName: lead.firstName || undefined,
        lastName: lead.lastName || undefined,
        name: lead.name || undefined,
        organizationPhone: lead.organizationPhone || undefined,
        personalEmail: lead.personalEmail || undefined,
        email: lead.email || undefined,
        estimatedNumEmployees: lead.estimatedNumEmployees || undefined,
        title: lead.title || undefined,
        city: lead.city || undefined,
        organizationName: lead.organizationName || undefined,
        organizationMarketCap: lead.organizationMarketCap ? BigInt(lead.organizationMarketCap) : undefined,
        organizationAnnualRevenue: lead.organizationAnnualRevenue ? BigInt(lead.organizationAnnualRevenue) : undefined,
        organizationCountry: lead.organizationCountry || undefined,
        organizationPostalCode: lead.organizationPostalCode || undefined,
        organizationState: lead.organizationState || undefined,
        seniority: lead.seniority || undefined,
        domain: lead.domain || undefined,
        status: lead.status as LeadStatus,
        websiteLocation: lead.websiteLocation ? JSON.parse(lead.websiteLocation) : undefined,
        originalData: lead.originalData ? JSON.parse(lead.originalData) : {}
      }));

      this.state.totalLeads = processingLeads.length;

      await this.sendProgressUpdate(jobId, 'parsing', processingLeads.length, processingLeads.length);
      
      logger.info('CSV parsing stage completed', { 
        jobId, 
        leadCount: processingLeads.length 
      });

      return processingLeads;

    } catch (error) {
      await this.handleStageError(jobId, 'parsing', error);
      throw error;
    }
  }

  /**
   * Stage 2: Domain Extraction (Optimized with concurrent processing)
   */
  private async executeDomainExtractionStage(leads: ProcessingLead[]): Promise<void> {
    this.updateCurrentStage('domain_extraction');
    
    logger.info('Starting optimized domain extraction stage', { 
      leadCount: leads.length,
      concurrentProcessing: this.performanceConfig.maxConcurrentLeads
    });

    try {
      const results = await this.domainExtractor.extractDomainsFromLeads(leads);
      
      // Batch update domains for better performance
      const domainUpdates: Array<{ id: number; domain: string }> = [];
      
      for (let i = 0; i < leads.length; i++) {
        const result = results.find(r => r.leadId === leads[i].id);
        if (result && result.domain && result.domainType === 'business') {
          leads[i].domain = result.domain;
          domainUpdates.push({ id: leads[i].id, domain: result.domain });
        }
        
        this.state.processedLeads = i + 1;
        
        // Send progress updates every 10 leads or at completion
        if ((i + 1) % 10 === 0 || i === leads.length - 1) {
          await this.sendProgressUpdate(leads[i].jobId, 'domain_extraction', i + 1, leads.length);
        }
      }

      // Batch database updates for better performance
      if (domainUpdates.length > 0) {
        await this.batchUpdateDomains(domainUpdates);
      }

      const stats = this.domainExtractor.getExtractionStats(results);
      logger.info('Optimized domain extraction stage completed', { 
        leadCount: leads.length,
        successfulExtractions: stats.successful,
        businessDomains: stats.businessDomains,
        batchUpdates: domainUpdates.length
      });

    } catch (error) {
      await this.handleStageError(leads[0]?.jobId || 0, 'domain_extraction', error);
      throw error;
    }
  }

  /**
   * Stage 3: Website Scraping
   */
  private async executeWebsiteScrapingStage(leads: ProcessingLead[]): Promise<void> {
    this.updateCurrentStage('website_scraping');
    
    logger.info('Starting website scraping stage', { leadCount: leads.length });

    try {
      const results = await this.websiteScraper.scrapeWebsitesForLeads(leads);
      
      // Update leads with website location data
      for (const result of results) {
        const lead = leads.find(l => l.id === result.leadId);
        if (lead && result.success && result.location) {
          lead.websiteLocation = result.location;
          
          // Update in database
          await db.lead.update({
            where: { id: result.leadId },
            data: { 
              websiteLocation: JSON.stringify(result.location),
              status: 'PROCESSING'
            }
          });
        }
      }

      const stats = this.websiteScraper.getScrapingStats(results);
      logger.info('Website scraping stage completed', { 
        totalAttempts: stats.total,
        successful: stats.successful,
        withLocation: stats.withLocation
      });

    } catch (error) {
      await this.handleStageError(leads[0]?.jobId || 0, 'website_scraping', error);
      throw error;
    }
  }

  /**
   * Stage 4: Google Places Search (Optimized with concurrent processing and real-time updates)
   */
  private async executeGooglePlacesStage(leads: ProcessingLead[]) {
    this.updateCurrentStage('google_places');
    
    logger.info('Starting optimized Google Places search stage', { 
      leadCount: leads.length,
      concurrentProcessing: this.performanceConfig.maxConcurrentLeads,
      healthcareFastTrack: this.performanceConfig.healthcareFastTrack
    });

    try {
      // Send initial stage progress
      await this.sendDetailedStageProgress(
        leads[0]?.jobId || 0, 
        'google_places', 
        'initialization', 
        0, 
        leads.length,
        { message: 'Initializing Google Places search', targetLeads: leads.length }
      );

      const results = await this.googlePlaces.searchGooglePlacesForLeads(leads);
      
      // Send enrichment discovery notifications for successful matches
      for (const result of results) {
        if (result.businessName) {
          await this.sendEnrichmentNotification(
            result.leadId,
            result.leadId,
            'GOOGLE',
            {
              businessName: result.businessName,
              rating: result.rating,
              reviewCount: result.reviewCount,
              confidence: result.confidence
            }
          );
        }
      }

      const stats = this.googlePlaces.getSearchStats(results);
      const duration = (Date.now() - this.state.startTime.getTime()) / 1000;
      const leadsPerSecond = leads.length / duration;
      
      // Send final stage statistics
      await this.sendDetailedStageProgress(
        leads[0]?.jobId || 0,
        'google_places',
        'completed',
        leads.length,
        leads.length,
        {
          stats,
          performance: {
            leadsPerSecond: Number(leadsPerSecond.toFixed(2)),
            projectedHourlyRate: Math.round(leadsPerSecond * 3600)
          }
        }
      );
      
      logger.info('Optimized Google Places stage completed', {
        totalSearches: stats.total,
        successful: stats.successful,
        averageConfidence: stats.averageConfidence,
        processingRate: `${leadsPerSecond.toFixed(2)} leads/sec`,
        projectedHourlyRate: Math.round(leadsPerSecond * 3600)
      });

      return results;

    } catch (error) {
      await this.handleStageError(leads[0]?.jobId || 0, 'google_places', error);
      throw error;
    }
  }

  /**
   * Stage 5: Yelp Search (Optimized with concurrent processing and real-time updates)
   */
  private async executeYelpStage(leads: ProcessingLead[]) {
    this.updateCurrentStage('yelp');
    
    logger.info('Starting optimized Yelp search stage', { 
      leadCount: leads.length,
      concurrentProcessing: this.performanceConfig.maxConcurrentLeads,
      healthcareFastTrack: this.performanceConfig.healthcareFastTrack
    });

    try {
      // Send initial stage progress
      await this.sendDetailedStageProgress(
        leads[0]?.jobId || 0, 
        'yelp', 
        'initialization', 
        0, 
        leads.length,
        { message: 'Initializing Yelp search', targetLeads: leads.length }
      );

      const results = await this.yelp.searchYelpForLeads(leads);
      
      // Send enrichment discovery notifications for successful matches
      for (const result of results) {
        if (result.businessName) {
          await this.sendEnrichmentNotification(
            result.leadId,
            result.leadId,
            'YELP',
            {
              businessName: result.businessName,
              rating: result.rating,
              reviewCount: result.reviewCount,
              confidence: result.confidence
            }
          );
        }
      }

      const stats = this.yelp.getSearchStats(results);
      const duration = (Date.now() - this.state.startTime.getTime()) / 1000;
      const leadsPerSecond = leads.length / duration;
      
      // Send final stage statistics
      await this.sendDetailedStageProgress(
        leads[0]?.jobId || 0,
        'yelp',
        'completed',
        leads.length,
        leads.length,
        {
          stats,
          performance: {
            leadsPerSecond: Number(leadsPerSecond.toFixed(2)),
            projectedHourlyRate: Math.round(leadsPerSecond * 3600)
          }
        }
      );
      
      logger.info('Optimized Yelp search stage completed', {
        totalSearches: stats.total,
        successful: stats.successful,
        averageConfidence: stats.averageConfidence,
        processingRate: `${leadsPerSecond.toFixed(2)} leads/sec`,
        projectedHourlyRate: Math.round(leadsPerSecond * 3600)
      });

      return results;

    } catch (error) {
      await this.handleStageError(leads[0]?.jobId || 0, 'yelp', error);
      throw error;
    }
  }

  /**
   * Stage 6: Business Matching with real-time validation updates
   */
  private async executeBusinessMatchingStage(leads: ProcessingLead[], googleResults: GooglePlacesResult[], yelpResults: YelpResult[]) {
    this.updateCurrentStage('matching');
    
    logger.info('Starting business matching stage with real-time validation', { 
      leadCount: leads.length,
      googleResults: googleResults.length,
      yelpResults: yelpResults.length
    });

    try {
      // Send initial stage progress
      await this.sendDetailedStageProgress(
        leads[0]?.jobId || 0,
        'matching',
        'initialization',
        0,
        leads.length,
        { message: 'Initializing business matching engine', totalCombinations: googleResults.length + yelpResults.length }
      );

      const matches = await this.businessMatcher.matchBusinesses(leads, googleResults, yelpResults);
      
      // Send match validation updates for each successful match
      for (const match of matches) {
        if (match.overallConfidence > 0) {
          await this.sendMatchValidationUpdate(
            match.leadId,
            match.leadId,
            {
              totalConfidence: match.overallConfidence,
              phoneMatchScore: match.matchingFactors?.phoneMatch?.score,
              nameMatchScore: match.matchingFactors?.nameMatch?.score,
              addressMatchScore: match.matchingFactors?.addressMatch?.score,
              requiresManualReview: match.requiresManualReview || false,
              confidenceLevel: this.determineConfidenceLevel(match.overallConfidence)
            }
          );
        }
      }

      const stats = this.businessMatcher.getMatchingStats(matches);
      
      // Send comprehensive statistics update
      await this.sendRealTimeStatistics(
        leads[0]?.jobId || 0,
        {
          totalProcessed: leads.length,
          googleMatches: googleResults.filter(r => r.businessName).length,
          yelpMatches: yelpResults.filter(r => r.businessName).length,
          highConfidenceMatches: matches.filter(m => m.overallConfidence >= 85).length,
          manualReviewRequired: matches.filter(m => m.requiresManualReview).length,
          averageConfidence: stats.averageConfidence,
          processingRate: this.calculateProcessingRate(),
          estimatedCompletion: new Date(Date.now() + this.estimateTimeRemaining(leads.length, leads.length) * 1000)
        }
      );
      
      logger.info('Business matching stage completed with enhanced tracking', {
        totalMatches: stats.total,
        highConfidence: stats.highConfidence,
        averageConfidence: stats.averageConfidence,
        manualReviewRequired: matches.filter(m => m.requiresManualReview).length
      });

      return matches;

    } catch (error) {
      await this.handleStageError(leads[0]?.jobId || 0, 'matching', error);
      throw error;
    }
  }

  /**
   * Send match validation update via WebSocket
   */
  private async sendMatchValidationUpdate(
    jobId: number,
    leadId: number,
    validation: {
      totalConfidence: number;
      phoneMatchScore?: number;
      nameMatchScore?: number;
      addressMatchScore?: number;
      requiresManualReview: boolean;
      confidenceLevel: 'high' | 'medium' | 'low' | 'manual_review';
    }
  ): Promise<void> {
    if (this.webSocketService) {
      this.webSocketService.sendMatchValidation(jobId, leadId, validation);
    }
  }

  /**
   * Send real-time statistics update
   */
  private async sendRealTimeStatistics(
    jobId: number,
    stats: {
      totalProcessed: number;
      googleMatches: number;
      yelpMatches: number;
      highConfidenceMatches: number;
      manualReviewRequired: number;
      averageConfidence: number;
      processingRate: number;
      estimatedCompletion: Date;
    }
  ): Promise<void> {
    if (this.webSocketService) {
      this.webSocketService.sendStatisticsUpdate(jobId, stats);
    }
  }

  /**
   * Determine confidence level from numeric score
   */
  private determineConfidenceLevel(score: number): 'high' | 'medium' | 'low' | 'manual_review' {
    if (score >= 85) return 'high';
    if (score >= 70) return 'medium';
    if (score >= 50) return 'low';
    return 'manual_review';
  }

  /**
   * Stage 7: Data Storage (Optimized with batch operations)
   */
  private async executeDataStorageStage(matches: BusinessMatch[]): Promise<void> {
    this.updateCurrentStage('storage');
    
    logger.info('Starting optimized data storage stage', { 
      matchCount: matches.length,
      batchSize: this.performanceConfig.batchSize
    });

    try {
      const enrichmentData: EnrichmentData[] = [];
      const validationData: StorageResult[] = [];
      const leadUpdates: Array<{ id: number; status: string }> = [];
      let successfulStores = 0;
      
      // Prepare batch data
      for (const match of matches) {
        try {
          // Prepare enrichment data
          enrichmentData.push({
            leadId: match.leadId,
            platform: match.platform,
            listingUrl: match.googleResult?.listingUrl || match.yelpResult?.listingUrl,
            businessName: match.googleResult?.businessName || match.yelpResult?.businessName,
            rating: match.googleResult?.rating || match.yelpResult?.rating,
            reviewCount: match.googleResult?.reviewCount || match.yelpResult?.reviewCount,
            confidenceScore: match.overallConfidence,
            matchFactors: match.matchingFactors || {},
            address: match.googleResult?.address || match.yelpResult?.address,
            phoneNumber: match.googleResult?.phoneNumber || match.yelpResult?.phoneNumber,
            website: match.googleResult?.website || match.yelpResult?.website,
            categories: match.googleResult?.categories || match.yelpResult?.categories || [],
            scrapedAt: new Date()
          });

          // Track storage results
          validationData.push({
            leadId: match.leadId,
            enrichmentsSaved: 1,
            validationSaved: true,
            timestamp: new Date()
          });

          // Prepare lead status update
          leadUpdates.push({ id: match.leadId, status: 'COMPLETED' });
          successfulStores++;

        } catch (error) {
          logger.error('Failed to prepare match data', {
            leadId: match.leadId,
            platform: match.platform,
            error: error instanceof Error ? error.message : 'Unknown error'
          });

          leadUpdates.push({ id: match.leadId, status: 'FAILED' });
        }
      }

      // Execute batch operations
      await this.executeBatchStorage(enrichmentData, validationData, leadUpdates);

      logger.info('Optimized data storage stage completed', {
        totalMatches: matches.length,
        successfulStores: successfulStores,
        failedStores: matches.length - successfulStores,
        batchOperations: {
          enrichments: enrichmentData.length,
          validations: validationData.length,
          leadUpdates: leadUpdates.length
        }
      });

    } catch (error) {
      await this.handleStageError(matches[0]?.leadId || 0, 'storage', error);
      throw error;
    }
  }

  /**
   * Complete the job processing
   */
  private async completeJob(jobId: number, leads: ProcessingLead[]): Promise<void> {
    this.updateCurrentStage('complete');

    try {
      // Calculate final statistics
      const enrichedLeads = await db.lead.count({
        where: { 
          jobId,
          enrichments: { some: {} }
        }
      });

      const failedLeads = await db.lead.count({
        where: { 
          jobId,
          status: 'FAILED'
        }
      });

      // Update job with final statistics
      await db.job.update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          processedRecords: leads.length,
          successfulMatches: enrichedLeads,
          failedMatches: failedLeads,
          updatedAt: new Date()
        }
      });

      // Automatically export CSV file to exports folder
      try {
        const exportService = new ExportService();
        const exportResult = await exportService.exportJobResults(jobId, {
          includeOriginalColumns: true,
          includeEnrichmentColumns: true,
          includeMetadataColumns: true,
          format: 'csv'
        });

        logger.info('Job export automatically saved', {
          jobId,
          filename: exportResult.filename,
          filePath: exportResult.filePath,
          totalRecords: exportResult.totalRecords,
          enrichedRecords: exportResult.enrichedRecords
        });
      } catch (exportError) {
        // Log export error but don't fail the job completion
        logger.error('Failed to automatically export job results', {
          jobId,
          error: exportError instanceof Error ? exportError.message : 'Unknown export error'
        });
      }

      // Send final progress update
      await this.sendProgressUpdate(jobId, 'complete', leads.length, leads.length);

      // Send job completion notification
      if (this.webSocketService) {
        this.webSocketService.sendJobStatusUpdate(jobId, 'COMPLETED', 'complete', 'Job processing completed successfully');
      }

      logger.info('Job completed', {
        jobId,
        totalLeads: leads.length,
        enrichedLeads,
        failedLeads,
        duration: Date.now() - this.state.startTime.getTime()
      });

    } catch (error) {
      logger.error('Failed to complete job', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Handle job failure
   */
  private async handleJobFailure(jobId: number, error: unknown): Promise<void> {
    try {
      await db.job.update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          updatedAt: new Date()
        }
      });

      if (this.webSocketService) {
        this.webSocketService.sendJobStatusUpdate(
          jobId, 
          'FAILED', 
          this.state.currentStage,
          `Job failed at ${this.state.currentStage} stage: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }

    } catch (updateError) {
      logger.error('Failed to update job failure status', {
        jobId,
        error: updateError instanceof Error ? updateError.message : 'Unknown error'
      });
    }
  }

  /**
   * Handle stage-specific errors
   */
  private async handleStageError(jobId: number, stage: WorkflowStage, error: unknown): Promise<void> {
    const processingError: ProcessingError = {
      leadId: 0,
      stage,
      errorType: 'network_error',
      message: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date(),
      canRetry: stage !== 'parsing', // Parsing errors usually can't be retried
      retryCount: 0
    };

    this.state.errors.push(processingError);

    if (this.webSocketService) {
      this.webSocketService.sendErrorNotification(jobId, processingError);
    }
  }

  /**
   * Send progress updates via WebSocket with enhanced metrics
   */
  private async sendProgressUpdate(
    jobId: number, 
    stage: WorkflowStage, 
    processedCount: number, 
    totalCount: number,
    additionalMetrics?: {
      successCount?: number;
      failureCount?: number;
      currentItem?: string;
    }
  ): Promise<void> {
    const progressEvent: ProgressEvent = {
      jobId,
      stage,
      currentLead: additionalMetrics?.currentItem || `Processing ${stage} stage`,
      processedCount,
      totalCount,
      successCount: additionalMetrics?.successCount || Math.max(0, processedCount - this.state.errors.length),
      failureCount: additionalMetrics?.failureCount || this.state.errors.length,
      processingRate: this.calculateProcessingRate(),
      estimatedTimeRemaining: this.estimateTimeRemaining(processedCount, totalCount),
      timestamp: new Date()
    };

    if (this.webSocketService) {
      // Use throttled updates for high-frequency stages
      if (stage === 'google_places' || stage === 'yelp' || stage === 'matching') {
        this.webSocketService.sendThrottledProgressUpdate(jobId, progressEvent, 1000);
      } else {
        this.webSocketService.sendProgressUpdate(jobId, progressEvent);
      }

      // Send performance metrics every 10 processed items
      if (processedCount > 0 && processedCount % 10 === 0) {
        const metrics = this.getPerformanceMetrics();
        this.webSocketService.sendProcessingMetrics(jobId, metrics);
      }
    }
  }

  /**
   * Send detailed stage progress
   */
  private async sendDetailedStageProgress(
    jobId: number,
    stage: WorkflowStage,
    subStage: string,
    current: number,
    total: number,
    details?: Record<string, unknown>
  ): Promise<void> {
    if (this.webSocketService) {
      this.webSocketService.sendDetailedProgress(jobId, stage, subStage, {
        current,
        total,
        details,
        metrics: {
          processingRate: this.calculateProcessingRate(),
          memoryUsage: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
          timestamp: new Date()
        }
      });
    }
  }

  /**
   * Send enrichment discovery notification
   */
  private async sendEnrichmentNotification(
    jobId: number,
    leadId: number,
    platform: string,
    businessData: {
      businessName?: string;
      rating?: number;
      reviewCount?: number;
      confidence?: number;
    }
  ): Promise<void> {
    if (this.webSocketService) {
      this.webSocketService.sendEnrichmentDiscovered(jobId, leadId, platform, businessData);
    }
  }

  /**
   * Calculate processing rate (leads per minute)
   */
  private calculateProcessingRate(): number {
    const elapsedMinutes = (Date.now() - this.state.startTime.getTime()) / 60000;
    return elapsedMinutes > 0 ? Math.round(this.state.processedLeads / elapsedMinutes) : 0;
  }

  /**
   * Estimate remaining processing time
   */
  private estimateTimeRemaining(processed: number, total: number): number {
    if (processed === 0) return 0;
    
    const elapsedSeconds = (Date.now() - this.state.startTime.getTime()) / 1000;
    const avgTimePerLead = elapsedSeconds / processed;
    const remainingLeads = total - processed;
    
    return Math.round(remainingLeads * avgTimePerLead);
  }

  /**
   * Utility methods
   */
  private initializeJobState(jobId: number): void {
    this.state = {
      isProcessing: true,
      currentJobId: jobId,
      currentStage: 'parsing',
      startTime: new Date(),
      processedLeads: 0,
      totalLeads: 0,
      errors: []
    };
  }

  private resetJobState(): void {
    this.state = {
      isProcessing: false,
      currentStage: 'parsing',
      startTime: new Date(),
      processedLeads: 0,
      totalLeads: 0,
      errors: []
    };
  }

  private updateCurrentStage(stage: WorkflowStage): void {
    this.state.currentStage = stage;
    logger.info(`Workflow stage updated to: ${stage}`, { 
      jobId: this.state.currentJobId 
    });
  }

  private async updateJobStatus(jobId: number, status: JobStatus): Promise<void> {
    await db.job.update({
      where: { id: jobId },
      data: { 
        status,
        updatedAt: new Date()
      }
    });

    if (this.webSocketService) {
      this.webSocketService.sendJobStatusUpdate(jobId, status);
    }
  }

  /**
   * Public getters for monitoring
   */
  public getProcessingState(): JobProcessorState {
    return { ...this.state };
  }

  public isProcessing(): boolean {
    return this.state.isProcessing;
  }

  public getCurrentJobId(): number | undefined {
    return this.state.currentJobId;
  }

  /**
   * Pause job processing (for future implementation)
   */
  public async pauseJob(jobId: number): Promise<void> {
    logger.info('Job pause requested', { jobId });
    // Implementation would depend on specific requirements
    throw new Error('Pause functionality not yet implemented');
  }

  /**
   * Resume job processing (for future implementation)
   */
  public async resumeJob(jobId: number): Promise<void> {
    logger.info('Job resume requested', { jobId });
    // Implementation would depend on specific requirements
    throw new Error('Resume functionality not yet implemented');
  }

  /**
   * Performance optimization helper methods
   */

  /**
   * Batch update domains for better database performance
   */
  private async batchUpdateDomains(updates: Array<{ id: number; domain: string }>): Promise<void> {
    const batchSize = this.performanceConfig.batchSize;
    
    for (let i = 0; i < updates.length; i += batchSize) {
      const batch = updates.slice(i, i + batchSize);
      
      await Promise.all(
        batch.map(update =>
          db.lead.update({
            where: { id: update.id },
            data: { domain: update.domain }
          })
        )
      );
    }
  }

  /**
   * Execute batch storage operations for better performance
   */
  private async executeBatchStorage(
    enrichmentData: EnrichmentData[],
    validationData: StorageResult[],
    leadUpdates: Array<{ id: number; status: string }>
  ): Promise<void> {
    const batchSize = this.performanceConfig.batchSize;

    try {
      // Batch insert enrichments (convert to database format)
      for (let i = 0; i < enrichmentData.length; i += batchSize) {
        const batch = enrichmentData.slice(i, i + batchSize);
        const dbData = batch.map(item => ({
          leadId: item.leadId,
          platform: item.platform,
          listingUrl: item.listingUrl,
          businessNameFound: item.businessName,
          rating: item.rating,
          reviewCount: item.reviewCount,
          confidenceScore: item.confidenceScore,
          matchFactors: JSON.stringify(item.matchFactors),
          address: item.address,
          phoneNumber: item.phoneNumber,
          website: item.website,
          categories: JSON.stringify(item.categories || []),
          businessHours: JSON.stringify(item.businessHours || {}),
          scrapedAt: item.scrapedAt
        }));
        
        await db.enrichment.createMany({
          data: dbData
        });
      }

      // Create match validations (convert to database format) 
      const validationDbData = enrichmentData.map(item => ({
        leadId: item.leadId,
        phoneMatchScore: item.matchFactors.phoneMatch?.score,
        nameMatchScore: item.matchFactors.nameMatch?.score,
        addressMatchScore: item.matchFactors.addressMatch?.score,
        websiteMatchScore: item.matchFactors.websiteMatch?.score,
        categoryMatchScore: item.matchFactors.categoryMatch?.score,
        totalConfidence: item.confidenceScore,
        requiresManualReview: item.confidenceScore < 70,
        validationDetails: JSON.stringify({
          matchingStrategy: 'automated_scoring',
          confidenceBreakdown: {
            phone: item.matchFactors.phoneMatch?.score || 0,
            name: item.matchFactors.nameMatch?.score || 0,
            address: item.matchFactors.addressMatch?.score || 0,
            website: item.matchFactors.websiteMatch?.score || 0,
            category: item.matchFactors.categoryMatch?.score || 0
          },
          flags: item.confidenceScore < 50 ? ['low_confidence'] : []
        })
      }));
      
      for (let i = 0; i < validationDbData.length; i += batchSize) {
        const batch = validationDbData.slice(i, i + batchSize);
        await db.matchValidation.createMany({
          data: batch
        });
      }

      // Batch update lead statuses
      for (let i = 0; i < leadUpdates.length; i += batchSize) {
        const batch = leadUpdates.slice(i, i + batchSize);
        
        await Promise.all(
          batch.map(update =>
            db.lead.update({
              where: { id: update.id },
              data: { status: update.status }
            })
          )
        );
      }

      logger.info('Batch storage operations completed successfully', {
        enrichments: enrichmentData.length,
        validations: validationData.length,
        leadUpdates: leadUpdates.length
      });

    } catch (error) {
      logger.error('Batch storage operation failed', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Get performance metrics
   */
  public getPerformanceMetrics(): {
    currentRate: number;
    projectedHourlyRate: number;
    efficiency: number;
    memoryUsage: NodeJS.MemoryUsage;
    targetAchievement: number;
  } {
    const elapsedTime = (Date.now() - this.state.startTime.getTime()) / 1000;
    const currentRate = elapsedTime > 0 ? this.state.processedLeads / elapsedTime : 0;
    const projectedHourlyRate = Math.round(currentRate * 3600);
    const efficiency = Math.min((projectedHourlyRate / this.performanceConfig.targetLeadsPerHour) * 100, 100);
    const memoryUsage = process.memoryUsage();
    
    return {
      currentRate: Number(currentRate.toFixed(2)),
      projectedHourlyRate,
      efficiency: Number(efficiency.toFixed(1)),
      memoryUsage,
      targetAchievement: efficiency
    };
  }

  /**
   * Optimize processing based on real-time performance
   */
  private optimizeProcessingParameters(): void {
    const metrics = this.getPerformanceMetrics();
    
    // Dynamic adjustment based on performance
    if (metrics.projectedHourlyRate < 50) {
      // Too slow - reduce delays and increase concurrency
      this.config.requestDelayMin = Math.max(300, this.config.requestDelayMin - 100);
      this.config.requestDelayMax = Math.max(800, this.config.requestDelayMax - 200);
      this.performanceConfig.maxConcurrentLeads = Math.min(5, this.performanceConfig.maxConcurrentLeads + 1);
    } else if (metrics.projectedHourlyRate > 150) {
      // Too fast - might hit rate limits, increase delays slightly
      this.config.requestDelayMin = Math.min(1000, this.config.requestDelayMin + 50);
      this.config.requestDelayMax = Math.min(2000, this.config.requestDelayMax + 100);
    }
    
    logger.info('Processing parameters optimized', {
      projectedRate: metrics.projectedHourlyRate,
      newDelayRange: `${this.config.requestDelayMin}-${this.config.requestDelayMax}ms`,
      concurrentLeads: this.performanceConfig.maxConcurrentLeads
    });
  }
}