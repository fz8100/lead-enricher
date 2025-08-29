/**
 * Cost Optimization Algorithms
 * Advanced algorithms for dynamic proxy selection, request routing, and cost efficiency
 */

import { Log } from '@apify/log';

const log = new Log();
import {
  CostOptimizationConfig,
  ProxySelectionStrategy,
  ProxyCostAnalysis,
  CacheOptimizationMetrics,
  BatchProcessingMetrics,
  CostOptimization,
  RealTimeCostMetrics,
  CacheOptimizationAction,
  OptimizationRecommendation,
  OptimizationAction,
} from './interfaces';

export interface OptimizationContext {
  currentMetrics: RealTimeCostMetrics;
  historicalData: OptimizationHistoricalData;
  platformRequirements: PlatformRequirements;
  timeConstraints: TimeConstraints;
}

export interface OptimizationHistoricalData {
  proxyPerformance: ProxyPerformanceHistory[];
  cacheHitRates: CachePerformanceHistory[];
  batchEfficiency: BatchEfficiencyHistory[];
  costTrends: CostTrendData[];
}

export interface ProxyPerformanceHistory {
  proxyType: 'datacenter' | 'residential';
  platform: 'google' | 'yelp';
  timestamp: Date;
  successRate: number;
  avgResponseTime: number;
  costPerRequest: number;
  detectionRate: number;
  reliabilityScore: number;
}

export interface CachePerformanceHistory {
  timestamp: Date;
  hitRate: number;
  missRate: number;
  avgResponseTime: number;
  costSavings: number;
  dataSize: number;
}

export interface BatchEfficiencyHistory {
  timestamp: Date;
  batchSize: number;
  processingTime: number;
  successRate: number;
  costPerItem: number;
  overheadRatio: number;
}

export interface CostTrendData {
  timestamp: Date;
  totalCost: number;
  costVelocity: number;
  efficiency: number;
  budgetUtilization: number;
}

export interface PlatformRequirements {
  google: {
    preferredProxyType: 'datacenter' | 'residential' | 'adaptive';
    maxRequestRate: number;
    reliabilityThreshold: number;
    costSensitivity: number; // 0.0 to 1.0
  };
  yelp: {
    preferredProxyType: 'datacenter' | 'residential' | 'adaptive';
    maxRequestRate: number;
    reliabilityThreshold: number;
    costSensitivity: number;
  };
}

export interface TimeConstraints {
  remainingBudgetTime: number; // minutes
  targetCompletionTime: number; // minutes
  urgency: 'low' | 'medium' | 'high' | 'critical';
}



export class CostOptimizationAlgorithms {
  private config: CostOptimizationConfig;
  private proxyStrategies: ProxySelectionStrategy[] = [];
  private historicalData: OptimizationHistoricalData;
  private lastOptimization: Date;
  private activeOptimizations: Map<string, OptimizationRecommendation> =
    new Map();

  constructor(config: CostOptimizationConfig) {
    this.config = config;
    this.historicalData = this.initializeHistoricalData();
    this.lastOptimization = new Date();

    this.initializeProxyStrategies();

    log.info('CostOptimizationAlgorithms: Initialized', {
      strategiesCount: this.proxyStrategies.length,
      dynamicSelection: this.config.enableDynamicProxySelection,
      cacheOptimization: this.config.enableCacheOptimization,
      batchProcessing: this.config.enableBatchProcessing,
    });
  }

  private initializeHistoricalData(): OptimizationHistoricalData {
    return {
      proxyPerformance: [],
      cacheHitRates: [],
      batchEfficiency: [],
      costTrends: [],
    };
  }

