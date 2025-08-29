/**
 * Cost Tracker for Proxy Management
 * Monitors and tracks proxy usage costs with intelligent cost optimization
 */

import { Log } from '@apify/log';

const log = new Log();
import { CostMetrics } from '../types/actor.types';

export interface CostConfig {
  maxBudget: number; // USD
  datacenterCostPerRequest: number; // USD
  residentialCostPerRequest: number; // USD
  warningThreshold: number; // 0.0 to 1.0 (percentage of budget)
  criticalThreshold: number; // 0.0 to 1.0 (percentage of budget)
  trackingInterval: number; // milliseconds
}

export interface RequestCostData {
  timestamp: Date;
  proxyType: 'datacenter' | 'residential';
  success: boolean;
  cost: number;
  platform?: 'google' | 'yelp';
  responseTime?: number;
}

export interface CostPrediction {
  projectedTotalCost: number;
  timeToExhaustBudget: number; // minutes
  recommendedRateLimit: number; // requests per minute
  costOptimizations: string[];
}

export interface CostAlert {
  level: 'warning' | 'critical' | 'budget_exceeded';
  message: string;
  currentCost: number;
  budgetPercentage: number;
  recommendation: string;
  timestamp: Date;
}

export class CostTracker {
  private config: CostConfig;
  private requestHistory: RequestCostData[] = [];
  private currentCost = 0;
  private datacenterRequests = 0;
  private residentialRequests = 0;
  private successfulRequests = 0;
  private failedRequests = 0;
  private alerts: CostAlert[] = [];
  private lastWarningLevel: 'none' | 'warning' | 'critical' = 'none';
  private trackingStartTime = Date.now();
  private costOptimizationRecommendations: Set<string> = new Set();

  constructor(maxBudget: number, customConfig?: Partial<CostConfig>) {
    this.config = {
      maxBudget,
      datacenterCostPerRequest: 0.0001, // $0.0001 per request (estimated)
      residentialCostPerRequest: 0.001, // $0.001 per request (estimated)
      warningThreshold: 0.8, // 80% of budget
      criticalThreshold: 0.95, // 95% of budget
      trackingInterval: 60000, // 1 minute
      ...customConfig,
    };

    log.info('CostTracker: Initialized', {
      maxBudget: this.config.maxBudget,
      datacenterCost: this.config.datacenterCostPerRequest,
      residentialCost: this.config.residentialCostPerRequest,
      warningThreshold: `${this.config.warningThreshold * 100}%`,
      criticalThreshold: `${this.config.criticalThreshold * 100}%`,
    });
  }

  /**
   * Record a proxy request and its associated cost
   */
  public async recordRequest(
    proxyType: 'datacenter' | 'residential',
    success: boolean,
    platform?: 'google' | 'yelp',
    responseTime?: number
  ): Promise<void> {
    const cost = this.getCostPerRequest(proxyType);
    const requestData: RequestCostData = {
      timestamp: new Date(),
      proxyType,
      success,
      cost,
      platform,
      responseTime,
    };

    // Add to history
    this.requestHistory.push(requestData);

    // Update counters
    this.currentCost += cost;
    if (proxyType === 'datacenter') {
      this.datacenterRequests++;
    } else {
      this.residentialRequests++;
    }

    if (success) {
      this.successfulRequests++;
    } else {
      this.failedRequests++;
    }

    // Check for cost alerts
    await this.checkCostAlerts();

    // Update cost optimizations
    this.updateCostOptimizations();

    // Clean up old history to prevent memory issues
    this.cleanupOldHistory();

    log.debug('CostTracker: Request recorded', {
      proxyType,
      success,
      cost,
      totalCost: this.currentCost,
      budgetUsed: `${((this.currentCost / this.config.maxBudget) * 100).toFixed(2)}%`,
    });
  }

  /**
   * Get cost per request for proxy type
   */
  public getCostPerRequest(proxyType: 'datacenter' | 'residential'): number {
    return proxyType === 'datacenter'
      ? this.config.datacenterCostPerRequest
      : this.config.residentialCostPerRequest;
  }

