/**
 * Cost Optimization & Monitoring Interfaces
 * Type-safe definitions for cost tracking and optimization
 */

export interface CostOptimizationConfig {
  // Budget settings
  maxBudget: number; // USD
  warningThreshold: number; // 0.0 to 1.0
  criticalThreshold: number; // 0.0 to 1.0
  emergencyStopThreshold: number; // 0.0 to 1.0

  // Cost per operation
  datacenterCostPerRequest: number;
  residentialCostPerRequest: number;
  computeUnitCost: number; // USD per compute unit
  dataTransferCostPerMB: number;

  // Rate limiting
  costOptimizedRateLimit: number; // requests per minute
  emergencyRateLimit: number; // requests per minute

  // Monitoring intervals
  realTimeTrackingInterval: number; // milliseconds
  forecastingWindow: number; // minutes
  alertingInterval: number; // milliseconds

  // Optimization parameters
  enableDynamicProxySelection: boolean;
  enableCacheOptimization: boolean;
  enableBatchProcessing: boolean;
  enablePredictiveScaling: boolean;
}

export interface RealTimeCostMetrics {
  // Current costs
  currentTotalCost: number;
  currentProxyCost: number;
  currentComputeCost: number;
  currentDataTransferCost: number;

  // Request costs
  datacenterRequestCost: number;
  residentialRequestCost: number;

  // Usage counters
  totalRequests: number;
  datacenterRequests: number;
  residentialRequests: number;
  computeUnitsUsed: number;
  dataTransferMB: number;

  // Efficiency metrics
  costPerLead: number;
  costPerSuccessfulRequest: number;
  costEfficiencyRatio: number; // 0.0 to 1.0

  // Time-based metrics
  costPerHour: number;
  costVelocity: number; // USD per minute
  trackingDuration: number; // seconds
}

export interface BudgetAlert {
  id: string;
  level: 'warning' | 'critical' | 'emergency' | 'budget_exceeded';
  timestamp: Date;
  currentCost: number;
  budgetPercentage: number;
  projectedFinalCost: number;
  timeToExhaustBudget: number; // minutes
  message: string;
  recommendations: string[];
  severity: 1 | 2 | 3 | 4 | 5;
  autoActionTaken?: BudgetProtectionAction;
}

export interface BudgetProtectionAction {
  type: 'rate_limit' | 'proxy_switch' | 'emergency_stop' | 'cache_optimize' | 'notification';
  description: string;
  parameters: Record<string, unknown>;
  estimatedSavings: number; // USD
  timestamp: Date;
}

export interface CostForecast {
  // Predictions
  projectedFinalCost: number;
  projectedTimeToCompletion: number; // minutes
  projectedBudgetOverrun: number; // USD (negative if under budget)
  confidenceLevel: number; // 0.0 to 1.0

  // Scenario analysis
  optimisticScenario: {
    finalCost: number;
    completionTime: number;
    probability: number;
  };
  pessimisticScenario: {
    finalCost: number;
    completionTime: number;
    probability: number;
  };
  mostLikelyScenario: {
    finalCost: number;
    completionTime: number;
    probability: number;
  };

  // Recommendations
  costOptimizations: CostOptimization[];
  riskFactors: CostRiskFactor[];
}

export interface CostOptimization {
  id: string;
  type:
    | 'proxy_selection'
    | 'request_routing'
    | 'cache_utilization'
    | 'batch_processing'
    | 'rate_limiting';
  description: string;
  estimatedSavings: number; // USD
  estimatedSavingsPercentage: number;
  implementationComplexity: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  feasible: boolean;
  priority: number; // 1-5, higher is more important
}

export interface CostRiskFactor {
  factor: string;
  description: string;
  impact: 'low' | 'medium' | 'high';
  probability: number; // 0.0 to 1.0
  potentialCostIncrease: number; // USD
  mitigation: string;
}

export interface ProxySelectionStrategy {
  id: string;
  name: string;
  description: string;
  costWeight: number; // 0.0 to 1.0
  performanceWeight: number; // 0.0 to 1.0
  reliabilityWeight: number; // 0.0 to 1.0
  enabled: boolean;
}

export interface ProxyCostAnalysis {
  proxyType: 'datacenter' | 'residential';

  // Cost metrics
  totalCost: number;
  requestCount: number;
  avgCostPerRequest: number;

  // Performance metrics
  successRate: number;
  avgResponseTime: number;
  errorRate: number;

  // Efficiency metrics
  costEfficiency: number; // cost per successful request
  performanceScore: number; // 0.0 to 1.0
  reliabilityScore: number; // 0.0 to 1.0
  overallScore: number; // weighted composite score

  // Recommendations
  recommended: boolean;
  reasoning: string[];
}

export interface CacheOptimizationMetrics {
  // Cache performance
  cacheHitRate: number; // 0.0 to 1.0
  cacheMissRate: number; // 0.0 to 1.0
  totalCacheRequests: number;
  cacheHits: number;
  cacheMisses: number;

  // Cost savings from caching
  totalCostSavings: number; // USD
  requestsSaved: number;
  avgCostSavedPerHit: number;

  // Cache efficiency
  cacheEfficiency: number; // 0.0 to 1.0
  memoryUtilization: number; // 0.0 to 1.0

  // Optimization opportunities
  optimizationRecommendations: string[];
  potentialSavings: number; // USD
}

