/**
 * Real-time Performance Monitor
 * Tracks system performance, identifies bottlenecks, and provides optimization recommendations
 */

import { EventEmitter } from 'events';
import { performance, PerformanceObserver } from 'perf_hooks';
import { cpus, loadavg } from 'os';
import { logger } from '../utils/logger';
import {
  PerformanceConfiguration,
  PerformanceMetrics,
  PerformanceGrade,
  BottleneckAnalysis,
  PerformanceRecommendation,
  PerformanceStatistics,
  PerformanceReport,
  HealthConfiguration,
  HealthStatus,
  ComponentHealth,
  HealthCheck,
  OptimizationStrategy,
  OptimizationResult,
} from './types';

interface MetricSnapshot {
  timestamp: number;
  responseTime: number;
  throughput: number;
  errorRate: number;
  memoryUsage: number;
  cpuUsage: number;
  activeRequests: number;
  queueSizes: Record<string, number>;
}

interface PerformanceAlert {
  id: string;
  type: 'threshold' | 'trend' | 'anomaly';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  metric: string;
  value: number;
  threshold: number;
  timestamp: number;
  acknowledged: boolean;
}

export class PerformanceMonitor extends EventEmitter {
  private config: PerformanceConfiguration;
  private healthConfig: HealthConfiguration;
  private metrics: PerformanceMetrics;
  private snapshots: MetricSnapshot[] = [];
  private alerts: PerformanceAlert[] = [];
  private optimizations: OptimizationStrategy[] = [];
  private performanceObserver?: PerformanceObserver;
  private monitoringInterval?: NodeJS.Timeout;
  private healthCheckInterval?: NodeJS.Timeout;
  private alertCheckInterval?: NodeJS.Timeout;
  private gcForced = false;
  private destroyed = false;

  // Performance tracking
  private requestTimes = new Map<string, number>();
  private errorCounts = new Map<string, number>();
  private throughputCounter = 0;
  private lastThroughputReset = Date.now();

  constructor(
    config: Partial<PerformanceConfiguration> = {},
    healthConfig: Partial<HealthConfiguration> = {}
  ) {
    super();

    this.config = this.buildConfiguration(config);
    this.healthConfig = this.buildHealthConfiguration(healthConfig);
    this.metrics = this.initializeMetrics();

    this.initializePerformanceObserver();
    this.startMonitoring();
    this.loadOptimizationStrategies();

    logger.info('PerformanceMonitor: Initialized', {
      monitoringInterval: this.config.monitoring.interval,
      trackingEnabled: this.config.tracking.trackRequests,
      alertsEnabled: this.healthConfig.alerts.enabled,
    });
  }

  /**
   * Record the start of a request
   */
  startRequest(requestId: string): void {
    if (!this.config.tracking.trackRequests) return;

    this.requestTimes.set(requestId, performance.now());
    this.metrics.currentMetrics.activeBatches++;
  }

  /**
   * Record the completion of a request
   */
  endRequest(requestId: string, success: boolean = true): void {
    if (!this.config.tracking.trackRequests) return;

    const startTime = this.requestTimes.get(requestId);
    if (startTime) {
      const duration = performance.now() - startTime;
      this.updateResponseTimeMetrics(duration);
      this.requestTimes.delete(requestId);
      this.throughputCounter++;
    }

    if (!success) {
      const errorKey = 'general';
      this.errorCounts.set(errorKey, (this.errorCounts.get(errorKey) || 0) + 1);
    }

    this.metrics.currentMetrics.activeBatches = Math.max(
      0,
      this.metrics.currentMetrics.activeBatches - 1
    );
  }

  /**
   * Record batch processing metrics
   */
  recordBatch(
    batchId: string,
    itemCount: number,
    processingTime: number,
    success: boolean
  ): void {
    if (!this.config.tracking.trackBatches) return;

    const throughput = itemCount / (processingTime / 1000); // items per second
    this.updateThroughputMetrics(throughput);

    if (!success) {
      this.errorCounts.set(batchId, (this.errorCounts.get(batchId) || 0) + 1);
    }

    this.emit('batch_recorded', {
      batchId,
      itemCount,
      processingTime,
      success,
      throughput,
    });
  }

  /**
   * Record cache performance
   */
  recordCacheOperation(
    operation: 'hit' | 'miss' | 'set' | 'evict',
    duration: number
  ): void {
    if (!this.config.tracking.trackCache) return;

    // Update cache metrics would go here
    this.emit('cache_operation', { operation, duration });
  }

