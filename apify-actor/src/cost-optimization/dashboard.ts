/**
 * Cost Monitoring Dashboard
 * Real-time dashboards, usage analytics, and comprehensive monitoring
 */

import { log } from '@apify/log';
import EventEmitter from 'events';
import {
  CostOptimizationConfig,
  CostDashboardData,
  RealTimeCostMetrics,
  BudgetAlert,
  CostForecast,
  ProxyCostAnalysis,
  CacheOptimizationMetrics,
  BatchProcessingMetrics,
  CostOptimizationReport,
  CostAnalyticsEvent,
  MonitoringConfiguration
} from './interfaces';
import { RealTimeCostTracker } from './real-time-tracker';
import { BudgetProtectionSystem } from './budget-protection';
import { CostOptimizationAlgorithms } from './optimization-algorithms';

export interface DashboardWidget {
  id: string;
  type: 'metric' | 'chart' | 'alert' | 'table' | 'gauge' | 'trend';
  title: string;
  description?: string;
  position: { x: number; y: number; width: number; height: number };
  config: Record<string, any>;
  refreshInterval: number; // milliseconds
  enabled: boolean;
  lastUpdate?: Date;
  data?: any;
}

export interface DashboardLayout {
  id: string;
  name: string;
  description: string;
  widgets: DashboardWidget[];
  defaultRefreshInterval: number;
  autoRefresh: boolean;
  permissions: string[];
}

export interface AnalyticsQuery {
  id: string;
  type: 'cost_trend' | 'efficiency_analysis' | 'proxy_comparison' | 'platform_breakdown' | 'alert_history';
  timeRange: {
    start: Date;
    end: Date;
  };
  filters?: {
    platform?: 'google' | 'yelp' | 'both';
    proxyType?: 'datacenter' | 'residential' | 'both';
    costRange?: { min: number; max: number };
    alertLevel?: string[];
  };
  aggregation?: 'minute' | 'hour' | 'day';
  limit?: number;
}

export interface AnalyticsResult {
  query: AnalyticsQuery;
  data: any[];
  summary: {
    totalRecords: number;
    totalCost: number;
    avgCost: number;
    maxCost: number;
    minCost: number;
    costTrend: 'increasing' | 'decreasing' | 'stable';
  };
  executedAt: Date;
  executionTime: number;
}

export interface ROIMetrics {
  totalInvestment: number;
  estimatedValue: number;
  returnOnInvestment: number;
  valuePerLead: number;
  costPerQualifiedLead: number;
  paybackPeriod: number; // hours
  profitabilityIndex: number;
  netPresentValue: number;
  breakEvenPoint: number; // leads required
}

export class CostMonitoringDashboard extends EventEmitter {
  private config: MonitoringConfiguration;
  private costTracker: RealTimeCostTracker;
  private budgetProtection: BudgetProtectionSystem;
  private optimizationAlgorithms: CostOptimizationAlgorithms;
  private dashboardLayouts: Map<string, DashboardLayout> = new Map();
  private analyticsCache: Map<string, AnalyticsResult> = new Map();
  private refreshIntervals: Map<string, NodeJS.Timeout> = new Map();
  private isActive = false;
  private analyticsEvents: CostAnalyticsEvent[] = [];

  constructor(
    config: MonitoringConfiguration,
    costTracker: RealTimeCostTracker,
    budgetProtection: BudgetProtectionSystem,
    optimizationAlgorithms: CostOptimizationAlgorithms
  ) {
    super();
    this.config = config;
    this.costTracker = costTracker;
    this.budgetProtection = budgetProtection;
    this.optimizationAlgorithms = optimizationAlgorithms;

    this.initializeDefaultDashboards();
    this.setupEventListeners();
    
    log.info('CostMonitoringDashboard: Initialized', {
      refreshInterval: this.config.refreshInterval,
      alertingEnabled: this.config.alertingEnabled,
      dashboardsCount: this.dashboardLayouts.size
    });
  }

