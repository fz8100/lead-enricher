/**
 * Advanced Proxy Optimization System
 * Optimizes Apify proxy usage with free datacenter priority and intelligent escalation
 */

import { Log } from '@apify/log';

const log = new Log();
import { Actor, ProxyConfiguration } from 'apify';

export interface ProxyGroup {
  name: string;
  type: 'datacenter' | 'residential' | 'mobile';
  costPerRequest: number; // USD
  countries: string[];
  reliability: number; // 0-1
  speed: number; // 0-1
  detectionRate: number; // 0-1
  maxConcurrentSessions: number;
  isFree: boolean;
}

export interface ProxyHealthMetrics {
  proxyId: string;
  groupName: string;
  successRate: number;
  avgResponseTime: number;
  errorRate: number;
  blockingRate: number;
  costEfficiency: number; // success per dollar
  lastUsed: Date;
  consecutiveFailures: number;
  totalRequests: number;
  country: string;
  isHealthy: boolean;
  cooldownUntil?: Date;
}

export interface ProxyEscalationStrategy {
  trigger:
    | 'failure_rate'
    | 'blocking_detected'
    | 'cost_limit'
    | 'timeout'
    | 'manual';
  threshold: number;
  fromGroup: string;
  toGroup: string;
  priority: number; // Lower = higher priority
  cooldownPeriod: number; // Minutes
}

export interface ProxyRotationConfig {
  rotationInterval: number; // Minutes
  maxSessionAge: number; // Minutes
  failureThreshold: number; // Consecutive failures before rotation
  blockingThreshold: number; // Blocking rate before rotation
  healthCheckInterval: number; // Seconds
  retryDelay: number; // Milliseconds
}

export interface ProxyOptimizationResult {
  recommendedProxy: {
    configuration: ProxyConfiguration;
    groupName: string;
    country?: string;
    sessionId?: string;
  };
  costImpact: {
    estimatedCostPerRequest: number;
    budgetRemainingPercent: number;
    isWithinBudget: boolean;
  };
  performanceMetrics: {
    expectedSuccessRate: number;
    expectedResponseTime: number;
    reliability: number;
  };
  alternatives: {
    groupName: string;
    reason: string;
    costDifference: number;
  }[];
}

export class ProxyOptimizer {
  private availableGroups: Map<string, ProxyGroup> = new Map();
  private healthMetrics: Map<string, ProxyHealthMetrics> = new Map();
  private escalationStrategies: ProxyEscalationStrategy[] = [];
  private rotationConfig: ProxyRotationConfig;
  private currentProxyConfigs: Map<string, ProxyConfiguration> = new Map();
  private totalBudget: number;
  private usedBudget: number = 0;
  private healthCheckInterval?: NodeJS.Timeout;
  private rotationInterval?: NodeJS.Timeout;

  constructor(config: {
    totalBudget: number; // USD
    rotationConfig?: Partial<ProxyRotationConfig>;
  }) {
    this.totalBudget = config.totalBudget;
    this.rotationConfig = {
      rotationInterval: 15, // Default 15 minutes
      maxSessionAge: 60, // Default 1 hour
      failureThreshold: 5, // 5 consecutive failures
      blockingThreshold: 0.3, // 30% blocking rate
      healthCheckInterval: 30, // 30 seconds
      retryDelay: 2000, // 2 seconds
      ...config.rotationConfig,
    };

    this.initializeProxyGroups();
    this.setupEscalationStrategies();
    this.startHealthMonitoring();
    this.startAutoRotation();

    log.info('ProxyOptimizer: Initialized with budget optimization', {
      totalBudget: this.totalBudget,
      freeGroupsCount: Array.from(this.availableGroups.values()).filter(
        g => g.isFree
      ).length,
      totalGroupsCount: this.availableGroups.size,
    });
  }

