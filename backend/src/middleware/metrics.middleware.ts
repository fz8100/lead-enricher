/**
 * Metrics Collection Middleware
 * Collects request metrics for performance monitoring and alerting
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { monitoringService } from '../services/monitoring.service';

interface RequestMetrics {
  method: string;
  url: string;
  statusCode: number;
  duration: number;
  contentLength?: number;
  userAgent?: string;
  ip: string;
  timestamp: Date;
}

interface ResponseTimeStats {
  count: number;
  sum: number;
  min: number;
  max: number;
  avg: number;
}

class MetricsCollector {
  private responseTimeStats: Map<string, ResponseTimeStats> = new Map();
  private requestCounts: Map<string, number> = new Map();
  private errorCounts: Map<string, number> = new Map();
  private metricsResetInterval?: ReturnType<typeof setInterval>;

  constructor() {
    // Reset metrics every hour
    this.metricsResetInterval = setInterval(() => {
      this.resetMetrics();
    }, 60 * 60 * 1000);
  }

  public recordRequest(metrics: RequestMetrics): void {
    const endpoint = this.normalizeEndpoint(metrics.url);
    
    // Record response time
    this.updateResponseTimeStats(endpoint, metrics.duration);
    
    // Record request count
    const requestKey = `${metrics.method}:${endpoint}`;
    this.requestCounts.set(requestKey, (this.requestCounts.get(requestKey) || 0) + 1);
    
    // Record errors
    if (metrics.statusCode >= 400) {
      const errorKey = `${metrics.statusCode}:${endpoint}`;
      this.errorCounts.set(errorKey, (this.errorCounts.get(errorKey) || 0) + 1);
    }

    // Log detailed metrics for analysis
    logger.info('Request metrics', {
      method: metrics.method,
      url: metrics.url,
      statusCode: metrics.statusCode,
      duration: metrics.duration,
      contentLength: metrics.contentLength,
      ip: metrics.ip,
      userAgent: metrics.userAgent,
      timestamp: metrics.timestamp
    });

    // Emit metrics event
    monitoringService.emit('requestMetrics', metrics);
  }

  private normalizeEndpoint(url: string): string {
    // Normalize dynamic routes for better grouping
    return url
      .replace(/\/\d+/g, '/:id') // Replace numeric IDs
      .replace(/\/[a-f0-9-]{36}/g, '/:uuid') // Replace UUIDs
      .split('?')[0]; // Remove query parameters
  }

  private updateResponseTimeStats(endpoint: string, duration: number): void {
    const stats = this.responseTimeStats.get(endpoint) || {
      count: 0,
      sum: 0,
      min: duration,
      max: duration,
      avg: 0
    };

    stats.count++;
    stats.sum += duration;
    stats.min = Math.min(stats.min, duration);
    stats.max = Math.max(stats.max, duration);
    stats.avg = stats.sum / stats.count;

    this.responseTimeStats.set(endpoint, stats);
  }

  private resetMetrics(): void {
    logger.info('Resetting hourly metrics', {
      responseTimeEntries: this.responseTimeStats.size,
      requestCountEntries: this.requestCounts.size,
      errorCountEntries: this.errorCounts.size
    });

    this.responseTimeStats.clear();
    this.requestCounts.clear();
    this.errorCounts.clear();
  }

  public getResponseTimeStats(): Map<string, ResponseTimeStats> {
    return new Map(this.responseTimeStats);
  }

  public getRequestCounts(): Map<string, number> {
    return new Map(this.requestCounts);
  }

  public getErrorCounts(): Map<string, number> {
    return new Map(this.errorCounts);
  }

  public getAverageResponseTime(): number {
    let totalSum = 0;
    let totalCount = 0;

    for (const stats of this.responseTimeStats.values()) {
      totalSum += stats.sum;
      totalCount += stats.count;
    }

    return totalCount > 0 ? totalSum / totalCount : 0;
  }

  public getErrorRate(): number {
    const totalRequests = Array.from(this.requestCounts.values()).reduce((sum, count) => sum + count, 0);
    const totalErrors = Array.from(this.errorCounts.values()).reduce((sum, count) => sum + count, 0);
    
    return totalRequests > 0 ? totalErrors / totalRequests : 0;
  }

  public cleanup(): void {
    if (this.metricsResetInterval) {
      clearInterval(this.metricsResetInterval);
    }
  }
}

const metricsCollector = new MetricsCollector();

/**
 * Express middleware to collect request metrics
 */
export const metricsMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const startTime = Date.now();

  // Capture original end method
  const originalEnd = res.end;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any
  res.end = function(this: Response, _chunk?: any, _encoding?: string | (() => void), _cb?: () => void): Response {
    const duration = Date.now() - startTime;
    
    const metrics: RequestMetrics = {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration,
      contentLength: res.get('content-length') ? parseInt(res.get('content-length')!, 10) : undefined,
      userAgent: req.get('user-agent'),
      ip: req.ip || req.socket.remoteAddress || 'unknown',
      timestamp: new Date()
    };

    metricsCollector.recordRequest(metrics);

    // Call original end method
    return originalEnd.apply(this, arguments as unknown as Parameters<typeof originalEnd>);
  };

  next();
};

/**
 * Get current metrics summary
 */
export const getMetricsSummary = (): {
  responseTimeStats: Map<string, ResponseTimeStats>;
  requestCounts: Map<string, number>;
  errorCounts: Map<string, number>;
  averageResponseTime: number;
  errorRate: number;
  timestamp: Date;
} => {
  return {
    responseTimeStats: metricsCollector.getResponseTimeStats(),
    requestCounts: metricsCollector.getRequestCounts(),
    errorCounts: metricsCollector.getErrorCounts(),
    averageResponseTime: metricsCollector.getAverageResponseTime(),
    errorRate: metricsCollector.getErrorRate(),
    timestamp: new Date()
  };
};

export { metricsCollector };
export default metricsMiddleware;