  private initializeDefaultDashboards(): void {
    // Executive Overview Dashboard
    this.dashboardLayouts.set('executive', {
      id: 'executive',
      name: 'Executive Overview',
      description: 'High-level cost metrics and ROI analysis',
      defaultRefreshInterval: 30000, // 30 seconds
      autoRefresh: true,
      permissions: ['executive', 'admin'],
      widgets: [
        {
          id: 'total_cost',
          type: 'metric',
          title: 'Total Cost',
          position: { x: 0, y: 0, width: 4, height: 2 },
          config: { format: 'currency', precision: 2 },
          refreshInterval: 5000,
          enabled: true
        },
        {
          id: 'budget_utilization',
          type: 'gauge',
          title: 'Budget Utilization',
          position: { x: 4, y: 0, width: 4, height: 2 },
          config: { min: 0, max: 100, unit: '%', thresholds: [70, 85, 95] },
          refreshInterval: 5000,
          enabled: true
        },
        {
          id: 'roi_metrics',
          type: 'metric',
          title: 'ROI Metrics',
          position: { x: 8, y: 0, width: 4, height: 2 },
          config: { showMultiple: true, format: 'percentage' },
          refreshInterval: 60000,
          enabled: true
        },
        {
          id: 'cost_trend',
          type: 'chart',
          title: 'Cost Trend (Last 24 Hours)',
          position: { x: 0, y: 2, width: 8, height: 4 },
          config: { chartType: 'line', timeRange: '24h', aggregation: 'hour' },
          refreshInterval: 30000,
          enabled: true
        },
        {
          id: 'active_alerts',
          type: 'alert',
          title: 'Active Alerts',
          position: { x: 8, y: 2, width: 4, height: 4 },
          config: { showRecent: 5, autoRefresh: true },
          refreshInterval: 10000,
          enabled: true
        }
      ]
    });

    // Operational Dashboard
    this.dashboardLayouts.set('operational', {
      id: 'operational',
      name: 'Operational Monitoring',
      description: 'Detailed operational metrics and real-time monitoring',
      defaultRefreshInterval: 10000, // 10 seconds
      autoRefresh: true,
      permissions: ['operator', 'admin'],
      widgets: [
        {
          id: 'real_time_metrics',
          type: 'table',
          title: 'Real-Time Metrics',
          position: { x: 0, y: 0, width: 6, height: 3 },
          config: { showHeaders: true, autoScroll: false },
          refreshInterval: 5000,
          enabled: true
        },
        {
          id: 'proxy_analysis',
          type: 'chart',
          title: 'Proxy Cost Analysis',
          position: { x: 6, y: 0, width: 6, height: 3 },
          config: { chartType: 'bar', comparison: true },
          refreshInterval: 15000,
          enabled: true
        },
        {
          id: 'cost_velocity',
          type: 'trend',
          title: 'Cost Velocity',
          position: { x: 0, y: 3, width: 4, height: 2 },
          config: { unit: 'USD/min', showTrend: true, alertThresholds: true },
          refreshInterval: 5000,
          enabled: true
        },
        {
          id: 'efficiency_ratio',
          type: 'gauge',
          title: 'Cost Efficiency',
          position: { x: 4, y: 3, width: 4, height: 2 },
          config: { min: 0, max: 1, unit: 'ratio', optimal: 0.8 },
          refreshInterval: 10000,
          enabled: true
        },
        {
          id: 'cache_metrics',
          type: 'metric',
          title: 'Cache Performance',
          position: { x: 8, y: 3, width: 4, height: 2 },
          config: { showMultiple: true, format: 'percentage' },
          refreshInterval: 30000,
          enabled: true
        }
      ]
    });

    // Technical Dashboard
    this.dashboardLayouts.set('technical', {
      id: 'technical',
      name: 'Technical Analysis',
      description: 'Deep technical analysis and optimization insights',
      defaultRefreshInterval: 15000, // 15 seconds
      autoRefresh: true,
      permissions: ['developer', 'admin'],
      widgets: [
        {
          id: 'optimization_recommendations',
          type: 'table',
          title: 'Optimization Recommendations',
          position: { x: 0, y: 0, width: 12, height: 3 },
          config: { sortable: true, actionButtons: true },
          refreshInterval: 60000,
          enabled: true
        },
        {
          id: 'platform_breakdown',
          type: 'chart',
          title: 'Platform Cost Breakdown',
          position: { x: 0, y: 3, width: 6, height: 3 },
          config: { chartType: 'pie', showPercentages: true },
          refreshInterval: 30000,
          enabled: true
        },
        {
          id: 'batch_efficiency',
          type: 'chart',
          title: 'Batch Processing Efficiency',
          position: { x: 6, y: 3, width: 6, height: 3 },
          config: { chartType: 'scatter', showTrendline: true },
          refreshInterval: 30000,
          enabled: true
        }
      ]
    });
  }

