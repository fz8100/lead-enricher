/**
 * Budget Protection System
 * Implements hard budget limits and automatic cost controls
 */

import { Log } from '@apify/log';
import EventEmitter from 'events';

const log = new Log();
import {
  CostOptimizationConfig,
  BudgetAlert,
  BudgetProtectionAction,
  CostForecast,
  CostRiskFactor,
  RealTimeCostMetrics,
} from './interfaces';
import { RealTimeCostTracker } from './real-time-tracker';

export interface BudgetProtectionRule {
  id: string;
  name: string;
  description: string;
  trigger: {
    type:
      | 'budget_percentage'
      | 'cost_velocity'
      | 'time_remaining'
      | 'efficiency_drop';
    threshold: number;
    duration?: number; // milliseconds
  };
  action: {
    type:
      | 'rate_limit'
      | 'proxy_switch'
      | 'emergency_stop'
      | 'notification'
      | 'cache_optimize';
    parameters: Record<string, any>;
    priority: number; // 1-5, higher is more urgent
  };
  enabled: boolean;
  cooldown: number; // milliseconds between actions
  lastTriggered?: Date;
}

export interface BudgetForecastEngine {
  shortTerm: {
    timeHorizon: number; // minutes
    accuracy: number; // 0.0 to 1.0
    lastUpdate: Date;
    prediction: number; // USD
  };
  mediumTerm: {
    timeHorizon: number; // minutes
    accuracy: number;
    lastUpdate: Date;
    prediction: number;
  };
  longTerm: {
    timeHorizon: number; // minutes
    accuracy: number;
    lastUpdate: Date;
    prediction: number;
  };
}

export class BudgetProtectionSystem extends EventEmitter {
  private config: CostOptimizationConfig;
  private costTracker: RealTimeCostTracker;
  private protectionRules: BudgetProtectionRule[] = [];
  private actionHistory: BudgetProtectionAction[] = [];
  private forecastEngine: BudgetForecastEngine;
  private isProtectionActive = true;
  private emergencyMode = false;
  private monitoringInterval: NodeJS.Timeout | null = null;

  constructor(
    config: CostOptimizationConfig,
    costTracker: RealTimeCostTracker
  ) {
    super();
    this.config = config;
    this.costTracker = costTracker;

    this.initializeProtectionRules();
    this.initializeForecastEngine();
    this.startMonitoring();

    // Listen to cost tracker events
    this.costTracker.on('budgetAlert', this.handleBudgetAlert.bind(this));
    this.costTracker.on('emergencyStop', this.handleEmergencyStop.bind(this));

    log.info('BudgetProtectionSystem: Initialized', {
      rulesCount: this.protectionRules.length,
      maxBudget: this.config.maxBudget,
      protectionActive: this.isProtectionActive,
    });
  }

