/**
 * Cost Optimization System Integration Example
 * Demonstrates how to integrate the cost optimization system with the main actor
 */

import { Log } from '@apify/log';

const log = new Log();
import {
  CostOptimizationSystem,
  DEFAULT_COST_OPTIMIZATION_CONFIG,
  DEFAULT_MONITORING_CONFIG,
} from './index';
import { ActorInput } from '../types/actor.types';
import { ApolloLeadData } from '../types/shared.types';

/**
 * Example integration with the main lead enricher actor
 */
export class CostOptimizedLeadEnricher {
  private costOptimizer: CostOptimizationSystem;
  private rateLimitActive = false;
  private forcedDatacenterProxies = false;
  private emergencyStopActive = false;

  constructor(input: ActorInput) {
    // Initialize cost optimization with budget from input
    const costConfig = {
      ...DEFAULT_COST_OPTIMIZATION_CONFIG,
      maxBudget: input.maxProxyCost,
      datacenterCostPerRequest: 0.0001, // Apify datacenter proxy cost
      residentialCostPerRequest: 0.001, // Apify residential proxy cost
      enableDynamicProxySelection: true,
      enableCacheOptimization: true,
      enableBatchProcessing: true,
    };

    this.costOptimizer = new CostOptimizationSystem(
      costConfig,
      DEFAULT_MONITORING_CONFIG
    );

    this.setupCostOptimizationHandlers();
    this.costOptimizer.start();

    log.info('CostOptimizedLeadEnricher: Initialized with cost optimization', {
      maxBudget: input.maxProxyCost,
      trackingEnabled: true,
      optimizationEnabled: true,
    });
  }

  private setupCostOptimizationHandlers(): void {
    // Handle rate limiting requests
    this.costOptimizer.on('rateLimitRequired', params => {
      this.rateLimitActive = true;
      log.warning('CostOptimizedLeadEnricher: Rate limiting activated', params);

      // Implement actual rate limiting in your processing loop
      this.implementRateLimit(params.newLimit);
    });

    // Handle proxy strategy changes
    this.costOptimizer.on('proxyStrategyChange', params => {
      this.forcedDatacenterProxies = params.forceDatacenter;
      log.warning('CostOptimizedLeadEnricher: Proxy strategy changed', params);

      // Update proxy selection logic
      this.updateProxyStrategy(params);
    });

    // Handle emergency stop
    this.costOptimizer.on('emergencyStop', params => {
      this.emergencyStopActive = true;
      log.error('CostOptimizedLeadEnricher: EMERGENCY STOP ACTIVATED', params);

      // Implement emergency stop logic
      this.handleEmergencyStop(params);
    });

    // Handle cache optimization
    this.costOptimizer.on('cacheOptimization', params => {
      log.info(
        'CostOptimizedLeadEnricher: Cache optimization requested',
        params
      );

      // Implement cache optimization
      this.optimizeCache(params);
    });

    // Handle budget alerts
    this.costOptimizer.on('budgetAlert', alert => {
      log.warning('CostOptimizedLeadEnricher: Budget alert received', {
        level: alert.level,
        budgetPercentage: `${(alert.budgetPercentage * 100).toFixed(2)}%`,
        currentCost: alert.currentCost,
      });
    });
  }

