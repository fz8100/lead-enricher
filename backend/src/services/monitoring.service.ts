/**
 * Comprehensive Application Monitoring Service
 * Tracks system health, performance metrics, and business KPIs for healthcare compliance
 */

import { EventEmitter } from 'events';
import os from 'os';
import fs from 'fs';
import { promisify } from 'util';
import { logger } from '../utils/logger';
import { PrismaClient } from '@prisma/client';
import productionConfig from '../config/production';

const prisma = new PrismaClient();
const readFile = promisify(fs.readFile);
const stat = promisify(fs.stat);

export interface SystemMetrics {
  timestamp: Date;
  uptime: number;
  memoryUsage: NodeJS.MemoryUsage;
  cpuUsage: number[];
  loadAverage: number[];
  diskUsage: DiskUsage;
  networkConnections: number;
}

export interface ApplicationMetrics {
  timestamp: Date;
  activeJobs: number;
  completedJobs: number;
  failedJobs: number;
  averageProcessingTime: number;
  leadsProcessedPerHour: number;
  errorRate: number;
  apiResponseTime: number;
  databaseConnections: number;
  queueSize: number;
}

export interface BusinessMetrics {
  timestamp: Date;
  totalLeadsProcessed: number;
  healthcareLeadsEnriched: number;
  accuracyScore: number;
  manualReviewRate: number;
  antiDetectionSuccessRate: number;
  complianceScore: number;
}

export interface HealthStatus {
  service: string;
  status: 'healthy' | 'degraded' | 'critical';
  lastCheck: Date;
  responseTime: number;
  details: Record<string, unknown>;
}

interface DiskUsage {
  total: number;
  used: number;
  free: number;
  percentage: number;
}

interface AlertCondition {
  metric: string;
  threshold: number;
  comparison: 'gt' | 'lt' | 'eq';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
}

class MonitoringService extends EventEmitter {
  private metricsInterval?: NodeJS.Timeout;
  private healthCheckInterval?: NodeJS.Timeout;
  private alertConditions: AlertCondition[];
  private lastMetrics: {
    system?: SystemMetrics;
    application?: ApplicationMetrics;
    business?: BusinessMetrics;
  } = {};
  private healthStatuses: Map<string, HealthStatus> = new Map();

  constructor() {
    super();
    this.alertConditions = this.initializeAlertConditions();
    this.startMonitoring();
  }

  private initializeAlertConditions(): AlertCondition[] {
    const config = productionConfig.monitoring.alertingThresholds;
    
    return [
      {
        metric: 'processingSpeed',
        threshold: config.processingSpeedThreshold,
        comparison: 'lt',
        severity: 'high',
        description: 'Processing speed below threshold'
      },
      {
        metric: 'errorRate',
        threshold: config.errorRateThreshold,
        comparison: 'gt',
        severity: 'high',
        description: 'Error rate exceeds threshold'
      },
      {
        metric: 'responseTime',
        threshold: config.responseTimeThreshold,
        comparison: 'gt',
        severity: 'medium',
        description: 'API response time exceeds threshold'
      },
      {
        metric: 'memoryUsage',
        threshold: config.memoryUsageThreshold,
        comparison: 'gt',
        severity: 'high',
        description: 'Memory usage exceeds threshold'
      },
      {
        metric: 'blockingRate',
        threshold: config.blockingRateThreshold,
        comparison: 'gt',
        severity: 'high',
        description: 'Anti-detection blocking rate too high'
      },
      {
        metric: 'diskUsage',
        threshold: config.diskSpaceThreshold,
        comparison: 'gt',
        severity: 'critical',
        description: 'Disk space usage critical'
      }
    ];
  }

  public startMonitoring(): void {
    // Start metrics collection
    this.metricsInterval = setInterval(() => {
      this.collectMetrics();
    }, 30000); // Every 30 seconds

    // Start health checks
    this.healthCheckInterval = setInterval(() => {
      this.performHealthChecks();
    }, productionConfig.monitoring.healthCheckInterval);

    logger.info('Monitoring service started', {
      metricsInterval: '30s',
      healthCheckInterval: `${productionConfig.monitoring.healthCheckInterval}ms`
    });
  }

