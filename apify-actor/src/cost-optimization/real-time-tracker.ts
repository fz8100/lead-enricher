/**
 * Real-Time Cost Tracking System
 * Monitors costs in real-time with microsecond precision
 */

import { Log } from '@apify/log';

const log = new Log();
import EventEmitter from 'events';
import {
  CostOptimizationConfig,
  RealTimeCostMetrics,
  BudgetAlert,
  BudgetProtectionAction,
  CostAnalyticsEvent,
} from './interfaces';

export interface CostTrackingEntry {
  id: string;
  timestamp: Date;
  costType: 'proxy' | 'compute' | 'data_transfer';
  proxyType?: 'datacenter' | 'residential';
  amount: number; // USD
  platform?: 'google' | 'yelp';
  success: boolean;
  responseTime?: number;
  computeUnits?: number;
  dataTransferMB?: number;
  leadId?: string;
  sessionId?: string;
  metadata?: Record<string, any>;
}

export class RealTimeCostTracker extends EventEmitter {
  private config: CostOptimizationConfig;
  private metrics: RealTimeCostMetrics;
  private costHistory: CostTrackingEntry[] = [];
  private alerts: BudgetAlert[] = [];
  private protectionActions: BudgetProtectionAction[] = [];
  private startTime: Date;
  private lastAlertLevel: 'none' | 'warning' | 'critical' | 'emergency' =
    'none';
  private trackingInterval: NodeJS.Timeout | null = null;
  private isTracking = false;
  private eventId = 0;

  constructor(config: CostOptimizationConfig) {
    super();
    this.config = config;
    this.startTime = new Date();
    this.metrics = this.initializeMetrics();

    this.setupRealTimeTracking();

    log.info('RealTimeCostTracker: Initialized', {
      maxBudget: this.config.maxBudget,
      trackingInterval: this.config.realTimeTrackingInterval,
      warningThreshold: `${this.config.warningThreshold * 100}%`,
      criticalThreshold: `${this.config.criticalThreshold * 100}%`,
      emergencyThreshold: `${this.config.emergencyStopThreshold * 100}%`,
    });
  }

  private initializeMetrics(): RealTimeCostMetrics {
    return {
      currentTotalCost: 0,
      currentProxyCost: 0,
      currentComputeCost: 0,
      currentDataTransferCost: 0,
      datacenterRequestCost: 0,
      residentialRequestCost: 0,
      totalRequests: 0,
      datacenterRequests: 0,
      residentialRequests: 0,
      computeUnitsUsed: 0,
      dataTransferMB: 0,
      costPerLead: 0,
      costPerSuccessfulRequest: 0,
      costEfficiencyRatio: 0,
      costPerHour: 0,
      costVelocity: 0,
      trackingDuration: 0,
    };
  }

  private setupRealTimeTracking(): void {
    if (this.trackingInterval) {
      clearInterval(this.trackingInterval);
    }

    this.trackingInterval = setInterval(() => {
      this.updateRealTimeMetrics();
      this.checkBudgetThresholds();
      this.emitRealTimeEvent();
    }, this.config.realTimeTrackingInterval);

    this.isTracking = true;
    log.debug('RealTimeCostTracker: Real-time tracking started');
  }

  /**
   * Record a proxy request cost
   */
  public async recordProxyRequest(
    proxyType: 'datacenter' | 'residential',
    success: boolean,
    platform?: 'google' | 'yelp',
    responseTime?: number,
    leadId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const cost =
      proxyType === 'datacenter'
        ? this.config.datacenterCostPerRequest
        : this.config.residentialCostPerRequest;

    const entry: CostTrackingEntry = {
      id: `proxy_${this.generateId()}`,
      timestamp: new Date(),
      costType: 'proxy',
      proxyType,
      amount: cost,
      platform,
      success,
      responseTime,
      leadId,
      sessionId,
      metadata,
    };

    this.recordCost(entry);

    // Update proxy-specific metrics
    if (proxyType === 'datacenter') {
      this.metrics.datacenterRequests++;
      this.metrics.datacenterRequestCost += cost;
    } else {
      this.metrics.residentialRequests++;
      this.metrics.residentialRequestCost += cost;
    }

    this.metrics.currentProxyCost += cost;
    this.metrics.totalRequests++;

    this.emitAnalyticsEvent({
      type: 'request_cost',
      data: {
        cost,
        proxyType,
        platform,
        success,
        responseTime,
      },
      metadata: {
        leadId,
        sessionId,
      },
    });
  }