  /**
   * Process a single lead with cost optimization
   */
  public async processLead(
    lead: any,
    platform: 'google' | 'yelp',
    sessionId?: string
  ): Promise<{
    success: boolean;
    data?: any;
    costInfo: {
      proxyType: 'datacenter' | 'residential';
      cost: number;
      responseTime: number;
      optimizationApplied: boolean;
    };
  }> {
    // Check if emergency stop is active
    if (this.emergencyStopActive) {
      throw new Error('Emergency stop is active - cannot process leads');
    }

    // Check budget before processing
    if (this.costOptimizer.isBudgetExceeded()) {
      throw new Error('Budget exceeded - cannot process more leads');
    }

    // Get optimal proxy selection
    const proxySelection = this.costOptimizer.selectOptimalProxy(platform);

    log.debug('CostOptimizedLeadEnricher: Processing lead', {
      platform,
      selectedProxy: proxySelection.proxyType,
      confidence: proxySelection.confidence,
      reasoning: proxySelection.reasoning,
    });

    const startTime = Date.now();
    let success = false;
    let responseData: any = null;
    let responseTime = 0;

    try {
      // Apply rate limiting if active
      if (this.rateLimitActive) {
        await this.applyRateLimit();
      }

      // Process the lead with selected proxy
      const result = await this.performActualScraping(
        lead,
        platform,
        proxySelection.proxyType
      );

      success = result.success;
      responseData = result.data;
      responseTime = Date.now() - startTime;

      // Record the request cost and performance
      await this.costOptimizer.recordProxyRequest(
        proxySelection.proxyType,
        success,
        platform,
        responseTime,
        lead.id || 'unknown',
        sessionId
      );

      // Record compute usage (if applicable)
      const computeUnits = this.calculateComputeUnits(platform, responseTime);
      if (computeUnits > 0) {
        await this.costOptimizer.recordComputeUsage(
          computeUnits,
          lead.id || 'unknown',
          sessionId
        );
      }

      return {
        success,
        data: responseData,
        costInfo: {
          proxyType: proxySelection.proxyType,
          cost:
            proxySelection.proxyType === 'datacenter'
              ? DEFAULT_COST_OPTIMIZATION_CONFIG.datacenterCostPerRequest
              : DEFAULT_COST_OPTIMIZATION_CONFIG.residentialCostPerRequest,
          responseTime,
          optimizationApplied: proxySelection.confidence > 0.8,
        },
      };
    } catch (error) {
      responseTime = Date.now() - startTime;

      // Still record the failed request for cost tracking
      await this.costOptimizer.recordProxyRequest(
        proxySelection.proxyType,
        false,
        platform,
        responseTime,
        lead.id || 'unknown',
        sessionId
      );

      throw error;
    }
  }