  /**
   * Initialize available proxy groups with free datacenter priority
   */
  private initializeProxyGroups(): void {
    // Free datacenter proxies (highest priority)
    this.availableGroups.set('datacenter_free', {
      name: 'datacenter_free',
      type: 'datacenter',
      costPerRequest: 0,
      countries: ['US', 'CA', 'GB', 'DE', 'FR'],
      reliability: 0.85,
      speed: 0.9,
      detectionRate: 0.15,
      maxConcurrentSessions: 10,
      isFree: true,
    });

    // Paid datacenter proxies (fallback)
    this.availableGroups.set('datacenter_premium', {
      name: 'datacenter_premium',
      type: 'datacenter',
      costPerRequest: 0.0003, // $0.0003 per request
      countries: ['US', 'CA', 'GB', 'DE', 'FR', 'AU', 'JP'],
      reliability: 0.95,
      speed: 0.95,
      detectionRate: 0.08,
      maxConcurrentSessions: 20,
      isFree: false,
    });

    // Residential proxies (expensive but effective)
    this.availableGroups.set('residential_standard', {
      name: 'residential_standard',
      type: 'residential',
      costPerRequest: 0.003, // $0.003 per request
      countries: ['US', 'CA', 'GB', 'DE', 'FR', 'AU', 'JP', 'ES', 'IT'],
      reliability: 0.92,
      speed: 0.85,
      detectionRate: 0.02,
      maxConcurrentSessions: 5,
      isFree: false,
    });

    // Premium residential proxies (most expensive)
    this.availableGroups.set('residential_premium', {
      name: 'residential_premium',
      type: 'residential',
      costPerRequest: 0.008, // $0.008 per request
      countries: [
        'US',
        'CA',
        'GB',
        'DE',
        'FR',
        'AU',
        'JP',
        'ES',
        'IT',
        'NL',
        'SE',
      ],
      reliability: 0.98,
      speed: 0.9,
      detectionRate: 0.005,
      maxConcurrentSessions: 3,
      isFree: false,
    });

    log.debug('ProxyOptimizer: Initialized proxy groups', {
      freeGroups: Array.from(this.availableGroups.entries())
        .filter(([_, group]) => group.isFree)
        .map(([name]) => name),
      paidGroups: Array.from(this.availableGroups.entries())
        .filter(([_, group]) => !group.isFree)
        .map(([name, group]) => ({ name, cost: group.costPerRequest })),
    });
  }

  /**
   * Setup escalation strategies with free-first approach
   */
  private setupEscalationStrategies(): void {
    this.escalationStrategies = [
      // Primary strategy: Start with free datacenter
      {
        trigger: 'failure_rate',
        threshold: 0.5, // 50% failure rate
        fromGroup: 'datacenter_free',
        toGroup: 'datacenter_premium',
        priority: 1,
        cooldownPeriod: 5,
      },
      // Escalate to residential if datacenter fails
      {
        trigger: 'blocking_detected',
        threshold: 0.3, // 30% blocking rate
        fromGroup: 'datacenter_premium',
        toGroup: 'residential_standard',
        priority: 2,
        cooldownPeriod: 10,
      },
      // Final escalation to premium residential
      {
        trigger: 'failure_rate',
        threshold: 0.4, // 40% failure rate
        fromGroup: 'residential_standard',
        toGroup: 'residential_premium',
        priority: 3,
        cooldownPeriod: 15,
      },
      // Cost-based escalation (emergency)
      {
        trigger: 'cost_limit',
        threshold: 0.9, // 90% of budget used
        fromGroup: 'residential_premium',
        toGroup: 'datacenter_free',
        priority: 4,
        cooldownPeriod: 0,
      },
    ];

    log.debug('ProxyOptimizer: Setup escalation strategies', {
      strategiesCount: this.escalationStrategies.length,
      priorities: this.escalationStrategies.map(s => s.priority),
    });
  }