  private initializeProtectionRules(): void {
    this.protectionRules = [
      {
        id: 'warning_threshold',
        name: 'Warning Threshold Protection',
        description:
          'Activate cost monitoring when warning threshold is reached',
        trigger: {
          type: 'budget_percentage',
          threshold: this.config.warningThreshold,
        },
        action: {
          type: 'notification',
          parameters: { level: 'warning' },
          priority: 2,
        },
        enabled: true,
        cooldown: 300000, // 5 minutes
      },
      {
        id: 'critical_rate_limit',
        name: 'Critical Rate Limiting',
        description: 'Apply rate limiting when critical threshold is reached',
        trigger: {
          type: 'budget_percentage',
          threshold: this.config.criticalThreshold,
        },
        action: {
          type: 'rate_limit',
          parameters: {
            newLimit: this.config.costOptimizedRateLimit,
            reduction: 0.5,
          },
          priority: 4,
        },
        enabled: true,
        cooldown: 60000, // 1 minute
      },
      {
        id: 'critical_proxy_switch',
        name: 'Critical Proxy Switch',
        description:
          'Switch to cheaper proxies when critical threshold is reached',
        trigger: {
          type: 'budget_percentage',
          threshold: this.config.criticalThreshold,
        },
        action: {
          type: 'proxy_switch',
          parameters: {
            forceDatacenter: true,
            residentialThreshold: 0.9,
          },
          priority: 4,
        },
        enabled: true,
        cooldown: 120000, // 2 minutes
      },
      {
        id: 'emergency_stop',
        name: 'Emergency Budget Stop',
        description: 'Emergency stop when budget is nearly exhausted',
        trigger: {
          type: 'budget_percentage',
          threshold: this.config.emergencyStopThreshold,
        },
        action: {
          type: 'emergency_stop',
          parameters: {
            immediate: true,
            preserveData: true,
          },
          priority: 5,
        },
        enabled: true,
        cooldown: 0, // No cooldown for emergency
      },
      {
        id: 'velocity_control',
        name: 'Cost Velocity Control',
        description: 'Control spending rate when cost velocity is too high',
        trigger: {
          type: 'cost_velocity',
          threshold: this.config.maxBudget * 0.1, // 10% of budget per minute
          duration: 60000, // Monitor over 1 minute
        },
        action: {
          type: 'rate_limit',
          parameters: {
            velocityBased: true,
            targetVelocity: this.config.maxBudget * 0.05, // 5% per minute
          },
          priority: 3,
        },
        enabled: true,
        cooldown: 180000, // 3 minutes
      },
      {
        id: 'efficiency_optimization',
        name: 'Efficiency Drop Response',
        description: 'Optimize when cost efficiency drops significantly',
        trigger: {
          type: 'efficiency_drop',
          threshold: 0.3, // 30% efficiency
          duration: 300000, // Monitor over 5 minutes
        },
        action: {
          type: 'cache_optimize',
          parameters: {
            aggressiveMode: true,
            cacheExpansion: 1.5,
          },
          priority: 3,
        },
        enabled: true,
        cooldown: 600000, // 10 minutes
      },
    ];
  }

  private initializeForecastEngine(): void {
    this.forecastEngine = {
      shortTerm: {
        timeHorizon: 15, // 15 minutes
        accuracy: 0.9,
        lastUpdate: new Date(),
        prediction: 0,
      },
      mediumTerm: {
        timeHorizon: 60, // 1 hour
        accuracy: 0.75,
        lastUpdate: new Date(),
        prediction: 0,
      },
      longTerm: {
        timeHorizon: 240, // 4 hours
        accuracy: 0.6,
        lastUpdate: new Date(),
        prediction: 0,
      },
    };
  }