  /**
   * Process multiple leads in optimized batches
   */
  public async processLeadsBatch(
    leads: any[],
    platform: 'google' | 'yelp',
    sessionId?: string
  ): Promise<{
    results: any[];
    batchMetrics: {
      totalCost: number;
      avgCostPerLead: number;
      successRate: number;
      totalProcessingTime: number;
      optimizationsApplied: string[];
    };
  }> {
    const batchStartTime = Date.now();
    const results: any[] = [];
    let totalCost = 0;
    let successCount = 0;
    const optimizationsApplied: string[] = [];

    // Get optimization recommendations for batch processing
    const recommendations = this.costOptimizer.getOptimizationRecommendations();
    const batchOptimization = recommendations.find(
      r => r.type === 'batch_processing'
    );

    let batchSize = 10; // default
    if (batchOptimization) {
      // Apply batch size optimization
      const parameters = batchOptimization.actionPlan[0]?.parameters;
      if (parameters && typeof parameters.optimalBatchSize === 'number') {
        batchSize = parameters.optimalBatchSize;
      }
      optimizationsApplied.push(`Optimal batch size: ${batchSize}`);
    }

    log.info('CostOptimizedLeadEnricher: Processing batch', {
      totalLeads: leads.length,
      batchSize,
      platform,
      optimizationsApplied,
    });

    // Process leads in optimized batches
    for (let i = 0; i < leads.length; i += batchSize) {
      const batch = leads.slice(i, i + batchSize);

      // Check budget before each batch
      if (this.costOptimizer.isBudgetExceeded()) {
        log.warning(
          'CostOptimizedLeadEnricher: Budget exceeded during batch processing'
        );
        break;
      }

      // Process batch with concurrency control
      const batchPromises = batch.map(async (lead, index) => {
        try {
          const result = await this.processLead(
            lead,
            platform,
            `${sessionId}_batch_${i + index}`
          );
          totalCost += result.costInfo.cost;
          if (result.success) successCount++;
          return result;
        } catch (error) {
          log.error(
            'CostOptimizedLeadEnricher: Error processing lead in batch',
            {
              leadIndex: i + index,
              error: error instanceof Error ? error.message : String(error),
            }
          );
          return {
            success: false,
            data: null,
            costInfo: {
              proxyType: 'datacenter',
              cost: 0,
              responseTime: 0,
              optimizationApplied: false,
            },
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Add small delay between batches to respect rate limits
      if (this.rateLimitActive && i + batchSize < leads.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const totalProcessingTime = Date.now() - batchStartTime;
    const avgCostPerLead = results.length > 0 ? totalCost / results.length : 0;
    const successRate = results.length > 0 ? successCount / results.length : 0;

    return {
      results,
      batchMetrics: {
        totalCost,
        avgCostPerLead,
        successRate,
        totalProcessingTime,
        optimizationsApplied,
      },
    };
  }

  /**
   * Get real-time cost dashboard data
   */
  public async getCostDashboard(): Promise<any> {
    return this.costOptimizer.getDashboardData();
  }

  /**
   * Generate cost optimization report
   */
  public async generateCostReport(period?: {
    start: Date;
    end: Date;
  }): Promise<any> {
    const defaultPeriod = period || {
      start: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
      end: new Date(),
    };

    return this.costOptimizer.generateCostReport(defaultPeriod);
  }

  /**
   * Get current system status
   */
  public getSystemStatus(): any {
    return {
      costOptimization: this.costOptimizer.getSystemStatus(),
      processingControls: {
        rateLimitActive: this.rateLimitActive,
        forcedDatacenterProxies: this.forcedDatacenterProxies,
        emergencyStopActive: this.emergencyStopActive,
      },
      budgetInfo: {
        currentCost: this.costOptimizer.getCurrentMetrics().currentTotalCost,
        budgetUtilization: this.costOptimizer.getBudgetUtilization(),
        remainingBudget: this.costOptimizer.getRemainingBudget(),
        estimatedTimeRemaining: this.costOptimizer.getRemainingBudgetTime(),
      },
    };
  }

  private async performActualScraping(
    lead: any,
    platform: 'google' | 'yelp',
    proxyType: 'datacenter' | 'residential'
  ): Promise<{ success: boolean; data: any }> {
    // This would integrate with your actual scraping logic
    // For example, you might call your existing scrapers here

    // Simulate scraping with different success rates based on proxy type
    const baseSuccessRate = platform === 'google' ? 0.85 : 0.9;
    const proxyMultiplier = proxyType === 'residential' ? 1.1 : 0.95;
    const successRate = Math.min(0.98, baseSuccessRate * proxyMultiplier);

    const isSuccessful = Math.random() < successRate;

    // Simulate processing delay
    const baseDelay = platform === 'google' ? 2000 : 1800;
    const proxyDelay = proxyType === 'residential' ? 0.8 : 1.0;
    const delay = baseDelay * proxyDelay;

    await new Promise(resolve => setTimeout(resolve, delay));

    if (isSuccessful) {
      return {
        success: true,
        data: {
          // Mock enriched data
          businessName: `${lead.organization_name || 'Unknown'} (enriched)`,
          phone: '+1-555-0123',
          website: 'https://example.com',
          rating: 4.2,
          reviewCount: 157,
          platform: platform,
        },
      };
    } else {
      return {
        success: false,
        data: null,
      };
    }
  }

  private calculateComputeUnits(
    platform: string,
    responseTime: number
  ): number {
    // Calculate compute units based on processing complexity
    const baseUnits = platform === 'google' ? 10 : 8;
    const timeMultiplier = Math.max(1, responseTime / 2000); // Scale with response time
    return Math.round(baseUnits * timeMultiplier);
  }

  private async implementRateLimit(newLimit: number): Promise<void> {
    // This would implement actual rate limiting logic
    log.info('CostOptimizedLeadEnricher: Implementing rate limit', {
      requestsPerMinute: newLimit,
    });
  }

  private async applyRateLimit(): Promise<void> {
    // Apply rate limiting delay
    const delayMs = this.rateLimitActive ? 2000 : 0; // 2 second delay when rate limited
    if (delayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  private updateProxyStrategy(params: any): void {
    // Update proxy selection strategy
    log.info('CostOptimizedLeadEnricher: Updating proxy strategy', params);
  }

  private handleEmergencyStop(params: any): void {
    // Handle emergency stop - save current state, stop processing
    log.error(
      'CostOptimizedLeadEnricher: Emergency stop handler activated',
      params
    );

    // You would implement logic to:
    // 1. Stop all current processing
    // 2. Save current state
    // 3. Send notifications
    // 4. Prepare for graceful shutdown
  }

  private optimizeCache(params: any): void {
    // Implement cache optimization
    log.info('CostOptimizedLeadEnricher: Optimizing cache', params);

    // You would implement logic to:
    // 1. Expand cache size if needed
    // 2. Improve cache key strategy
    // 3. Enable compression
    // 4. Adjust TTL values
  }

  /**
   * Clean up and destroy
   */
  public destroy(): void {
    this.costOptimizer.destroy();
    log.info('CostOptimizedLeadEnricher: Destroyed and cleaned up');
  }
}

/**
 * Example usage in main actor
 */
export async function exampleActorMainWithCostOptimization(
  input: ActorInput
): Promise<void> {
  const enricher = new CostOptimizedLeadEnricher(input);

  try {
    log.info('Starting cost-optimized lead enrichment');

    // Process leads with cost optimization
    const results = await enricher.processLeadsBatch(
      input.leads,
      'google', // or determine platform dynamically
      'main_session'
    );

    log.info('Lead enrichment completed', {
      totalLeads: input.leads.length,
      successfulEnrichments: results.results.filter(r => r.success).length,
      totalCost: results.batchMetrics.totalCost,
      avgCostPerLead: results.batchMetrics.avgCostPerLead,
      successRate: `${(results.batchMetrics.successRate * 100).toFixed(2)}%`,
      optimizationsApplied: results.batchMetrics.optimizationsApplied,
    });

    // Generate final cost report
    const costReport = await enricher.generateCostReport();
    log.info('Final cost analysis', {
      totalSpent: costReport.totalCostAnalysis.totalSpent,
      budgetUtilization: `${(costReport.totalCostAnalysis.budgetUtilization * 100).toFixed(2)}%`,
      totalSavings: costReport.optimizationResults.totalSavings,
      efficiency: `${(costReport.performanceMetrics.efficiency * 100).toFixed(2)}%`,
    });

    // Export results (integrate with existing export system)
    // await exportResults(results.results, input.exportFormats);
  } catch (error) {
    log.error('Error in cost-optimized lead enrichment', {
      error: error instanceof Error ? error.message : String(error),
    });

    // Get final system status for debugging
    const status = enricher.getSystemStatus();
    log.info('Final system status', status);

    throw error;
  } finally {
    // Clean up
    enricher.destroy();
  }
}

/**
 * Example of custom cost optimization configuration
 */
export function createCustomCostConfig(
  maxBudget: number,
  isProduction: boolean = false
): any {
  return {
    ...DEFAULT_COST_OPTIMIZATION_CONFIG,
    maxBudget,
    // More conservative thresholds for production
    warningThreshold: isProduction ? 0.7 : 0.8,
    criticalThreshold: isProduction ? 0.85 : 0.95,
    emergencyStopThreshold: isProduction ? 0.9 : 0.98,
    // More aggressive rate limiting for production
    costOptimizedRateLimit: isProduction ? 20 : 30,
    emergencyRateLimit: isProduction ? 3 : 5,
    // Enable all optimizations in production
    enableDynamicProxySelection: true,
    enableCacheOptimization: true,
    enableBatchProcessing: true,
    enablePredictiveScaling: isProduction,
  };
}