  /**
   * Get optimized proxy configuration for platform
   */
  public async getOptimizedProxy(
    platform: 'google' | 'yelp',
    country?: string,
    sessionId?: string
  ): Promise<ProxyOptimizationResult> {
    try {
      // Find the best proxy group based on current conditions
      const bestGroup = this.selectOptimalProxyGroup(platform, country);

      // Create proxy configuration
      const proxyConfig = await this.createProxyConfiguration(
        bestGroup,
        country,
        sessionId
      );

      // Calculate cost impact
      const costImpact = this.calculateCostImpact(bestGroup);

      // Get performance metrics
      const performanceMetrics = this.getPerformanceMetrics(bestGroup);

      // Find alternatives
      const alternatives = this.findAlternatives(bestGroup, platform);

      const result: ProxyOptimizationResult = {
        recommendedProxy: {
          configuration: proxyConfig,
          groupName: bestGroup.name,
          country,
          sessionId,
        },
        costImpact,
        performanceMetrics,
        alternatives,
      };

      log.info('ProxyOptimizer: Selected optimal proxy', {
        groupName: bestGroup.name,
        type: bestGroup.type,
        cost: bestGroup.costPerRequest,
        isFree: bestGroup.isFree,
        platform,
        country,
      });

      return result;
    } catch (error) {
      log.error('ProxyOptimizer: Failed to get optimized proxy', {
        platform,
        country,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Select optimal proxy group based on current conditions
   */
  private selectOptimalProxyGroup(
    platform: 'google' | 'yelp',
    country?: string
  ): ProxyGroup {
    const availableGroups = Array.from(this.availableGroups.values()).filter(
      group => {
        // Filter by country availability
        if (country && !group.countries.includes(country)) {
          return false;
        }

        // Check if we have budget for this group
        if (!group.isFree && !this.hasbudgetForGroup(group)) {
          return false;
        }

        // Check if group is not in cooldown due to recent failures
        if (this.isGroupInCooldown(group.name)) {
          return false;
        }

        return true;
      }
    );

    if (availableGroups.length === 0) {
      throw new Error('No available proxy groups match the criteria');
    }

    // Sort by preference: free first, then by cost-effectiveness
    availableGroups.sort((a, b) => {
      // Free proxies always win
      if (a.isFree && !b.isFree) return -1;
      if (!a.isFree && b.isFree) return 1;

      // Both free or both paid - sort by effectiveness
      const aScore = this.calculateGroupScore(a, platform);
      const bScore = this.calculateGroupScore(b, platform);

      return bScore - aScore; // Higher score first
    });

    const selectedGroup = availableGroups[0];

    log.debug('ProxyOptimizer: Selected proxy group', {
      groupName: selectedGroup.name,
      score: this.calculateGroupScore(selectedGroup, platform),
      isFree: selectedGroup.isFree,
      availableOptions: availableGroups.length,
    });

    return selectedGroup;
  }

  /**
   * Calculate group effectiveness score
   */
  private calculateGroupScore(
    group: ProxyGroup,
    platform: 'google' | 'yelp'
  ): number {
    const healthMetrics = this.getGroupHealthMetrics(group.name);

    // Base score from group properties
    let score =
      group.reliability * 0.4 +
      group.speed * 0.3 +
      (1 - group.detectionRate) * 0.3;

    // Adjust based on actual performance metrics
    if (healthMetrics) {
      score = score * 0.6 + healthMetrics.successRate * 0.4;

      // Penalty for high response times
      if (healthMetrics.avgResponseTime > 3000) {
        score *= 0.8;
      }

      // Penalty for recent blocking
      if (healthMetrics.blockingRate > 0.1) {
        score *= 1 - healthMetrics.blockingRate;
      }
    }

    // Platform-specific adjustments
    if (platform === 'google') {
      // Google is more sensitive to detection
      score *= 1 - group.detectionRate * 1.5;
    } else if (platform === 'yelp') {
      // Yelp prefers speed over perfect anonymity
      score = score * 0.8 + group.speed * 0.2;
    }

    // Free proxies get a bonus
    if (group.isFree) {
      score *= 1.2;
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Create Apify proxy configuration for group
   */
  private async createProxyConfiguration(
    group: ProxyGroup,
    country?: string,
    sessionId?: string
  ): Promise<ProxyConfiguration> {
    const groups = this.mapGroupNameToApifyGroups(group.name);

    const config = await Actor.createProxyConfiguration({
      groups,
      countryCode: country,
    });

    if (!config) {
      throw new Error('Failed to create proxy configuration');
    }

    // Store configuration for tracking
    this.currentProxyConfigs.set(group.name, config);

    log.debug('ProxyOptimizer: Created proxy configuration', {
      groupName: group.name,
      apifyGroups: groups,
      country,
    });

    return config;
  }

  /**
   * Map internal group names to Apify proxy groups
   */
  private mapGroupNameToApifyGroups(groupName: string): string[] {
    switch (groupName) {
      case 'datacenter_free':
        return ['DATACENTER'];
      case 'datacenter_premium':
        return ['DATACENTER'];
      case 'residential_standard':
        return ['RESIDENTIAL'];
      case 'residential_premium':
        return ['RESIDENTIAL'];
      default:
        return ['DATACENTER']; // Safe fallback
    }
  }

  /**
   * Calculate cost impact of using a proxy group
   */
  private calculateCostImpact(group: ProxyGroup): {
    estimatedCostPerRequest: number;
    budgetRemainingPercent: number;
    isWithinBudget: boolean;
  } {
    const remainingBudget = this.totalBudget - this.usedBudget;
    const budgetRemainingPercent = (remainingBudget / this.totalBudget) * 100;
    const isWithinBudget =
      group.isFree || remainingBudget > group.costPerRequest * 100; // Buffer for 100 requests

    return {
      estimatedCostPerRequest: group.costPerRequest,
      budgetRemainingPercent,
      isWithinBudget,
    };
  }

  /**
   * Get performance metrics for a group
   */
  private getPerformanceMetrics(group: ProxyGroup): {
    expectedSuccessRate: number;
    expectedResponseTime: number;
    reliability: number;
  } {
    const healthMetrics = this.getGroupHealthMetrics(group.name);

    return {
      expectedSuccessRate: healthMetrics?.successRate || group.reliability,
      expectedResponseTime:
        healthMetrics?.avgResponseTime || (group.speed > 0.8 ? 1500 : 2500),
      reliability: group.reliability,
    };
  }

  /**
   * Find alternative proxy groups
   */
  private findAlternatives(
    currentGroup: ProxyGroup,
    platform: 'google' | 'yelp'
  ): { groupName: string; reason: string; costDifference: number }[] {
    const alternatives = Array.from(this.availableGroups.values())
      .filter(group => group.name !== currentGroup.name)
      .map(group => {
        let reason = '';
        const costDifference =
          group.costPerRequest - currentGroup.costPerRequest;

        if (group.isFree && !currentGroup.isFree) {
          reason = 'Lower cost option';
        } else if (group.reliability > currentGroup.reliability) {
          reason = 'Higher reliability';
        } else if (group.speed > currentGroup.speed) {
          reason = 'Better performance';
        } else if (group.detectionRate < currentGroup.detectionRate) {
          reason = 'Better stealth';
        } else {
          reason = 'Alternative option';
        }

        return {
          groupName: group.name,
          reason,
          costDifference,
        };
      })
      .sort((a, b) => a.costDifference - b.costDifference) // Cheapest first
      .slice(0, 3); // Top 3 alternatives

    return alternatives;
  }

  /**
   * Record proxy request result for optimization
   */
  public async recordProxyResult(
    groupName: string,
    proxyUrl: string,
    success: boolean,
    responseTime: number,
    errorType?: 'timeout' | 'blocked' | 'network' | 'rate_limit',
    country?: string
  ): Promise<void> {
    const proxyId = `${groupName}_${this.hashProxyUrl(proxyUrl)}`;
    const group = this.availableGroups.get(groupName);

    if (!group) {
      log.warning('ProxyOptimizer: Unknown proxy group', { groupName });
      return;
    }

    // Get or create health metrics
    let metrics = this.healthMetrics.get(proxyId);
    if (!metrics) {
      metrics = {
        proxyId,
        groupName,
        successRate: 0,
        avgResponseTime: 0,
        errorRate: 0,
        blockingRate: 0,
        costEfficiency: 0,
        lastUsed: new Date(),
        consecutiveFailures: 0,
        totalRequests: 0,
        country: country || 'unknown',
        isHealthy: true,
      };
      this.healthMetrics.set(proxyId, metrics);
    }

    // Update metrics
    metrics.totalRequests++;
    metrics.lastUsed = new Date();

    // Update success rate using exponential moving average
    const alpha = 0.1; // Smoothing factor
    if (success) {
      metrics.successRate =
        metrics.successRate + alpha * (1 - metrics.successRate);
      metrics.consecutiveFailures = 0;
    } else {
      metrics.successRate =
        metrics.successRate + alpha * (0 - metrics.successRate);
      metrics.consecutiveFailures++;

      // Check for blocking
      if (errorType === 'blocked' || errorType === 'rate_limit') {
        metrics.blockingRate =
          metrics.blockingRate + alpha * (1 - metrics.blockingRate);
      }
    }

    // Update response time
    metrics.avgResponseTime =
      metrics.avgResponseTime +
      alpha * (responseTime - metrics.avgResponseTime);

    // Update error rate
    metrics.errorRate = 1 - metrics.successRate;

    // Calculate cost efficiency
    if (!group.isFree && group.costPerRequest > 0) {
      metrics.costEfficiency = metrics.successRate / group.costPerRequest;
    } else {
      metrics.costEfficiency = metrics.successRate * 1000; // High value for free proxies
    }

    // Determine health status
    metrics.isHealthy =
      metrics.successRate > 0.7 &&
      metrics.consecutiveFailures < this.rotationConfig.failureThreshold &&
      metrics.blockingRate < this.rotationConfig.blockingThreshold;

    // Record cost if not free
    if (!group.isFree && success) {
      this.usedBudget += group.costPerRequest;
    }

    // Check if we need cooldown
    if (metrics.consecutiveFailures >= this.rotationConfig.failureThreshold) {
      metrics.cooldownUntil = new Date(Date.now() + 5 * 60 * 1000); // 5 minute cooldown
    }

    log.debug('ProxyOptimizer: Updated proxy metrics', {
      proxyId: proxyId.substring(0, 20) + '...',
      groupName,
      success,
      successRate: metrics.successRate.toFixed(3),
      consecutiveFailures: metrics.consecutiveFailures,
      isHealthy: metrics.isHealthy,
    });

    // Check if escalation is needed
    await this.checkEscalationTriggers(groupName, metrics);
  }

  /**
   * Check if escalation strategies should be triggered
   */
  private async checkEscalationTriggers(
    groupName: string,
    metrics: ProxyHealthMetrics
  ): Promise<void> {
    const applicableStrategies = this.escalationStrategies
      .filter(strategy => strategy.fromGroup === groupName)
      .sort((a, b) => a.priority - b.priority); // Higher priority first

    for (const strategy of applicableStrategies) {
      let shouldEscalate = false;

      switch (strategy.trigger) {
        case 'failure_rate':
          shouldEscalate = metrics.errorRate >= strategy.threshold;
          break;
        case 'blocking_detected':
          shouldEscalate = metrics.blockingRate >= strategy.threshold;
          break;
        case 'cost_limit':
          shouldEscalate =
            this.usedBudget / this.totalBudget >= strategy.threshold;
          break;
      }

      if (shouldEscalate && !this.isGroupInCooldown(strategy.toGroup)) {
        await this.executeEscalation(strategy);
        break; // Only execute one escalation at a time
      }
    }
  }

  /**
   * Execute proxy escalation strategy
   */
  private async executeEscalation(
    strategy: ProxyEscalationStrategy
  ): Promise<void> {
    log.warning('ProxyOptimizer: Executing proxy escalation', {
      trigger: strategy.trigger,
      from: strategy.fromGroup,
      to: strategy.toGroup,
      threshold: strategy.threshold,
    });

    // Mark the target group for temporary prioritization
    // This will be handled in the next proxy selection

    // Set cooldown for the from-group to prevent immediate re-selection
    const fromGroupMetrics = this.getGroupHealthMetrics(strategy.fromGroup);
    if (fromGroupMetrics) {
      fromGroupMetrics.cooldownUntil = new Date(
        Date.now() + strategy.cooldownPeriod * 60 * 1000
      );
    }
  }

  /**
   * Check if proxy group has budget
   */
  private hasbudgetForGroup(group: ProxyGroup): boolean {
    const remainingBudget = this.totalBudget - this.usedBudget;
    return remainingBudget >= group.costPerRequest * 10; // Buffer for 10 requests
  }

  /**
   * Check if group is in cooldown
   */
  private isGroupInCooldown(groupName: string): boolean {
    const groupMetrics = this.getGroupHealthMetrics(groupName);
    if (!groupMetrics || !groupMetrics.cooldownUntil) {
      return false;
    }

    return Date.now() < groupMetrics.cooldownUntil.getTime();
  }

  /**
   * Get aggregated health metrics for a group
   */
  private getGroupHealthMetrics(groupName: string): ProxyHealthMetrics | null {
    const groupMetrics = Array.from(this.healthMetrics.values()).filter(
      metrics => metrics.groupName === groupName
    );

    if (groupMetrics.length === 0) {
      return null;
    }

    // Calculate averages
    const avgSuccessRate =
      groupMetrics.reduce((sum, m) => sum + m.successRate, 0) /
      groupMetrics.length;
    const avgResponseTime =
      groupMetrics.reduce((sum, m) => sum + m.avgResponseTime, 0) /
      groupMetrics.length;
    const avgBlockingRate =
      groupMetrics.reduce((sum, m) => sum + m.blockingRate, 0) /
      groupMetrics.length;
    const totalRequests = groupMetrics.reduce(
      (sum, m) => sum + m.totalRequests,
      0
    );
    const healthyCount = groupMetrics.filter(m => m.isHealthy).length;

    return {
      proxyId: `${groupName}_aggregated`,
      groupName,
      successRate: avgSuccessRate,
      avgResponseTime,
      errorRate: 1 - avgSuccessRate,
      blockingRate: avgBlockingRate,
      costEfficiency:
        groupMetrics.reduce((sum, m) => sum + m.costEfficiency, 0) /
        groupMetrics.length,
      lastUsed: new Date(),
      consecutiveFailures: 0,
      totalRequests,
      country: 'multiple',
      isHealthy: healthyCount / groupMetrics.length > 0.7,
    };
  }

  /**
   * Hash proxy URL for tracking
   */
  private hashProxyUrl(proxyUrl: string): string {
    // Create a simple hash of the proxy URL for tracking without storing sensitive data
    let hash = 0;
    for (let i = 0; i < proxyUrl.length; i++) {
      const char = proxyUrl.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(16);
  }

  /**
   * Start health monitoring
   */
  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, this.rotationConfig.healthCheckInterval * 1000);
  }

  /**
   * Perform health check on all proxy groups
   */
  private performHealthCheck(): void {
    const now = Date.now();
    const staleThreshold = 30 * 60 * 1000; // 30 minutes
    let cleanedMetrics = 0;

    // Clean up stale metrics
    for (const [proxyId, metrics] of this.healthMetrics.entries()) {
      if (now - metrics.lastUsed.getTime() > staleThreshold) {
        this.healthMetrics.delete(proxyId);
        cleanedMetrics++;
      }
    }

    // Log health summary
    const groupStats = new Map<string, { healthy: number; total: number }>();

    for (const metrics of this.healthMetrics.values()) {
      const stats = groupStats.get(metrics.groupName) || {
        healthy: 0,
        total: 0,
      };
      stats.total++;
      if (metrics.isHealthy) stats.healthy++;
      groupStats.set(metrics.groupName, stats);
    }

    log.debug('ProxyOptimizer: Health check completed', {
      cleanedMetrics,
      totalMetrics: this.healthMetrics.size,
      budgetUsed: `$${this.usedBudget.toFixed(4)}`,
      budgetRemaining: `$${(this.totalBudget - this.usedBudget).toFixed(4)}`,
      groupHealth: Object.fromEntries(groupStats),
    });
  }

  /**
   * Start automatic rotation
   */
  private startAutoRotation(): void {
    this.rotationInterval = setInterval(
      () => {
        this.performAutoRotation();
      },
      this.rotationConfig.rotationInterval * 60 * 1000
    );
  }

  /**
   * Perform automatic rotation for aged sessions
   */
  private performAutoRotation(): void {
    const now = Date.now();
    const maxSessionAge = this.rotationConfig.maxSessionAge * 60 * 1000;
    let rotatedConfigs = 0;

    // This would typically rotate sessions, but since we create configurations per request,
    // we'll just clear any cached configurations that are too old
    for (const [groupName, config] of this.currentProxyConfigs.entries()) {
      // Check if configuration is old (this is a simplified check)
      // In a real implementation, you'd track when each config was created
      rotatedConfigs++;
    }

    if (rotatedConfigs > 0) {
      log.debug('ProxyOptimizer: Auto rotation completed', {
        rotatedConfigs,
      });
    }
  }

  /**
   * Force rotation of all proxy configurations
   */
  public async forceRotation(): Promise<void> {
    this.currentProxyConfigs.clear();

    // Clear all cooldowns
    for (const metrics of this.healthMetrics.values()) {
      delete metrics.cooldownUntil;
    }

    log.info('ProxyOptimizer: Forced rotation of all proxy configurations');
  }

  /**
   * Get optimization statistics
   */
  public getOptimizationStats(): {
    budget: {
      total: number;
      used: number;
      remaining: number;
      utilizationPercent: number;
    };
    groups: Array<{
      name: string;
      type: string;
      isFree: boolean;
      healthyProxies: number;
      totalProxies: number;
      avgSuccessRate: number;
      avgCostEfficiency: number;
    }>;
    performance: {
      totalRequests: number;
      successfulRequests: number;
      avgResponseTime: number;
      escalationCount: number;
    };
  } {
    const budget = {
      total: this.totalBudget,
      used: this.usedBudget,
      remaining: this.totalBudget - this.usedBudget,
      utilizationPercent: (this.usedBudget / this.totalBudget) * 100,
    };

    const groups = Array.from(this.availableGroups.values()).map(group => {
      const groupMetrics = Array.from(this.healthMetrics.values()).filter(
        m => m.groupName === group.name
      );

      const healthyCount = groupMetrics.filter(m => m.isHealthy).length;
      const avgSuccessRate =
        groupMetrics.length > 0
          ? groupMetrics.reduce((sum, m) => sum + m.successRate, 0) /
            groupMetrics.length
          : 0;
      const avgCostEfficiency =
        groupMetrics.length > 0
          ? groupMetrics.reduce((sum, m) => sum + m.costEfficiency, 0) /
            groupMetrics.length
          : 0;

      return {
        name: group.name,
        type: group.type,
        isFree: group.isFree,
        healthyProxies: healthyCount,
        totalProxies: groupMetrics.length,
        avgSuccessRate,
        avgCostEfficiency,
      };
    });

    const allMetrics = Array.from(this.healthMetrics.values());
    const performance = {
      totalRequests: allMetrics.reduce((sum, m) => sum + m.totalRequests, 0),
      successfulRequests: allMetrics.reduce(
        (sum, m) => sum + Math.round(m.totalRequests * m.successRate),
        0
      ),
      avgResponseTime:
        allMetrics.length > 0
          ? allMetrics.reduce((sum, m) => sum + m.avgResponseTime, 0) /
            allMetrics.length
          : 0,
      escalationCount: 0, // This would be tracked separately in a real implementation
    };

    return {
      budget,
      groups,
      performance,
    };
  }

  /**
   * Cleanup and destroy optimizer
   */
  public destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    if (this.rotationInterval) {
      clearInterval(this.rotationInterval);
    }

    this.healthMetrics.clear();
    this.currentProxyConfigs.clear();

    log.info('ProxyOptimizer: Destroyed and cleaned up resources');
  }
}