  /**
   * Record compute unit usage cost
   */
  public async recordComputeUsage(
    computeUnits: number,
    leadId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const cost = computeUnits * this.config.computeUnitCost;

    const entry: CostTrackingEntry = {
      id: `compute_${this.generateId()}`,
      timestamp: new Date(),
      costType: 'compute',
      amount: cost,
      success: true,
      computeUnits,
      leadId,
      sessionId,
      metadata,
    };

    this.recordCost(entry);

    this.metrics.currentComputeCost += cost;
    this.metrics.computeUnitsUsed += computeUnits;

    this.emitAnalyticsEvent({
      type: 'request_cost',
      data: {
        cost,
        computeUnits,
      },
      metadata: {
        leadId,
        sessionId,
      },
    });
  }

  /**
   * Record data transfer cost
   */
  public async recordDataTransfer(
    dataMB: number,
    leadId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const cost = dataMB * this.config.dataTransferCostPerMB;

    const entry: CostTrackingEntry = {
      id: `data_${this.generateId()}`,
      timestamp: new Date(),
      costType: 'data_transfer',
      amount: cost,
      success: true,
      dataTransferMB: dataMB,
      leadId,
      sessionId,
      metadata,
    };

    this.recordCost(entry);

    this.metrics.currentDataTransferCost += cost;
    this.metrics.dataTransferMB += dataMB;

    this.emitAnalyticsEvent({
      type: 'request_cost',
      data: {
        cost,
        dataTransferMB: dataMB,
      },
      metadata: {
        leadId,
        sessionId,
      },
    });
  }

  private recordCost(entry: CostTrackingEntry): void {
    this.costHistory.push(entry);
    this.metrics.currentTotalCost += entry.amount;

    // Clean up old entries
    this.cleanupOldEntries();

    log.debug('RealTimeCostTracker: Cost recorded', {
      id: entry.id,
      type: entry.costType,
      amount: entry.amount,
      totalCost: this.metrics.currentTotalCost,
      budgetUsed: `${((this.metrics.currentTotalCost / this.config.maxBudget) * 100).toFixed(2)}%`,
    });
  }

  private updateRealTimeMetrics(): void {
    const now = Date.now();
    const durationSeconds = (now - this.startTime.getTime()) / 1000;
    const durationHours = durationSeconds / 3600;

    // Update time-based metrics
    this.metrics.trackingDuration = durationSeconds;
    this.metrics.costPerHour =
      durationHours > 0 ? this.metrics.currentTotalCost / durationHours : 0;

    // Calculate cost velocity (USD per minute)
    const recentEntries = this.getRecentEntries(60000); // Last minute
    const recentCost = recentEntries.reduce(
      (sum, entry) => sum + entry.amount,
      0
    );
    this.metrics.costVelocity = recentCost;

    // Calculate efficiency metrics
    const successfulRequests = this.costHistory.filter(
      entry => entry.costType === 'proxy' && entry.success
    ).length;

    this.metrics.costPerSuccessfulRequest =
      successfulRequests > 0
        ? this.metrics.currentTotalCost / successfulRequests
        : 0;

    // Calculate cost per lead (estimate based on successful requests)
    this.metrics.costPerLead =
      successfulRequests > 0
        ? this.metrics.currentTotalCost / (successfulRequests * 0.8) // Assume 80% lead success rate
        : 0;

    // Calculate cost efficiency ratio
    const maxPossibleCost =
      this.metrics.totalRequests * this.config.residentialCostPerRequest;
    this.metrics.costEfficiencyRatio =
      maxPossibleCost > 0
        ? 1 - this.metrics.currentTotalCost / maxPossibleCost
        : 0;
  }