export interface BatchProcessingMetrics {
  // Batch configuration
  currentBatchSize: number;
  optimalBatchSize: number;
  batchProcessingEnabled: boolean;

  // Cost efficiency
  costPerBatch: number;
  costPerItemInBatch: number;
  costPerItem: number; // Alias for costPerItemInBatch
  batchOverhead: number;

  // Performance metrics
  avgBatchProcessingTime: number;
  avgItemProcessingTime: number;
  batchSuccessRate: number;

  // Optimization
  batchSizeRecommendations: {
    size: number;
    estimatedCostSavings: number;
    estimatedTimeImpact: number;
    reasoning: string;
  }[];
}

export interface CostDashboardData {
  // Real-time metrics
  realTimeMetrics: RealTimeCostMetrics;
  budgetStatus: {
    used: number;
    remaining: number;
    percentage: number;
    status: 'healthy' | 'warning' | 'critical' | 'exceeded';
  };

  // Historical data
  costTrends: {
    timestamps: Date[];
    totalCosts: number[];
    proxyCosts: number[];
    computeCosts: number[];
    dataTransferCosts: number[];
  };

  // Forecasting
  forecast: CostForecast;

  // Analysis
  proxyAnalysis: ProxyCostAnalysis[];
  cacheMetrics: CacheOptimizationMetrics;
  batchMetrics: BatchProcessingMetrics;

  // Alerts and recommendations
  activeAlerts: BudgetAlert[];
  optimizations: CostOptimization[];
  protectionActions: BudgetProtectionAction[];

  // ROI metrics
  roi: {
    totalInvestment: number;
    estimatedValue: number;
    returnOnInvestment: number;
    valuePerLead: number;
    costPerQualifiedLead: number;
  };
}

export interface CostAnalyticsEvent {
  id: string;
  timestamp: Date;
  type:
    | 'request_cost'
    | 'budget_alert'
    | 'optimization_applied'
    | 'threshold_exceeded'
    | 'forecast_updated';

  data: {
    cost?: number;
    proxyType?: 'datacenter' | 'residential';
    platform?: 'google' | 'yelp';
    success?: boolean;
    responseTime?: number;
    optimizationType?: string;
    savingsAmount?: number;
    alertLevel?: string;
    budgetPercentage?: number;
    computeUnits?: number;
    dataTransferMB?: number;
    currentCost?: number;
  };

  metadata: {
    jobId?: string;
    sessionId?: string;
    leadId?: string;
    requestId?: string;
    batchId?: string;
  };
}

export interface MonitoringConfiguration {
  // Dashboard settings
  refreshInterval: number; // milliseconds
  historicalDataWindow: number; // hours
  alertingEnabled: boolean;

  // Budget settings
  maxBudget?: number; // USD - optional override for dashboard calculations

  // Thresholds
  costAlertThresholds: {
    warning: number;
    critical: number;
    emergency: number;
  };

  // Notifications
  notifications: {
    email?: string[];
    webhook?: string;
    slack?: string;
  };

  // Data retention
  metricsRetentionDays: number;
  detailedLogsRetentionDays: number;

  // Export settings
  enableDataExport: boolean;
  exportFormats: string[];
  exportSchedule?: string; // cron expression
}

export interface OptimizationRecommendation {
  id: string;
  type:
    | 'proxy_selection'
    | 'request_routing'
    | 'cache_utilization'
    | 'batch_processing'
    | 'rate_limiting';
  confidence: number; // 0.0 to 1.0
  expectedSavings: number; // USD
  expectedSavingsPercentage: number;
  implementationCost: number; // USD
  paybackTime: number; // minutes
  riskLevel: 'low' | 'medium' | 'high';
  description: string;
  actionPlan: OptimizationAction[];
}

export interface OptimizationAction {
  step: number;
  description: string;
  parameters: Record<string, unknown>;
  expectedDuration: number; // minutes
  rollbackPlan?: string;
}

export interface CacheOptimizationAction {
  type: 'expand_cache' | 'improve_keys' | 'optimize_memory';
  description: string;
  parameters: Record<string, unknown>;
  expectedSavings: number;
  confidence: number;
}

export interface CostOptimizationReport {
  // Summary
  reportId: string;
  generatedAt: Date;
  reportPeriod: {
    start: Date;
    end: Date;
    duration: number; // hours
  };

  // Cost analysis
  totalCostAnalysis: {
    totalSpent: number;
    budgetUtilization: number;
    costBreakdown: {
      proxyCosts: number;
      computeCosts: number;
      dataTransferCosts: number;
    };
    costTrends: {
      increasingCosts: string[];
      decreasingCosts: string[];
      stableCosts: string[];
    };
  };

  // Performance metrics
  performanceMetrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    avgResponseTime: number;
    costPerSuccessfulRequest: number;
    efficiency: number;
  };

  // Optimization results
  optimizationResults: {
    appliedOptimizations: CostOptimization[];
    totalSavings: number;
    savingsPercentage: number;
    roiImprovement: number;
  };

  // Recommendations
  recommendations: {
    immediate: CostOptimization[];
    shortTerm: CostOptimization[];
    longTerm: CostOptimization[];
  };

  // Alerts and incidents
  alertsSummary: {
    totalAlerts: number;
    criticalAlerts: number;
    resolvedAlerts: number;
    avgResolutionTime: number;
  };
}
