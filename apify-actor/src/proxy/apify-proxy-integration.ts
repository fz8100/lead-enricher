/**
 * Apify Proxy Group Integration
 * Comprehensive integration with Apify's proxy infrastructure and groups
 */

import { Actor, ProxyConfiguration, ProxyInfo } from 'apify';
import { log } from '@apify/log';

export interface ApifyProxyConfig {
  // Primary proxy groups in order of preference
  proxyGroups: string[];
  
  // Geographic configuration
  countryCode?: string;
  
  // Session configuration
  sessionPrefix?: string;
  sessionPoolSize: number;
  sessionRotationInterval: number; // minutes
  
  // Apify-specific settings
  apifyProxyPassword?: string;
  useApifyProxyGroups: boolean;
  
  // Fallback configuration
  enableFallbackGroups: boolean;
  fallbackGroups: string[];
  
  // Cost optimization
  preferCheaperGroups: boolean;
  maxCostPerRequest: number;
  
  // Performance settings
  enableProxyHealthMonitoring: boolean;
  healthCheckInterval: number; // seconds
  blacklistUnhealthyProxies: boolean;
}

export interface ProxyGroupMetrics {
  groupName: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgResponseTime: number;
  avgSuccessRate: number;
  estimatedCostPerRequest: number;
  lastUsed: Date;
  isBlacklisted: boolean;
  healthScore: number; // 0-100
}

export interface ProxyGroupHealth {
  groupName: string;
  isHealthy: boolean;
  consecutiveFailures: number;
  lastHealthCheck: Date;
  issues: string[];
  recommendations: string[];
}

export class ApifyProxyIntegration {
  private config: ApifyProxyConfig;
  private proxyConfigurations: Map<string, ProxyConfiguration> = new Map();
  private groupMetrics: Map<string, ProxyGroupMetrics> = new Map();
  private groupHealth: Map<string, ProxyGroupHealth> = new Map();
  private sessionPool: Map<string, string[]> = new Map(); // group -> session IDs
  private blacklistedGroups: Set<string> = new Set();
  private healthCheckInterval?: NodeJS.Timeout;
  private currentGroupIndex = 0;

  constructor(config: ApifyProxyConfig) {
    this.config = {
      sessionPoolSize: 5,
      sessionRotationInterval: 10,
      useApifyProxyGroups: true,
      enableFallbackGroups: true,
      fallbackGroups: ['DATACENTER', 'RESIDENTIAL'],
      preferCheaperGroups: true,
      maxCostPerRequest: 0.01,
      enableProxyHealthMonitoring: true,
      healthCheckInterval: 60,
      blacklistUnhealthyProxies: true,
      ...config
    };

    this.initializeProxyGroups();
    
    if (this.config.enableProxyHealthMonitoring) {
      this.startHealthMonitoring();
    }

    log.info('ApifyProxyIntegration: Initialized', {
      proxyGroups: this.config.proxyGroups,
      sessionPoolSize: this.config.sessionPoolSize,
      countryCode: this.config.countryCode,
      healthMonitoring: this.config.enableProxyHealthMonitoring
    });
  }