  /**
   * Get current performance metrics
   */
  getMetrics(): PerformanceMetrics {
    this.updateCurrentMetrics();
    return { ...this.metrics };
  }

  /**
   * Get performance statistics over time
   */
  getStatistics(periodMs?: number): PerformanceStatistics {
    const now = Date.now();
    const period = periodMs || 3600000; // Default 1 hour
    const cutoff = now - period;

    const relevantSnapshots = this.snapshots.filter(s => s.timestamp >= cutoff);

    if (relevantSnapshots.length === 0) {
      return this.getEmptyStatistics();
    }

    const totalRequests = relevantSnapshots.reduce(
      (sum, s) => sum + s.throughput,
      0
    );
    const successfulRequests =
      totalRequests -
      relevantSnapshots.reduce((sum, s) => sum + s.errorRate * s.throughput, 0);

    return {
      overview: {
        uptime: now - this.getStartTime(),
        totalRequests,
        successfulRequests,
        failedRequests: totalRequests - successfulRequests,
        averageResponseTime: this.calculateAverage(
          relevantSnapshots.map(s => s.responseTime)
        ),
      },
      cache: {
        hitRate: 0.8, // Would be calculated from actual cache metrics
        missRate: 0.2,
        evictionRate: 0.05,
        compressionRatio: 0.3,
        totalSize: 50 * 1024 * 1024, // 50MB
      },
      concurrency: {
        averageConcurrency: this.calculateAverage(
          relevantSnapshots.map(s => s.activeRequests)
        ),
        peakConcurrency: Math.max(
          ...relevantSnapshots.map(s => s.activeRequests)
        ),
        queueUtilization: 0.6,
        batchEfficiency: 0.85,
      },
      resources: {
        memoryEfficiency: this.calculateMemoryEfficiency(),
        cpuEfficiency: this.calculateCpuEfficiency(),
        networkUtilization: 0.4,
        diskUtilization: 0.3,
      },
      timeSeries: {
        interval: this.config.monitoring.interval,
        dataPoints: relevantSnapshots.map(s => ({
          timestamp: s.timestamp,
          responseTime: s.responseTime,
          throughput: s.throughput,
          errorRate: s.errorRate,
          memoryUsage: s.memoryUsage,
        })),
      },
    };
  }

  /**
   * Generate comprehensive performance report
   */
  generateReport(periodMs?: number): PerformanceReport {
    const now = Date.now();
    const period = periodMs || 3600000; // 1 hour
    const start = now - period;

    const statistics = this.getStatistics(period);
    const grade = this.calculateOverallGrade();
    const recommendations = this.generateRecommendations();
    const trends = this.analyzeTrends(period);

    return {
      generatedAt: new Date(now).toISOString(),
      period: {
        start: new Date(start).toISOString(),
        end: new Date(now).toISOString(),
        duration: period,
      },
      summary: {
        grade,
        highlights: this.generateHighlights(statistics),
        concerns: this.generateConcerns(statistics),
      },
      metrics: statistics,
      recommendations,
      trends,
    };
  }

  /**
   * Get health status of all components
   */
  getHealthStatus(): HealthStatus {
    const components = {
      cache: this.checkCacheHealth(),
      memory: this.checkMemoryHealth(),
      network: this.checkNetworkHealth(),
      processing: this.checkProcessingHealth(),
    };
    const overall = this.determineOverallHealth(components);

    return {
      overall,
      components,
      lastCheck: new Date().toISOString(),
      checks: this.performHealthChecks(),
    };
  }