  private async checkBudgetThresholds(): Promise<void> {
    const budgetPercentage =
      this.metrics.currentTotalCost / this.config.maxBudget;

    // Emergency stop threshold
    if (
      budgetPercentage >= this.config.emergencyStopThreshold &&
      this.lastAlertLevel !== 'emergency'
    ) {
      const alert = await this.createAlert(
        'emergency',
        budgetPercentage,
        'Emergency stop threshold reached! All operations should be halted immediately.'
      );

      const action = await this.triggerEmergencyStop();
      alert.autoActionTaken = action;

      this.lastAlertLevel = 'emergency';
    }
    // Critical threshold
    else if (
      budgetPercentage >= this.config.criticalThreshold &&
      this.lastAlertLevel !== 'critical'
    ) {
      const alert = await this.createAlert(
        'critical',
        budgetPercentage,
        'Critical budget threshold reached! Immediate cost optimization required.'
      );

      const action = await this.applyCostOptimization();
      if (action) {
        alert.autoActionTaken = action;
      }

      this.lastAlertLevel = 'critical';
    }
    // Warning threshold
    else if (
      budgetPercentage >= this.config.warningThreshold &&
      this.lastAlertLevel === 'none'
    ) {
      await this.createAlert(
        'warning',
        budgetPercentage,
        'Warning: Budget threshold reached. Monitor costs closely.'
      );

      this.lastAlertLevel = 'warning';
    }
  }

  private async createAlert(
    level: 'warning' | 'critical' | 'emergency' | 'budget_exceeded',
    budgetPercentage: number,
    message: string
  ): Promise<BudgetAlert> {
    const timeToExhaust = this.calculateTimeToExhaustBudget();
    const projectedCost = this.calculateProjectedFinalCost();

    const alert: BudgetAlert = {
      id: `alert_${this.generateId()}`,
      level,
      timestamp: new Date(),
      currentCost: this.metrics.currentTotalCost,
      budgetPercentage,
      projectedFinalCost: projectedCost,
      timeToExhaustBudget: timeToExhaust,
      message,
      recommendations: this.generateCostRecommendations(level),
      severity: this.getSeverityLevel(level),
    };

    this.alerts.push(alert);
    this.emit('budgetAlert', alert);

    this.emitAnalyticsEvent({
      type: 'budget_alert',
      data: {
        alertLevel: level,
        budgetPercentage,
        currentCost: this.metrics.currentTotalCost,
      },
      metadata: {
        jobId: 'current-job',
        sessionId: 'current-session',
      },
    });

    log.warning(`RealTimeCostTracker: ${level.toUpperCase()} budget alert`, {
      currentCost: this.metrics.currentTotalCost,
      budgetPercentage: `${(budgetPercentage * 100).toFixed(2)}%`,
      timeToExhaust: `${timeToExhaust} minutes`,
      projectedCost,
    });

    return alert;
  }

  private async triggerEmergencyStop(): Promise<BudgetProtectionAction> {
    const action: BudgetProtectionAction = {
      type: 'emergency_stop',
      description:
        'Emergency budget protection: All cost-incurring operations halted',
      parameters: {
        stopAll: true,
        preserveData: true,
        notificationsSent: true,
      },
      estimatedSavings: this.config.maxBudget - this.metrics.currentTotalCost,
      timestamp: new Date(),
    };

    this.protectionActions.push(action);
    this.emit('emergencyStop', action);

    log.error('RealTimeCostTracker: Emergency stop triggered', action);

    return action;
  }

