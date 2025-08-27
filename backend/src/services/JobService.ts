/**
 * Job Service - Business logic for job management
 * Handles CSV processing, job creation, and status management
 */

import { logger } from '../utils/logger';
import { db } from '../models/database';
import { CSVParser } from '../utils/csvParser';
import { JobProcessorService } from './job-processor.service';
import { ExportService } from './export.service';
import { Job, Lead, ApolloLeadData, JobStatus } from '../types';
import fs from 'fs/promises';

export class JobService {
  private jobProcessor: JobProcessorService;
  private exportService: ExportService;

  constructor() {
    this.jobProcessor = new JobProcessorService();
    this.exportService = new ExportService();
    logger.info('JobService initialized');
  }

  // Parse and validate Apollo CSV data
  public async parseApolloCSV(csvData: string): Promise<ApolloLeadData[]> {
    logger.info('Parsing Apollo CSV data');
    
    const parseResult = await CSVParser.parseApolloCSV(csvData);
    
    if (!parseResult.success) {
      throw new Error(`CSV parsing failed: ${parseResult.errors.join(', ')}`);
    }

    logger.info('Apollo CSV parsed successfully', {
      totalRows: parseResult.totalRows,
      validRows: parseResult.validRows,
      errorCount: parseResult.errors.length
    });

    return parseResult.data;
  }