  private initializeProxyStrategies(): void {
    this.proxyStrategies = [
      {
        id: 'cost_first',
        name: 'Cost-First Strategy',
        description:
          'Prioritize lowest cost proxies with acceptable performance',
        costWeight: 0.8,
        performanceWeight: 0.15,
        reliabilityWeight: 0.05,
        enabled: true,
      },
      {
        id: 'balanced',
        name: 'Balanced Strategy',
        description: 'Balance cost, performance, and reliability equally',
        costWeight: 0.33,
        performanceWeight: 0.33,
        reliabilityWeight: 0.34,
        enabled: true,
      },
      {
        id: 'performance_first',
        name: 'Performance-First Strategy',
        description: 'Prioritize performance and reliability over cost',
        costWeight: 0.2,
        performanceWeight: 0.4,
        reliabilityWeight: 0.4,
        enabled: true,
      },
      {
        id: 'adaptive',
        name: 'Adaptive Strategy',
        description:
          'Dynamic weighting based on current budget and time constraints',
        costWeight: 0.5, // Will be adjusted dynamically
        performanceWeight: 0.3,
        reliabilityWeight: 0.2,
        enabled: this.config.enablePredictiveScaling,
      },
    ];
  }

  /**
   * Dynamic Proxy Selection Algorithm
   * Selects optimal proxy type based on real-time cost/performance analysis
   */
  public selectOptimalProxy(
    platform: 'google' | 'yelp',
    context: OptimizationContext
  ): {
    proxyType: 'datacenter' | 'residential';
    confidence: number;
    reasoning: string[];
    costImpact: number;
    performanceImpact: number;
  } {
    log.debug('CostOptimizationAlgorithms: Selecting optimal proxy', {
      platform,
    });

    const analysis = this.analyzeProxyOptions(platform, context);
    const strategy = this.selectBestStrategy(context);

    const datacenterScore = this.calculateProxyScore(
      analysis.datacenter,
      strategy
    );
    const residentialScore = this.calculateProxyScore(
      analysis.residential,
      strategy
    );

    const selected =
      datacenterScore >= residentialScore ? 'datacenter' : 'residential';
    const selectedAnalysis =
      selected === 'datacenter' ? analysis.datacenter : analysis.residential;
    const alternativeAnalysis =
      selected === 'datacenter' ? analysis.residential : analysis.datacenter;

    const reasoning: string[] = [];

    if (selected === 'datacenter') {
      reasoning.push('Datacenter proxy selected for cost efficiency');
      if (selectedAnalysis.successRate < 0.8) {
        reasoning.push('Success rate may be lower than residential');
      }
    } else {
      reasoning.push('Residential proxy selected for reliability');
      if (
        context.currentMetrics.currentTotalCost / this.config.maxBudget >
        0.7
      ) {
        reasoning.push(
          'High budget utilization - consider datacenter for cost savings'
        );
      }
    }

    const costImpact =
      selectedAnalysis.avgCostPerRequest -
      alternativeAnalysis.avgCostPerRequest;
    const performanceImpact =
      selectedAnalysis.avgResponseTime - alternativeAnalysis.avgResponseTime;

    return {
      proxyType: selected,
      confidence: Math.max(datacenterScore, residentialScore),
      reasoning,
      costImpact,
      performanceImpact,
    };
  }

  private analyzeProxyOptions(
    platform: 'google' | 'yelp',
    context: OptimizationContext
  ): {
    datacenter: ProxyCostAnalysis;
    residential: ProxyCostAnalysis;
  } {
    const recentPerformance = this.historicalData.proxyPerformance.filter(
      p =>
        p.platform === platform && Date.now() - p.timestamp.getTime() < 3600000 // Last hour
    );

    const datacenterPerf = recentPerformance.filter(
      p => p.proxyType === 'datacenter'
    );
    const residentialPerf = recentPerformance.filter(
      p => p.proxyType === 'residential'
    );

    return {
      datacenter: this.analyzeProxyType('datacenter', datacenterPerf, context),
      residential: this.analyzeProxyType(
        'residential',
        residentialPerf,
        context
      ),
    };
  }