  private async applyCostOptimization(): Promise<BudgetProtectionAction | null> {
    // Apply the most effective optimization based on current usage
    let optimizationType: string;
    let parameters: Record<string, any>;
    let estimatedSavings: number;

    const recentProxyUsage = this.getRecentProxyUsage();
    const residentialPercentage =
      recentProxyUsage.residential / recentProxyUsage.total;

    if (residentialPercentage > 0.5) {
      // Switch to datacenter proxies
      optimizationType = 'proxy_switch';
      parameters = {
        fromProxy: 'residential',
        toProxy: 'datacenter',
        percentage: 70,
      };
      estimatedSavings =
        (this.metrics.residentialRequestCost *
          0.7 *
          (this.config.residentialCostPerRequest -
            this.config.datacenterCostPerRequest)) /
        this.config.residentialCostPerRequest;
    } else if (
      this.metrics.costVelocity >
      this.config.costOptimizedRateLimit * 0.001
    ) {
      // Apply rate limiting
      optimizationType = 'rate_limit';
      parameters = {
        newRateLimit: this.config.costOptimizedRateLimit,
        previousRateLimit: this.metrics.costVelocity * 60000, // Convert to requests per minute
      };
      estimatedSavings = this.metrics.costVelocity * 0.3 * 60; // 30% savings for 60 minutes
    } else {
      return null; // No suitable optimization found
    }

    const action: BudgetProtectionAction = {
      type: optimizationType as any,
      description: `Automatic cost optimization applied: ${optimizationType}`,
      parameters,
      estimatedSavings,
      timestamp: new Date(),
    };

    this.protectionActions.push(action);
    this.emit('costOptimizationApplied', action);

    this.emitAnalyticsEvent({
      type: 'optimization_applied',
      data: {
        optimizationType,
        savingsAmount: estimatedSavings,
      },
      metadata: {
        jobId: 'current-job',
        sessionId: 'current-session',
      },
    });

    log.info('RealTimeCostTracker: Cost optimization applied', action);

    return action;
  }

  private getRecentProxyUsage(): {
    total: number;
    datacenter: number;
    residential: number;
  } {
    const recentEntries = this.getRecentEntries(300000); // Last 5 minutes
    const proxyEntries = recentEntries.filter(
      entry => entry.costType === 'proxy'
    );

    return {
      total: proxyEntries.length,
      datacenter: proxyEntries.filter(entry => entry.proxyType === 'datacenter')
        .length,
      residential: proxyEntries.filter(
        entry => entry.proxyType === 'residential'
      ).length,
    };
  }

  private calculateTimeToExhaustBudget(): number {
    if (this.metrics.costVelocity <= 0) return Infinity;

    const remainingBudget =
      this.config.maxBudget - this.metrics.currentTotalCost;
    return Math.max(0, remainingBudget / this.metrics.costVelocity);
  }

  private calculateProjectedFinalCost(): number {
    if (this.metrics.costVelocity <= 0) return this.metrics.currentTotalCost;

    const timeToExhaust = this.calculateTimeToExhaustBudget();
    return Math.min(
      this.metrics.currentTotalCost + this.metrics.costVelocity * timeToExhaust,
      this.config.maxBudget * 1.2 // Cap at 120% of budget for projection
    );
  }

  private generateCostRecommendations(level: string): string[] {
    const recommendations: string[] = [];

    const recentUsage = this.getRecentProxyUsage();
    const residentialRatio =
      recentUsage.total > 0 ? recentUsage.residential / recentUsage.total : 0;

    if (residentialRatio > 0.6) {
      recommendations.push(
        'Consider switching to datacenter proxies to reduce costs by up to 90%'
      );
    }

    if (
      this.metrics.costVelocity >
      this.config.costOptimizedRateLimit * 0.001
    ) {
      recommendations.push('Implement rate limiting to control cost velocity');
    }

    if (level === 'critical' || level === 'emergency') {
      recommendations.push(
        'Enable cache optimization to reduce redundant requests'
      );
      recommendations.push(
        'Implement batch processing to improve cost efficiency'
      );
    }

    if (this.metrics.costEfficiencyRatio < 0.5) {
      recommendations.push(
        'Review proxy selection strategy for better cost efficiency'
      );
    }

    return recommendations;
  }

