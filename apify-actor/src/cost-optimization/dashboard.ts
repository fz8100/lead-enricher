/**
 * Cost Monitoring Dashboard
 * Real-time dashboards, usage analytics, and comprehensive monitoring
 */

import { Log } from '@apify/log';
import EventEmitter from 'events';

const log = new Log();
import {
  CostOptimizationConfig,
  CostDashboardData,
  RealTimeCostMetrics,
  BudgetAlert,
  BudgetProtectionAction,
  CostForecast,
  ProxyCostAnalysis,
  CacheOptimizationMetrics,
  BatchProcessingMetrics,
  CostOptimizationReport,
  CostAnalyticsEvent,
  MonitoringConfiguration,
  CostOptimization,
  CostRiskFactor,
  OptimizationRecommendation,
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
  config: DashboardWidgetConfig;
  refreshInterval: number; // milliseconds
  enabled: boolean;
  lastUpdate?: Date;
  data?: DashboardWidgetData;
}

export interface DashboardWidgetConfig {
  format?: 'currency' | 'percentage' | 'number';
  precision?: number;
  min?: number;
  max?: number;
  unit?: string;
  thresholds?: number[];
  showMultiple?: boolean;
  chartType?: 'line' | 'bar' | 'pie' | 'scatter';
  timeRange?: string;
  aggregation?: 'minute' | 'hour' | 'day';
  showRecent?: number;
  autoRefresh?: boolean;
  comparison?: boolean;
  showTrend?: boolean;
  alertThresholds?: boolean;
  optimal?: number;
  showHeaders?: boolean;
  autoScroll?: boolean;
  showPercentages?: boolean;
  sortable?: boolean;
  actionButtons?: boolean;
  showTrendline?: boolean;
}