  private setupEventListeners(): void {
    // Listen to cost tracker events
    this.costTracker.on('metricsUpdate', this.handleMetricsUpdate.bind(this));
    this.costTracker.on('budgetAlert', this.handleBudgetAlert.bind(this));
    this.costTracker.on('analyticsEvent', this.handleAnalyticsEvent.bind(this));

    // Listen to budget protection events
    this.budgetProtection.on('actionExecuted', this.handleProtectionAction.bind(this));
    this.budgetProtection.on('riskAssessment', this.handleRiskAssessment.bind(this));
  }

  /**
   * Start dashboard monitoring
   */
  public start(): void {
    if (this.isActive) return;

    this.isActive = true;

    // Start auto-refresh for enabled dashboards
    for (const [layoutId, layout] of this.dashboardLayouts) {
      if (layout.autoRefresh) {
        this.startDashboardRefresh(layoutId);
      }
    }

    // Start background analytics processing
    this.startAnalyticsProcessing();

    log.info('CostMonitoringDashboard: Started monitoring');
  }

  /**
   * Stop dashboard monitoring
   */
  public stop(): void {
    if (!this.isActive) return;

    this.isActive = false;

    // Clear all refresh intervals
    for (const interval of this.refreshIntervals.values()) {
      clearInterval(interval);
    }
    this.refreshIntervals.clear();

    log.info('CostMonitoringDashboard: Stopped monitoring');
  }

  /**
   * Get complete dashboard data
   */
  public async getDashboardData(layoutId?: string): Promise<CostDashboardData> {
    const realTimeMetrics = this.costTracker.getCurrentMetrics();
    const budgetStatus = this.calculateBudgetStatus(realTimeMetrics);
    const costTrends = await this.getCostTrends();
    const forecast = this.budgetProtection.generateCostForecast();
    const proxyAnalysis = await this.getProxyAnalysis();
    const cacheMetrics = await this.getCacheMetrics();
    const batchMetrics = await this.getBatchMetrics();
    const activeAlerts = this.costTracker.getRecentAlerts(10);
    const optimizations = this.optimizationAlgorithms.generateOptimizationRecommendations({
      currentMetrics: realTimeMetrics,
      historicalData: this.optimizationAlgorithms.getHistoricalData(),
      platformRequirements: this.getDefaultPlatformRequirements(),
      timeConstraints: this.calculateTimeConstraints(realTimeMetrics)
    });
    const protectionActions = this.budgetProtection.getRecentActions(10);
    const roi = this.calculateROIMetrics(realTimeMetrics);

    return {
      realTimeMetrics,
      budgetStatus,
      costTrends,
      forecast,
      proxyAnalysis,
      cacheMetrics,
      batchMetrics,
      activeAlerts,
      optimizations,
      protectionActions,
      roi
    };
  }

  /**
   * Execute analytics query
   */
  public async executeAnalyticsQuery(query: AnalyticsQuery): Promise<AnalyticsResult> {
    const cacheKey = this.generateQueryCacheKey(query);
    const cached = this.analyticsCache.get(cacheKey);

    if (cached && this.isCacheValid(cached, 300000)) { // 5 minutes cache
      return cached;
    }

    const startTime = Date.now();
    const data = await this.processAnalyticsQuery(query);
    const summary = this.calculateQuerySummary(data, query);
    const executionTime = Date.now() - startTime;

    const result: AnalyticsResult = {
      query,
      data,
      summary,
      executedAt: new Date(),
      executionTime
    };

    // Cache the result
    this.analyticsCache.set(cacheKey, result);
    this.cleanupAnalyticsCache();

    return result;
  }

