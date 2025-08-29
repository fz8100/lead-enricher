/**
 * Cost Optimization & Monitoring System
 * Main integration layer for comprehensive cost optimization
 */

import { Log } from '@apify/log';
import EventEmitter from 'events';

const log = new Log();
import { RealTimeCostTracker } from './real-time-tracker';
import { BudgetProtectionSystem } from './budget-protection';
import { CostOptimizationAlgorithms } from './optimization-algorithms';
import { CostMonitoringDashboard } from './dashboard';
import {
  CostOptimizationConfig,
  MonitoringConfiguration,
  CostDashboardData,
  CostOptimizationReport,
  BudgetAlert,
  RealTimeCostMetrics,
  CostOptimization,
  OptimizationRecommendation,
} from './interfaces';

export class CostOptimizationSystem extends EventEmitter {
  private config: CostOptimizationConfig;
  private monitoringConfig: MonitoringConfiguration;
  private realTimeTracker: RealTimeCostTracker;
  private budgetProtection: BudgetProtectionSystem;
  private optimizationAlgorithms: CostOptimizationAlgorithms;
  private monitoringDashboard: CostMonitoringDashboard;
  private isActive = false;

  constructor(
    config: CostOptimizationConfig,
    monitoringConfig: MonitoringConfiguration
  ) {
    super();
    this.config = config;
    this.monitoringConfig = monitoringConfig;

    // Initialize all subsystems
    this.realTimeTracker = new RealTimeCostTracker(config);
    this.budgetProtection = new BudgetProtectionSystem(
      config,
      this.realTimeTracker
    );
    this.optimizationAlgorithms = new CostOptimizationAlgorithms(config);
    this.monitoringDashboard = new CostMonitoringDashboard(
      monitoringConfig,
      config,
      this.realTimeTracker,
      this.budgetProtection,
      this.optimizationAlgorithms
    );

    this.setupSystemIntegration();

    log.info(
      'CostOptimizationSystem: Initialized complete cost optimization system',
      {
        maxBudget: this.config.maxBudget,
        realTimeTracking: true,
        budgetProtection: true,
        optimizationAlgorithms: true,
        monitoringDashboard: true,
      }
    );
  }

  private setupSystemIntegration(): void {
    // Integrate budget protection with optimization algorithms
    this.budgetProtection.on('rateLimitRequired', params => {
      log.info('CostOptimizationSystem: Rate limit requested', params);
      // Emit event for external rate limiting implementation
      super.emit('rateLimitRequired', params);
    });

    this.budgetProtection.on('proxyStrategyChange', params => {
      log.info(
        'CostOptimizationSystem: Proxy strategy change requested',
        params
      );
      // Emit event for external proxy strategy implementation
      super.emit('proxyStrategyChange', params);
    });

    this.budgetProtection.on('emergencyStop', params => {
      log.error('CostOptimizationSystem: Emergency stop requested', params);
      // Emit critical event for external emergency stop implementation
      super.emit('emergencyStop', params);
    });

    this.budgetProtection.on('cacheOptimization', params => {
      log.info('CostOptimizationSystem: Cache optimization requested', params);
      // Emit event for external cache optimization implementation
      super.emit('cacheOptimization', params);
    });

    // Integrate dashboard with other systems for real-time updates
    this.monitoringDashboard.on('dashboardUpdate', data => {
      // Emit dashboard updates for external consumers
      super.emit('dashboardUpdate', data);
    });

    this.monitoringDashboard.on('budgetAlert', alert => {
      // Forward budget alerts
      super.emit('budgetAlert', alert);
    });
  }

  /**
   * Start the complete cost optimization system
   */
  public start(): void {
    if (this.isActive) {
      log.warning('CostOptimizationSystem: Already active');
      return;
    }

    this.isActive = true;

    // Start monitoring dashboard
    this.monitoringDashboard.start();

    log.info('CostOptimizationSystem: Complete system started');
  }

  /**
   * Stop the cost optimization system
   */
  public stop(): void {
    if (!this.isActive) return;

    this.isActive = false;

    // Stop monitoring dashboard
    this.monitoringDashboard.stop();

    log.info('CostOptimizationSystem: Complete system stopped');
  }

  /**
   * Record a proxy request for cost tracking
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
    await this.realTimeTracker.recordProxyRequest(
      proxyType,
      success,
      platform,
      responseTime,
      leadId,
      sessionId,
      metadata
    );

    // Record performance data for optimization algorithms
    if (platform && responseTime !== undefined) {
      this.optimizationAlgorithms.recordProxyPerformance({
        proxyType,
        platform,
        timestamp: new Date(),
        successRate: success ? 1 : 0,
        avgResponseTime: responseTime,
        costPerRequest:
          proxyType === 'datacenter'
            ? this.config.datacenterCostPerRequest
            : this.config.residentialCostPerRequest,
        detectionRate: success ? 0 : 1,
        reliabilityScore: success ? 1 : 0,
      });
    }
  }

  /**
   * Record compute unit usage
   */
  public async recordComputeUsage(
    computeUnits: number,
    leadId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.realTimeTracker.recordComputeUsage(
      computeUnits,
      leadId,
      sessionId,
      metadata
    );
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
    await this.realTimeTracker.recordDataTransfer(
      dataMB,
      leadId,
      sessionId,
      metadata
    );
  }

