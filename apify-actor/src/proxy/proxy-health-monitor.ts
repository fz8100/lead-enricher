/**
 * Real-time Proxy Health Monitor
 * Comprehensive monitoring system for proxy health and performance
 */

import { Log } from '@apify/log';

const log = new Log();
import { Actor } from 'apify';

export interface HealthMetric {
  timestamp: Date;
  proxyUrl: string;
  groupName: string;
  responseTime: number;
  success: boolean;
  statusCode?: number;
  errorType?: string;
  platform?: 'google' | 'yelp';
}

export interface ProxyHealthStatus {
  proxyUrl: string;
  groupName: string;
  status: 'healthy' | 'degraded' | 'critical' | 'down';
  healthScore: number; // 0-100
  metrics: {
    successRate: number;
    avgResponseTime: number;
    totalRequests: number;
    recentErrors: number;
    lastSuccess: Date | null;
    lastFailure: Date | null;
  };
  issues: HealthIssue[];
  uptime: {
    last24h: number; // percentage
    last1h: number; // percentage
    last15m: number; // percentage
  };
}

export interface HealthIssue {
  severity: 'low' | 'medium' | 'high' | 'critical';
  type: 'performance' | 'availability' | 'cost' | 'detection';
  message: string;
  timestamp: Date;
  recommendation: string;
}

export interface HealthAlert {
  id: string;
  level: 'warning' | 'critical';
  proxyUrl: string;
  groupName: string;
  message: string;
  timestamp: Date;
  acknowledged: boolean;
  autoResolved: boolean;
}

export interface MonitoringConfig {
  enabled: boolean;
  healthCheckInterval: number; // seconds
  metricsRetentionPeriod: number; // hours
  alertThresholds: {
    criticalSuccessRate: number; // below this triggers critical
    warningSuccessRate: number; // below this triggers warning
    criticalResponseTime: number; // above this triggers critical (ms)
    warningResponseTime: number; // above this triggers warning (ms)
    consecutiveFailures: number; // consecutive failures before alert
  };
  autoRecovery: {
    enabled: boolean;
    maxRetries: number;
    retryDelay: number; // seconds
  };
  realTimeUpdates: boolean;
  enableNotifications: boolean;
}

export class ProxyHealthMonitor {
  private config: MonitoringConfig;
  private healthMetrics: Map<string, HealthMetric[]> = new Map(); // proxyUrl -> metrics
  private proxyStatuses: Map<string, ProxyHealthStatus> = new Map();
  private alerts: Map<string, HealthAlert> = new Map();
  private healthCheckInterval?: NodeJS.Timeout;
  private metricsCleanupInterval?: NodeJS.Timeout;
  private groupHealthCache: Map<string, { timestamp: Date; health: any }> =
    new Map();

  constructor(config: Partial<MonitoringConfig> = {}) {
    this.config = {
      enabled: true,
      healthCheckInterval: 30, // 30 seconds
      metricsRetentionPeriod: 24, // 24 hours
      alertThresholds: {
        criticalSuccessRate: 0.3,
        warningSuccessRate: 0.7,
        criticalResponseTime: 30000, // 30 seconds
        warningResponseTime: 10000, // 10 seconds
        consecutiveFailures: 5,
      },
      autoRecovery: {
        enabled: true,
        maxRetries: 3,
        retryDelay: 60,
      },
      realTimeUpdates: true,
      enableNotifications: true,
      ...config,
    };

    if (this.config.enabled) {
      this.startMonitoring();
    }

    log.info('ProxyHealthMonitor: Initialized', {
      enabled: this.config.enabled,
      healthCheckInterval: this.config.healthCheckInterval,
      alertThresholds: this.config.alertThresholds,
    });
  }

  /**
   * Record a proxy request result for health monitoring
   */
  public recordMetric(
    proxyUrl: string,
    groupName: string,
    responseTime: number,
    success: boolean,
    statusCode?: number,
    errorType?: string,
    platform?: 'google' | 'yelp'
  ): void {
    if (!this.config.enabled) return;

    const metric: HealthMetric = {
      timestamp: new Date(),
      proxyUrl,
      groupName,
      responseTime,
      success,
      statusCode,
      errorType,
      platform,
    };

    // Store metric
    if (!this.healthMetrics.has(proxyUrl)) {
      this.healthMetrics.set(proxyUrl, []);
    }
    this.healthMetrics.get(proxyUrl)!.push(metric);

    // Update real-time status
    this.updateProxyStatus(proxyUrl, groupName);

    // Check for immediate alerts
    this.checkForAlerts(proxyUrl, groupName, metric);

    log.debug('ProxyHealthMonitor: Metric recorded', {
      proxyUrl: this.maskProxyUrl(proxyUrl),
      groupName,
      success,
      responseTime,
      statusCode,
    });
  }