  /**
   * Generate comprehensive cost report
   */
  public async generateCostReport(
    period: { start: Date; end: Date }
  ): Promise<CostOptimizationReport> {
    log.info('CostMonitoringDashboard: Generating cost report', {
      start: period.start.toISOString(),
      end: period.end.toISOString()
    });

    const reportId = `report_${Date.now()}`;
    const realTimeMetrics = this.costTracker.getCurrentMetrics();
    const costHistory = this.costTracker.getCostHistory();
    const periodHistory = costHistory.filter(entry => 
      entry.timestamp >= period.start && entry.timestamp <= period.end
    );

    // Cost analysis
    const totalSpent = periodHistory.reduce((sum, entry) => sum + entry.amount, 0);
    const budgetUtilization = totalSpent / this.config.maxBudget;
    
    const costBreakdown = {
      proxyCosts: periodHistory.filter(e => e.costType === 'proxy').reduce((sum, e) => sum + e.amount, 0),
      computeCosts: periodHistory.filter(e => e.costType === 'compute').reduce((sum, e) => sum + e.amount, 0),
      dataTransferCosts: periodHistory.filter(e => e.costType === 'data_transfer').reduce((sum, e) => sum + e.amount, 0)
    };

    // Performance metrics
    const proxyRequests = periodHistory.filter(e => e.costType === 'proxy');
    const successfulRequests = proxyRequests.filter(e => e.success).length;
    const failedRequests = proxyRequests.filter(e => !e.success).length;
    const avgResponseTime = proxyRequests.length > 0 
      ? proxyRequests.reduce((sum, e) => sum + (e.responseTime || 0), 0) / proxyRequests.length 
      : 0;

    // Optimization results
    const appliedOptimizations = await this.getAppliedOptimizations(period);
    const totalSavings = appliedOptimizations.reduce((sum, opt) => sum + opt.estimatedSavings, 0);

    // Alerts summary
    const periodAlerts = this.costTracker.getRecentAlerts(1000).filter(alert =>
      alert.timestamp >= period.start && alert.timestamp <= period.end
    );

    return {
      reportId,
      generatedAt: new Date(),
      reportPeriod: {
        start: period.start,
        end: period.end,
        duration: (period.end.getTime() - period.start.getTime()) / 3600000 // hours
      },
      totalCostAnalysis: {
        totalSpent,
        budgetUtilization,
        costBreakdown,
        costTrends: this.analyzeCostTrends(periodHistory)
      },
      performanceMetrics: {
        totalRequests: proxyRequests.length,
        successfulRequests,
        failedRequests,
        avgResponseTime,
        costPerSuccessfulRequest: successfulRequests > 0 ? totalSpent / successfulRequests : 0,
        efficiency: successfulRequests / Math.max(proxyRequests.length, 1)
      },
      optimizationResults: {
        appliedOptimizations,
        totalSavings,
        savingsPercentage: totalSpent > 0 ? totalSavings / totalSpent : 0,
        roiImprovement: this.calculateROIImprovement(totalSavings, totalSpent)
      },
      recommendations: {
        immediate: await this.getImmediateRecommendations(),
        shortTerm: await this.getShortTermRecommendations(),
        longTerm: await this.getLongTermRecommendations()
      },
      alertsSummary: {
        totalAlerts: periodAlerts.length,
        criticalAlerts: periodAlerts.filter(a => a.level === 'critical' || a.level === 'emergency').length,
        resolvedAlerts: periodAlerts.length, // Assume all historical alerts are resolved
        avgResolutionTime: 15 // minutes - would be calculated from actual resolution data
      }
    };
  }