  /**
   * Check for cost threshold alerts
   */
  private async checkCostAlerts(): Promise<void> {
    const budgetPercentage = this.currentCost / this.config.maxBudget;

    // Budget exceeded
    if (budgetPercentage >= 1.0 && this.lastWarningLevel !== 'critical') {
      const alert: CostAlert = {
        level: 'budget_exceeded',
        message: 'Budget exceeded! Proxy usage should be stopped immediately.',
        currentCost: this.currentCost,
        budgetPercentage,
        recommendation:
          'Stop all proxy requests and review cost optimization strategies.',
        timestamp: new Date(),
      };

      this.alerts.push(alert);
      this.lastWarningLevel = 'critical';

      log.error('CostTracker: Budget exceeded', {
        currentCost: this.currentCost,
        maxBudget: this.config.maxBudget,
        overBudget: this.currentCost - this.config.maxBudget,
      });
    }
    // Critical threshold
    else if (
      budgetPercentage >= this.config.criticalThreshold &&
      this.lastWarningLevel !== 'critical'
    ) {
      const alert: CostAlert = {
        level: 'critical',
        message: `Critical: ${(budgetPercentage * 100).toFixed(1)}% of budget used`,
        currentCost: this.currentCost,
        budgetPercentage,
        recommendation:
          'Consider switching to datacenter proxies or reducing request rate.',
        timestamp: new Date(),
      };

      this.alerts.push(alert);
      this.lastWarningLevel = 'critical';

      log.error('CostTracker: Critical cost threshold reached', alert);
    }
    // Warning threshold
    else if (
      budgetPercentage >= this.config.warningThreshold &&
      this.lastWarningLevel === 'none'
    ) {
      const alert: CostAlert = {
        level: 'warning',
        message: `Warning: ${(budgetPercentage * 100).toFixed(1)}% of budget used`,
        currentCost: this.currentCost,
        budgetPercentage,
        recommendation:
          'Monitor proxy usage closely and consider cost optimizations.',
        timestamp: new Date(),
      };

      this.alerts.push(alert);
      this.lastWarningLevel = 'warning';

      log.warning('CostTracker: Warning cost threshold reached', alert);
    }
  }

  /**
   * Update cost optimization recommendations
   */
  private updateCostOptimizations(): void {
    const recentRequests = this.getRecentRequests(10 * 60 * 1000); // Last 10 minutes

    if (recentRequests.length === 0) return;

    const residentialCount = recentRequests.filter(
      r => r.proxyType === 'residential'
    ).length;
    const datacenterCount = recentRequests.filter(
      r => r.proxyType === 'datacenter'
    ).length;
    const successRate =
      recentRequests.filter(r => r.success).length / recentRequests.length;

    // Clear previous recommendations
    this.costOptimizationRecommendations.clear();

    // High residential proxy usage
    if (residentialCount > datacenterCount * 2) {
      this.costOptimizationRecommendations.add(
        'Consider using datacenter proxies more frequently to reduce costs'
      );
    }

    // Low success rate with expensive proxies
    if (successRate < 0.7 && residentialCount > 0) {
      this.costOptimizationRecommendations.add(
        'Low success rate with residential proxies - review detection patterns'
      );
    }

    // High request rate
    const requestRate = recentRequests.length / 10; // requests per minute
    if (requestRate > 20) {
      this.costOptimizationRecommendations.add(
        'High request rate detected - consider implementing intelligent delays'
      );
    }

    // Platform-specific optimizations
    const googleRequests = recentRequests.filter(r => r.platform === 'google');
    const yelpRequests = recentRequests.filter(r => r.platform === 'yelp');

    if (googleRequests.length > yelpRequests.length * 3) {
      this.costOptimizationRecommendations.add(
        'Google requests dominating - consider balancing platform usage'
      );
    }
  }

  /**
   * Get recent requests within time window
   */
  private getRecentRequests(timeWindowMs: number): RequestCostData[] {
    const cutoffTime = new Date(Date.now() - timeWindowMs);
    return this.requestHistory.filter(r => r.timestamp >= cutoffTime);
  }