  /**
   * Get optimal proxy selection for a request
   */
  public selectOptimalProxy(
    platform: 'google' | 'yelp',
    urgency: 'low' | 'medium' | 'high' | 'critical' = 'medium'
  ): {
    proxyType: 'datacenter' | 'residential';
    confidence: number;
    reasoning: string[];
    costImpact: number;
    performanceImpact: number;
  } {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    const historicalData = this.optimizationAlgorithms.getHistoricalData();

    const context = {
      currentMetrics: metrics,
      historicalData,
      platformRequirements: {
        google: {
          preferredProxyType: 'adaptive' as const,
          maxRequestRate: 60,
          reliabilityThreshold: 0.8,
          costSensitivity: 0.7,
        },
        yelp: {
          preferredProxyType: 'adaptive' as const,
          maxRequestRate: 40,
          reliabilityThreshold: 0.75,
          costSensitivity: 0.6,
        },
      },
      timeConstraints: {
        remainingBudgetTime: this.getRemainingBudgetTime(),
        targetCompletionTime: this.getRemainingBudgetTime() * 1.2,
        urgency,
      },
    };

    return this.optimizationAlgorithms.selectOptimalProxy(platform, context);
  }

  /**
   * Get optimization recommendations
   */
  public getOptimizationRecommendations(): OptimizationRecommendation[] {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    const historicalData = this.optimizationAlgorithms.getHistoricalData();

    const context = {
      currentMetrics: metrics,
      historicalData,
      platformRequirements: {
        google: {
          preferredProxyType: 'adaptive' as const,
          maxRequestRate: 60,
          reliabilityThreshold: 0.8,
          costSensitivity: 0.7,
        },
        yelp: {
          preferredProxyType: 'adaptive' as const,
          maxRequestRate: 40,
          reliabilityThreshold: 0.75,
          costSensitivity: 0.6,
        },
      },
      timeConstraints: {
        remainingBudgetTime: this.getRemainingBudgetTime(),
        targetCompletionTime: this.getRemainingBudgetTime() * 1.2,
        urgency: this.calculateUrgency(),
      },
    };

    return this.optimizationAlgorithms.generateOptimizationRecommendations(
      context
    );
  }

  /**
   * Get real-time metrics
   */
  public getCurrentMetrics(): RealTimeCostMetrics {
    return this.realTimeTracker.getCurrentMetrics();
  }

  /**
   * Get recent budget alerts
   */
  public getRecentAlerts(limit = 10): BudgetAlert[] {
    return this.realTimeTracker.getRecentAlerts(limit);
  }

  /**
   * Get complete dashboard data
   */
  public async getDashboardData(): Promise<CostDashboardData> {
    return this.monitoringDashboard.getDashboardData();
  }

  /**
   * Generate comprehensive cost report
   */
  public async generateCostReport(period: {
    start: Date;
    end: Date;
  }): Promise<CostOptimizationReport> {
    return this.monitoringDashboard.generateCostReport(period);
  }

  /**
   * Check if budget is exceeded
   */
  public isBudgetExceeded(): boolean {
    return this.realTimeTracker.isBudgetExceeded();
  }

  /**
   * Check if near budget threshold
   */
  public isNearBudgetThreshold(): boolean {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    const budgetUtilization = metrics.currentTotalCost / this.config.maxBudget;
    return budgetUtilization >= this.config.warningThreshold;
  }

  /**
   * Get remaining budget
   */
  public getRemainingBudget(): number {
    return this.realTimeTracker.getRemainingBudget();
  }

  /**
   * Get remaining budget time (minutes)
   */
  public getRemainingBudgetTime(): number {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    if (metrics.costVelocity <= 0) return Infinity;

    const remainingBudget = this.getRemainingBudget();
    return remainingBudget / metrics.costVelocity;
  }

  /**
   * Get budget utilization percentage
   */
  public getBudgetUtilization(): number {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    return (metrics.currentTotalCost / this.config.maxBudget) * 100;
  }

  /**
   * Force budget protection action
   */
  public async triggerBudgetProtection(
    actionType: 'rate_limit' | 'proxy_switch' | 'cache_optimize'
  ): Promise<void> {
    const metrics = this.realTimeTracker.getCurrentMetrics();

    switch (actionType) {
      case 'rate_limit':
        super.emit('rateLimitRequired', {
          newLimit: this.config.costOptimizedRateLimit,
          reason: 'Manual budget protection trigger',
        });
        break;

      case 'proxy_switch':
        super.emit('proxyStrategyChange', {
          forceDatacenter: true,
          reason: 'Manual budget protection trigger',
        });
        break;

      case 'cache_optimize':
        super.emit('cacheOptimization', {
          aggressiveMode: true,
          reason: 'Manual budget protection trigger',
        });
        break;
    }

    log.info('CostOptimizationSystem: Manual budget protection triggered', {
      actionType,
      currentCost: metrics.currentTotalCost,
      budgetUtilization: `${this.getBudgetUtilization().toFixed(2)}%`,
    });
  }

