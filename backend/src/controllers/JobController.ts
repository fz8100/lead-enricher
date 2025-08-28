/**
 * Job Controller - Handles CSV upload and job management
 */

import { Request, Response } from 'express';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs/promises';
import { PrismaClient } from '@prisma/client';

import { AppError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';
import { JobProcessorService } from '../services/job-processor.service';
import { JobService } from '../services/JobService';
import { ExportService } from '../services/export.service';
import { getWebSocketService } from '../services/websocket.service';
import {
  JobListResponse,
  JobProgressResponse,
  JobStatsResponse,
  JobStatus
} from '../types/index';

// Multer configuration for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'temp');
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || path.extname(file.originalname).toLowerCase() === '.csv') {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

export class JobController {
  private prisma: PrismaClient;
  private jobProcessor: JobProcessorService;
  private jobService: JobService;
  private exportService: ExportService;
  public upload = upload.single('file');

  constructor() {
    this.prisma = new PrismaClient();
    this.jobProcessor = new JobProcessorService();
    this.jobService = new JobService();
    this.exportService = new ExportService();
    
    // Initialize WebSocket service after construction
    setImmediate(() => {
      try {
        const webSocketService = getWebSocketService();
        this.jobProcessor.setWebSocketService(webSocketService);
      } catch (error) {
        logger.warn('WebSocket service not yet available for JobProcessor', {
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    });
  }

  // POST /api/jobs - Upload CSV and create job
  public createJob = async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        throw new AppError('No CSV file uploaded', 400);
      }

      logger.info('Creating new job', {
        filename: file.originalname,
        size: file.size,
        mimetype: file.mimetype
      });

      // Validate file type
      if (!file.originalname.toLowerCase().endsWith('.csv')) {
        // Clean up uploaded file
        await fs.unlink(file.path).catch(() => {});
        throw new AppError('File must be a CSV file', 400);
      }

      // Parse and store CSV data
      const jobId = await this.jobService.parseAndStoreCSV(
        file.originalname,
        file.path
      );

      // Clean up uploaded file
      await fs.unlink(file.path).catch((error) => {
        logger.warn('Failed to cleanup uploaded file', { path: file.path, error });
      });

      // Get job details
      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Failed to create job', 500);
      }

      // Start processing asynchronously
      setImmediate(() => {
        this.jobProcessor.processJob(jobId).catch((error) => {
          logger.error('Job processing failed', {
            jobId,
            error: error instanceof Error ? error.message : String(error)
          });
        });
      });

      const response = {
        success: true,
        jobId: job.id,
        data: {
          id: job.id,
          filename: job.filename,
          status: job.status as JobStatus,
          totalRecords: job.totalRecords,
          processedRecords: job.processedRecords,
          successfulMatches: job.successfulMatches,
          failedMatches: job.failedMatches,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt
        },
        message: 'Job created successfully and processing started'
      };

      res.status(201).json(response);

    } catch (error) {
      // Clean up file if it exists
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => {});
      }

      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          error: error.message
        });
      } else {
        logger.error('Job creation failed', {
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          success: false,
          error: 'Failed to create job'
        });
      }
    }
  };

  // GET /api/jobs - List all jobs
  public listJobs = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = Math.min(parseInt(req.query.pageSize as string) || 20, 100);
      const sortBy = (req.query.sortBy as string) || 'createdAt';
      const sortOrder = (req.query.sortOrder as string) === 'asc' ? 'asc' : 'desc';
      const status = req.query.status as JobStatus;

      logger.info('Listing jobs', {
        page,
        pageSize,
        sortBy,
        sortOrder,
        status
      });

      // Build filter conditions
      const where: Record<string, string | Date | number> = {};
      if (status && ['PENDING', 'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'FAILED'].includes(status)) {
        where.status = status;
      }

      // Get total count
      const total = await this.prisma.job.count({ where });

      // Get jobs with pagination
      const jobs = await this.prisma.job.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          filename: true,
          status: true,
          totalRecords: true,
          processedRecords: true,
          successfulMatches: true,
          failedMatches: true,
          createdAt: true,
          updatedAt: true
        }
      });

      const response: JobListResponse = {
        jobs: jobs.map(job => ({
          id: job.id,
          filename: job.filename,
          status: job.status as JobStatus,
          totalRecords: job.totalRecords,
          processedRecords: job.processedRecords,
          successfulMatches: job.successfulMatches,
          failedMatches: job.failedMatches,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt
        })),
        total,
        page,
        pageSize
      };

      res.json(response);

    } catch (error) {
      logger.error('Failed to list jobs', {
        error: error instanceof Error ? error.message : String(error)
      });
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve jobs'
      });
    }
  };

  // GET /api/jobs/:id - Get job details
  public getJob = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Getting job details', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId },
        include: {
          leads: {
            select: {
              id: true,
              organizationName: true,
              status: true,
              enrichments: {
                select: {
                  platform: true,
                  rating: true,
                  reviewCount: true,
                  confidenceScore: true
                }
              }
            },
            take: 10 // Limit for performance
          }
        }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      const response = {
        job: {
          id: job.id,
          filename: job.filename,
          status: job.status as JobStatus,
          totalRecords: job.totalRecords,
          processedRecords: job.processedRecords,
          successfulMatches: job.successfulMatches,
          failedMatches: job.failedMatches,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt
        },
        leads: job.leads,
        summary: {
          successRate: job.totalRecords > 0 ? Math.round((job.successfulMatches / job.totalRecords) * 100) : 0,
          errorRate: job.totalRecords > 0 ? Math.round((job.failedMatches / job.totalRecords) * 100) : 0,
          completionRate: job.totalRecords > 0 ? Math.round((job.processedRecords / job.totalRecords) * 100) : 0
        }
      };

      res.json(response);

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to get job details', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to retrieve job details'
        });
      }
    }
  };

  // POST /api/jobs/:id/pause - Pause job
  public pauseJob = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Pausing job', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      if (job.status !== 'IN_PROGRESS') {
        throw new AppError('Job is not in progress', 400);
      }

      await this.prisma.job.update({
        where: { id: jobId },
        data: { status: 'PAUSED' }
      });

      res.json({ message: 'Job paused successfully' });

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to pause job', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to pause job'
        });
      }
    }
  };

  // POST /api/jobs/:id/resume - Resume job
  public resumeJob = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Resuming job', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      if (job.status !== 'PAUSED') {
        throw new AppError('Job is not paused', 400);
      }

      await this.prisma.job.update({
        where: { id: jobId },
        data: { status: 'IN_PROGRESS' }
      });

      // Resume processing
      setImmediate(() => {
        this.jobProcessor.processJob(jobId).catch((error) => {
          logger.error('Job processing failed on resume', {
            jobId,
            error: error instanceof Error ? error.message : String(error)
          });
        });
      });

      res.json({ message: 'Job resumed successfully' });

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to resume job', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to resume job'
        });
      }
    }
  };

  // DELETE /api/jobs/:id - Delete job
  public deleteJob = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Deleting job', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      // Delete job and all related data (cascaded by Prisma)
      await this.prisma.job.delete({
        where: { id: jobId }
      });

      res.json({ message: 'Job deleted successfully' });

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to delete job', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to delete job'
        });
      }
    }
  };

  // GET /api/jobs/:id/progress - Get progress
  public getProgress = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Getting job progress', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId },
        include: {
          _count: {
            select: {
              leads: {
                where: {
                  status: 'COMPLETED'
                }
              }
            }
          }
        }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      // Calculate average confidence
      const matchValidations = await this.prisma.matchValidation.findMany({
        where: {
          lead: {
            jobId
          }
        }
      });

      const averageConfidence = matchValidations.length > 0 
        ? Math.round(matchValidations.reduce((sum, v) => sum + v.totalConfidence, 0) / matchValidations.length)
        : 0;

      const response: JobProgressResponse = {
        jobId,
        status: job.status as JobStatus,
        progress: {
          processedRecords: job.processedRecords,
          totalRecords: job.totalRecords,
          percentage: job.totalRecords > 0 ? Math.round((job.processedRecords / job.totalRecords) * 100) : 0,
          successfulMatches: job.successfulMatches,
          failedMatches: job.failedMatches,
          averageConfidence,
          currentLead: undefined, // Would need real-time tracking for this
          estimatedTimeRemaining: undefined
        },
        lastUpdated: job.updatedAt
      };

      res.json(response);

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to get job progress', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to retrieve job progress'
        });
      }
    }
  };

  // GET /api/jobs/:id/logs - Get logs
  public getLogs = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      const page = parseInt(req.query.page as string) || 1;
      const pageSize = Math.min(parseInt(req.query.pageSize as string) || 50, 200);
      const level = req.query.level as string;

      logger.info('Getting job logs', { jobId, page, pageSize, level });

      // Build filter conditions
      const where: Record<string, string | number> = { jobId };
      if (level && ['INFO', 'WARN', 'ERROR', 'DEBUG'].includes(level)) {
        where.level = level;
      }

      const logs = await this.prisma.log.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          level: true,
          message: true,
          details: true,
          timestamp: true,
          leadId: true
        }
      });

      const total = await this.prisma.log.count({ where });

      res.json({
        logs,
        total,
        page,
        pageSize
      });

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to get job logs', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to retrieve job logs'
        });
      }
    }
  };

  // GET /api/jobs/:id/stats - Get stats
  public getStats = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Getting job stats', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      // Get enrichment stats by platform
      const enrichmentStats = await this.prisma.enrichment.groupBy({
        by: ['platform'],
        where: {
          lead: {
            jobId
          }
        },
        _count: {
          id: true
        },
        _avg: {
          confidenceScore: true
        }
      });

      // Get confidence distribution
      const matchValidations = await this.prisma.matchValidation.findMany({
        where: {
          lead: {
            jobId
          }
        },
        select: {
          totalConfidence: true,
          requiresManualReview: true
        }
      });

      const confidenceDistribution = {
        high: matchValidations.filter(v => v.totalConfidence >= 85).length,
        medium: matchValidations.filter(v => v.totalConfidence >= 70 && v.totalConfidence < 85).length,
        low: matchValidations.filter(v => v.totalConfidence >= 50 && v.totalConfidence < 70).length,
        manualReview: matchValidations.filter(v => v.requiresManualReview).length
      };

      const googleStats = enrichmentStats.find(s => s.platform === 'GOOGLE');
      const yelpStats = enrichmentStats.find(s => s.platform === 'YELP');

      const response: JobStatsResponse = {
        jobId,
        accuracy: {
          overallSuccessRate: job.totalRecords > 0 ? Math.round((job.successfulMatches / job.totalRecords) * 100) : 0,
          highConfidenceMatches: confidenceDistribution.high,
          mediumConfidenceMatches: confidenceDistribution.medium,
          lowConfidenceMatches: confidenceDistribution.low,
          manualReviewRequired: confidenceDistribution.manualReview
        },
        platform: {
          googleSuccessRate: googleStats ? Math.round((googleStats._count.id / job.totalRecords) * 100) : 0,
          yelpSuccessRate: yelpStats ? Math.round((yelpStats._count.id / job.totalRecords) * 100) : 0,
          bothPlatformsFound: 0 // Would need more complex query
        },
        performance: {
          averageProcessingTime: 0, // Would need timing data
          requestsPerMinute: 0, // Would need timing data
          errorRate: job.totalRecords > 0 ? Math.round((job.failedMatches / job.totalRecords) * 100) : 0
        }
      };

      res.json(response);

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to get job stats', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to retrieve job statistics'
        });
      }
    }
  };

  // GET /api/jobs/:id/export - Export results
  public exportResults = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Exporting job results', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      // Generate export using the export service
      const exportResult = await this.exportService.exportJobResults(jobId, {
        includeOriginalColumns: true,
        includeEnrichmentColumns: true,
        includeMetadataColumns: true,
        format: 'csv'
      });

      // Set headers for CSV download
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exportResult.filename}"`);
      res.setHeader('Content-Length', Buffer.byteLength(exportResult.csvContent, 'utf8'));

      logger.info('Job results exported successfully', {
        jobId,
        filename: exportResult.filename,
        totalRecords: exportResult.totalRecords,
        enrichedRecords: exportResult.enrichedRecords
      });

      res.send(exportResult.csvContent);

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to export results', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to export results'
        });
      }
    }
  };

  // POST /api/jobs/:id/start - Manually start job processing (for testing)
  public startJobProcessing = async (req: Request, res: Response): Promise<void> => {
    try {
      const jobId = parseInt(req.params.id);
      if (isNaN(jobId)) {
        throw new AppError('Invalid job ID', 400);
      }

      logger.info('Manually starting job processing', { jobId });

      const job = await this.prisma.job.findUnique({
        where: { id: jobId }
      });

      if (!job) {
        throw new AppError('Job not found', 404);
      }

      if (job.status !== 'PENDING') {
        throw new AppError('Job is not in pending status', 400);
      }

      // Ensure WebSocket service is connected
      try {
        const webSocketService = getWebSocketService();
        this.jobProcessor.setWebSocketService(webSocketService);
        logger.info('WebSocket service connected to job processor', { jobId });
      } catch (error) {
        logger.error('Failed to connect WebSocket service', {
          jobId,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }

      // Start processing
      setImmediate(() => {
        this.jobProcessor.processJob(jobId).catch((error) => {
          logger.error('Job processing failed', {
            jobId,
            error: error instanceof Error ? error.message : String(error)
          });
        });
      });

      res.json({ 
        message: 'Job processing started successfully',
        jobId: jobId
      });

    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          error: error.name,
          message: error.message
        });
      } else {
        logger.error('Failed to start job processing', {
          jobId: req.params.id,
          error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to start job processing'
        });
      }
    }
  };

  /**
   * Cleanup method
   */
  public async cleanup(): Promise<void> {
    await this.prisma.$disconnect();
  }
}