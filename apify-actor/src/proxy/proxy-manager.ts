/**
 * Intelligent Proxy Manager for Apify Actor
 * Implements datacenter → residential escalation with cost optimization
 */

import { Actor } from 'apify';
import { log } from '@apify/log';
import { ProxyConfiguration, ProxyInfo } from 'apify';
import { CostTracker } from './cost-tracker';
import { SessionManager } from './session-manager';
import { DetectionPatterns } from './detection-patterns';
import { ProxyConfig, ScrapingSession, CostMetrics } from '../types/actor.types';

export interface ProxyManagerConfig {
  useDatacenterFirst: boolean;
  escalateToResidential: boolean;
  maxCostThreshold: number; // USD
  sessionPersistence: boolean;
  groups?: string[];
  country?: string;
  session?: string;
  maxConcurrentSessions?: number;
  proxyRotationInterval?: number; // minutes
  healthCheckInterval?: number; // seconds
}

export interface ProxyHealthMetrics {
  proxyUrl: string;
  successRate: number;
  avgResponseTime: number;
  errorRate: number;
  lastUsed: Date;
  consecutiveFailures: number;
  isBlocked: boolean;
  costEfficiency: number; // success per dollar
}

export interface ProxyEscalationResult {
  escalated: boolean;
  reason: string;
  previousProxy: string;
  newProxy: string;
  costImpact: number;
}

export class ProxyManager {
  private config: ProxyManagerConfig;
  private proxyConfiguration?: ProxyConfiguration;
  private costTracker: CostTracker;
  private sessionManager: SessionManager;
  private detectionPatterns: DetectionPatterns;
  private healthMetrics: Map<string, ProxyHealthMetrics> = new Map();
  private currentProxyType: 'datacenter' | 'residential' = 'datacenter';
  private escalationHistory: ProxyEscalationResult[] = [];
  private blockedProxies: Set<string> = new Set();
  private healthCheckInterval?: NodeJS.Timeout;

  constructor(config: ProxyManagerConfig) {
    this.config = {
      maxConcurrentSessions: 5,
      proxyRotationInterval: 10,
      healthCheckInterval: 30,
      ...config
    };

    this.costTracker = new CostTracker(config.maxCostThreshold);
    this.sessionManager = new SessionManager({
      maxSessions: config.maxConcurrentSessions || 5,
      sessionDuration: (config.proxyRotationInterval || 10) * 60 * 1000,
      enableCookiePersistence: config.sessionPersistence
    });
    this.detectionPatterns = new DetectionPatterns();

    this.initialize();
  }