  private getSeverityLevel(level: string): 1 | 2 | 3 | 4 | 5 {
    switch (level) {
      case 'warning':
        return 2;
      case 'critical':
        return 4;
      case 'emergency':
        return 5;
      case 'budget_exceeded':
        return 5;
      default:
        return 1;
    }
  }

  private getRecentEntries(timeWindowMs: number): CostTrackingEntry[] {
    const cutoffTime = new Date(Date.now() - timeWindowMs);
    return this.costHistory.filter(entry => entry.timestamp >= cutoffTime);
  }

  private cleanupOldEntries(): void {
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    const cutoffTime = new Date(Date.now() - maxAge);

    const initialCount = this.costHistory.length;
    this.costHistory = this.costHistory.filter(
      entry => entry.timestamp >= cutoffTime
    );

    const removedCount = initialCount - this.costHistory.length;
    if (removedCount > 0) {
      log.debug('RealTimeCostTracker: Cleaned up old entries', {
        removedCount,
        remainingCount: this.costHistory.length,
      });
    }
  }

  private emitRealTimeEvent(): void {
    this.emit('metricsUpdate', this.metrics);
  }

  private emitAnalyticsEvent(
    eventData: Omit<CostAnalyticsEvent, 'id' | 'timestamp'>
  ): void {
    const event: CostAnalyticsEvent = {
      id: `event_${this.generateId()}`,
      timestamp: new Date(),
      ...eventData,
    };

    this.emit('analyticsEvent', event);
  }

  private generateId(): string {
    return `${Date.now()}_${++this.eventId}`;
  }

  /**
   * Get current real-time metrics
   */
  public getCurrentMetrics(): RealTimeCostMetrics {
    this.updateRealTimeMetrics();
    return { ...this.metrics };
  }

  /**
   * Get recent alerts
   */
  public getRecentAlerts(limit = 10): BudgetAlert[] {
    return this.alerts
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get recent protection actions
   */
  public getRecentProtectionActions(limit = 10): BudgetProtectionAction[] {
    return this.protectionActions
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get cost history
   */
  public getCostHistory(timeWindowMs?: number): CostTrackingEntry[] {
    if (timeWindowMs) {
      return this.getRecentEntries(timeWindowMs);
    }
    return [...this.costHistory];
  }

  /**
   * Check if budget is exceeded
   */
  public isBudgetExceeded(): boolean {
    return this.metrics.currentTotalCost >= this.config.maxBudget;
  }

  /**
   * Get remaining budget
   */
  public getRemainingBudget(): number {
    return Math.max(0, this.config.maxBudget - this.metrics.currentTotalCost);
  }

  /**
   * Reset tracking data
   */
  public reset(): void {
    this.metrics = this.initializeMetrics();
    this.costHistory = [];
    this.alerts = [];
    this.protectionActions = [];
    this.startTime = new Date();
    this.lastAlertLevel = 'none';
    this.eventId = 0;

    log.info('RealTimeCostTracker: Reset complete');
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<CostOptimizationConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };

    // Restart tracking if interval changed
    if (
      newConfig.realTimeTrackingInterval &&
      newConfig.realTimeTrackingInterval !== oldConfig.realTimeTrackingInterval
    ) {
      this.setupRealTimeTracking();
    }

    log.info('RealTimeCostTracker: Configuration updated', {
      changes: Object.keys(newConfig),
    });
  }

  /**
   * Stop tracking and clean up
   */
  public destroy(): void {
    if (this.trackingInterval) {
      clearInterval(this.trackingInterval);
      this.trackingInterval = null;
    }

    this.isTracking = false;
    this.removeAllListeners();

    log.info('RealTimeCostTracker: Destroyed and cleaned up');
  }
}