  private startMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }

    this.monitoringInterval = setInterval(() => {
      if (this.isProtectionActive) {
        this.evaluateProtectionRules();
        this.updateForecast();
        this.assessRiskFactors();
      }
    }, this.config.alertingInterval);

    log.debug('BudgetProtectionSystem: Monitoring started');
  }

  private async evaluateProtectionRules(): Promise<void> {
    const metrics = this.costTracker.getCurrentMetrics();
    const currentTime = new Date();

    for (const rule of this.protectionRules) {
      if (!rule.enabled) continue;

      // Check cooldown
      if (
        rule.lastTriggered &&
        currentTime.getTime() - rule.lastTriggered.getTime() < rule.cooldown
      ) {
        continue;
      }

      const shouldTrigger = await this.shouldTriggerRule(rule, metrics);

      if (shouldTrigger) {
        await this.executeProtectionAction(rule);
        rule.lastTriggered = currentTime;
      }
    }
  }

  private async shouldTriggerRule(
    rule: BudgetProtectionRule,
    metrics: RealTimeCostMetrics
  ): Promise<boolean> {
    const budgetPercentage = metrics.currentTotalCost / this.config.maxBudget;

    switch (rule.trigger.type) {
      case 'budget_percentage':
        return budgetPercentage >= rule.trigger.threshold;

      case 'cost_velocity':
        return metrics.costVelocity >= rule.trigger.threshold;

      case 'time_remaining':
        const timeToExhaust =
          this.costTracker.getRemainingBudget() / metrics.costVelocity;
        return timeToExhaust <= rule.trigger.threshold;

      case 'efficiency_drop':
        return metrics.costEfficiencyRatio <= rule.trigger.threshold;

      default:
        return false;
    }
  }

  private async executeProtectionAction(
    rule: BudgetProtectionRule
  ): Promise<void> {
    const action: BudgetProtectionAction = {
      type: rule.action.type,
      description: `${rule.name}: ${rule.description}`,
      parameters: rule.action.parameters,
      estimatedSavings: await this.calculateEstimatedSavings(rule.action),
      timestamp: new Date(),
    };

    this.actionHistory.push(action);

    try {
      switch (action.type) {
        case 'rate_limit':
          await this.applyRateLimit(action.parameters);
          break;

        case 'proxy_switch':
          await this.switchProxyStrategy(action.parameters);
          break;

        case 'emergency_stop':
          await this.executeEmergencyStop(action.parameters);
          break;

        case 'notification':
          await this.sendNotification(action.parameters);
          break;

        case 'cache_optimize':
          await this.optimizeCache(action.parameters);
          break;
      }

      this.emit('actionExecuted', action);

      log.info('BudgetProtectionSystem: Protection action executed', {
        ruleId: rule.id,
        actionType: action.type,
        estimatedSavings: action.estimatedSavings,
      });
    } catch (error) {
      log.error('BudgetProtectionSystem: Failed to execute protection action', {
        ruleId: rule.id,
        actionType: action.type,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async calculateEstimatedSavings(
    actionParams: Record<string, unknown>
  ): Promise<number> {
    const metrics = this.costTracker.getCurrentMetrics();

    const actionType = actionParams.type as string;
    switch (actionType) {
      case 'rate_limit':
        const reductionRatio = (actionParams.reduction as number) || 0.5;
        return metrics.costVelocity * 60 * reductionRatio; // Savings for next hour

      case 'proxy_switch':
        const costDifference =
          this.config.residentialCostPerRequest -
          this.config.datacenterCostPerRequest;
        return metrics.residentialRequests * costDifference * 0.8; // 80% of residential requests

      case 'cache_optimize':
        return metrics.currentTotalCost * 0.15; // Assume 15% savings from caching

      default:
        return 0;
    }
  }

  private async applyRateLimit(
    parameters: Record<string, unknown>
  ): Promise<void> {
    // Emit event for rate limiting
    this.emit('rateLimitRequired', {
      newLimit:
        (parameters.newLimit as number) || this.config.costOptimizedRateLimit,
      velocityBased: (parameters.velocityBased as boolean) || false,
      targetVelocity: parameters.targetVelocity as number,
    });
  }

  private async switchProxyStrategy(
    parameters: Record<string, unknown>
  ): Promise<void> {
    // Emit event for proxy strategy change
    this.emit('proxyStrategyChange', {
      forceDatacenter: (parameters.forceDatacenter as boolean) || false,
      residentialThreshold: (parameters.residentialThreshold as number) || 0.8,
    });
  }

  private async executeEmergencyStop(
    parameters: Record<string, unknown>
  ): Promise<void> {
    this.emergencyMode = true;

    // Emit emergency stop event
    this.emit('emergencyStop', {
      immediate: (parameters.immediate as boolean) || true,
      preserveData: (parameters.preserveData as boolean) || true,
      reason: 'Budget protection emergency stop',
    });
  }

  private async sendNotification(
    parameters: Record<string, unknown>
  ): Promise<void> {
    const level = (parameters.level as string) || 'info';
    // Emit notification event
    this.emit('notification', {
      level,
      message: `Budget protection notification: ${level} threshold reached`,
      timestamp: new Date(),
    });
  }

  private async optimizeCache(
    parameters: Record<string, unknown>
  ): Promise<void> {
    // Emit cache optimization event
    this.emit('cacheOptimization', {
      aggressiveMode: (parameters.aggressiveMode as boolean) || false,
      cacheExpansion: (parameters.cacheExpansion as number) || 1.0,
    });
  }

  private updateForecast(): void {
    const metrics = this.costTracker.getCurrentMetrics();
    const currentTime = new Date();

    // Update short-term forecast (15 minutes)
    this.forecastEngine.shortTerm.prediction =
      metrics.currentTotalCost +
      metrics.costVelocity * this.forecastEngine.shortTerm.timeHorizon;
    this.forecastEngine.shortTerm.lastUpdate = currentTime;

    // Update medium-term forecast (1 hour)
    const avgVelocity = this.calculateAverageVelocity(900000); // 15 minutes
    this.forecastEngine.mediumTerm.prediction =
      metrics.currentTotalCost +
      avgVelocity * this.forecastEngine.mediumTerm.timeHorizon;
    this.forecastEngine.mediumTerm.lastUpdate = currentTime;

    // Update long-term forecast (4 hours)
    const longTermVelocity = this.calculateAverageVelocity(3600000); // 1 hour
    this.forecastEngine.longTerm.prediction =
      metrics.currentTotalCost +
      longTermVelocity * this.forecastEngine.longTerm.timeHorizon;
    this.forecastEngine.longTerm.lastUpdate = currentTime;
  }

  private calculateAverageVelocity(timeWindowMs: number): number {
    const costHistory = this.costTracker.getCostHistory(timeWindowMs);
    if (costHistory.length === 0) return 0;

    const totalCost = costHistory.reduce((sum, entry) => sum + entry.amount, 0);
    const timeSpanMinutes = timeWindowMs / 60000;

    return totalCost / timeSpanMinutes;
  }

  private assessRiskFactors(): void {
    const metrics = this.costTracker.getCurrentMetrics();
    const riskFactors: CostRiskFactor[] = [];

    // High cost velocity risk
    if (metrics.costVelocity > this.config.maxBudget * 0.1) {
      riskFactors.push({
        factor: 'High Cost Velocity',
        description: 'Current spending rate may exhaust budget quickly',
        impact: 'high',
        probability: 0.8,
        potentialCostIncrease: metrics.costVelocity * 60, // Next hour
        mitigation: 'Apply rate limiting or switch to cheaper proxies',
      });
    }

    // Low efficiency risk
    if (metrics.costEfficiencyRatio < 0.4) {
      riskFactors.push({
        factor: 'Low Cost Efficiency',
        description: 'Poor cost efficiency may lead to budget overrun',
        impact: 'medium',
        probability: 0.6,
        potentialCostIncrease: metrics.currentTotalCost * 0.3,
        mitigation: 'Optimize proxy selection and enable caching',
      });
    }

    // Time-based budget exhaustion risk
    const timeToExhaust =
      this.costTracker.getRemainingBudget() / metrics.costVelocity;
    if (timeToExhaust < 60) {
      // Less than 1 hour
      riskFactors.push({
        factor: 'Imminent Budget Exhaustion',
        description: 'Budget may be exhausted within the hour',
        impact: 'high',
        probability: 0.9,
        potentialCostIncrease: 0, // Already at limit
        mitigation: 'Implement emergency cost controls immediately',
      });
    }

    if (riskFactors.length > 0) {
      this.emit('riskAssessment', riskFactors);
    }
  }

  private async handleBudgetAlert(alert: BudgetAlert): Promise<void> {
    log.info('BudgetProtectionSystem: Handling budget alert', {
      level: alert.level,
      budgetPercentage: `${(alert.budgetPercentage * 100).toFixed(2)}%`,
    });

    // Automatic escalation based on alert level
    if (alert.level === 'critical' && !this.emergencyMode) {
      await this.escalateProtection();
    }
  }

  private async handleEmergencyStop(
    action: BudgetProtectionAction
  ): Promise<void> {
    this.emergencyMode = true;
    this.isProtectionActive = false; // Stop further protection actions

    log.error('BudgetProtectionSystem: Emergency stop activated', {
      estimatedSavings: action.estimatedSavings,
    });

    // Notify all systems of emergency stop
    this.emit('systemEmergencyStop', {
      reason: 'Budget exhaustion',
      preserveData: true,
      timestamp: new Date(),
    });
  }

  private async escalateProtection(): Promise<void> {
    // Enable more aggressive protection rules
    const emergencyRules = this.protectionRules.filter(
      rule => rule.action.priority >= 4
    );

    for (const rule of emergencyRules) {
      rule.cooldown = Math.min(rule.cooldown, 30000); // Max 30 second cooldown
      rule.enabled = true;
    }

    log.warning('BudgetProtectionSystem: Protection escalated', {
      emergencyRulesCount: emergencyRules.length,
    });
  }

  /**
   * Generate comprehensive cost forecast
   */
  public generateCostForecast(): CostForecast {
    const metrics = this.costTracker.getCurrentMetrics();

    // Calculate scenarios
    const currentVelocity = metrics.costVelocity;
    const optimisticVelocity = currentVelocity * 0.7; // 30% reduction
    const pessimisticVelocity = currentVelocity * 1.5; // 50% increase

    const remainingTime =
      this.costTracker.getRemainingBudget() / currentVelocity;

    return {
      projectedFinalCost: this.forecastEngine.mediumTerm.prediction,
      projectedTimeToCompletion: remainingTime,
      projectedBudgetOverrun: Math.max(
        0,
        this.forecastEngine.mediumTerm.prediction - this.config.maxBudget
      ),
      confidenceLevel: this.forecastEngine.mediumTerm.accuracy,

      optimisticScenario: {
        finalCost:
          metrics.currentTotalCost + optimisticVelocity * remainingTime,
        completionTime: remainingTime * 1.2, // 20% more time
        probability: 0.3,
      },

      pessimisticScenario: {
        finalCost:
          metrics.currentTotalCost + pessimisticVelocity * remainingTime,
        completionTime: remainingTime * 0.8, // 20% less time
        probability: 0.2,
      },

      mostLikelyScenario: {
        finalCost: this.forecastEngine.mediumTerm.prediction,
        completionTime: remainingTime,
        probability: 0.5,
      },

      costOptimizations: this.generateCostOptimizations(),
      riskFactors: this.getCurrentRiskFactors(),
    };
  }

  private generateCostOptimizations(): any[] {
    // This would integrate with the cost optimization algorithms
    return [];
  }

  private getCurrentRiskFactors(): CostRiskFactor[] {
    // Return current risk assessment
    return [];
  }

  /**
   * Get protection status
   */
  public getProtectionStatus(): {
    active: boolean;
    emergencyMode: boolean;
    rulesCount: number;
    actionsExecuted: number;
    lastActionTime?: Date;
  } {
    return {
      active: this.isProtectionActive,
      emergencyMode: this.emergencyMode,
      rulesCount: this.protectionRules.filter(r => r.enabled).length,
      actionsExecuted: this.actionHistory.length,
      lastActionTime:
        this.actionHistory.length > 0
          ? this.actionHistory[this.actionHistory.length - 1].timestamp
          : undefined,
    };
  }

  /**
   * Get recent actions
   */
  public getRecentActions(limit = 10): BudgetProtectionAction[] {
    return this.actionHistory
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Add custom protection rule
   */
  public addProtectionRule(rule: BudgetProtectionRule): void {
    this.protectionRules.push(rule);

    log.info('BudgetProtectionSystem: Custom protection rule added', {
      ruleId: rule.id,
      name: rule.name,
    });
  }

  /**
   * Enable/disable protection
   */
  public setProtectionActive(active: boolean): void {
    this.isProtectionActive = active;

    log.info('BudgetProtectionSystem: Protection status changed', {
      active: this.isProtectionActive,
    });
  }

  /**
   * Reset emergency mode
   */
  public resetEmergencyMode(): void {
    this.emergencyMode = false;
    this.isProtectionActive = true;

    log.info('BudgetProtectionSystem: Emergency mode reset');
  }

  /**
   * Clean up and destroy
   */
  public destroy(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }

    this.removeAllListeners();

    log.info('BudgetProtectionSystem: Destroyed and cleaned up');
  }
}