  /**
   * Clean up old history to prevent memory issues
   */
  private cleanupOldHistory(): void {
    const maxHistoryAge = 24 * 60 * 60 * 1000; // 24 hours
    const cutoffTime = new Date(Date.now() - maxHistoryAge);

    const initialCount = this.requestHistory.length;
    this.requestHistory = this.requestHistory.filter(
      r => r.timestamp >= cutoffTime
    );

    const removedCount = initialCount - this.requestHistory.length;
    if (removedCount > 0) {
      log.debug('CostTracker: Cleaned up old history', {
        removedEntries: removedCount,
        remainingEntries: this.requestHistory.length,
      });
    }
  }

  /**
   * Get current cost metrics
   */
  public getCostMetrics(): CostMetrics {
    const budgetUsed = this.currentCost / this.config.maxBudget;
    const prediction = this.generateCostPrediction();

    return {
      datacenterRequests: this.datacenterRequests,
      residentialRequests: this.residentialRequests,
      totalCostUSD: this.currentCost,
      isNearThreshold: budgetUsed >= this.config.warningThreshold,
      costPerRequest: {
        datacenter: this.config.datacenterCostPerRequest,
        residential: this.config.residentialCostPerRequest,
      },
      projectedTotalCost: prediction.projectedTotalCost,
    };
  }

  /**
   * Generate cost prediction based on current usage patterns
   */
  public generateCostPrediction(): CostPrediction {
    const recentRequests = this.getRecentRequests(30 * 60 * 1000); // Last 30 minutes

    if (recentRequests.length === 0) {
      return {
        projectedTotalCost: this.currentCost,
        timeToExhaustBudget: Infinity,
        recommendedRateLimit: 10,
        costOptimizations: Array.from(this.costOptimizationRecommendations),
      };
    }

    // Calculate average cost per minute
    const timeSpanMinutes = 30;
    const avgCostPerMinute =
      recentRequests.reduce((sum, r) => sum + r.cost, 0) / timeSpanMinutes;

    // Calculate remaining budget and time
    const remainingBudget = this.config.maxBudget - this.currentCost;
    const timeToExhaustBudget =
      remainingBudget > 0 ? remainingBudget / avgCostPerMinute : 0;

    // Project total cost if current rate continues
    const runtimeMinutes = (Date.now() - this.trackingStartTime) / 60000;
    const totalRuntimeProjection = runtimeMinutes + timeToExhaustBudget;
    const projectedTotalCost = Math.min(
      this.currentCost + avgCostPerMinute * timeToExhaustBudget,
      this.config.maxBudget
    );

    // Calculate recommended rate limit to stay within budget
    const avgRequestsPerMinute = recentRequests.length / timeSpanMinutes;
    const budgetMultiplier =
      remainingBudget / (avgCostPerMinute * timeToExhaustBudget || 1);
    const recommendedRateLimit = Math.max(
      1,
      Math.floor(avgRequestsPerMinute * budgetMultiplier * 0.8)
    );

    return {
      projectedTotalCost,
      timeToExhaustBudget,
      recommendedRateLimit,
      costOptimizations: Array.from(this.costOptimizationRecommendations),
    };
  }

  /**
   * Get escalation cost impact
   */
  public getEscalationCostImpact(): number {
    return (
      this.config.residentialCostPerRequest -
      this.config.datacenterCostPerRequest
    );
  }

  /**
   * Check if budget allows for residential proxy escalation
   */
  public canAffordEscalation(estimatedRequests: number): boolean {
    const escalationCost = estimatedRequests * this.getEscalationCostImpact();
    return this.currentCost + escalationCost <= this.config.maxBudget;
  }

  /**
   * Get cost breakdown by platform
   */
  public getPlatformCostBreakdown(): Record<
    string,
    { requests: number; cost: number; successRate: number }
  > {
    const breakdown: Record<
      string,
      { requests: number; cost: number; successRate: number }
    > = {};

    for (const request of this.requestHistory) {
      const platform = request.platform || 'unknown';

      if (!breakdown[platform]) {
        breakdown[platform] = { requests: 0, cost: 0, successRate: 0 };
      }

      breakdown[platform].requests++;
      breakdown[platform].cost += request.cost;
    }

    // Calculate success rates
    for (const [platform, data] of Object.entries(breakdown)) {
      const platformRequests = this.requestHistory.filter(
        r => (r.platform || 'unknown') === platform
      );
      const successful = platformRequests.filter(r => r.success).length;
      data.successRate = data.requests > 0 ? successful / data.requests : 0;
    }

    return breakdown;
  }