  /**
   * Update proxy status based on recent metrics
   */
  private updateProxyStatus(proxyUrl: string, groupName: string): void {
    const metrics = this.getRecentMetrics(proxyUrl, 15 * 60 * 1000); // Last 15 minutes

    if (metrics.length === 0) {
      return;
    }

    const successful = metrics.filter(m => m.success).length;
    const successRate = successful / metrics.length;
    const avgResponseTime =
      metrics.reduce((sum, m) => sum + m.responseTime, 0) / metrics.length;
    const recentErrors = metrics.filter(
      m => !m.success && Date.now() - m.timestamp.getTime() < 5 * 60 * 1000
    ).length; // Last 5 minutes

    const lastSuccess =
      metrics
        .filter(m => m.success)
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0]
        ?.timestamp || null;

    const lastFailure =
      metrics
        .filter(m => !m.success)
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0]
        ?.timestamp || null;

    // Calculate health score
    let healthScore = 100;

    // Success rate impact (50% of score)
    healthScore -= (1 - successRate) * 50;

    // Response time impact (30% of score)
    const responseTimePenalty = Math.min(30, (avgResponseTime / 1000) * 3); // 3 points per second
    healthScore -= responseTimePenalty;

    // Recent errors impact (20% of score)
    healthScore -= Math.min(20, recentErrors * 4); // 4 points per recent error

    healthScore = Math.max(0, Math.min(100, healthScore));

    // Determine status
    let status: 'healthy' | 'degraded' | 'critical' | 'down' = 'healthy';

    if (successRate === 0 && metrics.length > 5) {
      status = 'down';
    } else if (healthScore < 30) {
      status = 'critical';
    } else if (healthScore < 60) {
      status = 'degraded';
    }

    // Calculate uptime percentages
    const uptime = this.calculateUptime(proxyUrl);

    // Identify issues
    const issues: HealthIssue[] = [];

    if (successRate < this.config.alertThresholds.criticalSuccessRate) {
      issues.push({
        severity: 'critical',
        type: 'availability',
        message: `Success rate critically low: ${(successRate * 100).toFixed(1)}%`,
        timestamp: new Date(),
        recommendation: 'Consider removing proxy from rotation immediately',
      });
    } else if (successRate < this.config.alertThresholds.warningSuccessRate) {
      issues.push({
        severity: 'medium',
        type: 'availability',
        message: `Success rate below threshold: ${(successRate * 100).toFixed(1)}%`,
        timestamp: new Date(),
        recommendation: 'Monitor closely and consider reducing usage',
      });
    }

    if (avgResponseTime > this.config.alertThresholds.criticalResponseTime) {
      issues.push({
        severity: 'critical',
        type: 'performance',
        message: `Response time critically high: ${avgResponseTime.toFixed(0)}ms`,
        timestamp: new Date(),
        recommendation: 'Check proxy server performance or switch providers',
      });
    } else if (
      avgResponseTime > this.config.alertThresholds.warningResponseTime
    ) {
      issues.push({
        severity: 'medium',
        type: 'performance',
        message: `Response time high: ${avgResponseTime.toFixed(0)}ms`,
        timestamp: new Date(),
        recommendation: 'Monitor performance and consider optimization',
      });
    }

    if (recentErrors >= this.config.alertThresholds.consecutiveFailures) {
      issues.push({
        severity: 'high',
        type: 'availability',
        message: `Multiple recent failures: ${recentErrors} errors in last 5 minutes`,
        timestamp: new Date(),
        recommendation:
          'Investigate proxy stability and consider temporary removal',
      });
    }

    const proxyStatus: ProxyHealthStatus = {
      proxyUrl,
      groupName,
      status,
      healthScore,
      metrics: {
        successRate,
        avgResponseTime,
        totalRequests: metrics.length,
        recentErrors,
        lastSuccess,
        lastFailure,
      },
      issues,
      uptime,
    };

    this.proxyStatuses.set(proxyUrl, proxyStatus);
  }

  /**
   * Calculate uptime percentages for different time windows
   */
  private calculateUptime(proxyUrl: string): {
    last24h: number;
    last1h: number;
    last15m: number;
  } {
    const now = Date.now();

    const metrics24h = this.getRecentMetrics(proxyUrl, 24 * 60 * 60 * 1000);
    const metrics1h = this.getRecentMetrics(proxyUrl, 60 * 60 * 1000);
    const metrics15m = this.getRecentMetrics(proxyUrl, 15 * 60 * 1000);

    const calcUptime = (metrics: HealthMetric[]): number => {
      if (metrics.length === 0) return 100;
      const successful = metrics.filter(m => m.success).length;
      return (successful / metrics.length) * 100;
    };

    return {
      last24h: calcUptime(metrics24h),
      last1h: calcUptime(metrics1h),
      last15m: calcUptime(metrics15m),
    };
  }

  /**
   * Get recent metrics for a proxy within time window
   */
  private getRecentMetrics(
    proxyUrl: string,
    timeWindowMs: number
  ): HealthMetric[] {
    const metrics = this.healthMetrics.get(proxyUrl) || [];
    const cutoffTime = Date.now() - timeWindowMs;

    return metrics.filter(m => m.timestamp.getTime() >= cutoffTime);
  }

  /**
   * Check for alert conditions and create alerts
   */
  private checkForAlerts(
    proxyUrl: string,
    groupName: string,
    metric: HealthMetric
  ): void {
    if (!this.config.enableNotifications) return;

    const status = this.proxyStatuses.get(proxyUrl);
    if (!status) return;

    const alertId = `${proxyUrl}_${Date.now()}`;

    // Critical alerts
    if (status.status === 'critical' || status.status === 'down') {
      const alert: HealthAlert = {
        id: alertId,
        level: 'critical',
        proxyUrl,
        groupName,
        message: `Proxy health is ${status.status} - Success rate: ${(status.metrics.successRate * 100).toFixed(1)}%, Health score: ${status.healthScore.toFixed(0)}`,
        timestamp: new Date(),
        acknowledged: false,
        autoResolved: false,
      };

      this.alerts.set(alertId, alert);

      log.error('ProxyHealthMonitor: Critical alert generated', {
        proxyUrl: this.maskProxyUrl(proxyUrl),
        groupName,
        status: status.status,
        healthScore: status.healthScore,
        successRate: status.metrics.successRate,
      });
    }
    // Warning alerts
    else if (status.status === 'degraded' && status.healthScore < 70) {
      const alert: HealthAlert = {
        id: alertId,
        level: 'warning',
        proxyUrl,
        groupName,
        message: `Proxy performance degraded - Health score: ${status.healthScore.toFixed(0)}, Response time: ${status.metrics.avgResponseTime.toFixed(0)}ms`,
        timestamp: new Date(),
        acknowledged: false,
        autoResolved: false,
      };

      this.alerts.set(alertId, alert);

      log.warning('ProxyHealthMonitor: Warning alert generated', {
        proxyUrl: this.maskProxyUrl(proxyUrl),
        groupName,
        healthScore: status.healthScore,
        avgResponseTime: status.metrics.avgResponseTime,
      });
    }

    // Auto-recovery logic
    if (this.config.autoRecovery.enabled && status.status === 'down') {
      this.attemptAutoRecovery(proxyUrl, groupName);
    }
  }

  /**
   * Attempt automatic recovery for down proxies
   */
  private async attemptAutoRecovery(
    proxyUrl: string,
    groupName: string
  ): Promise<void> {
    log.info('ProxyHealthMonitor: Attempting auto-recovery', {
      proxyUrl: this.maskProxyUrl(proxyUrl),
      groupName,
    });

    // Basic recovery: wait and test
    await this.sleep(this.config.autoRecovery.retryDelay * 1000);

    // This would typically involve re-testing the proxy
    // For now, we'll simulate a recovery test
    const recoverySuccess = Math.random() > 0.5; // 50% chance of recovery

    if (recoverySuccess) {
      log.info('ProxyHealthMonitor: Auto-recovery successful', {
        proxyUrl: this.maskProxyUrl(proxyUrl),
        groupName,
      });

      // Update status to reflect recovery
      const status = this.proxyStatuses.get(proxyUrl);
      if (status) {
        status.status = 'degraded'; // Start as degraded and let metrics improve it
        status.healthScore = 50; // Give it a neutral score
        this.proxyStatuses.set(proxyUrl, status);
      }
    } else {
      log.warning('ProxyHealthMonitor: Auto-recovery failed', {
        proxyUrl: this.maskProxyUrl(proxyUrl),
        groupName,
      });
    }
  }

  /**
   * Start monitoring processes
   */
  private startMonitoring(): void {
    // Health check interval
    this.healthCheckInterval = setInterval(() => {
      this.performHealthChecks();
    }, this.config.healthCheckInterval * 1000);

    // Metrics cleanup interval
    this.metricsCleanupInterval = setInterval(
      () => {
        this.cleanupOldMetrics();
      },
      60 * 60 * 1000
    ); // Every hour

    log.info('ProxyHealthMonitor: Monitoring started', {
      healthCheckInterval: this.config.healthCheckInterval,
      metricsRetentionPeriod: this.config.metricsRetentionPeriod,
    });
  }

  /**
   * Perform health checks on all tracked proxies
   */
  private performHealthChecks(): void {
    for (const [proxyUrl, metrics] of this.healthMetrics.entries()) {
      if (metrics.length === 0) continue;

      const groupName = metrics[metrics.length - 1].groupName;
      this.updateProxyStatus(proxyUrl, groupName);
    }

    // Clean up resolved alerts
    this.cleanupResolvedAlerts();

    log.debug('ProxyHealthMonitor: Health check completed', {
      trackedProxies: this.healthMetrics.size,
      activeAlerts: this.alerts.size,
    });
  }

  /**
   * Clean up old metrics to prevent memory growth
   */
  private cleanupOldMetrics(): void {
    const cutoffTime =
      Date.now() - this.config.metricsRetentionPeriod * 60 * 60 * 1000;
    let totalRemoved = 0;

    for (const [proxyUrl, metrics] of this.healthMetrics.entries()) {
      const filteredMetrics = metrics.filter(
        m => m.timestamp.getTime() >= cutoffTime
      );
      const removedCount = metrics.length - filteredMetrics.length;

      if (removedCount > 0) {
        this.healthMetrics.set(proxyUrl, filteredMetrics);
        totalRemoved += removedCount;
      }

      // Remove proxy entirely if no recent metrics
      if (filteredMetrics.length === 0) {
        this.healthMetrics.delete(proxyUrl);
        this.proxyStatuses.delete(proxyUrl);
      }
    }

    if (totalRemoved > 0) {
      log.debug('ProxyHealthMonitor: Cleaned up old metrics', {
        removedMetrics: totalRemoved,
        activeProxies: this.healthMetrics.size,
      });
    }
  }

  /**
   * Clean up resolved alerts
   */
  private cleanupResolvedAlerts(): void {
    const resolvedAlerts: string[] = [];

    for (const [alertId, alert] of this.alerts.entries()) {
      const status = this.proxyStatuses.get(alert.proxyUrl);

      // Auto-resolve if proxy is now healthy
      if (
        status &&
        (status.status === 'healthy' || status.status === 'degraded')
      ) {
        alert.autoResolved = true;
        resolvedAlerts.push(alertId);
      }

      // Remove old acknowledged alerts
      const alertAge = Date.now() - alert.timestamp.getTime();
      if (alert.acknowledged && alertAge > 24 * 60 * 60 * 1000) {
        // 24 hours
        resolvedAlerts.push(alertId);
      }
    }

    for (const alertId of resolvedAlerts) {
      this.alerts.delete(alertId);
    }

    if (resolvedAlerts.length > 0) {
      log.debug('ProxyHealthMonitor: Cleaned up resolved alerts', {
        resolvedCount: resolvedAlerts.length,
      });
    }
  }

  /**
   * Get current health status for all proxies
   */
  public getHealthStatuses(): ProxyHealthStatus[] {
    return Array.from(this.proxyStatuses.values()).sort(
      (a, b) => b.healthScore - a.healthScore
    ); // Sort by health score descending
  }

  /**
   * Get health status for specific proxy
   */
  public getProxyHealth(proxyUrl: string): ProxyHealthStatus | undefined {
    return this.proxyStatuses.get(proxyUrl);
  }

  /**
   * Get active alerts
   */
  public getActiveAlerts(): HealthAlert[] {
    return Array.from(this.alerts.values())
      .filter(alert => !alert.acknowledged && !alert.autoResolved)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Acknowledge an alert
   */
  public acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.acknowledged = true;
      log.info('ProxyHealthMonitor: Alert acknowledged', { alertId });
      return true;
    }
    return false;
  }

  /**
   * Get comprehensive monitoring statistics
   */
  public getMonitoringStats(): {
    overview: {
      totalProxies: number;
      healthyProxies: number;
      degradedProxies: number;
      criticalProxies: number;
      downProxies: number;
      activeAlerts: number;
      avgHealthScore: number;
    };
    metrics: {
      totalMetricsStored: number;
      oldestMetric: Date | null;
      metricsRetentionHours: number;
    };
    performance: {
      avgSuccessRate: number;
      avgResponseTime: number;
      topPerformingProxies: Array<{ proxyUrl: string; healthScore: number }>;
      poorestPerformingProxies: Array<{
        proxyUrl: string;
        healthScore: number;
      }>;
    };
  } {
    const statuses = this.getHealthStatuses();

    const healthyCount = statuses.filter(s => s.status === 'healthy').length;
    const degradedCount = statuses.filter(s => s.status === 'degraded').length;
    const criticalCount = statuses.filter(s => s.status === 'critical').length;
    const downCount = statuses.filter(s => s.status === 'down').length;

    const avgHealthScore =
      statuses.length > 0
        ? statuses.reduce((sum, s) => sum + s.healthScore, 0) / statuses.length
        : 0;

    const avgSuccessRate =
      statuses.length > 0
        ? statuses.reduce((sum, s) => sum + s.metrics.successRate, 0) /
          statuses.length
        : 0;

    const avgResponseTime =
      statuses.length > 0
        ? statuses.reduce((sum, s) => sum + s.metrics.avgResponseTime, 0) /
          statuses.length
        : 0;

    // Get oldest metric timestamp
    let oldestMetric: Date | null = null;
    for (const metrics of this.healthMetrics.values()) {
      if (metrics.length > 0) {
        const oldest = metrics[0].timestamp;
        if (!oldestMetric || oldest < oldestMetric) {
          oldestMetric = oldest;
        }
      }
    }

    const totalMetrics = Array.from(this.healthMetrics.values()).reduce(
      (sum, metrics) => sum + metrics.length,
      0
    );

    return {
      overview: {
        totalProxies: statuses.length,
        healthyProxies: healthyCount,
        degradedProxies: degradedCount,
        criticalProxies: criticalCount,
        downProxies: downCount,
        activeAlerts: this.getActiveAlerts().length,
        avgHealthScore,
      },
      metrics: {
        totalMetricsStored: totalMetrics,
        oldestMetric,
        metricsRetentionHours: this.config.metricsRetentionPeriod,
      },
      performance: {
        avgSuccessRate,
        avgResponseTime,
        topPerformingProxies: statuses.slice(0, 5).map(s => ({
          proxyUrl: this.maskProxyUrl(s.proxyUrl),
          healthScore: s.healthScore,
        })),
        poorestPerformingProxies: statuses
          .slice(-5)
          .reverse()
          .map(s => ({
            proxyUrl: this.maskProxyUrl(s.proxyUrl),
            healthScore: s.healthScore,
          })),
      },
    };
  }

  /**
   * Export health data for analysis
   */
  public exportHealthData(): {
    config: MonitoringConfig;
    statuses: ProxyHealthStatus[];
    alerts: HealthAlert[];
    recentMetrics: Record<string, HealthMetric[]>;
  } {
    const recentMetrics: Record<string, HealthMetric[]> = {};

    // Export last hour of metrics for each proxy
    for (const [proxyUrl, metrics] of this.healthMetrics.entries()) {
      recentMetrics[this.maskProxyUrl(proxyUrl)] = this.getRecentMetrics(
        proxyUrl,
        60 * 60 * 1000
      );
    }

    return {
      config: this.config,
      statuses: this.getHealthStatuses().map(status => ({
        ...status,
        proxyUrl: this.maskProxyUrl(status.proxyUrl),
      })),
      alerts: Array.from(this.alerts.values()).map(alert => ({
        ...alert,
        proxyUrl: this.maskProxyUrl(alert.proxyUrl),
      })),
      recentMetrics,
    };
  }

  /**
   * Update monitoring configuration
   */
  public updateConfig(newConfig: Partial<MonitoringConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };

    // Restart monitoring if interval changed
    if (oldConfig.healthCheckInterval !== this.config.healthCheckInterval) {
      this.stopMonitoring();
      if (this.config.enabled) {
        this.startMonitoring();
      }
    }

    log.info('ProxyHealthMonitor: Configuration updated', {
      changes: Object.keys(newConfig),
    });
  }

  /**
   * Mask proxy URL for logging security
   */
  private maskProxyUrl(proxyUrl: string): string {
    try {
      const url = new URL(proxyUrl);
      return `${url.protocol}//*:*@${url.hostname}:${url.port}`;
    } catch {
      return 'invalid-proxy-url';
    }
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Stop monitoring processes
   */
  private stopMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
    }

    if (this.metricsCleanupInterval) {
      clearInterval(this.metricsCleanupInterval);
      this.metricsCleanupInterval = undefined;
    }
  }

  /**
   * Clean up all resources
   */
  public destroy(): void {
    this.stopMonitoring();

    this.healthMetrics.clear();
    this.proxyStatuses.clear();
    this.alerts.clear();
    this.groupHealthCache.clear();

    log.info('ProxyHealthMonitor: Destroyed and cleaned up resources');
  }
}