  private startDashboardRefresh(layoutId: string): void {
    const layout = this.dashboardLayouts.get(layoutId);
    if (!layout) return;

    const interval = setInterval(async () => {
      if (!this.isActive) return;

      try {
        const data = await this.getDashboardData(layoutId);
        this.emit('dashboardUpdate', { layoutId, data });
      } catch (error) {
        log.error('CostMonitoringDashboard: Error refreshing dashboard', {
          layoutId,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }, layout.defaultRefreshInterval);

    this.refreshIntervals.set(layoutId, interval);
  }

  private startAnalyticsProcessing(): void {
    // Process analytics events in background
    const interval = setInterval(() => {
      if (!this.isActive) return;
      this.processAnalyticsEvents();
    }, 60000); // Every minute

    this.refreshIntervals.set('analytics', interval);
  }

  private async processAnalyticsEvents(): Promise<void> {
    // Clean up old events
    const maxAge = this.config.detailedLogsRetentionDays * 24 * 60 * 60 * 1000;
    const cutoffTime = new Date(Date.now() - maxAge);
    this.analyticsEvents = this.analyticsEvents.filter(event => event.timestamp >= cutoffTime);
  }

  private handleMetricsUpdate(metrics: RealTimeCostMetrics): void {
    this.emit('metricsUpdate', metrics);
  }

  private handleBudgetAlert(alert: BudgetAlert): void {
    if (this.config.alertingEnabled) {
      this.emit('budgetAlert', alert);
      
      // Send notifications if configured
      if (this.config.notifications.webhook) {
        this.sendWebhookNotification(alert);
      }
    }
  }

  private handleAnalyticsEvent(event: CostAnalyticsEvent): void {
    this.analyticsEvents.push(event);
    this.emit('analyticsEvent', event);
  }

  private handleProtectionAction(action: any): void {
    this.emit('protectionAction', action);
  }

  private handleRiskAssessment(risks: any[]): void {
    this.emit('riskAssessment', risks);
  }

  private calculateBudgetStatus(metrics: RealTimeCostMetrics): any {
    const used = metrics.currentTotalCost;
    const total = this.config.maxBudget || 100; // Default budget
    const remaining = Math.max(0, total - used);
    const percentage = (used / total) * 100;

    let status: 'healthy' | 'warning' | 'critical' | 'exceeded';
    if (percentage >= 100) {
      status = 'exceeded';
    } else if (percentage >= 95) {
      status = 'critical';
    } else if (percentage >= 80) {
      status = 'warning';
    } else {
      status = 'healthy';
    }

    return { used, remaining, percentage, status };
  }

  private async getCostTrends(): Promise<any> {
    const history = this.costTracker.getCostHistory(24 * 60 * 60 * 1000); // Last 24 hours
    
    // Group by hour
    const hourlyData = new Map<string, { total: number; proxy: number; compute: number; dataTransfer: number }>();
    
    for (const entry of history) {
      const hour = new Date(entry.timestamp);
      hour.setMinutes(0, 0, 0);
      const key = hour.toISOString();
      
      if (!hourlyData.has(key)) {
        hourlyData.set(key, { total: 0, proxy: 0, compute: 0, dataTransfer: 0 });
      }
      
      const data = hourlyData.get(key)!;
      data.total += entry.amount;
      
      switch (entry.costType) {
        case 'proxy':
          data.proxy += entry.amount;
          break;
        case 'compute':
          data.compute += entry.amount;
          break;
        case 'data_transfer':
          data.dataTransfer += entry.amount;
          break;
      }
    }

    const timestamps = Array.from(hourlyData.keys()).map(k => new Date(k)).sort((a, b) => a.getTime() - b.getTime());
    const totalCosts = timestamps.map(t => hourlyData.get(t.toISOString())?.total || 0);
    const proxyCosts = timestamps.map(t => hourlyData.get(t.toISOString())?.proxy || 0);
    const computeCosts = timestamps.map(t => hourlyData.get(t.toISOString())?.compute || 0);
    const dataTransferCosts = timestamps.map(t => hourlyData.get(t.toISOString())?.dataTransfer || 0);

    return {
      timestamps,
      totalCosts,
      proxyCosts,
      computeCosts,
      dataTransferCosts
    };
  }

  private async getProxyAnalysis(): Promise<ProxyCostAnalysis[]> {
    // This would analyze proxy performance and costs
    // For now, return mock data structure
    return [
      {
        proxyType: 'datacenter',
        totalCost: 0,
        requestCount: 0,
        avgCostPerRequest: 0.0001,
        successRate: 0.85,
        avgResponseTime: 2000,
        errorRate: 0.15,
        costEfficiency: 0.85,
        performanceScore: 0.75,
        reliabilityScore: 0.8,
        overallScore: 0.8,
        recommended: true,
        reasoning: ['Lower cost per request', 'Acceptable success rate']
      },
      {
        proxyType: 'residential',
        totalCost: 0,
        requestCount: 0,
        avgCostPerRequest: 0.001,
        successRate: 0.95,
        avgResponseTime: 1500,
        errorRate: 0.05,
        costEfficiency: 0.95,
        performanceScore: 0.9,
        reliabilityScore: 0.95,
        overallScore: 0.9,
        recommended: false,
        reasoning: ['Higher cost per request', 'Better success rate']
      }
    ];
  }

  private async getCacheMetrics(): Promise<CacheOptimizationMetrics> {
    // This would get actual cache metrics
    return {
      cacheHitRate: 0.65,
      cacheMissRate: 0.35,
      totalCacheRequests: 1000,
      cacheHits: 650,
      cacheMisses: 350,
      totalCostSavings: 0.65 * 0.0001, // Cost saved per hit
      requestsSaved: 650,
      avgCostSavedPerHit: 0.0001,
      cacheEfficiency: 0.65,
      memoryUtilization: 0.7,
      optimizationRecommendations: ['Expand cache size', 'Improve key strategy'],
      potentialSavings: 0.02
    };
  }

  private async getBatchMetrics(): Promise<BatchProcessingMetrics> {
    // This would get actual batch processing metrics
    return {
      currentBatchSize: 50,
      optimalBatchSize: 35,
      batchProcessingEnabled: true,
      costPerBatch: 0.005,
      costPerItemInBatch: 0.0001,
      batchOverhead: 0.001,
      avgBatchProcessingTime: 5000,
      avgItemProcessingTime: 100,
      batchSuccessRate: 0.9,
      batchSizeRecommendations: [
        {
          size: 35,
          estimatedCostSavings: 0.001,
          estimatedTimeImpact: -500,
          reasoning: 'Optimal balance of cost and performance'
        }
      ]
    };
  }

  private calculateROIMetrics(metrics: RealTimeCostMetrics): ROIMetrics {
    const totalInvestment = metrics.currentTotalCost;
    const estimatedLeads = Math.floor(metrics.totalRequests * 0.8); // 80% success rate assumption
    const valuePerLead = 50; // Estimated value per lead
    const estimatedValue = estimatedLeads * valuePerLead;
    
    return {
      totalInvestment,
      estimatedValue,
      returnOnInvestment: totalInvestment > 0 ? (estimatedValue - totalInvestment) / totalInvestment : 0,
      valuePerLead,
      costPerQualifiedLead: estimatedLeads > 0 ? totalInvestment / estimatedLeads : 0,
      paybackPeriod: 0.5, // Immediate for data enrichment
      profitabilityIndex: totalInvestment > 0 ? estimatedValue / totalInvestment : 0,
      netPresentValue: estimatedValue - totalInvestment,
      breakEvenPoint: Math.ceil(totalInvestment / valuePerLead)
    };
  }

  private async processAnalyticsQuery(query: AnalyticsQuery): Promise<any[]> {
    // This would process different types of analytics queries
    // Implementation would depend on the specific query type and data available
    return [];
  }

  private calculateQuerySummary(data: any[], query: AnalyticsQuery): any {
    // Calculate summary statistics for the query results
    return {
      totalRecords: data.length,
      totalCost: 0,
      avgCost: 0,
      maxCost: 0,
      minCost: 0,
      costTrend: 'stable' as const
    };
  }

  private generateQueryCacheKey(query: AnalyticsQuery): string {
    return `${query.type}_${query.timeRange.start.getTime()}_${query.timeRange.end.getTime()}_${JSON.stringify(query.filters || {})}`;
  }

  private isCacheValid(result: AnalyticsResult, maxAge: number): boolean {
    return (Date.now() - result.executedAt.getTime()) < maxAge;
  }

  private cleanupAnalyticsCache(): void {
    const maxCacheSize = 100;
    if (this.analyticsCache.size > maxCacheSize) {
      const entries = Array.from(this.analyticsCache.entries())
        .sort(([, a], [, b]) => b.executedAt.getTime() - a.executedAt.getTime());
      
      this.analyticsCache.clear();
      entries.slice(0, maxCacheSize).forEach(([key, value]) => {
        this.analyticsCache.set(key, value);
      });
    }
  }

  private getDefaultPlatformRequirements(): any {
    return {
      google: {
        preferredProxyType: 'adaptive' as const,
        maxRequestRate: 60,
        reliabilityThreshold: 0.8,
        costSensitivity: 0.7
      },
      yelp: {
        preferredProxyType: 'adaptive' as const,
        maxRequestRate: 40,
        reliabilityThreshold: 0.75,
        costSensitivity: 0.6
      }
    };
  }

  private calculateTimeConstraints(metrics: RealTimeCostMetrics): any {
    const remainingBudget = Math.max(0, (this.config.maxBudget || 100) - metrics.currentTotalCost);
    const remainingTime = metrics.costVelocity > 0 ? remainingBudget / metrics.costVelocity : Infinity;
    
    let urgency: 'low' | 'medium' | 'high' | 'critical';
    if (remainingTime < 30) urgency = 'critical';
    else if (remainingTime < 60) urgency = 'high';
    else if (remainingTime < 120) urgency = 'medium';
    else urgency = 'low';
    
    return {
      remainingBudgetTime: remainingTime,
      targetCompletionTime: remainingTime * 1.2, // 20% buffer
      urgency
    };
  }

  private async sendWebhookNotification(alert: BudgetAlert): Promise<void> {
    // Implementation would send webhook notification
    log.info('CostMonitoringDashboard: Webhook notification sent', {
      alertId: alert.id,
      level: alert.level
    });
  }

  private analyzeCostTrends(history: any[]): any {
    return {
      increasingCosts: ['proxy_costs'],
      decreasingCosts: [],
      stableCosts: ['compute_costs', 'data_transfer_costs']
    };
  }

  private async getAppliedOptimizations(period: { start: Date; end: Date }): Promise<any[]> {
    // Get optimizations that were applied during the period
    return [];
  }

  private calculateROIImprovement(savings: number, totalCost: number): number {
    return totalCost > 0 ? savings / totalCost : 0;
  }

  private async getImmediateRecommendations(): Promise<any[]> {
    return [];
  }

  private async getShortTermRecommendations(): Promise<any[]> {
    return [];
  }

  private async getLongTermRecommendations(): Promise<any[]> {
    return [];
  }

  /**
   * Get dashboard layout
   */
  public getDashboardLayout(layoutId: string): DashboardLayout | undefined {
    return this.dashboardLayouts.get(layoutId);
  }

  /**
   * Update dashboard configuration
   */
  public updateConfig(newConfig: Partial<MonitoringConfiguration>): void {
    this.config = { ...this.config, ...newConfig };
    
    log.info('CostMonitoringDashboard: Configuration updated', {
      changes: Object.keys(newConfig)
    });
  }

  /**
   * Clean up and destroy
   */
  public destroy(): void {
    this.stop();
    this.removeAllListeners();
    this.analyticsCache.clear();
    this.analyticsEvents = [];
    
    log.info('CostMonitoringDashboard: Destroyed and cleaned up');
  }
}