  private analyzeProxyType(
    proxyType: 'datacenter' | 'residential',
    performance: ProxyPerformanceHistory[],
    context: OptimizationContext
  ): ProxyCostAnalysis {
    const baseCost =
      proxyType === 'datacenter'
        ? this.config.datacenterCostPerRequest
        : this.config.residentialCostPerRequest;

    let successRate = proxyType === 'datacenter' ? 0.85 : 0.95; // Default assumptions
    let avgResponseTime = proxyType === 'datacenter' ? 2000 : 1500;
    let reliabilityScore = proxyType === 'datacenter' ? 0.8 : 0.95;

    if (performance.length > 0) {
      successRate =
        performance.reduce((sum, p) => sum + p.successRate, 0) /
        performance.length;
      avgResponseTime =
        performance.reduce((sum, p) => sum + p.avgResponseTime, 0) /
        performance.length;
      reliabilityScore =
        performance.reduce((sum, p) => sum + p.reliabilityScore, 0) /
        performance.length;
    }

    const errorRate = 1 - successRate;
    const costEfficiency = successRate > 0 ? baseCost / successRate : Infinity;
    const performanceScore = Math.max(0, 1 - avgResponseTime / 10000); // Normalized to 0-1

    // Weighted overall score
    const overallScore =
      successRate * 0.4 +
      reliabilityScore * 0.3 +
      performanceScore * 0.2 +
      (1 - baseCost / this.config.residentialCostPerRequest) * 0.1;

    return {
      proxyType,
      totalCost: baseCost,
      requestCount: 1, // Per request analysis
      avgCostPerRequest: baseCost,
      successRate,
      avgResponseTime,
      errorRate,
      costEfficiency,
      performanceScore,
      reliabilityScore,
      overallScore,
      recommended: false, // Will be set by selection algorithm
      reasoning: [],
    };
  }

  private selectBestStrategy(
    context: OptimizationContext
  ): ProxySelectionStrategy {
    const budgetUtilization =
      context.currentMetrics.currentTotalCost / this.config.maxBudget;
    const urgency = context.timeConstraints.urgency;

    // Adaptive strategy adjustment
    const adaptiveStrategy = this.proxyStrategies.find(
      s => s.id === 'adaptive'
    );
    if (adaptiveStrategy && this.config.enablePredictiveScaling) {
      // Adjust weights based on context
      if (budgetUtilization > 0.8 || urgency === 'critical') {
        adaptiveStrategy.costWeight = 0.7;
        adaptiveStrategy.performanceWeight = 0.2;
        adaptiveStrategy.reliabilityWeight = 0.1;
      } else if (budgetUtilization < 0.5 && urgency === 'low') {
        adaptiveStrategy.costWeight = 0.3;
        adaptiveStrategy.performanceWeight = 0.4;
        adaptiveStrategy.reliabilityWeight = 0.3;
      }

      return adaptiveStrategy;
    }

    // Select best strategy based on budget utilization
    if (budgetUtilization > 0.7) {
      return (
        this.proxyStrategies.find(s => s.id === 'cost_first') ||
        this.proxyStrategies[0]
      );
    } else if (budgetUtilization < 0.3) {
      return (
        this.proxyStrategies.find(s => s.id === 'performance_first') ||
        this.proxyStrategies[0]
      );
    } else {
      return (
        this.proxyStrategies.find(s => s.id === 'balanced') ||
        this.proxyStrategies[0]
      );
    }
  }

  private calculateProxyScore(
    analysis: ProxyCostAnalysis,
    strategy: ProxySelectionStrategy
  ): number {
    const costScore =
      1 - analysis.avgCostPerRequest / this.config.residentialCostPerRequest;
    const performanceScore = analysis.performanceScore;
    const reliabilityScore = analysis.reliabilityScore;

    return (
      costScore * strategy.costWeight +
      performanceScore * strategy.performanceWeight +
      reliabilityScore * strategy.reliabilityWeight
    );
  }