  /**
   * Initialize proxy configurations for all groups
   */
  private async initializeProxyGroups(): Promise<void> {
    const allGroups = [
      ...this.config.proxyGroups,
      ...(this.config.enableFallbackGroups ? this.config.fallbackGroups : [])
    ];

    for (const group of allGroups) {
      try {
        const proxyConfig = await Actor.createProxyConfiguration({
          groups: [group],
          countryCode: this.config.countryCode,
          password: this.config.apifyProxyPassword
        });

        this.proxyConfigurations.set(group, proxyConfig);
        
        // Initialize metrics
        this.groupMetrics.set(group, {
          groupName: group,
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          avgResponseTime: 0,
          avgSuccessRate: 0,
          estimatedCostPerRequest: this.estimateGroupCost(group),
          lastUsed: new Date(),
          isBlacklisted: false,
          healthScore: 100
        });

        // Initialize health tracking
        this.groupHealth.set(group, {
          groupName: group,
          isHealthy: true,
          consecutiveFailures: 0,
          lastHealthCheck: new Date(),
          issues: [],
          recommendations: []
        });

        // Initialize session pool
        this.sessionPool.set(group, this.generateSessionPool(group));

        log.info('ApifyProxyIntegration: Initialized proxy group', {
          group,
          estimatedCost: this.estimateGroupCost(group),
          sessionPoolSize: this.config.sessionPoolSize
        });

      } catch (error) {
        log.error('ApifyProxyIntegration: Failed to initialize proxy group', {
          group,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        // Blacklist problematic groups
        this.blacklistedGroups.add(group);
      }
    }
  }

  /**
   * Get the best available proxy from the most suitable group
   */
  public async getBestProxy(platform: 'google' | 'yelp'): Promise<{
    proxyInfo: ProxyInfo;
    groupName: string;
    sessionId: string;
    estimatedCost: number;
  }> {
    const availableGroups = this.getAvailableGroups();
    
    if (availableGroups.length === 0) {
      throw new Error('No available proxy groups');
    }

    // Select best group based on strategy
    const selectedGroup = this.selectBestGroup(availableGroups, platform);
    const proxyConfig = this.proxyConfigurations.get(selectedGroup);
    
    if (!proxyConfig) {
      throw new Error(`Proxy configuration not found for group: ${selectedGroup}`);
    }

    // Get session from pool
    const sessionId = this.getSessionFromPool(selectedGroup);
    
    // Create proxy URL
    const proxyUrl = await proxyConfig.newUrl(sessionId);
    
    const proxyInfo: ProxyInfo = {
      url: proxyUrl,
      groups: [selectedGroup],
      username: proxyConfig.username,
      password: proxyConfig.password,
      hostname: proxyConfig.hostname,
      port: proxyConfig.port,
      countryCode: proxyConfig.countryCode,
      session: sessionId
    };

    const metrics = this.groupMetrics.get(selectedGroup)!;
    metrics.lastUsed = new Date();

    log.debug('ApifyProxyIntegration: Proxy allocated', {
      group: selectedGroup,
      sessionId,
      platform,
      estimatedCost: metrics.estimatedCostPerRequest
    });

    return {
      proxyInfo,
      groupName: selectedGroup,
      sessionId,
      estimatedCost: metrics.estimatedCostPerRequest
    };
  }

  /**
   * Get available (non-blacklisted) proxy groups
   */
  private getAvailableGroups(): string[] {
    return Array.from(this.proxyConfigurations.keys())
      .filter(group => !this.blacklistedGroups.has(group))
      .filter(group => {
        const health = this.groupHealth.get(group);
        return health?.isHealthy !== false;
      });
  }

  /**
   * Select the best proxy group based on current strategy
   */
  private selectBestGroup(availableGroups: string[], platform: 'google' | 'yelp'): string {
    if (availableGroups.length === 1) {
      return availableGroups[0];
    }

    // Primary strategy: Use configured groups in order of preference
    for (const preferredGroup of this.config.proxyGroups) {
      if (availableGroups.includes(preferredGroup)) {
        return preferredGroup;
      }
    }

    // Secondary strategy: Cost optimization
    if (this.config.preferCheaperGroups) {
      const sortedByCost = availableGroups
        .map(group => ({
          group,
          cost: this.groupMetrics.get(group)?.estimatedCostPerRequest || 0,
          successRate: this.groupMetrics.get(group)?.avgSuccessRate || 0
        }))
        .filter(item => item.successRate > 0.5) // Only consider groups with decent success rate
        .sort((a, b) => a.cost - b.cost);

      if (sortedByCost.length > 0) {
        return sortedByCost[0].group;
      }
    }

    // Tertiary strategy: Best performing group
    const sortedByPerformance = availableGroups
      .map(group => ({
        group,
        healthScore: this.groupMetrics.get(group)?.healthScore || 0,
        successRate: this.groupMetrics.get(group)?.avgSuccessRate || 0
      }))
      .sort((a, b) => (b.healthScore * b.successRate) - (a.healthScore * a.successRate));

    return sortedByPerformance[0]?.group || availableGroups[0];
  }

  /**
   * Get session from the session pool for a group
   */
  private getSessionFromPool(groupName: string): string {
    const sessions = this.sessionPool.get(groupName);
    if (!sessions || sessions.length === 0) {
      // Regenerate session pool if empty
      this.sessionPool.set(groupName, this.generateSessionPool(groupName));
      return this.sessionPool.get(groupName)![0];
    }

    // Round-robin session selection
    const sessionIndex = Math.floor(Math.random() * sessions.length);
    return sessions[sessionIndex];
  }

  /**
   * Generate session pool for a proxy group
   */
  private generateSessionPool(groupName: string): string[] {
    const sessions: string[] = [];
    const prefix = this.config.sessionPrefix || 'lead_enricher';
    
    for (let i = 0; i < this.config.sessionPoolSize; i++) {
      const sessionId = `${prefix}_${groupName}_${Date.now()}_${i}`;
      sessions.push(sessionId);
    }

    return sessions;
  }

  /**
   * Estimate cost per request for a proxy group
   */
  private estimateGroupCost(groupName: string): number {
    // Apify proxy cost estimates (these would be updated based on actual pricing)
    const costMap: Record<string, number> = {
      'RESIDENTIAL': 0.001,     // $0.001 per request
      'DATACENTER': 0.0001,     // $0.0001 per request
      'GOOGLE_SERP': 0.0005,    // $0.0005 per request
      'SHOPIFY': 0.0003,        // $0.0003 per request
      'SHADER': 0.0002,         // $0.0002 per request
    };

    return costMap[groupName.toUpperCase()] || 0.0005; // Default cost
  }

  /**
   * Report request result for group metrics
   */
  public reportRequestResult(
    groupName: string,
    success: boolean,
    responseTime: number,
    error?: string
  ): void {
    const metrics = this.groupMetrics.get(groupName);
    const health = this.groupHealth.get(groupName);
    
    if (!metrics || !health) {
      log.warn('ApifyProxyIntegration: Metrics not found for group', { groupName });
      return;
    }

    // Update metrics
    metrics.totalRequests++;
    if (success) {
      metrics.successfulRequests++;
      health.consecutiveFailures = 0;
    } else {
      metrics.failedRequests++;
      health.consecutiveFailures++;
    }

    // Update success rate (exponential moving average)
    const alpha = 0.1;
    metrics.avgSuccessRate = alpha * (success ? 1 : 0) + (1 - alpha) * metrics.avgSuccessRate;

    // Update response time (exponential moving average)
    metrics.avgResponseTime = alpha * responseTime + (1 - alpha) * metrics.avgResponseTime;

    // Update health score
    const successRateScore = metrics.avgSuccessRate * 50;
    const responseTimeScore = Math.max(0, 50 - (metrics.avgResponseTime / 100)); // Penalty for slow responses
    metrics.healthScore = Math.max(0, Math.min(100, successRateScore + responseTimeScore));

    // Check if group should be blacklisted
    if (this.config.blacklistUnhealthyProxies) {
      if (health.consecutiveFailures >= 10 || metrics.avgSuccessRate < 0.2) {
        health.isHealthy = false;
        health.issues.push(`High failure rate: ${health.consecutiveFailures} consecutive failures`);
        health.recommendations.push('Consider temporarily blacklisting this proxy group');
        
        if (health.consecutiveFailures >= 20) {
          this.blacklistedGroups.add(groupName);
          log.warn('ApifyProxyIntegration: Proxy group blacklisted', {
            groupName,
            consecutiveFailures: health.consecutiveFailures,
            successRate: metrics.avgSuccessRate
          });
        }
      }
    }

    log.debug('ApifyProxyIntegration: Request result recorded', {
      groupName,
      success,
      responseTime,
      successRate: metrics.avgSuccessRate.toFixed(3),
      healthScore: metrics.healthScore,
      consecutiveFailures: health.consecutiveFailures
    });
  }

  /**
   * Start health monitoring for all proxy groups
   */
  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(() => {
      this.performHealthChecks();
    }, this.config.healthCheckInterval * 1000);

    log.info('ApifyProxyIntegration: Health monitoring started', {
      interval: this.config.healthCheckInterval
    });
  }

  /**
   * Perform health checks on all proxy groups
   */
  private async performHealthChecks(): Promise<void> {
    for (const [groupName, health] of this.groupHealth.entries()) {
      health.lastHealthCheck = new Date();
      health.issues = [];
      health.recommendations = [];

      const metrics = this.groupMetrics.get(groupName);
      if (!metrics) continue;

      // Check success rate
      if (metrics.avgSuccessRate < 0.5) {
        health.issues.push('Low success rate');
        health.recommendations.push('Reduce usage of this group');
      }

      // Check response time
      if (metrics.avgResponseTime > 10000) { // 10 seconds
        health.issues.push('High response time');
        health.recommendations.push('Monitor for proxy server issues');
      }

      // Check if group hasn't been used recently
      const timeSinceLastUse = Date.now() - metrics.lastUsed.getTime();
      if (timeSinceLastUse > 30 * 60 * 1000) { // 30 minutes
        health.issues.push('Group not used recently');
        health.recommendations.push('Consider removing from active rotation');
      }

      // Update overall health status
      health.isHealthy = health.issues.length === 0 && health.consecutiveFailures < 5;
    }

    // Clean up blacklisted groups periodically
    this.cleanupBlacklistedGroups();

    log.debug('ApifyProxyIntegration: Health check completed', {
      totalGroups: this.groupHealth.size,
      healthyGroups: Array.from(this.groupHealth.values()).filter(h => h.isHealthy).length,
      blacklistedGroups: this.blacklistedGroups.size
    });
  }

  /**
   * Clean up blacklisted groups after some time
   */
  private cleanupBlacklistedGroups(): void {
    for (const groupName of this.blacklistedGroups) {
      const metrics = this.groupMetrics.get(groupName);
      if (!metrics) continue;

      const timeSinceLastUse = Date.now() - metrics.lastUsed.getTime();
      
      // Remove from blacklist after 1 hour of no usage
      if (timeSinceLastUse > 60 * 60 * 1000) {
        this.blacklistedGroups.delete(groupName);
        
        // Reset metrics
        metrics.consecutiveFailures = 0;
        metrics.avgSuccessRate = 0.5; // Give it a neutral starting point
        metrics.healthScore = 50;
        
        const health = this.groupHealth.get(groupName);
        if (health) {
          health.isHealthy = true;
          health.consecutiveFailures = 0;
          health.issues = [];
          health.recommendations = [];
        }

        log.info('ApifyProxyIntegration: Removed group from blacklist', {
          groupName,
          timeSinceLastUse: Math.round(timeSinceLastUse / 60000) + ' minutes'
        });
      }
    }
  }

  /**
   * Rotate session pools for all groups
   */
  public rotateSessionPools(): void {
    for (const [groupName] of this.sessionPool.entries()) {
      this.sessionPool.set(groupName, this.generateSessionPool(groupName));
    }

    log.info('ApifyProxyIntegration: All session pools rotated', {
      groupCount: this.sessionPool.size,
      poolSize: this.config.sessionPoolSize
    });
  }

  /**
   * Get comprehensive proxy group statistics
   */
  public getGroupStatistics(): {
    overview: {
      totalGroups: number;
      activeGroups: number;
      blacklistedGroups: number;
      totalRequests: number;
      avgSuccessRate: number;
    };
    groups: (ProxyGroupMetrics & ProxyGroupHealth)[];
    recommendations: string[];
  } {
    const groups = Array.from(this.groupMetrics.keys()).map(groupName => {
      const metrics = this.groupMetrics.get(groupName)!;
      const health = this.groupHealth.get(groupName)!;
      
      return {
        ...metrics,
        ...health,
        isBlacklisted: this.blacklistedGroups.has(groupName)
      };
    });

    const totalRequests = groups.reduce((sum, g) => sum + g.totalRequests, 0);
    const avgSuccessRate = groups.length > 0 
      ? groups.reduce((sum, g) => sum + g.avgSuccessRate, 0) / groups.length
      : 0;

    const recommendations: string[] = [];
    
    // Generate recommendations
    if (this.blacklistedGroups.size > 0) {
      recommendations.push(`${this.blacklistedGroups.size} proxy groups are blacklisted - consider reviewing proxy health`);
    }
    
    if (avgSuccessRate < 0.7) {
      recommendations.push('Overall success rate is low - consider adjusting proxy group selection strategy');
    }

    const expensiveGroups = groups.filter(g => g.estimatedCostPerRequest > this.config.maxCostPerRequest);
    if (expensiveGroups.length > 0) {
      recommendations.push(`${expensiveGroups.length} groups exceed cost threshold - consider cost optimization`);
    }

    return {
      overview: {
        totalGroups: groups.length,
        activeGroups: groups.filter(g => !g.isBlacklisted && g.isHealthy).length,
        blacklistedGroups: this.blacklistedGroups.size,
        totalRequests,
        avgSuccessRate
      },
      groups,
      recommendations
    };
  }

  /**
   * Force remove group from blacklist
   */
  public removeFromBlacklist(groupName: string): boolean {
    if (this.blacklistedGroups.has(groupName)) {
      this.blacklistedGroups.delete(groupName);
      
      // Reset health status
      const health = this.groupHealth.get(groupName);
      if (health) {
        health.isHealthy = true;
        health.consecutiveFailures = 0;
        health.issues = [];
        health.recommendations = [];
      }

      log.info('ApifyProxyIntegration: Manually removed group from blacklist', { groupName });
      return true;
    }
    return false;
  }

  /**
   * Update proxy group configuration
   */
  public async updateGroupConfiguration(
    groupName: string, 
    newConfig: { countryCode?: string; sessionPoolSize?: number }
  ): Promise<void> {
    const existingConfig = this.proxyConfigurations.get(groupName);
    if (!existingConfig) {
      throw new Error(`Proxy group not found: ${groupName}`);
    }

    // Create new configuration
    const updatedConfig = await Actor.createProxyConfiguration({
      groups: [groupName],
      countryCode: newConfig.countryCode || existingConfig.countryCode,
      password: this.config.apifyProxyPassword
    });

    this.proxyConfigurations.set(groupName, updatedConfig);

    // Update session pool if size changed
    if (newConfig.sessionPoolSize) {
      this.config.sessionPoolSize = newConfig.sessionPoolSize;
      this.sessionPool.set(groupName, this.generateSessionPool(groupName));
    }

    log.info('ApifyProxyIntegration: Group configuration updated', {
      groupName,
      changes: newConfig
    });
  }

  /**
   * Export configuration and metrics for persistence
   */
  public exportData(): {
    config: ApifyProxyConfig;
    metrics: Record<string, ProxyGroupMetrics>;
    health: Record<string, ProxyGroupHealth>;
    blacklisted: string[];
  } {
    return {
      config: this.config,
      metrics: Object.fromEntries(this.groupMetrics.entries()),
      health: Object.fromEntries(this.groupHealth.entries()),
      blacklisted: Array.from(this.blacklistedGroups)
    };
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    this.proxyConfigurations.clear();
    this.groupMetrics.clear();
    this.groupHealth.clear();
    this.sessionPool.clear();
    this.blacklistedGroups.clear();

    log.info('ApifyProxyIntegration: Destroyed and cleaned up resources');
  }
}