  // Create new job from uploaded CSV file
  public async parseAndStoreCSV(filename: string, filepath: string): Promise<number> {
    logger.info('Creating job from CSV file', { filename, filepath });
    
    try {
      // Read CSV file
      const csvContent = await fs.readFile(filepath, 'utf-8');
      
      // Parse CSV data
      const apolloData = await this.parseApolloCSV(csvContent);
      
      if (apolloData.length === 0) {
        throw new Error('No valid leads found in CSV file');
      }

      // Create job record
      const job = await db.job.create({
        data: {
          filename,
          status: 'PENDING',
          totalRecords: apolloData.length,
          processedRecords: 0,
          successfulMatches: 0,
          failedMatches: 0
        }
      });

      // Create lead records
      const leadPromises = apolloData.map(async (data) => {
        return db.lead.create({
          data: {
            jobId: job.id,
            industry: data.industry,
            firstName: data.first_name,
            lastName: data.last_name,
            name: data.name,
            organizationPhone: data.organization_phone,
            personalEmail: data.personal_email,
            email: data.email,
            estimatedNumEmployees: data.estimated_num_employees,
            title: data.title,
            city: data.city,
            organizationName: data.organization_name,
            organizationMarketCap: data.organization_market_cap,
            organizationAnnualRevenue: data.organization_annual_revenue,
            organizationCountry: data.organization_country || 'United States',
            organizationPostalCode: data.organization_postal_code,
            organizationState: data.organization_state,
            seniority: data.seniority,
            originalData: JSON.stringify(data),
            status: 'PENDING'
          }
        });
      });

      await Promise.all(leadPromises);

      logger.info('Job created successfully', {
        jobId: job.id,
        totalRecords: job.totalRecords,
        filename: job.filename
      });

      return job.id;

    } catch (error) {
      logger.error('Failed to create job from CSV', {
        filename,
        filepath,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  // Start job processing
  public async processJob(jobId: number): Promise<void> {
    logger.info('Starting job processing', { jobId });
    
    try {
      await this.jobProcessor.processJob(jobId);
    } catch (error) {
      logger.error('Job processing failed', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  // Get job progress statistics
  public async getJobProgress(jobId: number): Promise<any> {
    logger.info('Getting job progress', { jobId });

    const job = await db.job.findUnique({
      where: { id: jobId },
      include: {
        leads: {
          include: {
            enrichments: {
              select: {
                platform: true,
                confidenceScore: true
              }
            },
            matchValidations: {
              select: {
                totalConfidence: true
              }
            }
          }
        }
      }
    });

    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    // Calculate progress statistics
    const processedLeads = job.leads.filter(lead => 
      lead.status === 'COMPLETED' || lead.status === 'FAILED').length;
    const enrichedLeads = job.leads.filter(lead => 
      lead.enrichments.length > 0).length;
    
    const percentage = job.totalRecords > 0 
      ? Math.round((processedLeads / job.totalRecords) * 100)
      : 0;

    const averageConfidence = job.leads.length > 0
      ? job.leads.reduce((sum, lead) => {
          const validations = lead.matchValidations;
          const avgLeadConfidence = validations.length > 0
            ? validations.reduce((vSum, v) => vSum + v.totalConfidence, 0) / validations.length
            : 0;
          return sum + avgLeadConfidence;
        }, 0) / job.leads.length
      : 0;

    return {
      jobId,
      status: job.status,
      totalRecords: job.totalRecords,
      processedRecords: processedLeads,
      enrichedRecords: enrichedLeads,
      percentage,
      averageConfidence: Math.round(averageConfidence),
      lastUpdated: job.updatedAt
    };
  }

  // Export enriched results as CSV
  public async exportResults(jobId: number): Promise<{
    csvContent: string;
    filename: string;
    totalRecords: number;
    enrichedRecords: number;
  }> {
    logger.info('Exporting job results', { jobId });
    
    try {
      return await this.exportService.exportJobResults(jobId, {
        includeOriginalColumns: true,
        includeEnrichmentColumns: true,
        includeMetadataColumns: true,
        format: 'csv'
      });
    } catch (error) {
      logger.error('Failed to export job results', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  // Get job by ID
  public async getJob(jobId: number): Promise<Job | null> {
    const job = await db.job.findUnique({
      where: { id: jobId }
    });

    return job as Job | null;
  }

  // List jobs with pagination
  public async listJobs(params: {
    page: number;
    pageSize: number;
    status?: JobStatus;
  }): Promise<{
    jobs: Job[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { page, pageSize, status } = params;
    const skip = (page - 1) * pageSize;
    const where = status ? { status } : {};

    const [jobs, total] = await Promise.all([
      db.job.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' }
      }),
      db.job.count({ where })
    ]);

    return {
      jobs: jobs as Job[],
      total,
      page,
      pageSize
    };
  }

  // Pause job
  public async pauseJob(jobId: number): Promise<void> {
    logger.info('Pausing job', { jobId });

    const job = await db.job.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    if (job.status !== 'IN_PROGRESS') {
      throw new Error(`Job ${jobId} is not in progress (status: ${job.status})`);
    }

    await db.job.update({
      where: { id: jobId },
      data: { 
        status: 'PAUSED',
        updatedAt: new Date()
      }
    });
  }

  // Resume job
  public async resumeJob(jobId: number): Promise<void> {
    logger.info('Resuming job', { jobId });

    const job = await db.job.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    if (job.status !== 'PAUSED') {
      throw new Error(`Job ${jobId} is not paused (status: ${job.status})`);
    }

    await db.job.update({
      where: { id: jobId },
      data: { 
        status: 'IN_PROGRESS',
        updatedAt: new Date()
      }
    });

    // Resume processing
    this.jobProcessor.processJob(jobId).catch(error => {
      logger.error('Job processing failed on resume', {
        jobId,
        error: error.message
      });
    });
  }

  // Delete job and cleanup data
  public async deleteJob(jobId: number): Promise<void> {
    logger.info('Deleting job', { jobId });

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

    if (job.status === 'IN_PROGRESS') {
      throw new Error('Cannot delete job while it is being processed. Please pause the job first.');
    }

    // Delete job and all related data (cascade delete handled by Prisma schema)
    await db.job.delete({
      where: { id: jobId }
    });

    logger.info('Job deleted successfully', {
      jobId,
      leadsDeleted: job.leads.length,
      enrichmentsDeleted: job.leads.reduce((sum, lead) => sum + lead.enrichments.length, 0)
    });
  }

  // Cleanup method
  public async cleanup(): Promise<void> {
    logger.info('Cleaning up JobService');
    // Any cleanup needed for the services
  }
}