  /**
   * Get cost efficiency metrics
   */
  public getCostEfficiency(): {
    costPerSuccessfulRequest: number;
    successRate: number;
    wastedCost: number;
    efficiencyRating: 'excellent' | 'good' | 'fair' | 'poor';
  } {
    const totalRequests = this.successfulRequests + this.failedRequests;
    const successRate =
      totalRequests > 0 ? this.successfulRequests / totalRequests : 0;
    const costPerSuccessfulRequest =
      this.successfulRequests > 0
        ? this.currentCost / this.successfulRequests
        : 0;
    const wastedCost =
      this.failedRequests * (this.currentCost / Math.max(totalRequests, 1));

    let efficiencyRating: 'excellent' | 'good' | 'fair' | 'poor' = 'poor';
    if (successRate >= 0.9 && costPerSuccessfulRequest <= 0.002) {
      efficiencyRating = 'excellent';
    } else if (successRate >= 0.8 && costPerSuccessfulRequest <= 0.005) {
      efficiencyRating = 'good';
    } else if (successRate >= 0.6 && costPerSuccessfulRequest <= 0.01) {
      efficiencyRating = 'fair';
    }

    return {
      costPerSuccessfulRequest,
      successRate,
      wastedCost,
      efficiencyRating,
    };
  }

  /**
   * Get recent alerts
   */
  public getRecentAlerts(limit = 10): CostAlert[] {
    return this.alerts
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Check if budget is exceeded
   */
  public isBudgetExceeded(): boolean {
    return this.currentCost >= this.config.maxBudget;
  }

  /**
   * Check if near budget threshold
   */
  public isNearBudgetThreshold(): boolean {
    return (
      this.currentCost / this.config.maxBudget >= this.config.warningThreshold
    );
  }

  /**
   * Get remaining budget
   */
  public getRemainingBudget(): number {
    return Math.max(0, this.config.maxBudget - this.currentCost);
  }

  /**
   * Reset cost tracking (useful for testing or new runs)
   */
  public reset(): void {
    this.requestHistory = [];
    this.currentCost = 0;
    this.datacenterRequests = 0;
    this.residentialRequests = 0;
    this.successfulRequests = 0;
    this.failedRequests = 0;
    this.alerts = [];
    this.lastWarningLevel = 'none';
    this.trackingStartTime = Date.now();
    this.costOptimizationRecommendations.clear();

    log.info('CostTracker: Reset all tracking data');
  }

  /**
   * Get total number of requests
   */
  public getTotalRequests(): number {
    return this.datacenterRequests + this.residentialRequests;
  }

  /**
   * Get successful requests count
   */
  public getSuccessfulRequests(): number {
    return this.successfulRequests;
  }

  /**
   * Export cost data for reporting
   */
  public exportCostData(): {
    config: CostConfig;
    summary: {
      totalCost: number;
      totalRequests: number;
      successRate: number;
      efficiency: ReturnType<typeof this.getCostEfficiency>;
      prediction: CostPrediction;
    };
    platformBreakdown: ReturnType<typeof this.getPlatformCostBreakdown>;
    recentHistory: RequestCostData[];
    alerts: CostAlert[];
  } {
    return {
      config: this.config,
      summary: {
        totalCost: this.currentCost,
        totalRequests: this.getTotalRequests(),
        successRate:
          this.getTotalRequests() > 0
            ? this.successfulRequests / this.getTotalRequests()
            : 0,
        efficiency: this.getCostEfficiency(),
        prediction: this.generateCostPrediction(),
      },
      platformBreakdown: this.getPlatformCostBreakdown(),
      recentHistory: this.getRecentRequests(60 * 60 * 1000), // Last hour
      alerts: this.getRecentAlerts(),
    };
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<CostConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };

    log.info('CostTracker: Configuration updated', {
      oldMaxBudget: oldConfig.maxBudget,
      newMaxBudget: this.config.maxBudget,
      changes: Object.keys(newConfig),
    });
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    this.requestHistory = [];
    this.alerts = [];
    this.costOptimizationRecommendations.clear();

    log.info('CostTracker: Destroyed and cleaned up resources');
  }
}