  /**
   * Initialize proxy configuration with intelligent defaults
   */
  private async initialize(): Promise<void> {
    try {
      // Start with datacenter proxies for cost efficiency
      await this.initializeProxyConfiguration('datacenter');
      
      // Start health monitoring
      this.startHealthMonitoring();

      log.info('ProxyManager: Initialized with datacenter proxies', {
        maxCost: this.config.maxCostThreshold,
        sessionPersistence: this.config.sessionPersistence,
        escalationEnabled: this.config.escalateToResidential
      });

    } catch (error) {
      log.error('ProxyManager: Initialization failed', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Initialize proxy configuration for specific type
   */
  private async initializeProxyConfiguration(type: 'datacenter' | 'residential'): Promise<void> {
    const groups = type === 'datacenter' 
      ? ['DATACENTER'] 
      : this.config.groups || ['RESIDENTIAL'];

    this.proxyConfiguration = await Actor.createProxyConfiguration({
      groups,
      country: this.config.country,
      session: this.config.session
    });

    this.currentProxyType = type;

    log.info(`ProxyManager: Configured ${type} proxies`, {
      groups,
      country: this.config.country
    });
  }

  /**
   * Get proxy for request with intelligent selection
   */
  public async getProxy(platform: 'google' | 'yelp'): Promise<ProxyInfo> {
    if (!this.proxyConfiguration) {
      throw new Error('ProxyManager: Not initialized');
    }

    try {
      // Check if we need to escalate to residential proxies
      const shouldEscalate = await this.shouldEscalateToResidential();
      if (shouldEscalate.escalate) {
        await this.escalateToResidential(shouldEscalate.reason);
      }

      // Get session-specific proxy
      const session = await this.sessionManager.getSession(platform);
      const proxyUrl = await this.proxyConfiguration.newUrl(session.id);

      // Update health metrics
      this.updateProxyUsage(proxyUrl);

      log.debug('ProxyManager: Proxy allocated', {
        platform,
        proxyType: this.currentProxyType,
        sessionId: session.id,
        proxyUrl: this.maskProxyUrl(proxyUrl)
      });

      return {
        url: proxyUrl,
        groups: this.proxyConfiguration.groups,
        password: this.proxyConfiguration.password,
        username: this.proxyConfiguration.username,
        hostname: this.proxyConfiguration.hostname,
        port: this.proxyConfiguration.port,
        country: this.proxyConfiguration.countryCode,
        session: session.id
      };

    } catch (error) {
      log.error('ProxyManager: Failed to get proxy', {
        platform,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      // Try fallback proxy if available
      return await this.getFallbackProxy(platform);
    }
  }

  /**
   * Report request result for proxy health tracking
   */
  public async reportRequestResult(
    proxyUrl: string, 
    success: boolean, 
    responseTime: number, 
    error?: string
  ): Promise<void> {
    const metrics = this.healthMetrics.get(proxyUrl) || this.initializeHealthMetrics(proxyUrl);
    
    // Update success rate
    const totalRequests = metrics.successRate + metrics.errorRate + 1;
    if (success) {
      metrics.successRate = ((metrics.successRate * (totalRequests - 1)) + 1) / totalRequests;
      metrics.consecutiveFailures = 0;
    } else {
      metrics.errorRate = ((metrics.errorRate * (totalRequests - 1)) + 1) / totalRequests;
      metrics.consecutiveFailures++;
    }

    // Update response time
    metrics.avgResponseTime = (metrics.avgResponseTime + responseTime) / 2;
    metrics.lastUsed = new Date();

    // Check for blocking patterns
    if (error && this.detectionPatterns.isBlockingDetected(error)) {
      metrics.isBlocked = true;
      this.blockedProxies.add(proxyUrl);
      
      log.warn('ProxyManager: Proxy blocked detected', {
        proxyUrl: this.maskProxyUrl(proxyUrl),
        error,
        consecutiveFailures: metrics.consecutiveFailures
      });
    }

    // Update cost efficiency
    const costPerRequest = this.costTracker.getCostPerRequest(this.currentProxyType);
    metrics.costEfficiency = success && costPerRequest > 0 ? 1 / costPerRequest : 0;

    this.healthMetrics.set(proxyUrl, metrics);

    // Record cost
    await this.costTracker.recordRequest(this.currentProxyType, success);
  }

  /**
   * Check if we should escalate to residential proxies
   */
  private async shouldEscalateToResidential(): Promise<{ escalate: boolean; reason: string }> {
    if (!this.config.escalateToResidential || this.currentProxyType === 'residential') {
      return { escalate: false, reason: '' };
    }

    // Check cost threshold
    const costMetrics = this.costTracker.getCostMetrics();
    if (costMetrics.isNearThreshold) {
      return { escalate: false, reason: 'Near cost threshold' };
    }

    // Check blocked proxy percentage
    const totalProxies = this.healthMetrics.size;
    const blockedCount = this.blockedProxies.size;
    const blockedPercentage = totalProxies > 0 ? blockedCount / totalProxies : 0;

    if (blockedPercentage > 0.5) { // 50% of proxies blocked
      return { escalate: true, reason: 'High proxy blocking rate' };
    }

    // Check overall success rate
    let totalSuccessRate = 0;
    let proxyCount = 0;
    
    for (const metrics of this.healthMetrics.values()) {
      if (metrics.lastUsed && (Date.now() - metrics.lastUsed.getTime()) < 300000) { // Last 5 minutes
        totalSuccessRate += metrics.successRate;
        proxyCount++;
      }
    }

    const avgSuccessRate = proxyCount > 0 ? totalSuccessRate / proxyCount : 1;
    if (avgSuccessRate < 0.3) { // Less than 30% success rate
      return { escalate: true, reason: 'Low success rate with datacenter proxies' };
    }

    return { escalate: false, reason: '' };
  }

  /**
   * Escalate to residential proxies
   */
  private async escalateToResidential(reason: string): Promise<void> {
    if (this.currentProxyType === 'residential') {
      return;
    }

    const previousProxy = this.currentProxyType;
    
    try {
      await this.initializeProxyConfiguration('residential');
      
      // Clear blocked proxies as we're switching proxy type
      this.blockedProxies.clear();
      
      // Calculate cost impact
      const costImpact = this.costTracker.getEscalationCostImpact();
      
      const escalationResult: ProxyEscalationResult = {
        escalated: true,
        reason,
        previousProxy,
        newProxy: 'residential',
        costImpact
      };
      
      this.escalationHistory.push(escalationResult);

      log.info('ProxyManager: Escalated to residential proxies', {
        reason,
        costImpact: `+$${costImpact.toFixed(4)} per request`,
        totalEscalations: this.escalationHistory.length
      });

    } catch (error) {
      log.error('ProxyManager: Failed to escalate to residential proxies', {
        reason,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Get fallback proxy in case of failure
   */
  private async getFallbackProxy(platform: 'google' | 'yelp'): Promise<ProxyInfo> {
    try {
      // Try to create a new proxy configuration
      const fallbackConfig = await Actor.createProxyConfiguration({
        groups: ['DATACENTER', 'RESIDENTIAL'],
        country: this.config.country
      });

      const session = await this.sessionManager.getSession(platform, true); // Force new session
      const proxyUrl = await fallbackConfig.newUrl(session.id);

      log.warn('ProxyManager: Using fallback proxy', {
        platform,
        sessionId: session.id
      });

      return {
        url: proxyUrl,
        groups: fallbackConfig.groups,
        password: fallbackConfig.password,
        username: fallbackConfig.username,
        hostname: fallbackConfig.hostname,
        port: fallbackConfig.port,
        country: fallbackConfig.countryCode,
        session: session.id
      };

    } catch (error) {
      log.error('ProxyManager: Fallback proxy failed', {
        platform,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  /**
   * Start health monitoring for proxies
   */
  private startHealthMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, (this.config.healthCheckInterval || 30) * 1000);
  }

  /**
   * Perform health check on proxy metrics
   */
  private performHealthCheck(): void {
    const now = Date.now();
    const staleThreshold = 10 * 60 * 1000; // 10 minutes
    
    // Clean up stale metrics
    for (const [proxyUrl, metrics] of this.healthMetrics.entries()) {
      if (metrics.lastUsed && (now - metrics.lastUsed.getTime()) > staleThreshold) {
        this.healthMetrics.delete(proxyUrl);
        this.blockedProxies.delete(proxyUrl);
      }
    }

    // Log health summary
    const healthyProxies = Array.from(this.healthMetrics.values())
      .filter(m => !m.isBlocked && m.successRate > 0.5).length;
    
    log.debug('ProxyManager: Health check completed', {
      totalProxies: this.healthMetrics.size,
      healthyProxies,
      blockedProxies: this.blockedProxies.size,
      currentType: this.currentProxyType
    });
  }

  /**
   * Initialize health metrics for a new proxy
   */
  private initializeHealthMetrics(proxyUrl: string): ProxyHealthMetrics {
    return {
      proxyUrl,
      successRate: 0,
      avgResponseTime: 0,
      errorRate: 0,
      lastUsed: new Date(),
      consecutiveFailures: 0,
      isBlocked: false,
      costEfficiency: 0
    };
  }

  /**
   * Update proxy usage tracking
   */
  private updateProxyUsage(proxyUrl: string): void {
    if (!this.healthMetrics.has(proxyUrl)) {
      this.healthMetrics.set(proxyUrl, this.initializeHealthMetrics(proxyUrl));
    }
  }

  /**
   * Mask sensitive parts of proxy URL for logging
   */
  private maskProxyUrl(proxyUrl: string): string {
    try {
      const url = new URL(proxyUrl);
      return `${url.protocol}//*:*@${url.hostname}:${url.port}`;
    } catch {
      return 'invalid-url';
    }
  }

  /**
   * Get current proxy health status
   */
  public getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'critical';
    proxyType: 'datacenter' | 'residential';
    healthyProxies: number;
    blockedProxies: number;
    totalProxies: number;
    avgSuccessRate: number;
    avgResponseTime: number;
    escalationHistory: number;
  } {
    const metrics = Array.from(this.healthMetrics.values());
    const healthyProxies = metrics.filter(m => !m.isBlocked && m.successRate > 0.5).length;
    const avgSuccessRate = metrics.length > 0 
      ? metrics.reduce((sum, m) => sum + m.successRate, 0) / metrics.length 
      : 0;
    const avgResponseTime = metrics.length > 0 
      ? metrics.reduce((sum, m) => sum + m.avgResponseTime, 0) / metrics.length 
      : 0;

    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
    
    if (avgSuccessRate < 0.3 || (this.blockedProxies.size / Math.max(metrics.length, 1)) > 0.7) {
      status = 'critical';
    } else if (avgSuccessRate < 0.7 || (this.blockedProxies.size / Math.max(metrics.length, 1)) > 0.3) {
      status = 'degraded';
    }

    return {
      status,
      proxyType: this.currentProxyType,
      healthyProxies,
      blockedProxies: this.blockedProxies.size,
      totalProxies: metrics.length,
      avgSuccessRate,
      avgResponseTime,
      escalationHistory: this.escalationHistory.length
    };
  }

  /**
   * Get cost metrics
   */
  public getCostMetrics(): CostMetrics {
    return this.costTracker.getCostMetrics();
  }

  /**
   * Force proxy rotation for all sessions
   */
  public async rotateAllProxies(): Promise<void> {
    await this.sessionManager.rotateAllSessions();
    this.blockedProxies.clear();
    
    log.info('ProxyManager: Forced rotation of all proxies');
  }

  /**
   * Get proxy statistics for monitoring
   */
  public getProxyStats(): {
    currentType: 'datacenter' | 'residential';
    totalRequests: number;
    successfulRequests: number;
    costMetrics: CostMetrics;
    healthMetrics: ProxyHealthMetrics[];
    escalationHistory: ProxyEscalationResult[];
  } {
    return {
      currentType: this.currentProxyType,
      totalRequests: this.costTracker.getTotalRequests(),
      successfulRequests: this.costTracker.getSuccessfulRequests(),
      costMetrics: this.costTracker.getCostMetrics(),
      healthMetrics: Array.from(this.healthMetrics.values()),
      escalationHistory: [...this.escalationHistory]
    };
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    this.sessionManager.destroy();
    this.costTracker.destroy();

    log.info('ProxyManager: Destroyed and cleaned up resources');
  }
}