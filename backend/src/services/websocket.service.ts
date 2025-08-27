/**
 * WebSocket Service
 * Handles real-time progress updates and job notifications
 */

import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../utils/logger';
import { 
  WorkflowWebSocketEvent, 
  ProgressEvent, 
  ProcessingError,
  JobStatus,
  WorkflowStage
} from '../types/workflow.types';

interface ClientData {
  userId?: string;
  subscribedJobs: Set<number>;
  connectedAt: Date;
}

export class WebSocketService {
  private io: SocketIOServer;
  private clients: Map<string, ClientData> = new Map();
  private jobSubscriptions: Map<number, Set<string>> = new Map();

  constructor(server: HttpServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:5173",
        methods: ["GET", "POST"]
      },
      transports: ['websocket', 'polling']
    });

    this.setupEventHandlers();
    logger.info('WebSocket service initialized');
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      logger.info('Client connected', { socketId: socket.id });
      
      // Initialize client data
      this.clients.set(socket.id, {
        subscribedJobs: new Set(),
        connectedAt: new Date()
      });

      // Handle job subscription
      socket.on('subscribe_job', (jobId: number) => {
        this.subscribeToJob(socket.id, jobId);
        socket.join(`job_${jobId}`);
        logger.debug('Client subscribed to job', { socketId: socket.id, jobId });
      });

      // Handle job unsubscription
      socket.on('unsubscribe_job', (jobId: number) => {
        this.unsubscribeFromJob(socket.id, jobId);
        socket.leave(`job_${jobId}`);
        logger.debug('Client unsubscribed from job', { socketId: socket.id, jobId });
      });

      // Handle client disconnection
      socket.on('disconnect', (reason) => {
        logger.info('Client disconnected', { socketId: socket.id, reason });
        this.handleClientDisconnect(socket.id);
      });

      // Send welcome message
      socket.emit('connected', {
        message: 'Connected to Lead Enricher WebSocket',
        timestamp: new Date(),
        socketId: socket.id
      });
    });
  }

  private subscribeToJob(socketId: string, jobId: number): void {
    const client = this.clients.get(socketId);
    if (client) {
      client.subscribedJobs.add(jobId);
      
      // Add client to job subscription list
      if (!this.jobSubscriptions.has(jobId)) {
        this.jobSubscriptions.set(jobId, new Set());
      }
      this.jobSubscriptions.get(jobId)!.add(socketId);
    }
  }

  private unsubscribeFromJob(socketId: string, jobId: number): void {
    const client = this.clients.get(socketId);
    if (client) {
      client.subscribedJobs.delete(jobId);
      
      // Remove client from job subscription list
      const jobClients = this.jobSubscriptions.get(jobId);
      if (jobClients) {
        jobClients.delete(socketId);
        if (jobClients.size === 0) {
          this.jobSubscriptions.delete(jobId);
        }
      }
    }
  }

  private handleClientDisconnect(socketId: string): void {
    const client = this.clients.get(socketId);
    if (client) {
      // Remove from all job subscriptions
      for (const jobId of client.subscribedJobs) {
        const jobClients = this.jobSubscriptions.get(jobId);
        if (jobClients) {
          jobClients.delete(socketId);
          if (jobClients.size === 0) {
            this.jobSubscriptions.delete(jobId);
          }
        }
      }
      
      this.clients.delete(socketId);
    }
  }

  // Public methods for sending events

  public sendProgressUpdate(jobId: number, progress: ProgressEvent): void {
    const event: WorkflowWebSocketEvent = {
      type: 'progress_update',
      jobId,
      data: progress
    };

    this.io.to(`job_${jobId}`).emit('progress_update', event);
    
    logger.debug('Progress update sent', {
      jobId,
      stage: progress.stage,
      processedCount: progress.processedCount,
      totalCount: progress.totalCount,
      processingRate: progress.processingRate,
      estimatedTimeRemaining: progress.estimatedTimeRemaining,
      subscriberCount: this.getSubscriberCount(jobId)
    });
  }

  /**
   * Send detailed stage progress with sub-steps
   */
  public sendDetailedProgress(
    jobId: number, 
    stage: WorkflowStage, 
    subStage: string,
    progress: {
      current: number;
      total: number;
      details?: any;
      metrics?: any;
    }
  ): void {
    const event = {
      type: 'detailed_progress',
      jobId,
      stage,
      subStage,
      current: progress.current,
      total: progress.total,
      percentage: progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0,
      details: progress.details,
      metrics: progress.metrics,
      timestamp: new Date()
    };

    this.io.to(`job_${jobId}`).emit('detailed_progress', event);
    
    logger.debug('Detailed progress sent', {
      jobId,
      stage,
      subStage,
      percentage: event.percentage,
      subscriberCount: this.getSubscriberCount(jobId)
    });
  }

  /**
   * Send live processing metrics
   */
  public sendProcessingMetrics(jobId: number, metrics: {
    currentRate: number;
    projectedHourlyRate: number;
    efficiency: number;
    memoryUsage: NodeJS.MemoryUsage;
    queueDepth?: number;
    errorRate?: number;
    successRate?: number;
  }): void {
    const event = {
      type: 'processing_metrics',
      jobId,
      metrics: {
        ...metrics,
        memoryUsageMB: Math.round(metrics.memoryUsage.heapUsed / 1024 / 1024),
        heapUsedMB: Math.round(metrics.memoryUsage.heapUsed / 1024 / 1024),
        timestamp: new Date()
      }
    };

    this.io.to(`job_${jobId}`).emit('processing_metrics', event);
  }

  public sendErrorNotification(jobId: number, error: ProcessingError): void {
    const event: WorkflowWebSocketEvent = {
      type: 'error_notification',
      jobId,
      data: error
    };

    this.io.to(`job_${jobId}`).emit('error_notification', event);
    
    logger.debug('Error notification sent', {
      jobId,
      errorType: error.errorType,
      stage: error.stage,
      subscriberCount: this.getSubscriberCount(jobId)
    });
  }

  public sendJobStatusUpdate(jobId: number, status: JobStatus, stage?: WorkflowStage, message?: string): void {
    const event: WorkflowWebSocketEvent = {
      type: 'job_status',
      jobId,
      status,
      stage,
      message
    };

    this.io.to(`job_${jobId}`).emit('job_status', event);
    
    logger.debug('Job status update sent', {
      jobId,
      status,
      stage,
      subscriberCount: this.getSubscriberCount(jobId)
    });
  }

  public sendStageComplete(jobId: number, stage: WorkflowStage, results: { successCount: number; failureCount: number; duration: number }): void {
    const event: WorkflowWebSocketEvent = {
      type: 'stage_complete',
      jobId,
      stage,
      results
    };

    this.io.to(`job_${jobId}`).emit('stage_complete', event);
    
    logger.debug('Stage complete event sent', {
      jobId,
      stage,
      successCount: results.successCount,
      failureCount: results.failureCount,
      duration: results.duration,
      subscriberCount: this.getSubscriberCount(jobId)
    });
  }

  public broadcastSystemStatus(status: {
    activeJobs: number;
    queuedJobs: number;
    systemLoad: number;
  }): void {
    this.io.emit('system_status', {
      type: 'system_status',
      data: status,
      timestamp: new Date()
    });
  }

  // Utility methods

  public getConnectedClients(): number {
    return this.clients.size;
  }

  public getSubscriberCount(jobId: number): number {
    return this.jobSubscriptions.get(jobId)?.size || 0;
  }

  public getJobSubscribers(jobId: number): string[] {
    return Array.from(this.jobSubscriptions.get(jobId) || []);
  }

  public getAllJobSubscriptions(): { jobId: number; subscriberCount: number }[] {
    return Array.from(this.jobSubscriptions.entries()).map(([jobId, clients]) => ({
      jobId,
      subscriberCount: clients.size
    }));
  }

  /**
   * Send enrichment discovery notification
   */
  public sendEnrichmentDiscovered(jobId: number, leadId: number, platform: string, data: {
    businessName?: string;
    rating?: number;
    reviewCount?: number;
    confidence?: number;
  }): void {
    const event = {
      type: 'enrichment_discovered',
      jobId,
      leadId,
      platform,
      data: {
        ...data,
        timestamp: new Date()
      }
    };

    this.io.to(`job_${jobId}`).emit('enrichment_discovered', event);
    
    logger.debug('Enrichment discovery notification sent', {
      jobId,
      leadId,
      platform,
      businessName: data.businessName,
      confidence: data.confidence
    });
  }

  /**
   * Send match validation update
   */
  public sendMatchValidation(jobId: number, leadId: number, validation: {
    totalConfidence: number;
    phoneMatchScore?: number;
    nameMatchScore?: number;
    addressMatchScore?: number;
    requiresManualReview: boolean;
    confidenceLevel: 'high' | 'medium' | 'low' | 'manual_review';
  }): void {
    const event = {
      type: 'match_validation',
      jobId,
      leadId,
      validation: {
        ...validation,
        timestamp: new Date()
      }
    };

    this.io.to(`job_${jobId}`).emit('match_validation', event);
  }

  /**
   * Send real-time statistics update
   */
  public sendStatisticsUpdate(jobId: number, stats: {
    totalProcessed: number;
    googleMatches: number;
    yelpMatches: number;
    highConfidenceMatches: number;
    manualReviewRequired: number;
    averageConfidence: number;
    processingRate: number;
    estimatedCompletion: Date;
  }): void {
    const event = {
      type: 'statistics_update',
      jobId,
      stats: {
        ...stats,
        timestamp: new Date()
      }
    };

    this.io.to(`job_${jobId}`).emit('statistics_update', event);
  }

  // Batch progress updates (for performance)
  public sendBatchProgressUpdate(updates: { jobId: number; progress: ProgressEvent }[]): void {
    const batchedByJob = new Map<number, ProgressEvent[]>();
    
    for (const update of updates) {
      if (!batchedByJob.has(update.jobId)) {
        batchedByJob.set(update.jobId, []);
      }
      batchedByJob.get(update.jobId)!.push(update.progress);
    }

    for (const [jobId, progressList] of batchedByJob) {
      const latestProgress = progressList[progressList.length - 1]; // Send only the latest
      this.sendProgressUpdate(jobId, latestProgress);
    }
  }

  /**
   * Send throttled updates to prevent overwhelming the client
   */
  private progressUpdateThrottle = new Map<number, { lastUpdate: number; pendingUpdate?: ProgressEvent }>();

  public sendThrottledProgressUpdate(jobId: number, progress: ProgressEvent, throttleMs: number = 500): void {
    const now = Date.now();
    const throttleInfo = this.progressUpdateThrottle.get(jobId);

    if (!throttleInfo || now - throttleInfo.lastUpdate >= throttleMs) {
      // Send immediately
      this.sendProgressUpdate(jobId, progress);
      this.progressUpdateThrottle.set(jobId, { lastUpdate: now });
    } else {
      // Store pending update
      this.progressUpdateThrottle.set(jobId, {
        ...throttleInfo,
        pendingUpdate: progress
      });

      // Schedule delayed send
      setTimeout(() => {
        const currentThrottle = this.progressUpdateThrottle.get(jobId);
        if (currentThrottle?.pendingUpdate) {
          this.sendProgressUpdate(jobId, currentThrottle.pendingUpdate);
          this.progressUpdateThrottle.set(jobId, { lastUpdate: Date.now() });
        }
      }, throttleMs - (now - throttleInfo.lastUpdate));
    }
  }

  // Health check
  public getServiceHealth(): {
    status: 'healthy' | 'degraded' | 'unhealthy';
    connectedClients: number;
    activeSubscriptions: number;
    uptime: number;
  } {
    const connectedClients = this.getConnectedClients();
    const activeSubscriptions = this.jobSubscriptions.size;
    
    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    
    if (connectedClients === 0 && activeSubscriptions > 0) {
      status = 'degraded'; // Subscriptions exist but no clients
    }
    
    if (!this.io || !this.io.engine) {
      status = 'unhealthy';
    }

    return {
      status,
      connectedClients,
      activeSubscriptions,
      uptime: process.uptime()
    };
  }

  // Graceful shutdown
  public async shutdown(): Promise<void> {
    logger.info('Shutting down WebSocket service');
    
    // Notify all clients of shutdown
    this.io.emit('server_shutdown', {
      message: 'Server is shutting down',
      timestamp: new Date()
    });

    // Give clients time to handle the shutdown message
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Close all connections
    this.io.close();
    
    // Clear internal state
    this.clients.clear();
    this.jobSubscriptions.clear();
    
    logger.info('WebSocket service shutdown complete');
  }
}

// Singleton instance
let webSocketService: WebSocketService | null = null;

export function initializeWebSocketService(server: HttpServer): WebSocketService {
  if (!webSocketService) {
    webSocketService = new WebSocketService(server);
  }
  return webSocketService;
}

export function getWebSocketService(): WebSocketService {
  if (!webSocketService) {
    throw new Error('WebSocket service not initialized. Call initializeWebSocketService first.');
  }
  return webSocketService;
}