  /**
   * Reset all tracking data (useful for testing)
   */
  public reset(): void {
    this.realTimeTracker.reset();
    this.budgetProtection.resetEmergencyMode();

    log.info('CostOptimizationSystem: Complete system reset');
  }

  /**
   * Update system configuration
   */
  public updateConfig(
    costConfig?: Partial<CostOptimizationConfig>,
    monitoringConfig?: Partial<MonitoringConfiguration>
  ): void {
    if (costConfig) {
      this.config = { ...this.config, ...costConfig };
      this.realTimeTracker.updateConfig(this.config);
      this.optimizationAlgorithms.updateConfig(this.config);
    }

    if (monitoringConfig) {
      this.monitoringConfig = { ...this.monitoringConfig, ...monitoringConfig };
      this.monitoringDashboard.updateConfig(this.monitoringConfig);
    }

    log.info('CostOptimizationSystem: Configuration updated', {
      costConfigChanges: costConfig ? Object.keys(costConfig) : [],
      monitoringConfigChanges: monitoringConfig
        ? Object.keys(monitoringConfig)
        : [],
    });
  }

  /**
   * Get system status
   */
  public getSystemStatus(): {
    active: boolean;
    budgetProtectionActive: boolean;
    emergencyMode: boolean;
    currentCost: number;
    budgetUtilization: number;
    remainingBudget: number;
    costVelocity: number;
    activeAlerts: number;
  } {
    const metrics = this.realTimeTracker.getCurrentMetrics();
    const protectionStatus = this.budgetProtection.getProtectionStatus();
    const recentAlerts = this.realTimeTracker.getRecentAlerts(1);

    return {
      active: this.isActive,
      budgetProtectionActive: protectionStatus.active,
      emergencyMode: protectionStatus.emergencyMode,
      currentCost: metrics.currentTotalCost,
      budgetUtilization: this.getBudgetUtilization(),
      remainingBudget: this.getRemainingBudget(),
      costVelocity: metrics.costVelocity,
      activeAlerts: recentAlerts.length,
    };
  }

  private calculateUrgency(): 'low' | 'medium' | 'high' | 'critical' {
    const remainingTime = this.getRemainingBudgetTime();

    if (remainingTime < 30) return 'critical';
    if (remainingTime < 60) return 'high';
    if (remainingTime < 120) return 'medium';
    return 'low';
  }

  // Remove this method as it's inherited from EventEmitter

  /**
   * Clean up and destroy the system
   */
  public destroy(): void {
    this.stop();

    // Destroy all subsystems
    this.realTimeTracker.destroy();
    this.budgetProtection.destroy();
    this.monitoringDashboard.destroy();

    log.info(
      'CostOptimizationSystem: Complete system destroyed and cleaned up'
    );
  }
}

// Export all interfaces and classes
export type * from './interfaces';
export * from './real-time-tracker';
export * from './budget-protection';
export * from './optimization-algorithms';
export * from './dashboard';

// Default configurations
export const DEFAULT_COST_OPTIMIZATION_CONFIG: CostOptimizationConfig = {
  maxBudget: 10.0, // $10 USD
  warningThreshold: 0.8, // 80%
  criticalThreshold: 0.95, // 95%
  emergencyStopThreshold: 0.98, // 98%
  datacenterCostPerRequest: 0.0001, // $0.0001
  residentialCostPerRequest: 0.001, // $0.001
  computeUnitCost: 0.00001, // $0.00001 per compute unit
  dataTransferCostPerMB: 0.00001, // $0.00001 per MB
  costOptimizedRateLimit: 30, // requests per minute
  emergencyRateLimit: 5, // requests per minute
  realTimeTrackingInterval: 1000, // 1 second
  forecastingWindow: 60, // 60 minutes
  alertingInterval: 5000, // 5 seconds
  enableDynamicProxySelection: true,
  enableCacheOptimization: true,
  enableBatchProcessing: true,
  enablePredictiveScaling: true,
};

export const DEFAULT_MONITORING_CONFIG: MonitoringConfiguration = {
  refreshInterval: 5000, // 5 seconds
  historicalDataWindow: 24, // 24 hours
  alertingEnabled: true,
  costAlertThresholds: {
    warning: 0.8,
    critical: 0.95,
    emergency: 0.98,
  },
  notifications: {
    // email: ['admin@example.com'],
    // webhook: 'https://api.example.com/webhooks/cost-alerts'
  },
  metricsRetentionDays: 30,
  detailedLogsRetentionDays: 7,
  enableDataExport: true,
  exportFormats: ['json', 'csv'],
};