  /**
   * Request Routing Optimization
   * Route requests to minimize cost while maintaining performance
   */
  public optimizeRequestRouting(
    requests: RequestRoutingInput[],
    context: OptimizationContext
  ): RequestRoutingPlan {
    log.debug('CostOptimizationAlgorithms: Optimizing request routing', {
      requestCount: requests.length,
    });

    const plan: RequestRoutingPlan = {
      routes: [],
      estimatedTotalCost: 0,
      estimatedDuration: 0,
      costSavings: 0,
      efficiencyGain: 0,
    };

    // Group requests by platform and priority
    const requestGroups = this.groupRequestsForOptimalRouting(requests);

    for (const group of requestGroups) {
      const route = this.calculateOptimalRoute(group, context);
      plan.routes.push(route);
      plan.estimatedTotalCost += route.estimatedCost;
      plan.estimatedDuration = Math.max(
        plan.estimatedDuration,
        route.estimatedDuration
      );
    }

    // Calculate savings compared to naive routing
    const naiveCost = requests.length * this.config.residentialCostPerRequest;
    plan.costSavings = naiveCost - plan.estimatedTotalCost;
    plan.efficiencyGain = plan.costSavings / naiveCost;

    return plan;
  }

  private groupRequestsForOptimalRouting(
    requests: RequestRoutingInput[]
  ): RequestGroup[] {
    const groups = new Map<string, RequestRoutingInput[]>();

    for (const request of requests) {
      const key = `${request.platform}_${request.priority}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(request);
    }

    return Array.from(groups.entries()).map(([key, reqs]) => {
      const [platform, priority] = key.split('_');
      return {
        platform: platform as 'google' | 'yelp',
        priority: priority as 'low' | 'medium' | 'high',
        requests: reqs,
        size: reqs.length,
      };
    });
  }

  private calculateOptimalRoute(
    group: RequestGroup,
    context: OptimizationContext
  ): RequestRoute {
    const proxySelection = this.selectOptimalProxy(group.platform, context);

    // Calculate batch size for optimal cost efficiency
    const optimalBatchSize = this.calculateOptimalBatchSize(
      group.size,
      group.platform
    );
    const batchCount = Math.ceil(group.size / optimalBatchSize);

    const estimatedCost =
      group.size *
      (proxySelection.proxyType === 'datacenter'
        ? this.config.datacenterCostPerRequest
        : this.config.residentialCostPerRequest);

    const estimatedDuration =
      batchCount *
      this.estimateBatchProcessingTime(optimalBatchSize, group.platform);

    return {
      groupId: `${group.platform}_${group.priority}`,
      platform: group.platform,
      proxyType: proxySelection.proxyType,
      batchSize: optimalBatchSize,
      batchCount,
      requestCount: group.size,
      estimatedCost,
      estimatedDuration,
      confidence: proxySelection.confidence,
      reasoning: proxySelection.reasoning,
    };
  }

  /**
   * Cache Hit Optimization
   * Optimize cache usage to maximize cost savings
   */
  public optimizeCacheStrategy(
    context: OptimizationContext
  ): CacheOptimizationRecommendation {
    log.debug('CostOptimizationAlgorithms: Optimizing cache strategy');

    const currentMetrics = this.analyzeCachePerformance(context);
    const recommendations: CacheOptimizationAction[] = [];

    // Analyze cache hit rate
    if (currentMetrics.cacheHitRate < 0.6) {
      recommendations.push({
        type: 'expand_cache',
        description: 'Increase cache size to improve hit rate',
        parameters: {
          sizeMultiplier: 1.5,
          ttlIncrease: 1.2,
        },
        expectedSavings: currentMetrics.totalCostSavings * 0.3,
        confidence: 0.8,
      });
    }

    // Analyze cache efficiency
    if (currentMetrics.cacheEfficiency < 0.7) {
      recommendations.push({
        type: 'improve_keys',
        description: 'Optimize cache key strategy for better efficiency',
        parameters: {
          keyStrategy: 'normalized',
          includeLocation: true,
          includeCategory: true,
        },
        expectedSavings: currentMetrics.totalCostSavings * 0.2,
        confidence: 0.75,
      });
    }

    // Analyze memory utilization
    if (currentMetrics.memoryUtilization > 0.9) {
      recommendations.push({
        type: 'optimize_memory',
        description: 'Optimize memory usage to prevent cache thrashing',
        parameters: {
          compressionEnabled: true,
          evictionStrategy: 'lru',
          backgroundCleanup: true,
        },
        expectedSavings: currentMetrics.totalCostSavings * 0.1,
        confidence: 0.9,
      });
    }

    const totalExpectedSavings = recommendations.reduce(
      (sum, rec) => sum + rec.expectedSavings,
      0
    );

    return {
      currentMetrics,
      recommendations,
      totalExpectedSavings,
      implementationPriority:
        this.prioritizeCacheOptimizations(recommendations),
      estimatedImplementationTime: recommendations.length * 5, // 5 minutes per optimization
    };
  }

  private analyzeCachePerformance(
    context: OptimizationContext
  ): CacheOptimizationMetrics {
    const recentCacheData = this.historicalData.cacheHitRates.filter(
      c => Date.now() - c.timestamp.getTime() < 3600000 // Last hour
    );

    if (recentCacheData.length === 0) {
      // Return default metrics if no historical data
      return {
        cacheHitRate: 0.5,
        cacheMissRate: 0.5,
        totalCacheRequests: 0,
        cacheHits: 0,
        cacheMisses: 0,
        totalCostSavings: 0,
        requestsSaved: 0,
        avgCostSavedPerHit: 0,
        cacheEfficiency: 0.5,
        memoryUtilization: 0.5,
        optimizationRecommendations: [],
        potentialSavings: 0,
      };
    }

    const totalRequests = recentCacheData.reduce(
      (sum, c) => sum + (c.hitRate + c.missRate),
      0
    );
    const totalHits = recentCacheData.reduce((sum, c) => sum + c.hitRate, 0);
    const totalSavings = recentCacheData.reduce(
      (sum, c) => sum + c.costSavings,
      0
    );

    return {
      cacheHitRate: totalRequests > 0 ? totalHits / totalRequests : 0,
      cacheMissRate:
        totalRequests > 0 ? (totalRequests - totalHits) / totalRequests : 0,
      totalCacheRequests: totalRequests,
      cacheHits: totalHits,
      cacheMisses: totalRequests - totalHits,
      totalCostSavings: totalSavings,
      requestsSaved: totalHits,
      avgCostSavedPerHit: totalHits > 0 ? totalSavings / totalHits : 0,
      cacheEfficiency:
        totalRequests > 0
          ? totalSavings /
            (totalRequests * this.config.datacenterCostPerRequest)
          : 0,
      memoryUtilization: 0.7, // Would be measured from actual cache implementation
      optimizationRecommendations: [],
      potentialSavings: totalSavings * 0.3, // 30% improvement potential
    };
  }

  /**
   * Batch Processing Optimization
   * Optimize batch sizes for maximum cost efficiency
   */
  public optimizeBatchProcessing(
    requestCount: number,
    platform: 'google' | 'yelp',
    context: OptimizationContext
  ): BatchOptimizationRecommendation {
    log.debug('CostOptimizationAlgorithms: Optimizing batch processing', {
      requestCount,
      platform,
    });

    const currentBatchSize = this.config.enableBatchProcessing ? 50 : 1; // Default batch size
    const optimalBatchSize = this.calculateOptimalBatchSize(
      requestCount,
      platform
    );

    const currentMetrics = this.analyzeBatchEfficiency(
      currentBatchSize,
      platform,
      context
    );
    const optimizedMetrics = this.analyzeBatchEfficiency(
      optimalBatchSize,
      platform,
      context
    );

    const costSavings =
      currentMetrics.costPerItem - optimizedMetrics.costPerItem;
    const timeSavings =
      currentMetrics.avgItemProcessingTime -
      optimizedMetrics.avgItemProcessingTime;

    return {
      currentBatchSize,
      optimalBatchSize,
      currentMetrics,
      optimizedMetrics,
      costSavingsPerItem: costSavings,
      timeSavingsPerItem: timeSavings,
      totalCostSavings: costSavings * requestCount,
      totalTimeSavings: timeSavings * requestCount,
      confidence: this.calculateBatchOptimizationConfidence(
        platform,
        requestCount
      ),
      reasoning: this.generateBatchOptimizationReasoning(
        currentBatchSize,
        optimalBatchSize,
        platform
      ),
    };
  }

  private calculateOptimalBatchSize(
    requestCount: number,
    platform: 'google' | 'yelp'
  ): number {
    // Base batch size on platform characteristics
    const baseBatchSize = platform === 'google' ? 30 : 40; // Google is more sensitive to batch sizes

    // Adjust based on total request count
    const scaleFactor = Math.min(2.0, Math.max(0.5, requestCount / 1000));

    // Platform-specific optimizations
    const platformMultiplier = platform === 'google' ? 0.8 : 1.0;

    const optimalSize = Math.round(
      baseBatchSize * scaleFactor * platformMultiplier
    );

    // Ensure reasonable bounds
    return Math.max(10, Math.min(100, optimalSize));
  }

  private estimateBatchProcessingTime(
    batchSize: number,
    platform: 'google' | 'yelp'
  ): number {
    // Base processing time per item
    const baseTimePerItem = platform === 'google' ? 2000 : 1800; // milliseconds

    // Overhead for batch processing (logarithmic scale)
    const batchOverhead = Math.log(batchSize) * 200;

    // Calculate total batch processing time
    const totalTime = baseTimePerItem * batchSize + batchOverhead;

    // Return time in milliseconds
    return Math.round(totalTime);
  }

  private analyzeBatchEfficiency(
    batchSize: number,
    platform: 'google' | 'yelp',
    context: OptimizationContext
  ): BatchProcessingMetrics {
    const recentBatchData = this.historicalData.batchEfficiency.filter(
      b => Date.now() - b.timestamp.getTime() < 3600000 // Last hour
    );

    // Base calculations on historical data or estimates
    const baseProcessingTime = platform === 'google' ? 2000 : 1800; // milliseconds per item
    const batchOverhead = Math.log(batchSize) * 100; // Logarithmic overhead
    const avgBatchProcessingTime =
      baseProcessingTime * batchSize + batchOverhead;
    const avgItemProcessingTime = avgBatchProcessingTime / batchSize;

    // Cost calculations
    const baseCostPerRequest = this.config.datacenterCostPerRequest;
    const batchCostOverhead = batchSize > 50 ? (batchSize - 50) * 0.00001 : 0;
    const costPerBatch = baseCostPerRequest * batchSize + batchCostOverhead;
    const costPerItemInBatch = costPerBatch / batchSize;

    // Efficiency metrics
    const successRate = Math.max(0.8, 1 - batchSize / 1000); // Larger batches may have lower success rates
    const overheadRatio = batchOverhead / avgBatchProcessingTime;

    return {
      currentBatchSize: batchSize,
      optimalBatchSize: batchSize,
      batchProcessingEnabled: true,
      costPerBatch,
      costPerItemInBatch,
      costPerItem: costPerItemInBatch,
      batchOverhead: batchCostOverhead,
      avgBatchProcessingTime,
      avgItemProcessingTime,
      batchSuccessRate: successRate,
      batchSizeRecommendations: [],
    };
  }

  private calculateBatchOptimizationConfidence(
    platform: string,
    requestCount: number
  ): number {
    // Higher confidence for larger request counts and well-tested platforms
    const sizeConfidence = Math.min(1.0, requestCount / 1000);
    const platformConfidence = platform === 'google' ? 0.9 : 0.85;

    return (sizeConfidence + platformConfidence) / 2;
  }

  private generateBatchOptimizationReasoning(
    currentSize: number,
    optimalSize: number,
    platform: string
  ): string[] {
    const reasoning: string[] = [];

    if (optimalSize > currentSize) {
      reasoning.push(
        `Increase batch size from ${currentSize} to ${optimalSize} to reduce overhead`
      );
      reasoning.push(
        'Larger batches improve cost efficiency through reduced per-request overhead'
      );
    } else if (optimalSize < currentSize) {
      reasoning.push(
        `Decrease batch size from ${currentSize} to ${optimalSize} to improve reliability`
      );
      reasoning.push(
        'Smaller batches reduce risk of batch failures and improve response times'
      );
    } else {
      reasoning.push('Current batch size is already optimal');
    }

    if (platform === 'google') {
      reasoning.push(
        'Google Places API performs better with moderate batch sizes'
      );
    } else {
      reasoning.push('Yelp API can handle larger batch sizes effectively');
    }

    return reasoning;
  }

  private prioritizeCacheOptimizations(
    recommendations: CacheOptimizationAction[]
  ): CacheOptimizationAction[] {
    return recommendations.sort((a, b) => {
      // Sort by expected savings (descending) and confidence (descending)
      const savingsDiff = b.expectedSavings - a.expectedSavings;
      if (Math.abs(savingsDiff) > 0.01) return savingsDiff;
      return b.confidence - a.confidence;
    });
  }

  /**
   * Generate comprehensive optimization recommendations
   */
  public generateOptimizationRecommendations(
    context: OptimizationContext
  ): OptimizationRecommendation[] {
    const recommendations: OptimizationRecommendation[] = [];

    // Proxy optimization
    const proxyOptimization = this.analyzeProxyOptimization(context);
    if (proxyOptimization) {
      recommendations.push(proxyOptimization);
    }

    // Cache optimization
    if (this.config.enableCacheOptimization) {
      const cacheOptimization = this.analyzeCacheOptimization(context);
      if (cacheOptimization) {
        recommendations.push(cacheOptimization);
      }
    }

    // Batch processing optimization
    if (this.config.enableBatchProcessing) {
      const batchOptimization = this.analyzeBatchOptimization(context);
      if (batchOptimization) {
        recommendations.push(batchOptimization);
      }
    }

    // Rate limiting optimization
    const rateLimitOptimization = this.analyzeRateLimitOptimization(context);
    if (rateLimitOptimization) {
      recommendations.push(rateLimitOptimization);
    }

    // Sort by expected savings and confidence
    return recommendations.sort((a, b) => {
      const savingsDiff = b.expectedSavings - a.expectedSavings;
      if (Math.abs(savingsDiff) > 0.01) return savingsDiff;
      return b.confidence - a.confidence;
    });
  }

  private analyzeProxyOptimization(
    context: OptimizationContext
  ): OptimizationRecommendation | null {
    const budgetUtilization =
      context.currentMetrics.currentTotalCost / this.config.maxBudget;

    if (budgetUtilization > 0.7) {
      const expectedSavings =
        context.currentMetrics.residentialRequestCost * 0.9; // 90% savings on residential costs

      return {
        id: 'proxy_optimization',
        type: 'proxy_selection',
        confidence: 0.9,
        expectedSavings,
        expectedSavingsPercentage:
          expectedSavings / context.currentMetrics.currentTotalCost,
        implementationCost: 0,
        paybackTime: 0,
        riskLevel: 'low',
        description:
          'Switch to datacenter proxies to reduce costs while maintaining acceptable performance',
        actionPlan: [
          {
            step: 1,
            description: 'Configure proxy manager to prefer datacenter proxies',
            parameters: { preferDatacenter: true, residentialThreshold: 0.1 },
            expectedDuration: 1,
            rollbackPlan: 'Revert to previous proxy selection strategy',
          },
        ],
      };
    }

    return null;
  }

  private analyzeCacheOptimization(
    context: OptimizationContext
  ): OptimizationRecommendation | null {
    // This would analyze cache performance and return optimization recommendations
    // Implementation would depend on actual cache metrics
    return null;
  }

  private analyzeBatchOptimization(
    context: OptimizationContext
  ): OptimizationRecommendation | null {
    // This would analyze batch processing efficiency and return optimization recommendations
    // Implementation would depend on actual batch processing metrics
    return null;
  }

  private analyzeRateLimitOptimization(
    context: OptimizationContext
  ): OptimizationRecommendation | null {
    if (context.currentMetrics.costVelocity > this.config.maxBudget * 0.1) {
      return {
        id: 'rate_limit_optimization',
        type: 'rate_limiting',
        confidence: 0.8,
        expectedSavings: context.currentMetrics.costVelocity * 60 * 0.3, // 30% reduction for 1 hour
        expectedSavingsPercentage: 0.3,
        implementationCost: 0,
        paybackTime: 0,
        riskLevel: 'low',
        description:
          'Implement rate limiting to control cost velocity and extend budget duration',
        actionPlan: [
          {
            step: 1,
            description: 'Apply rate limiting based on cost velocity',
            parameters: {
              maxRate: this.config.costOptimizedRateLimit,
              adaptiveThreshold: true,
            },
            expectedDuration: 1,
            rollbackPlan: 'Remove rate limiting restrictions',
          },
        ],
      };
    }

    return null;
  }

  /**
   * Record performance data for learning
   */
  public recordProxyPerformance(data: ProxyPerformanceHistory): void {
    this.historicalData.proxyPerformance.push(data);
    this.cleanupHistoricalData();
  }

  public recordCachePerformance(data: CachePerformanceHistory): void {
    this.historicalData.cacheHitRates.push(data);
    this.cleanupHistoricalData();
  }

  public recordBatchEfficiency(data: BatchEfficiencyHistory): void {
    this.historicalData.batchEfficiency.push(data);
    this.cleanupHistoricalData();
  }

  private cleanupHistoricalData(): void {
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    const cutoffTime = new Date(Date.now() - maxAge);

    this.historicalData.proxyPerformance =
      this.historicalData.proxyPerformance.filter(
        p => p.timestamp >= cutoffTime
      );
    this.historicalData.cacheHitRates =
      this.historicalData.cacheHitRates.filter(c => c.timestamp >= cutoffTime);
    this.historicalData.batchEfficiency =
      this.historicalData.batchEfficiency.filter(
        b => b.timestamp >= cutoffTime
      );
    this.historicalData.costTrends = this.historicalData.costTrends.filter(
      t => t.timestamp >= cutoffTime
    );
  }

  /**
   * Get historical performance data
   */
  public getHistoricalData(): OptimizationHistoricalData {
    return { ...this.historicalData };
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<CostOptimizationConfig>): void {
    this.config = { ...this.config, ...newConfig };

    log.info('CostOptimizationAlgorithms: Configuration updated', {
      changes: Object.keys(newConfig),
    });
  }
}

// Supporting interfaces
export interface RequestRoutingInput {
  id: string;
  platform: 'google' | 'yelp';
  priority: 'low' | 'medium' | 'high';
  estimatedComplexity: number;
  cacheHitProbability?: number;
}

export interface RequestGroup {
  platform: 'google' | 'yelp';
  priority: 'low' | 'medium' | 'high';
  requests: RequestRoutingInput[];
  size: number;
}

export interface RequestRoute {
  groupId: string;
  platform: 'google' | 'yelp';
  proxyType: 'datacenter' | 'residential';
  batchSize: number;
  batchCount: number;
  requestCount: number;
  estimatedCost: number;
  estimatedDuration: number;
  confidence: number;
  reasoning: string[];
}

export interface RequestRoutingPlan {
  routes: RequestRoute[];
  estimatedTotalCost: number;
  estimatedDuration: number;
  costSavings: number;
  efficiencyGain: number;
}

export interface CacheOptimizationRecommendation {
  currentMetrics: CacheOptimizationMetrics;
  recommendations: CacheOptimizationAction[];
  totalExpectedSavings: number;
  implementationPriority: CacheOptimizationAction[];
  estimatedImplementationTime: number;
}

export interface BatchOptimizationRecommendation {
  currentBatchSize: number;
  optimalBatchSize: number;
  currentMetrics: BatchProcessingMetrics;
  optimizedMetrics: BatchProcessingMetrics;
  costSavingsPerItem: number;
  timeSavingsPerItem: number;
  totalCostSavings: number;
  totalTimeSavings: number;
  confidence: number;
  reasoning: string[];
}