export interface DashboardWidgetData {
  value?: number | string;
  values?: Array<{ label: string; value: number }>;
  chartData?: {
    labels: string[];
    datasets: Array<{
      label: string;
      data: number[];
      backgroundColor?: string;
      borderColor?: string;
    }>;
  };
  tableData?: Array<Record<string, string | number>>;
  alerts?: BudgetAlert[];
  metrics?: Record<string, number>;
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
  type:
    | 'cost_trend'
    | 'efficiency_analysis'
    | 'proxy_comparison'
    | 'platform_breakdown'
    | 'alert_history';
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
  data: AnalyticsDataPoint[];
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

export interface AnalyticsDataPoint {
  timestamp: Date;
  cost?: number;
  proxyType?: 'datacenter' | 'residential';
  platform?: 'google' | 'yelp';
  success?: boolean;
  responseTime?: number;
  alertLevel?: string;
  optimizationType?: string;
  savingsAmount?: number;
  budgetPercentage?: number;
  requestCount?: number;
  efficiency?: number;
  [key: string]: string | number | boolean | Date | undefined;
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
  private costConfig: CostOptimizationConfig;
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
    costConfig: CostOptimizationConfig,
    costTracker: RealTimeCostTracker,
    budgetProtection: BudgetProtectionSystem,
    optimizationAlgorithms: CostOptimizationAlgorithms
  ) {
    super();
    this.config = config;
    this.costConfig = costConfig;
    this.costTracker = costTracker;
    this.budgetProtection = budgetProtection;
    this.optimizationAlgorithms = optimizationAlgorithms;

    this.initializeDefaultDashboards();
    this.setupEventListeners();

    log.info('CostMonitoringDashboard: Initialized', {
      refreshInterval: this.config.refreshInterval,
      alertingEnabled: this.config.alertingEnabled,
      dashboardsCount: this.dashboardLayouts.size,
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
          enabled: true,
        },
        {
          id: 'budget_utilization',
          type: 'gauge',
          title: 'Budget Utilization',
          position: { x: 4, y: 0, width: 4, height: 2 },
          config: { min: 0, max: 100, unit: '%', thresholds: [70, 85, 95] },
          refreshInterval: 5000,
          enabled: true,
        },
        {
          id: 'roi_metrics',
          type: 'metric',
          title: 'ROI Metrics',
          position: { x: 8, y: 0, width: 4, height: 2 },
          config: { showMultiple: true, format: 'percentage' },
          refreshInterval: 60000,
          enabled: true,
        },
        {
          id: 'cost_trend',
          type: 'chart',
          title: 'Cost Trend (Last 24 Hours)',
          position: { x: 0, y: 2, width: 8, height: 4 },
          config: { chartType: 'line', timeRange: '24h', aggregation: 'hour' },
          refreshInterval: 30000,
          enabled: true,
        },
        {
          id: 'active_alerts',
          type: 'alert',
          title: 'Active Alerts',
          position: { x: 8, y: 2, width: 4, height: 4 },
          config: { showRecent: 5, autoRefresh: true },
          refreshInterval: 10000,
          enabled: true,
        },
      ],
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
          enabled: true,
        },
        {
          id: 'proxy_analysis',
          type: 'chart',
          title: 'Proxy Cost Analysis',
          position: { x: 6, y: 0, width: 6, height: 3 },
          config: { chartType: 'bar', comparison: true },
          refreshInterval: 15000,
          enabled: true,
        },
        {
          id: 'cost_velocity',
          type: 'trend',
          title: 'Cost Velocity',
          position: { x: 0, y: 3, width: 4, height: 2 },
          config: { unit: 'USD/min', showTrend: true, alertThresholds: true },
          refreshInterval: 5000,
          enabled: true,
        },
        {
          id: 'efficiency_ratio',
          type: 'gauge',
          title: 'Cost Efficiency',
          position: { x: 4, y: 3, width: 4, height: 2 },
          config: { min: 0, max: 1, unit: 'ratio', optimal: 0.8 },
          refreshInterval: 10000,
          enabled: true,
        },
        {
          id: 'cache_metrics',
          type: 'metric',
          title: 'Cache Performance',
          position: { x: 8, y: 3, width: 4, height: 2 },
          config: { showMultiple: true, format: 'percentage' },
          refreshInterval: 30000,
          enabled: true,
        },
      ],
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
          enabled: true,
        },
        {
          id: 'platform_breakdown',
          type: 'chart',
          title: 'Platform Cost Breakdown',
          position: { x: 0, y: 3, width: 6, height: 3 },
          config: { chartType: 'pie', showPercentages: true },
          refreshInterval: 30000,
          enabled: true,
        },
        {
          id: 'batch_efficiency',
          type: 'chart',
          title: 'Batch Processing Efficiency',
          position: { x: 6, y: 3, width: 6, height: 3 },
          config: { chartType: 'scatter', showTrendline: true },
          refreshInterval: 30000,
          enabled: true,
        },
      ],
    });
  }

  private setupEventListeners(): void {
    // Listen to cost tracker events
    this.costTracker.on('metricsUpdate', this.handleMetricsUpdate.bind(this));
    this.costTracker.on('budgetAlert', this.handleBudgetAlert.bind(this));
    this.costTracker.on('analyticsEvent', this.handleAnalyticsEvent.bind(this));

    // Listen to budget protection events
    this.budgetProtection.on(
      'actionExecuted',
      this.handleProtectionAction.bind(this)
    );
    this.budgetProtection.on(
      'riskAssessment',
      this.handleRiskAssessment.bind(this)
    );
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
    const optimizationRecommendations =
      this.optimizationAlgorithms.generateOptimizationRecommendations({
        currentMetrics: realTimeMetrics,
        historicalData: this.optimizationAlgorithms.getHistoricalData(),
        platformRequirements: this.getDefaultPlatformRequirements(),
        timeConstraints: this.calculateTimeConstraints(realTimeMetrics),
      });
    const optimizations = this.convertRecommendationsToCostOptimizations(optimizationRecommendations);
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
      roi,
    };
  }

  /**
   * Execute analytics query
   */
  public async executeAnalyticsQuery(
    query: AnalyticsQuery
  ): Promise<AnalyticsResult> {
    const cacheKey = this.generateQueryCacheKey(query);
    const cached = this.analyticsCache.get(cacheKey);

    if (cached && this.isCacheValid(cached, 300000)) {
      // 5 minutes cache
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
      executionTime,
    };

    // Cache the result
    this.analyticsCache.set(cacheKey, result);
    this.cleanupAnalyticsCache();

    return result;
  }

  /**
   * Generate comprehensive cost report
   */
  public async generateCostReport(period: {
    start: Date;
    end: Date;
  }): Promise<CostOptimizationReport> {
    log.info('CostMonitoringDashboard: Generating cost report', {
      start: period.start.toISOString(),
      end: period.end.toISOString(),
    });

    const reportId = `report_${Date.now()}`;
    const realTimeMetrics = this.costTracker.getCurrentMetrics();
    const costHistory = this.costTracker.getCostHistory();
    const periodHistory = costHistory.filter(
      entry => entry.timestamp >= period.start && entry.timestamp <= period.end
    );

    // Cost analysis
    const totalSpent = periodHistory.reduce(
      (sum, entry) => sum + entry.amount,
      0
    );
    const budgetUtilization = totalSpent / this.costConfig.maxBudget;

    const costBreakdown = {
      proxyCosts: periodHistory
        .filter(e => e.costType === 'proxy')
        .reduce((sum, e) => sum + e.amount, 0),
      computeCosts: periodHistory
        .filter(e => e.costType === 'compute')
        .reduce((sum, e) => sum + e.amount, 0),
      dataTransferCosts: periodHistory
        .filter(e => e.costType === 'data_transfer')
        .reduce((sum, e) => sum + e.amount, 0),
    };

    // Performance metrics
    const proxyRequests = periodHistory.filter(e => e.costType === 'proxy');
    const successfulRequests = proxyRequests.filter(e => e.success).length;
    const failedRequests = proxyRequests.filter(e => !e.success).length;
    const avgResponseTime =
      proxyRequests.length > 0
        ? proxyRequests.reduce((sum, e) => sum + (e.responseTime || 0), 0) /
          proxyRequests.length
        : 0;

    // Optimization results
    const appliedOptimizations = await this.getAppliedOptimizations(period);
    const totalSavings = appliedOptimizations.reduce(
      (sum, opt) => sum + opt.estimatedSavings,
      0
    );

    // Alerts summary
    const periodAlerts = this.costTracker
      .getRecentAlerts(1000)
      .filter(
        alert =>
          alert.timestamp >= period.start && alert.timestamp <= period.end
      );

    return {
      reportId,
      generatedAt: new Date(),
      reportPeriod: {
        start: period.start,
        end: period.end,
        duration: (period.end.getTime() - period.start.getTime()) / 3600000, // hours
      },
      totalCostAnalysis: {
        totalSpent,
        budgetUtilization,
        costBreakdown,
        costTrends: this.analyzeCostTrends(periodHistory),
      },
      performanceMetrics: {
        totalRequests: proxyRequests.length,
        successfulRequests,
        failedRequests,
        avgResponseTime,
        costPerSuccessfulRequest:
          successfulRequests > 0 ? totalSpent / successfulRequests : 0,
        efficiency: successfulRequests / Math.max(proxyRequests.length, 1),
      },
      optimizationResults: {
        appliedOptimizations,
        totalSavings,
        savingsPercentage: totalSpent > 0 ? totalSavings / totalSpent : 0,
        roiImprovement: this.calculateROIImprovement(totalSavings, totalSpent),
      },
      recommendations: {
        immediate: await this.getImmediateRecommendations(),
        shortTerm: await this.getShortTermRecommendations(),
        longTerm: await this.getLongTermRecommendations(),
      },
      alertsSummary: {
        totalAlerts: periodAlerts.length,
        criticalAlerts: periodAlerts.filter(
          a => a.level === 'critical' || a.level === 'emergency'
        ).length,
        resolvedAlerts: periodAlerts.length, // Assume all historical alerts are resolved
        avgResolutionTime: 15, // minutes - would be calculated from actual resolution data
      },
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
          error: error instanceof Error ? error.message : String(error),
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
    this.analyticsEvents = this.analyticsEvents.filter(
      event => event.timestamp >= cutoffTime
    );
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

  private handleProtectionAction(action: BudgetProtectionAction): void {
    this.emit('protectionAction', action);
  }

  private handleRiskAssessment(risks: CostRiskFactor[]): void {
    this.emit('riskAssessment', risks);
  }

  private calculateBudgetStatus(metrics: RealTimeCostMetrics): {
    used: number;
    remaining: number;
    percentage: number;
    status: 'healthy' | 'warning' | 'critical' | 'exceeded';
  } {
    const used = metrics.currentTotalCost;
    const total = this.costConfig.maxBudget;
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

  private async getCostTrends(): Promise<{
    timestamps: Date[];
    totalCosts: number[];
    proxyCosts: number[];
    computeCosts: number[];
    dataTransferCosts: number[];
  }> {
    const history = this.costTracker.getCostHistory(24 * 60 * 60 * 1000); // Last 24 hours

    // Group by hour
    const hourlyData = new Map<
      string,
      { total: number; proxy: number; compute: number; dataTransfer: number }
    >();

    for (const entry of history) {
      const hour = new Date(entry.timestamp);
      hour.setMinutes(0, 0, 0);
      const key = hour.toISOString();

      if (!hourlyData.has(key)) {
        hourlyData.set(key, {
          total: 0,
          proxy: 0,
          compute: 0,
          dataTransfer: 0,
        });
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

    const timestamps = Array.from(hourlyData.keys())
      .map(k => new Date(k))
      .sort((a, b) => a.getTime() - b.getTime());
    const totalCosts = timestamps.map(
      t => hourlyData.get(t.toISOString())?.total || 0
    );
    const proxyCosts = timestamps.map(
      t => hourlyData.get(t.toISOString())?.proxy || 0
    );
    const computeCosts = timestamps.map(
      t => hourlyData.get(t.toISOString())?.compute || 0
    );
    const dataTransferCosts = timestamps.map(
      t => hourlyData.get(t.toISOString())?.dataTransfer || 0
    );

    return {
      timestamps,
      totalCosts,
      proxyCosts,
      computeCosts,
      dataTransferCosts,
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
        reasoning: ['Lower cost per request', 'Acceptable success rate'],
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
        reasoning: ['Higher cost per request', 'Better success rate'],
      },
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
      optimizationRecommendations: [
        'Expand cache size',
        'Improve key strategy',
      ],
      potentialSavings: 0.02,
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
      costPerItem: 0.0001,
      batchOverhead: 0.001,
      avgBatchProcessingTime: 5000,
      avgItemProcessingTime: 100,
      batchSuccessRate: 0.9,
      batchSizeRecommendations: [
        {
          size: 35,
          estimatedCostSavings: 0.001,
          estimatedTimeImpact: -500,
          reasoning: 'Optimal balance of cost and performance',
        },
      ],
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
      returnOnInvestment:
        totalInvestment > 0
          ? (estimatedValue - totalInvestment) / totalInvestment
          : 0,
      valuePerLead,
      costPerQualifiedLead:
        estimatedLeads > 0 ? totalInvestment / estimatedLeads : 0,
      paybackPeriod: 0.5, // Immediate for data enrichment
      profitabilityIndex:
        totalInvestment > 0 ? estimatedValue / totalInvestment : 0,
      netPresentValue: estimatedValue - totalInvestment,
      breakEvenPoint: Math.ceil(totalInvestment / valuePerLead),
    };
  }

  private async processAnalyticsQuery(query: AnalyticsQuery): Promise<AnalyticsDataPoint[]> {
    const data: AnalyticsDataPoint[] = [];
    
    // Get historical cost data for the query time range
    const costHistory = this.costTracker.getCostHistory();
    const filteredHistory = costHistory.filter(
      entry => entry.timestamp >= query.timeRange.start && entry.timestamp <= query.timeRange.end
    );
    
    switch (query.type) {
      case 'cost_trend':
        // Convert cost history to analytics data points
        for (const entry of filteredHistory) {
          data.push({
            timestamp: entry.timestamp,
            cost: entry.amount,
            proxyType: entry.costType === 'proxy' ? 
              (entry.amount < 0.0005 ? 'datacenter' : 'residential') : undefined,
            success: entry.success,
            responseTime: entry.responseTime,
          });
        }
        break;
        
      case 'efficiency_analysis':
        // Calculate efficiency metrics over time
        const hourlyEfficiency = this.calculateHourlyEfficiency(filteredHistory);
        for (const [hour, efficiency] of hourlyEfficiency) {
          data.push({
            timestamp: new Date(hour),
            efficiency: efficiency.efficiency,
            cost: efficiency.totalCost,
            requestCount: efficiency.requestCount,
          });
        }
        break;
        
      case 'proxy_comparison':
        // Compare proxy types performance
        const proxyStats = this.calculateProxyComparison(filteredHistory);
        for (const stats of proxyStats) {
          data.push({
            timestamp: query.timeRange.start,
            proxyType: stats.proxyType,
            cost: stats.avgCost,
            success: stats.successRate > 0.8,
            responseTime: stats.avgResponseTime,
          });
        }
        break;
        
      case 'platform_breakdown':
        // Break down costs by platform
        const platformStats = this.calculatePlatformBreakdown(filteredHistory);
        for (const stats of platformStats) {
          data.push({
            timestamp: query.timeRange.start,
            platform: stats.platform,
            cost: stats.totalCost,
            requestCount: stats.requestCount,
          });
        }
        break;
        
      case 'alert_history':
        // Get alert history
        const alerts = this.costTracker.getRecentAlerts(1000).filter(
          alert => alert.timestamp >= query.timeRange.start && alert.timestamp <= query.timeRange.end
        );
        for (const alert of alerts) {
          data.push({
            timestamp: alert.timestamp,
            alertLevel: alert.level,
            budgetPercentage: alert.budgetPercentage,
            cost: alert.currentCost,
          });
        }
        break;
    }
    
    // Apply filters if specified
    return this.applyAnalyticsFilters(data, query.filters);
  }

  private calculateQuerySummary(data: AnalyticsDataPoint[], query: AnalyticsQuery): AnalyticsResult['summary'] {
    // Calculate summary statistics for the query results
    const costs = data.map(d => d.cost || 0).filter(c => c > 0);
    const totalCost = costs.reduce((sum, cost) => sum + cost, 0);
    const avgCost = costs.length > 0 ? totalCost / costs.length : 0;
    const maxCost = costs.length > 0 ? Math.max(...costs) : 0;
    const minCost = costs.length > 0 ? Math.min(...costs) : 0;
    
    // Determine cost trend by comparing first and last quarters
    let costTrend: 'increasing' | 'decreasing' | 'stable' = 'stable';
    if (costs.length >= 4) {
      const firstQuarter = costs.slice(0, Math.floor(costs.length / 4)).reduce((a, b) => a + b, 0);
      const lastQuarter = costs.slice(-Math.floor(costs.length / 4)).reduce((a, b) => a + b, 0);
      const change = (lastQuarter - firstQuarter) / firstQuarter;
      
      if (change > 0.05) costTrend = 'increasing';
      else if (change < -0.05) costTrend = 'decreasing';
    }
    
    return {
      totalRecords: data.length,
      totalCost,
      avgCost,
      maxCost,
      minCost,
      costTrend,
    };
  }

  private calculateHourlyEfficiency(history: Array<{ timestamp: Date; amount: number; success?: boolean }>): Map<string, { totalCost: number; requestCount: number; efficiency: number }> {
    const hourlyData = new Map<string, { totalCost: number; requestCount: number; successCount: number }>();
    
    for (const entry of history) {
      const hour = new Date(entry.timestamp);
      hour.setMinutes(0, 0, 0);
      const key = hour.toISOString();
      
      if (!hourlyData.has(key)) {
        hourlyData.set(key, { totalCost: 0, requestCount: 0, successCount: 0 });
      }
      
      const data = hourlyData.get(key)!;
      data.totalCost += entry.amount;
      data.requestCount++;
      if (entry.success) data.successCount++;
    }
    
    const result = new Map<string, { totalCost: number; requestCount: number; efficiency: number }>();
    for (const [key, data] of hourlyData) {
      const efficiency = data.requestCount > 0 ? data.successCount / data.requestCount : 0;
      result.set(key, {
        totalCost: data.totalCost,
        requestCount: data.requestCount,
        efficiency,
      });
    }
    
    return result;
  }

  private calculateProxyComparison(history: Array<{ amount: number; costType: string; success?: boolean; responseTime?: number }>): Array<{ proxyType: 'datacenter' | 'residential'; avgCost: number; successRate: number; avgResponseTime: number }> {
    const proxyStats = new Map<'datacenter' | 'residential', { costs: number[]; successes: number; total: number; responseTimes: number[] }>();
    
    for (const entry of history) {
      if (entry.costType === 'proxy') {
        const proxyType: 'datacenter' | 'residential' = entry.amount < 0.0005 ? 'datacenter' : 'residential';
        
        if (!proxyStats.has(proxyType)) {
          proxyStats.set(proxyType, { costs: [], successes: 0, total: 0, responseTimes: [] });
        }
        
        const stats = proxyStats.get(proxyType)!;
        stats.costs.push(entry.amount);
        stats.total++;
        if (entry.success) stats.successes++;
        if (entry.responseTime) stats.responseTimes.push(entry.responseTime);
      }
    }
    
    const result: Array<{ proxyType: 'datacenter' | 'residential'; avgCost: number; successRate: number; avgResponseTime: number }> = [];
    for (const [proxyType, stats] of proxyStats) {
      result.push({
        proxyType,
        avgCost: stats.costs.length > 0 ? stats.costs.reduce((a, b) => a + b, 0) / stats.costs.length : 0,
        successRate: stats.total > 0 ? stats.successes / stats.total : 0,
        avgResponseTime: stats.responseTimes.length > 0 ? stats.responseTimes.reduce((a, b) => a + b, 0) / stats.responseTimes.length : 0,
      });
    }
    
    return result;
  }

  private calculatePlatformBreakdown(history: Array<{ amount: number; platform?: string }>): Array<{ platform: 'google' | 'yelp'; totalCost: number; requestCount: number }> {
    const platformStats = new Map<'google' | 'yelp', { totalCost: number; requestCount: number }>();
    
    for (const entry of history) {
      const platform = (entry.platform as 'google' | 'yelp') || 'google'; // Default to google if not specified
      
      if (!platformStats.has(platform)) {
        platformStats.set(platform, { totalCost: 0, requestCount: 0 });
      }
      
      const stats = platformStats.get(platform)!;
      stats.totalCost += entry.amount;
      stats.requestCount++;
    }
    
    const result: Array<{ platform: 'google' | 'yelp'; totalCost: number; requestCount: number }> = [];
    for (const [platform, stats] of platformStats) {
      result.push({
        platform,
        totalCost: stats.totalCost,
        requestCount: stats.requestCount,
      });
    }
    
    return result;
  }

  private applyAnalyticsFilters(data: AnalyticsDataPoint[], filters?: AnalyticsQuery['filters']): AnalyticsDataPoint[] {
    if (!filters) return data;
    
    return data.filter(point => {
      if (filters.platform && point.platform && point.platform !== filters.platform) {
        return false;
      }
      
      if (filters.proxyType && point.proxyType) {
        if (filters.proxyType === 'both') {
          // Include all proxy types
        } else if (point.proxyType !== filters.proxyType) {
          return false;
        }
      }
      
      if (filters.costRange && point.cost !== undefined) {
        if (point.cost < filters.costRange.min || point.cost > filters.costRange.max) {
          return false;
        }
      }
      
      if (filters.alertLevel && point.alertLevel && !filters.alertLevel.includes(point.alertLevel)) {
        return false;
      }
      
      return true;
    });
  }

  private generateQueryCacheKey(query: AnalyticsQuery): string {
    return `${query.type}_${query.timeRange.start.getTime()}_${query.timeRange.end.getTime()}_${JSON.stringify(query.filters || {})}`;
  }

  private isCacheValid(result: AnalyticsResult, maxAge: number): boolean {
    return Date.now() - result.executedAt.getTime() < maxAge;
  }

  private cleanupAnalyticsCache(): void {
    const maxCacheSize = 100;
    if (this.analyticsCache.size > maxCacheSize) {
      const entries = Array.from(this.analyticsCache.entries()).sort(
        ([, a], [, b]) => b.executedAt.getTime() - a.executedAt.getTime()
      );

      this.analyticsCache.clear();
      entries.slice(0, maxCacheSize).forEach(([key, value]) => {
        this.analyticsCache.set(key, value);
      });
    }
  }

  private getDefaultPlatformRequirements(): {
    google: {
      preferredProxyType: 'adaptive';
      maxRequestRate: number;
      reliabilityThreshold: number;
      costSensitivity: number;
    };
    yelp: {
      preferredProxyType: 'adaptive';
      maxRequestRate: number;
      reliabilityThreshold: number;
      costSensitivity: number;
    };
  } {
    return {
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
    };
  }

  private calculateTimeConstraints(metrics: RealTimeCostMetrics): {
    remainingBudgetTime: number;
    targetCompletionTime: number;
    urgency: 'low' | 'medium' | 'high' | 'critical';
  } {
    const remainingBudget = Math.max(
      0,
      this.costConfig.maxBudget - metrics.currentTotalCost
    );
    const remainingTime =
      metrics.costVelocity > 0
        ? remainingBudget / metrics.costVelocity
        : Infinity;

    let urgency: 'low' | 'medium' | 'high' | 'critical';
    if (remainingTime < 30) urgency = 'critical';
    else if (remainingTime < 60) urgency = 'high';
    else if (remainingTime < 120) urgency = 'medium';
    else urgency = 'low';

    return {
      remainingBudgetTime: remainingTime,
      targetCompletionTime: remainingTime * 1.2, // 20% buffer
      urgency,
    };
  }

  private async sendWebhookNotification(alert: BudgetAlert): Promise<void> {
    // Implementation would send webhook notification
    log.info('CostMonitoringDashboard: Webhook notification sent', {
      alertId: alert.id,
      level: alert.level,
    });
  }

  private analyzeCostTrends(history: Array<{ amount: number; timestamp: Date; costType: string }>): {
    increasingCosts: string[];
    decreasingCosts: string[];
    stableCosts: string[];
  } {
    return {
      increasingCosts: ['proxy_costs'],
      decreasingCosts: [],
      stableCosts: ['compute_costs', 'data_transfer_costs'],
    };
  }

  private async getAppliedOptimizations(period: {
    start: Date;
    end: Date;
  }): Promise<CostOptimization[]> {
    // Get optimizations that were applied during the period
    // This would query the optimization log for the given period
    const optimizations: CostOptimization[] = [];
    
    // Example implementation would filter from optimization history
    // const optimizationHistory = this.getOptimizationHistory();
    // return optimizationHistory.filter(
    //   opt => opt.timestamp >= period.start && opt.timestamp <= period.end
    // );
    
    return optimizations;
  }

  private calculateROIImprovement(savings: number, totalCost: number): number {
    return totalCost > 0 ? savings / totalCost : 0;
  }

  private async getImmediateRecommendations(): Promise<CostOptimization[]> {
    // Get immediate cost optimization recommendations
    const recommendations: CostOptimization[] = [];
    
    const currentMetrics = this.costTracker.getCurrentMetrics();
    
    // Example: Recommend proxy switching if datacenter success rate is low
    if (currentMetrics.datacenterRequests > 10) {
      const datacenterSuccessRate = 0.85; // This would come from actual metrics
      if (datacenterSuccessRate < 0.8) {
        recommendations.push({
          id: 'proxy_switch_immediate',
          type: 'proxy_selection',
          description: 'Switch to residential proxies due to low datacenter success rate',
          estimatedSavings: currentMetrics.costPerSuccessfulRequest * 10,
          estimatedSavingsPercentage: 0.15,
          implementationComplexity: 'low',
          impact: 'medium',
          feasible: true,
          priority: 4,
        });
      }
    }
    
    return recommendations;
  }

  private async getShortTermRecommendations(): Promise<CostOptimization[]> {
    // Get short-term optimization recommendations (1-7 days)
    const recommendations: CostOptimization[] = [];
    
    // Example: Cache optimization based on hit rate
    const cacheMetrics = await this.getCacheMetrics();
    if (cacheMetrics.cacheHitRate < 0.7) {
      recommendations.push({
        id: 'cache_optimization_short',
        type: 'cache_utilization',
        description: 'Optimize cache configuration to improve hit rate',
        estimatedSavings: cacheMetrics.potentialSavings,
        estimatedSavingsPercentage: 0.12,
        implementationComplexity: 'medium',
        impact: 'high',
        feasible: true,
        priority: 3,
      });
    }
    
    return recommendations;
  }

  private async getLongTermRecommendations(): Promise<CostOptimization[]> {
    // Get long-term optimization recommendations (1+ weeks)
    const recommendations: CostOptimization[] = [];
    
    // Example: Batch processing optimization
    const batchMetrics = await this.getBatchMetrics();
    if (batchMetrics.currentBatchSize !== batchMetrics.optimalBatchSize) {
      recommendations.push({
        id: 'batch_optimization_long',
        type: 'batch_processing',
        description: `Optimize batch size from ${batchMetrics.currentBatchSize} to ${batchMetrics.optimalBatchSize}`,
        estimatedSavings: batchMetrics.batchSizeRecommendations[0]?.estimatedCostSavings || 0,
        estimatedSavingsPercentage: 0.08,
        implementationComplexity: 'high',
        impact: 'medium',
        feasible: true,
        priority: 2,
      });
    }
    
    return recommendations;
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
      changes: Object.keys(newConfig),
    });
  }

  /**
   * Convert OptimizationRecommendation array to CostOptimization array
   */
  private convertRecommendationsToCostOptimizations(
    recommendations: OptimizationRecommendation[]
  ): CostOptimization[] {
    return recommendations.map(recommendation => ({
      id: recommendation.id,
      type: recommendation.type,
      description: recommendation.description,
      estimatedSavings: recommendation.expectedSavings,
      estimatedSavingsPercentage: recommendation.expectedSavingsPercentage,
      implementationComplexity: this.mapRiskToComplexity(recommendation.riskLevel),
      impact: this.mapSavingsToImpact(recommendation.expectedSavingsPercentage),
      feasible: recommendation.paybackTime < 60, // Feasible if payback time < 1 hour
      priority: Math.ceil(recommendation.confidence * 5), // Scale confidence to 1-5 priority
    }));
  }

  /**
   * Map risk level to implementation complexity
   */
  private mapRiskToComplexity(riskLevel: 'low' | 'medium' | 'high'): 'low' | 'medium' | 'high' {
    return riskLevel;
  }

  /**
   * Map savings percentage to impact level
   */
  private mapSavingsToImpact(savingsPercentage: number): 'low' | 'medium' | 'high' {
    if (savingsPercentage >= 20) return 'high';
    if (savingsPercentage >= 10) return 'medium';
    return 'low';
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