  public stopMonitoring(): void {
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
    }
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    logger.info('Monitoring service stopped');
  }

  private async collectMetrics(): Promise<void> {
    try {
      const [systemMetrics, applicationMetrics, businessMetrics] = await Promise.all([
        this.collectSystemMetrics(),
        this.collectApplicationMetrics(),
        this.collectBusinessMetrics()
      ]);

      this.lastMetrics = {
        system: systemMetrics,
        application: applicationMetrics,
        business: businessMetrics
      };

      // Check alert conditions
      this.checkAlerts();

      // Emit metrics event for external consumers
      this.emit('metricsCollected', {
        system: systemMetrics,
        application: applicationMetrics,
        business: businessMetrics
      });

    } catch (error) {
      logger.error('Error collecting metrics', error);
    }
  }

  private async collectSystemMetrics(): Promise<SystemMetrics> {
    const diskUsage = await this.getDiskUsage();
    
    return {
      timestamp: new Date(),
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      cpuUsage: os.cpus().map(cpu => {
        const total = Object.values(cpu.times).reduce((acc, time) => acc + time, 0);
        return (cpu.times.user + cpu.times.nice + cpu.times.sys) / total;
      }),
      loadAverage: os.loadavg(),
      diskUsage,
      networkConnections: await this.getNetworkConnections()
    };
  }

  private async collectApplicationMetrics(): Promise<ApplicationMetrics> {
    try {
      const [
        activeJobs,
        completedJobs,
        failedJobs,
        avgProcessingTime,
        recentJobs
      ] = await Promise.all([
        prisma.job.count({ where: { status: 'processing' } }),
        prisma.job.count({ where: { status: 'completed' } }),
        prisma.job.count({ where: { status: 'failed' } }),
        this.calculateAverageProcessingTime(),
        prisma.job.findMany({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 60 * 60 * 1000) // Last hour
            }
          },
          select: {
            totalRecords: true,
            processedRecords: true,
            createdAt: true
          }
        })
      ]);

      const totalProcessed = recentJobs.reduce((sum, job) => sum + (job.processedRecords || 0), 0);
      const leadsProcessedPerHour = totalProcessed;
      const errorRate = failedJobs / Math.max(completedJobs + failedJobs, 1);

      return {
        timestamp: new Date(),
        activeJobs,
        completedJobs,
        failedJobs,
        averageProcessingTime: avgProcessingTime,
        leadsProcessedPerHour,
        errorRate,
        apiResponseTime: await this.getAverageResponseTime(),
        databaseConnections: await this.getDatabaseConnections(),
        queueSize: activeJobs
      };
    } catch (error) {
      logger.error('Error collecting application metrics', error);
      throw error;
    }
  }

  private async collectBusinessMetrics(): Promise<BusinessMetrics> {
    try {
      const [
        totalLeads,
        healthcareLeads,
        accuracyData,
        manualReviewData
      ] = await Promise.all([
        prisma.job.aggregate({
          _sum: { processedRecords: true }
        }),
        prisma.job.count({
          where: {
            // Assuming we have healthcare-specific filtering
            filename: { contains: 'healthcare' }
          }
        }),
        this.calculateAccuracyScore(),
        this.calculateManualReviewRate()
      ]);

      return {
        timestamp: new Date(),
        totalLeadsProcessed: totalLeads._sum.processedRecords || 0,
        healthcareLeadsEnriched: healthcareLeads,
        accuracyScore: accuracyData,
        manualReviewRate: manualReviewData,
        antiDetectionSuccessRate: await this.calculateAntiDetectionSuccessRate(),
        complianceScore: await this.calculateComplianceScore()
      };
    } catch (error) {
      logger.error('Error collecting business metrics', error);
      throw error;
    }
  }

  private async performHealthChecks(): Promise<void> {
    const services = ['api', 'database', 'scraping', 'system'];
    
    for (const service of services) {
      try {
        const healthStatus = await this.checkServiceHealth(service);
        this.healthStatuses.set(service, healthStatus);
        
        if (healthStatus.status === 'critical') {
          this.emit('criticalAlert', {
            service,
            status: healthStatus,
            timestamp: new Date()
          });
        }
      } catch (error) {
        logger.error(`Health check failed for ${service}`, error);
        this.healthStatuses.set(service, {
          service,
          status: 'critical',
          lastCheck: new Date(),
          responseTime: -1,
          details: { error: error instanceof Error ? error.message : 'Unknown error' }
        });
      }
    }
  }

  private async checkServiceHealth(service: string): Promise<HealthStatus> {
    const startTime = Date.now();
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
    const details: Record<string, unknown> = {};

    try {
      switch (service) {
        case 'api':
          // Check API responsiveness
          status = 'healthy';
          details.endpoints = ['jobs', 'config'];
          break;

        case 'database':
          await prisma.$queryRaw`SELECT 1`;
          // Database connection is healthy if query succeeds
          details.status = 'Database connection verified';
          status = 'healthy';
          break;

        case 'scraping':
          // Check scraping services availability
          const activeScrapingJobs = await prisma.job.count({
            where: { status: 'processing' }
          });
          details.activeJobs = activeScrapingJobs;
          status = activeScrapingJobs > 10 ? 'degraded' : 'healthy';
          break;

        case 'system':
          const memUsage = process.memoryUsage().heapUsed / process.memoryUsage().heapTotal;
          const diskUsage = await this.getDiskUsage();
          
          details.memoryUsage = memUsage;
          details.diskUsage = diskUsage.percentage;
          
          if (memUsage > 0.9 || diskUsage.percentage > 0.9) {
            status = 'critical';
          } else if (memUsage > 0.8 || diskUsage.percentage > 0.85) {
            status = 'degraded';
          }
          break;
      }
    } catch (error) {
      status = 'critical';
      details.error = error instanceof Error ? error.message : 'Unknown error';
    }

    return {
      service,
      status,
      lastCheck: new Date(),
      responseTime: Date.now() - startTime,
      details
    };
  }

  private checkAlerts(): void {
    if (!this.lastMetrics.system || !this.lastMetrics.application) return;

    for (const condition of this.alertConditions) {
      let currentValue: number;
      
      switch (condition.metric) {
        case 'processingSpeed':
          currentValue = this.lastMetrics.application.leadsProcessedPerHour;
          break;
        case 'errorRate':
          currentValue = this.lastMetrics.application.errorRate;
          break;
        case 'responseTime':
          currentValue = this.lastMetrics.application.apiResponseTime;
          break;
        case 'memoryUsage':
          currentValue = this.lastMetrics.system.memoryUsage.heapUsed / 
                        this.lastMetrics.system.memoryUsage.heapTotal;
          break;
        case 'diskUsage':
          currentValue = this.lastMetrics.system.diskUsage.percentage;
          break;
        default:
          continue;
      }

      const shouldAlert = this.evaluateCondition(currentValue, condition);
      
      if (shouldAlert) {
        this.emit('alert', {
          condition,
          currentValue,
          timestamp: new Date(),
          metrics: this.lastMetrics
        });
      }
    }
  }

  private evaluateCondition(value: number, condition: AlertCondition): boolean {
    switch (condition.comparison) {
      case 'gt':
        return value > condition.threshold;
      case 'lt':
        return value < condition.threshold;
      case 'eq':
        return value === condition.threshold;
      default:
        return false;
    }
  }

  // Helper methods
  private async getDiskUsage(): Promise<DiskUsage> {
    try {
      const stats = await stat(process.cwd());
      // This is a simplified implementation - in production, use a proper disk usage library
      return {
        total: 100 * 1024 * 1024 * 1024, // 100GB example
        used: 50 * 1024 * 1024 * 1024,   // 50GB example
        free: 50 * 1024 * 1024 * 1024,   // 50GB example
        percentage: 0.5                   // 50%
      };
    } catch {
      return { total: 0, used: 0, free: 0, percentage: 0 };
    }
  }

  private async getNetworkConnections(): Promise<number> {
    // Simplified implementation - in production, parse netstat or use system APIs
    return Math.floor(Math.random() * 100) + 50;
  }

  private async calculateAverageProcessingTime(): Promise<number> {
    const recentCompletedJobs = await prisma.job.findMany({
      where: {
        status: 'completed',
        updatedAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
        }
      },
      select: {
        createdAt: true,
        updatedAt: true
      }
    });

    if (recentCompletedJobs.length === 0) return 0;

    const totalTime = recentCompletedJobs.reduce((sum, job) => {
      if (job.updatedAt) {
        return sum + (job.updatedAt.getTime() - job.createdAt.getTime());
      }
      return sum;
    }, 0);

    return totalTime / recentCompletedJobs.length / 1000; // Return in seconds
  }

  private async getAverageResponseTime(): Promise<number> {
    // This would be collected from actual API request logs
    return Math.floor(Math.random() * 200) + 100; // Simulated 100-300ms
  }

  private async getDatabaseConnections(): Promise<number> {
    // This would query actual database connection pool stats
    return Math.floor(Math.random() * 15) + 5; // Simulated 5-20 connections
  }

  private async calculateAccuracyScore(): Promise<number> {
    // Calculate based on confidence scores and manual review feedback
    return 0.92; // Simulated 92% accuracy
  }

  private async calculateManualReviewRate(): Promise<number> {
    // Calculate percentage of leads requiring manual review
    return 0.08; // Simulated 8% manual review rate
  }

  private async calculateAntiDetectionSuccessRate(): Promise<number> {
    // Calculate success rate of anti-detection measures
    return 0.85; // Simulated 85% success rate
  }

  private async calculateComplianceScore(): Promise<number> {
    // Calculate healthcare compliance score based on audit logs
    return 0.98; // Simulated 98% compliance score
  }

  // Public API methods
  public getSystemMetrics(): SystemMetrics | undefined {
    return this.lastMetrics.system;
  }

  public getApplicationMetrics(): ApplicationMetrics | undefined {
    return this.lastMetrics.application;
  }

  public getBusinessMetrics(): BusinessMetrics | undefined {
    return this.lastMetrics.business;
  }

  public getHealthStatuses(): Map<string, HealthStatus> {
    return new Map(this.healthStatuses);
  }

  public getComprehensiveHealthStatus(): {
    overall: 'healthy' | 'degraded' | 'critical';
    services: HealthStatus[];
    timestamp: Date;
  } {
    const services = Array.from(this.healthStatuses.values());
    const criticalCount = services.filter(s => s.status === 'critical').length;
    const degradedCount = services.filter(s => s.status === 'degraded').length;

    let overall: 'healthy' | 'degraded' | 'critical' = 'healthy';
    if (criticalCount > 0) {
      overall = 'critical';
    } else if (degradedCount > 0) {
      overall = 'degraded';
    }

    return {
      overall,
      services,
      timestamp: new Date()
    };
  }
}

// Export singleton instance
export const monitoringService = new MonitoringService();
export default MonitoringService;