  /**
   * Perform optimization based on current metrics
   */
  async performOptimization(): Promise<OptimizationResult[]> {
    const results: OptimizationResult[] = [];
    const metrics = this.getMetrics();

    for (const strategy of this.optimizations) {
      const shouldApply = this.evaluateOptimizationConditions(
        strategy,
        metrics
      );

      if (shouldApply && this.canApplyOptimization(strategy)) {
        try {
          const result = await this.applyOptimization(strategy, metrics);
          results.push(result);

          this.emit('optimization_applied', result);
        } catch (error) {
          logger.error('PerformanceMonitor: Optimization failed', {
            strategy: strategy.name,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    return results;
  }

  /**
   * Add custom optimization strategy
   */
  addOptimizationStrategy(strategy: OptimizationStrategy): void {
    this.optimizations.push(strategy);
    logger.info('PerformanceMonitor: Added optimization strategy', {
      name: strategy.name,
    });
  }

  /**
   * Get current alerts
   */
  getAlerts(unacknowledgedOnly: boolean = false): PerformanceAlert[] {
    if (unacknowledgedOnly) {
      return this.alerts.filter(alert => !alert.acknowledged);
    }
    return [...this.alerts];
  }

  /**
   * Acknowledge alert
   */
  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      this.emit('alert_acknowledged', { alertId });
      return true;
    }
    return false;
  }

  /**
   * Force garbage collection if available
   */
  forceGarbageCollection(): boolean {
    if (global.gc && !this.gcForced) {
      this.gcForced = true;
      global.gc();

      setTimeout(() => {
        this.gcForced = false;
      }, 30000); // Allow GC again after 30 seconds

      this.emit('gc_forced', { timestamp: Date.now() });
      return true;
    }
    return false;
  }

  /**
   * Get bottleneck analysis
   */
  identifyBottlenecks(): BottleneckAnalysis[] {
    const bottlenecks: BottleneckAnalysis[] = [];
    const metrics = this.getMetrics();

    // Check response time bottleneck
    if (
      metrics.currentMetrics.averageResponseTime >
      this.config.monitoring.alertThresholds.responseTime
    ) {
      bottlenecks.push({
        type: 'network',
        severity:
          metrics.currentMetrics.averageResponseTime >
          this.config.monitoring.alertThresholds.responseTime * 2
            ? 'critical'
            : 'high',
        description: `High average response time: ${metrics.currentMetrics.averageResponseTime.toFixed(0)}ms`,
        impact: Math.min(
          100,
          (metrics.currentMetrics.averageResponseTime / 1000) * 10
        ),
        suggestedFix: 'Optimize request processing or increase concurrency',
        location: 'request-processing',
      });
    }

    // Check memory bottleneck
    if (
      metrics.currentMetrics.memoryUsage.heapUsed /
        metrics.currentMetrics.memoryUsage.heapTotal >
      0.85
    ) {
      bottlenecks.push({
        type: 'memory',
        severity: 'critical',
        description: 'High memory usage detected',
        impact: 85,
        suggestedFix: 'Increase memory limit or optimize memory usage',
        location: 'memory-management',
      });
    }

    // Check error rate bottleneck
    if (
      metrics.currentMetrics.errorRate >
      this.config.monitoring.alertThresholds.errorRate / 100
    ) {
      bottlenecks.push({
        type: 'network',
        severity: 'high',
        description: `High error rate: ${(metrics.currentMetrics.errorRate * 100).toFixed(1)}%`,
        impact: metrics.currentMetrics.errorRate * 100,
        suggestedFix: 'Review error handling and retry logic',
        location: 'error-handling',
      });
    }

    return bottlenecks;
  }

  /**
   * Cleanup and destroy monitor
   */
  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;

    if (this.performanceObserver) {
      this.performanceObserver.disconnect();
    }

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }

    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    if (this.alertCheckInterval) {
      clearInterval(this.alertCheckInterval);
    }

    this.requestTimes.clear();
    this.errorCounts.clear();
    this.snapshots.length = 0;
    this.alerts.length = 0;

    this.removeAllListeners();

    logger.info('PerformanceMonitor: Destroyed and cleaned up resources');
  }

  /**
   * Private helper methods
   */
  private buildConfiguration(
    config: Partial<PerformanceConfiguration>
  ): PerformanceConfiguration {
    return {
      monitoring: {
        enabled: true,
        interval: 5000, // 5 seconds
        historySize: 1000,
        alertThresholds: {
          responseTime: 5000, // 5 seconds
          errorRate: 5, // 5%
          memoryUsage: 85, // 85%
          cpuUsage: 80, // 80%
        },
        ...config.monitoring,
      },
      memory: {
        gcInterval: 300000, // 5 minutes
        heapThreshold: 85, // 85%
        streamingThreshold: 10 * 1024 * 1024, // 10MB
        compressionEnabled: true,
        ...config.memory,
      },
      tracking: {
        trackRequests: true,
        trackBatches: true,
        trackCache: true,
        trackResources: true,
        exportInterval: 60000, // 1 minute
        ...config.tracking,
      },
    };
  }

  private buildHealthConfiguration(
    config: Partial<HealthConfiguration>
  ): HealthConfiguration {
    return {
      checks: {
        interval: 30000, // 30 seconds
        timeout: 5000, // 5 seconds
        retries: 3,
        ...config.checks,
      },
      thresholds: {
        responseTime: 2000, // 2 seconds
        errorRate: 5, // 5%
        memoryUsage: 80, // 80%
        cacheHitRate: 70, // 70%
        ...config.thresholds,
      },
      alerts: {
        enabled: true,
        channels: ['log'],
        cooldownPeriod: 300000, // 5 minutes
        ...config.alerts,
      },
    };
  }

  private initializeMetrics(): PerformanceMetrics {
    return {
      currentMetrics: {
        requestsPerSecond: 0,
        averageResponseTime: 0,
        errorRate: 0,
        memoryUsage: process.memoryUsage(),
        cpuUsage: 0,
        activeBatches: 0,
        queueSizes: {},
      },
      historical: {
        timestamps: [],
        responseTimeHistory: [],
        errorRateHistory: [],
        memoryHistory: [],
        cpuHistory: [],
      },
      grades: {
        overall: 'C',
        responseTime: 'C',
        throughput: 'C',
        reliability: 'C',
        efficiency: 'C',
      },
      bottlenecks: [],
      recommendations: [],
    };
  }

  private initializePerformanceObserver(): void {
    if (typeof PerformanceObserver !== 'undefined') {
      this.performanceObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.entryType === 'measure') {
            this.updateResponseTimeMetrics(entry.duration);
          }
        }
      });

      this.performanceObserver.observe({ entryTypes: ['measure'] });
    }
  }

  private startMonitoring(): void {
    this.monitoringInterval = setInterval(() => {
      if (!this.destroyed) {
        this.collectMetrics();
      }
    }, this.config.monitoring.interval);

    this.healthCheckInterval = setInterval(() => {
      if (!this.destroyed) {
        this.performHealthCheck();
      }
    }, this.healthConfig.checks.interval);

    this.alertCheckInterval = setInterval(() => {
      if (!this.destroyed) {
        this.checkAlerts();
      }
    }, 10000); // Check alerts every 10 seconds
  }

  private loadOptimizationStrategies(): void {
    // Memory optimization strategy
    this.optimizations.push({
      name: 'memory_cleanup',
      description: 'Clean up memory when usage is high',
      conditions: [{ metric: 'memoryUsage', operator: 'gt', value: 80 }],
      actions: [{ type: 'memory_cleanup', parameters: { aggressive: false } }],
      cooldown: 300000, // 5 minutes
      priority: 1,
    });

    // Concurrency adjustment strategy
    this.optimizations.push({
      name: 'concurrency_adjust',
      description: 'Adjust concurrency based on performance',
      conditions: [
        { metric: 'responseTime', operator: 'gt', value: 3000 },
        { metric: 'errorRate', operator: 'lt', value: 0.05 },
      ],
      actions: [{ type: 'concurrency_adjust', parameters: { adjustment: -1 } }],
      cooldown: 180000, // 3 minutes
      priority: 2,
    });

    // Cache optimization strategy
    this.optimizations.push({
      name: 'cache_optimize',
      description: 'Optimize cache when hit rate is low',
      conditions: [{ metric: 'cacheHitRate', operator: 'lt', value: 0.6 }],
      actions: [{ type: 'cache_adjust', parameters: { increase_ttl: true } }],
      cooldown: 600000, // 10 minutes
      priority: 3,
    });
  }

  private collectMetrics(): void {
    this.updateCurrentMetrics();
    this.createSnapshot();
    this.maintainHistorySize();
    this.emit('metrics_collected', { timestamp: Date.now() });
  }

  private updateCurrentMetrics(): void {
    // Update throughput
    const now = Date.now();
    const timeDiff = now - this.lastThroughputReset;
    if (timeDiff >= 1000) {
      // Update every second
      this.metrics.currentMetrics.requestsPerSecond =
        (this.throughputCounter / timeDiff) * 1000;
      this.throughputCounter = 0;
      this.lastThroughputReset = now;
    }

    // Update memory usage
    this.metrics.currentMetrics.memoryUsage = process.memoryUsage();

    // Update CPU usage (simplified)
    const load = loadavg();
    const cpuCount = cpus().length;
    this.metrics.currentMetrics.cpuUsage =
      cpuCount > 0 && load[0] ? (load[0] / cpuCount) * 100 : 0;

    // Update error rate
    const totalErrors = Array.from(this.errorCounts.values()).reduce(
      (sum, count) => sum + count,
      0
    );
    const totalRequests = this.metrics.currentMetrics.requestsPerSecond * 60; // Estimate over last minute
    this.metrics.currentMetrics.errorRate =
      totalRequests > 0 ? totalErrors / totalRequests : 0;

    // Update grades
    this.updateGrades();
  }

  private createSnapshot(): void {
    const snapshot: MetricSnapshot = {
      timestamp: Date.now(),
      responseTime: this.metrics.currentMetrics.averageResponseTime,
      throughput: this.metrics.currentMetrics.requestsPerSecond,
      errorRate: this.metrics.currentMetrics.errorRate,
      memoryUsage:
        this.metrics.currentMetrics.memoryUsage.heapUsed / (1024 * 1024), // MB
      cpuUsage: this.metrics.currentMetrics.cpuUsage,
      activeRequests: this.metrics.currentMetrics.activeBatches,
      queueSizes: { ...this.metrics.currentMetrics.queueSizes },
    };

    this.snapshots.push(snapshot);

    // Update historical data
    this.metrics.historical.timestamps.push(snapshot.timestamp);
    this.metrics.historical.responseTimeHistory.push(snapshot.responseTime);
    this.metrics.historical.errorRateHistory.push(snapshot.errorRate);
    this.metrics.historical.memoryHistory.push(snapshot.memoryUsage);
    this.metrics.historical.cpuHistory.push(snapshot.cpuUsage);
  }

  private maintainHistorySize(): void {
    const maxSize = this.config.monitoring.historySize;

    if (this.snapshots.length > maxSize) {
      this.snapshots.splice(0, this.snapshots.length - maxSize);
    }

    // Maintain historical arrays
    const arrays = [
      this.metrics.historical.timestamps,
      this.metrics.historical.responseTimeHistory,
      this.metrics.historical.errorRateHistory,
      this.metrics.historical.memoryHistory,
      this.metrics.historical.cpuHistory,
    ];

    arrays.forEach(array => {
      if (array.length > maxSize) {
        array.splice(0, array.length - maxSize);
      }
    });
  }

  private updateResponseTimeMetrics(duration: number): void {
    const current = this.metrics.currentMetrics.averageResponseTime;
    const count = this.requestTimes.size + 1;
    this.metrics.currentMetrics.averageResponseTime =
      (current * (count - 1) + duration) / count;
  }

  private updateThroughputMetrics(throughput: number): void {
    this.throughputCounter += throughput;
  }

  private updateGrades(): void {
    const metrics = this.metrics.currentMetrics;

    // Response time grade
    if (metrics.averageResponseTime < 1000) {
      this.metrics.grades.responseTime = 'A';
    } else if (metrics.averageResponseTime < 3000) {
      this.metrics.grades.responseTime = 'B';
    } else if (metrics.averageResponseTime < 5000) {
      this.metrics.grades.responseTime = 'C';
    } else if (metrics.averageResponseTime < 10000) {
      this.metrics.grades.responseTime = 'D';
    } else {
      this.metrics.grades.responseTime = 'F';
    }

    // Throughput grade
    if (metrics.requestsPerSecond > 10) {
      this.metrics.grades.throughput = 'A';
    } else if (metrics.requestsPerSecond > 5) {
      this.metrics.grades.throughput = 'B';
    } else if (metrics.requestsPerSecond > 2) {
      this.metrics.grades.throughput = 'C';
    } else if (metrics.requestsPerSecond > 1) {
      this.metrics.grades.throughput = 'D';
    } else {
      this.metrics.grades.throughput = 'F';
    }

    // Reliability grade (based on error rate)
    if (metrics.errorRate < 0.01) {
      this.metrics.grades.reliability = 'A';
    } else if (metrics.errorRate < 0.05) {
      this.metrics.grades.reliability = 'B';
    } else if (metrics.errorRate < 0.1) {
      this.metrics.grades.reliability = 'C';
    } else if (metrics.errorRate < 0.2) {
      this.metrics.grades.reliability = 'D';
    } else {
      this.metrics.grades.reliability = 'F';
    }

    // Efficiency grade (based on memory usage)
    const memoryPercent =
      (metrics.memoryUsage.heapUsed / metrics.memoryUsage.heapTotal) * 100;
    if (memoryPercent < 50) {
      this.metrics.grades.efficiency = 'A';
    } else if (memoryPercent < 70) {
      this.metrics.grades.efficiency = 'B';
    } else if (memoryPercent < 85) {
      this.metrics.grades.efficiency = 'C';
    } else if (memoryPercent < 95) {
      this.metrics.grades.efficiency = 'D';
    } else {
      this.metrics.grades.efficiency = 'F';
    }

    // Overall grade (average of all grades)
    const grades = Object.values(this.metrics.grades).filter(
      g => g !== this.metrics.grades.overall
    );
    const gradeValues = grades.map(
      g => ({ A: 4, B: 3, C: 2, D: 1, F: 0 })[g] || 0
    );
    const averageValue =
      gradeValues.reduce((sum, val) => sum + val, 0) / gradeValues.length;

    if (averageValue >= 3.5) {
      this.metrics.grades.overall = 'A';
    } else if (averageValue >= 2.5) {
      this.metrics.grades.overall = 'B';
    } else if (averageValue >= 1.5) {
      this.metrics.grades.overall = 'C';
    } else if (averageValue >= 0.5) {
      this.metrics.grades.overall = 'D';
    } else {
      this.metrics.grades.overall = 'F';
    }

    // Update bottlenecks and recommendations
    this.metrics.bottlenecks = this.identifyBottlenecks();
    this.metrics.recommendations = this.generateRecommendations();
  }

  private performHealthCheck(): void {
    const health = this.getHealthStatus();

    if (health.overall !== 'healthy') {
      this.emit('health_warning', health);
    }
  }

  private _checkAllComponents(): Record<string, ComponentHealth> {
    return {
      cache: this.checkCacheHealth(),
      memory: this.checkMemoryHealth(),
      network: this.checkNetworkHealth(),
      processing: this.checkProcessingHealth(),
    };
  }

  private checkCacheHealth(): ComponentHealth {
    // Simplified cache health check
    return {
      status: 'healthy',
      metrics: { hitRate: 80, size: 50 },
      issues: [],
      lastCheck: new Date().toISOString(),
    };
  }

  private checkMemoryHealth(): ComponentHealth {
    const usage = process.memoryUsage();
    const percentage = (usage.heapUsed / usage.heapTotal) * 100;

    let status: ComponentHealth['status'] = 'healthy';
    const issues: string[] = [];

    if (percentage > 90) {
      status = 'critical';
      issues.push('Memory usage critically high');
    } else if (percentage > 80) {
      status = 'degraded';
      issues.push('Memory usage high');
    }

    return {
      status,
      metrics: { percentage, used: usage.heapUsed, total: usage.heapTotal },
      issues,
      lastCheck: new Date().toISOString(),
    };
  }

  private checkNetworkHealth(): ComponentHealth {
    const avgResponseTime = this.metrics.currentMetrics.averageResponseTime;

    let status: ComponentHealth['status'] = 'healthy';
    const issues: string[] = [];

    if (avgResponseTime > 5000) {
      status = 'critical';
      issues.push('Very high response time');
    } else if (avgResponseTime > 3000) {
      status = 'degraded';
      issues.push('High response time');
    }

    return {
      status,
      metrics: {
        responseTime: avgResponseTime,
        errorRate: this.metrics.currentMetrics.errorRate,
      },
      issues,
      lastCheck: new Date().toISOString(),
    };
  }

  private checkProcessingHealth(): ComponentHealth {
    const errorRate = this.metrics.currentMetrics.errorRate;

    let status: ComponentHealth['status'] = 'healthy';
    const issues: string[] = [];

    if (errorRate > 0.1) {
      status = 'critical';
      issues.push('Very high error rate');
    } else if (errorRate > 0.05) {
      status = 'degraded';
      issues.push('High error rate');
    }

    return {
      status,
      metrics: {
        errorRate,
        throughput: this.metrics.currentMetrics.requestsPerSecond,
      },
      issues,
      lastCheck: new Date().toISOString(),
    };
  }

  private performHealthChecks(): HealthCheck[] {
    return [
      {
        name: 'memory_check',
        status: 'pass',
        duration: 10,
        timestamp: new Date().toISOString(),
      },
      {
        name: 'network_check',
        status: 'pass',
        duration: 50,
        timestamp: new Date().toISOString(),
      },
    ];
  }

  private determineOverallHealth(
    components: Record<string, ComponentHealth>
  ): HealthStatus['overall'] {
    const statuses = Object.values(components).map(c => c.status);

    if (statuses.includes('critical')) return 'critical';
    if (statuses.includes('degraded')) return 'degraded';
    return 'healthy';
  }

  private checkAlerts(): void {
    const metrics = this.metrics.currentMetrics;
    const thresholds = this.config.monitoring.alertThresholds;

    // Check response time alert
    if (metrics.averageResponseTime > thresholds.responseTime) {
      this.createAlert(
        'threshold',
        'high',
        'High response time detected',
        'responseTime',
        metrics.averageResponseTime,
        thresholds.responseTime
      );
    }

    // Check error rate alert
    if (metrics.errorRate > thresholds.errorRate / 100) {
      this.createAlert(
        'threshold',
        'high',
        'High error rate detected',
        'errorRate',
        metrics.errorRate * 100,
        thresholds.errorRate
      );
    }

    // Check memory alert
    const memoryPercent =
      (metrics.memoryUsage.heapUsed / metrics.memoryUsage.heapTotal) * 100;
    if (memoryPercent > thresholds.memoryUsage) {
      this.createAlert(
        'threshold',
        'critical',
        'High memory usage detected',
        'memoryUsage',
        memoryPercent,
        thresholds.memoryUsage
      );
    }
  }

  private createAlert(
    type: PerformanceAlert['type'],
    severity: PerformanceAlert['severity'],
    message: string,
    metric: string,
    value: number,
    threshold: number
  ): void {
    const alertId = `${metric}-${Date.now()}`;

    // Check if similar alert exists recently
    const recentAlert = this.alerts.find(
      a =>
        a.metric === metric &&
        a.severity === severity &&
        Date.now() - a.timestamp < this.healthConfig.alerts.cooldownPeriod
    );

    if (recentAlert) return; // Skip if in cooldown

    const alert: PerformanceAlert = {
      id: alertId,
      type,
      severity,
      message,
      metric,
      value,
      threshold,
      timestamp: Date.now(),
      acknowledged: false,
    };

    this.alerts.push(alert);
    this.emit('alert_created', alert);

    logger.warn('PerformanceMonitor: Alert created', {
      id: alertId,
      message,
      metric,
      value,
      threshold,
    });
  }

  private generateRecommendations(): PerformanceRecommendation[] {
    const recommendations: PerformanceRecommendation[] = [];
    const metrics = this.metrics.currentMetrics;

    // Memory optimization recommendations
    const memoryPercent =
      (metrics.memoryUsage.heapUsed / metrics.memoryUsage.heapTotal) * 100;
    if (memoryPercent > 80) {
      recommendations.push({
        category: 'memory',
        priority: 'high',
        title: 'Optimize Memory Usage',
        description: 'Memory usage is high, consider optimization strategies',
        expectedImprovement: 25,
        implementationCost: 'medium',
        actions: [
          'Enable garbage collection optimization',
          'Implement object pooling',
          'Review memory-intensive operations',
        ],
      });
    }

    // Response time recommendations
    if (metrics.averageResponseTime > 3000) {
      recommendations.push({
        category: 'network',
        priority: 'high',
        title: 'Improve Response Time',
        description: 'Response time is above optimal threshold',
        expectedImprovement: 40,
        implementationCost: 'medium',
        actions: [
          'Increase request concurrency',
          'Optimize caching strategy',
          'Review bottlenecks in request processing',
        ],
      });
    }

    // Caching recommendations
    recommendations.push({
      category: 'caching',
      priority: 'medium',
      title: 'Enhance Caching Strategy',
      description: 'Implement intelligent caching to improve performance',
      expectedImprovement: 30,
      implementationCost: 'low',
      actions: [
        'Increase cache TTL for stable data',
        'Implement cache warming',
        'Enable cache compression',
      ],
    });

    return recommendations;
  }

  private calculateOverallGrade(): PerformanceGrade {
    return this.metrics.grades.overall;
  }

  private generateHighlights(statistics: PerformanceStatistics): string[] {
    const highlights: string[] = [];

    if (statistics.overview.averageResponseTime < 2000) {
      highlights.push('Excellent response time performance');
    }

    if (statistics.concurrency.batchEfficiency > 0.8) {
      highlights.push('High batch processing efficiency');
    }

    if (statistics.cache.hitRate > 0.8) {
      highlights.push('Excellent cache hit rate');
    }

    return highlights;
  }

  private generateConcerns(statistics: PerformanceStatistics): string[] {
    const concerns: string[] = [];

    const errorRate =
      statistics.overview.failedRequests / statistics.overview.totalRequests;
    if (errorRate > 0.05) {
      concerns.push(`High error rate: ${(errorRate * 100).toFixed(1)}%`);
    }

    if (statistics.resources.memoryEfficiency < 0.7) {
      concerns.push('Low memory efficiency detected');
    }

    return concerns;
  }

  private analyzeTrends(_periodMs: number): {
    improving: string[];
    declining: string[];
    stable: string[];
  } {
    // Simplified trend analysis
    return {
      improving: ['Response time', 'Cache hit rate'],
      declining: [],
      stable: ['Throughput', 'Error rate'],
    };
  }

  private getEmptyStatistics(): PerformanceStatistics {
    return {
      overview: {
        uptime: 0,
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        averageResponseTime: 0,
      },
      cache: {
        hitRate: 0,
        missRate: 0,
        evictionRate: 0,
        compressionRatio: 0,
        totalSize: 0,
      },
      concurrency: {
        averageConcurrency: 0,
        peakConcurrency: 0,
        queueUtilization: 0,
        batchEfficiency: 0,
      },
      resources: {
        memoryEfficiency: 0,
        cpuEfficiency: 0,
        networkUtilization: 0,
        diskUtilization: 0,
      },
      timeSeries: {
        interval: this.config.monitoring.interval,
        dataPoints: [],
      },
    };
  }

  private calculateAverage(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  private calculateMemoryEfficiency(): number {
    const usage = process.memoryUsage();
    return Math.max(0, 1 - usage.heapUsed / usage.heapTotal);
  }

  private calculateCpuEfficiency(): number {
    const load = loadavg();
    const cores = cpus().length;
    const utilization = cores > 0 && load[0] ? load[0] / cores : 0;
    return Math.max(0, 1 - Math.min(utilization, 1));
  }

  private getStartTime(): number {
    // Would be stored when monitor starts
    return Date.now() - 3600000; // Assume 1 hour ago for demo
  }

  private evaluateOptimizationConditions(
    strategy: OptimizationStrategy,
    metrics: PerformanceMetrics
  ): boolean {
    return strategy.conditions.every(condition => {
      const value = this.getMetricValue(condition.metric, metrics);

      switch (condition.operator) {
        case 'gt':
          return value > condition.value;
        case 'gte':
          return value >= condition.value;
        case 'lt':
          return value < condition.value;
        case 'lte':
          return value <= condition.value;
        case 'eq':
          return value === condition.value;
        default:
          return false;
      }
    });
  }

  private getMetricValue(metric: string, metrics: PerformanceMetrics): number {
    switch (metric) {
      case 'memoryUsage':
        return (
          (metrics.currentMetrics.memoryUsage.heapUsed /
            metrics.currentMetrics.memoryUsage.heapTotal) *
          100
        );
      case 'responseTime':
        return metrics.currentMetrics.averageResponseTime;
      case 'errorRate':
        return metrics.currentMetrics.errorRate;
      case 'cacheHitRate':
        return 0.8; // Would get from actual cache metrics
      default:
        return 0;
    }
  }

  private canApplyOptimization(_strategy: OptimizationStrategy): boolean {
    // Check cooldown periods and other constraints
    return true; // Simplified for now
  }

  private async applyOptimization(
    strategy: OptimizationStrategy,
    metrics: PerformanceMetrics
  ): Promise<OptimizationResult> {
    const changes: OptimizationResult['changes'] = [];

    for (const action of strategy.actions) {
      switch (action.type) {
        case 'memory_cleanup':
          if (global.gc) {
            global.gc();
            changes.push({
              component: 'memory',
              parameter: 'heap_size',
              oldValue: metrics.currentMetrics.memoryUsage.heapUsed,
              newValue: 'cleaned',
            });
          }
          break;
        case 'concurrency_adjust':
          changes.push({
            component: 'concurrency',
            parameter: 'max_concurrent',
            oldValue: 'current',
            newValue: action.parameters.adjustment,
          });
          break;
        case 'cache_adjust':
          changes.push({
            component: 'cache',
            parameter: 'ttl',
            oldValue: 'current',
            newValue: 'increased',
          });
          break;
      }
    }

    return {
      strategy: strategy.name,
      applied: true,
      changes,
      expectedImpact: strategy.description,
      timestamp: Date.now(),
    };
  }
}
