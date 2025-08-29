/**
 * Intelligent Batch Processing Optimizer
 * Optimizes batch processing with location-based, category-based, and priority-based grouping
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import {
  ProcessingBatch,
  BatchStrategy,
  BatchingMetrics,
  CachePriority,
} from './types';

interface BatchGroup<T> {
  id: string;
  strategy: BatchStrategy;
  items: T[];
  metadata: {
    location?: string;
    category?: string;
    priority?: CachePriority;
    estimatedTime: number;
    confidence: number;
  };
  createdAt: number;
  readyForProcessing: boolean;
}

interface ProcessingContext {
  totalItems: number;
  processedItems: number;
  failedItems: number;
  averageProcessingTime: number;
  currentBatches: Map<string, ProcessingBatch<any>>;
  pendingGroups: Map<string, BatchGroup<any>>;
}

interface OptimizationRule<T> {
  name: string;
  priority: number;
  condition: (items: T[], _context: ProcessingContext) => boolean;
  grouper: (items: T[], _context: ProcessingContext) => BatchGroup<T>[];
  estimator: (group: BatchGroup<T>) => number;
}

interface LocationGrouping {
  country?: string;
  state?: string;
  city?: string;
  coordinates?: {
    lat: number;
    lng: number;
    radius: number; // km
  };
}

interface CategoryGrouping {
  industry?: string;
  businessType?: string;
  size?: 'small' | 'medium' | 'large' | 'enterprise';
  keywords?: string[];
}

export class BatchOptimizer<T> extends EventEmitter {
  private processingContext: ProcessingContext;
  private optimizationRules: OptimizationRule<T>[] = [];
  private batchingMetrics: BatchingMetrics;
  private processingInterval?: NodeJS.Timeout;
  private optimizationInterval?: NodeJS.Timeout;
  private destroyed = false;

  // Configuration
  private config = {
    maxBatchSize: 50,
    minBatchSize: 5,
    batchTimeout: 30000, // 30 seconds
    locationRadius: 50, // km
    categoryThreshold: 0.8,
    priorityWeights: {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    },
    optimization: {
      interval: 10000, // 10 seconds
      adaptiveSizing: true,
      learningEnabled: true,
    },
  };

  constructor(config: Partial<typeof BatchOptimizer.prototype.config> = {}) {
    super();

    Object.assign(this.config, config);

    this.processingContext = {
      totalItems: 0,
      processedItems: 0,
      failedItems: 0,
      averageProcessingTime: 5000, // Start with 5 second estimate
      currentBatches: new Map(),
      pendingGroups: new Map(),
    };

    this.batchingMetrics = {
      totalBatches: 0,
      averageBatchSize: 0,
      averageProcessingTime: 0,
      successRate: 1,
      locationGroups: {},
      categoryGroups: {},
      priorityDistribution: {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
      },
    };

    this.initializeOptimizationRules();
    this.startOptimization();

    logger.info('BatchOptimizer: Initialized', {
      maxBatchSize: this.config.maxBatchSize,
      minBatchSize: this.config.minBatchSize,
      adaptiveSizing: this.config.optimization.adaptiveSizing,
    });
  }

  /**
   * Add items for batch processing
   */
  async addItems(
    items: T[],
    extractors: {
      location?: (item: T) => LocationGrouping;
      category?: (item: T) => CategoryGrouping;
      priority?: (item: T) => CachePriority;
      estimatedTime?: (item: T) => number;
    } = {}
  ): Promise<string[]> {
    this.processingContext.totalItems += items.length;

    // Extract metadata for each item
    const enrichedItems = items.map(item => ({
      data: item,
      metadata: {
        location: extractors.location ? extractors.location(item) : undefined,
        category: extractors.category ? extractors.category(item) : undefined,
        priority: extractors.priority
          ? extractors.priority(item)
          : ('medium' as CachePriority),
        estimatedTime: extractors.estimatedTime
          ? extractors.estimatedTime(item)
          : 2000,
      },
    }));

    // Apply optimization rules to create batch groups
    const batchGroups = await this.optimizeGrouping(enrichedItems);

    const batchIds: string[] = [];
    for (const group of batchGroups) {
      this.processingContext.pendingGroups.set(group.id, group);
      batchIds.push(group.id);
    }

    this.emit('items_added', {
      itemCount: items.length,
      batchGroups: batchGroups.length,
      batchIds,
    });

    return batchIds;
  }

  /**
   * Get optimized batch for processing
   */
  async getNextBatch(): Promise<ProcessingBatch<T> | null> {
    // Find the best batch group to process
    const bestGroup = this.selectBestGroup();
    if (!bestGroup) {
      return null;
    }

    // Convert group to processing batch
    const batch = await this.createProcessingBatch(bestGroup);

    // Remove from pending and add to current
    this.processingContext.pendingGroups.delete(bestGroup.id);
    this.processingContext.currentBatches.set(batch.id, batch);

    this.emit('batch_ready', {
      batchId: batch.id,
      itemCount: batch.items.length,
      strategy: batch.strategy,
    });

    return batch;
  }

  /**
   * Mark batch as completed
   */
  async completeBatch(
    batchId: string,
    results: { success: boolean; processingTime: number; itemResults?: any[] }
  ): Promise<void> {
    const batch = this.processingContext.currentBatches.get(batchId);
    if (!batch) {
      logger.warn('BatchOptimizer: Attempted to complete unknown batch', {
        batchId,
      });
      return;
    }

    // Update processing context
    this.processingContext.processedItems += batch.items.length;
    if (!results.success) {
      this.processingContext.failedItems += batch.items.length;
    }

    // Update average processing time
    const currentAvg = this.processingContext.averageProcessingTime;
    const totalProcessed = this.batchingMetrics.totalBatches + 1;
    this.processingContext.averageProcessingTime =
      (currentAvg * this.batchingMetrics.totalBatches +
        results.processingTime) /
      totalProcessed;

    // Update metrics
    this.updateBatchingMetrics(batch, results);

    // Remove from current batches
    this.processingContext.currentBatches.delete(batchId);

    // Learn from the results for future optimization
    if (this.config.optimization.learningEnabled) {
      await this.learnFromBatch(batch, results);
    }

    this.emit('batch_completed', {
      batchId,
      success: results.success,
      processingTime: results.processingTime,
      itemCount: batch.items.length,
    });
  }

  /**
   * Get current batching metrics
   */
  getMetrics(): BatchingMetrics & {
    context: {
      totalItems: number;
      processedItems: number;
      failedItems: number;
      pendingGroups: number;
      currentBatches: number;
      successRate: number;
    };
    optimization: {
      rulesActive: number;
      averageGroupSize: number;
      groupingEfficiency: number;
    };
  } {
    const successRate =
      this.processingContext.totalItems > 0
        ? (this.processingContext.processedItems -
            this.processingContext.failedItems) /
          this.processingContext.processedItems
        : 1;

    return {
      ...this.batchingMetrics,
      context: {
        totalItems: this.processingContext.totalItems,
        processedItems: this.processingContext.processedItems,
        failedItems: this.processingContext.failedItems,
        pendingGroups: this.processingContext.pendingGroups.size,
        currentBatches: this.processingContext.currentBatches.size,
        successRate,
      },
      optimization: {
        rulesActive: this.optimizationRules.length,
        averageGroupSize: this.calculateAverageGroupSize(),
        groupingEfficiency: this.calculateGroupingEfficiency(),
      },
    };
  }

  /**
   * Get optimization recommendations
   */
  getOptimizationRecommendations(): {
    batchSize: { current: number; recommended: number; reason: string };
    strategy: { current: string; recommended: BatchStrategy; reason: string };
    performance: { issues: string[]; suggestions: string[] };
  } {
    const metrics = this.getMetrics();
    const recommendations = {
      batchSize: {
        current: this.config.maxBatchSize,
        recommended: this.config.maxBatchSize,
        reason: 'Current size is optimal',
      },
      strategy: {
        current: 'mixed_optimization',
        recommended: 'mixed_optimization' as BatchStrategy,
        reason: 'Current strategy is performing well',
      },
      performance: {
        issues: [] as string[],
        suggestions: [] as string[],
      },
    };

    // Analyze batch size optimization
    if (metrics.averageProcessingTime > 10000) {
      // > 10 seconds
      recommendations.batchSize.recommended = Math.max(
        this.config.minBatchSize,
        Math.floor(this.config.maxBatchSize * 0.7)
      );
      recommendations.batchSize.reason =
        'Reduce batch size to improve processing time';
    } else if (metrics.averageProcessingTime < 3000) {
      // < 3 seconds
      recommendations.batchSize.recommended = Math.min(
        100,
        Math.floor(this.config.maxBatchSize * 1.3)
      );
      recommendations.batchSize.reason =
        'Increase batch size to improve efficiency';
    }

    // Analyze strategy optimization
    const locationEfficiency = this.calculateLocationGroupingEfficiency();
    const categoryEfficiency = this.calculateCategoryGroupingEfficiency();

    if (locationEfficiency > 0.8) {
      recommendations.strategy.recommended = 'location_based';
      recommendations.strategy.reason =
        'Location-based grouping shows high efficiency';
    } else if (categoryEfficiency > 0.8) {
      recommendations.strategy.recommended = 'category_based';
      recommendations.strategy.reason =
        'Category-based grouping shows high efficiency';
    }

    // Identify performance issues
    if (metrics.context.successRate < 0.8) {
      recommendations.performance.issues.push('Low batch success rate');
      recommendations.performance.suggestions.push(
        'Review error handling and retry logic'
      );
    }

    if (metrics.optimization.groupingEfficiency < 0.6) {
      recommendations.performance.issues.push('Poor grouping efficiency');
      recommendations.performance.suggestions.push(
        'Adjust grouping criteria and thresholds'
      );
    }

    return recommendations;
  }

  /**
   * Apply optimization recommendations
   */
  async applyOptimizations(
    optimizations: {
      batchSize?: number;
      strategy?: BatchStrategy;
      autoAdjust?: boolean;
    } = {}
  ): Promise<void> {
    let changes = 0;

    if (
      optimizations.batchSize &&
      optimizations.batchSize !== this.config.maxBatchSize
    ) {
      this.config.maxBatchSize = optimizations.batchSize;
      changes++;
      logger.info('BatchOptimizer: Adjusted batch size', {
        newSize: optimizations.batchSize,
      });
    }

    if (optimizations.autoAdjust !== undefined) {
      this.config.optimization.adaptiveSizing = optimizations.autoAdjust;
      changes++;
    }

    if (changes > 0) {
      this.emit('optimization_applied', {
        changes,
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Clear all pending batches
   */
  clearPending(): void {
    const pendingCount = this.processingContext.pendingGroups.size;
    this.processingContext.pendingGroups.clear();

    this.emit('pending_cleared', { clearedGroups: pendingCount });
    logger.info('BatchOptimizer: Cleared pending groups', {
      count: pendingCount,
    });
  }

  /**
   * Cleanup and destroy optimizer
   */
  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;

    if (this.processingInterval) {
      clearInterval(this.processingInterval);
    }

    if (this.optimizationInterval) {
      clearInterval(this.optimizationInterval);
    }

    this.processingContext.currentBatches.clear();
    this.processingContext.pendingGroups.clear();
    this.optimizationRules.length = 0;

    this.removeAllListeners();

    logger.info('BatchOptimizer: Destroyed and cleaned up resources');
  }

  /**
   * Private helper methods
   */
  private initializeOptimizationRules(): void {
    // Location-based grouping rule
    this.optimizationRules.push({
      name: 'location_grouping',
      priority: 1,
      condition: (items, _context) => {
        return (
          items.length >= this.config.minBatchSize &&
          this.hasLocationData(items)
        );
      },
      grouper: (items, _context) => this.groupByLocation(items),
      estimator: group => this.estimateLocationProcessingTime(group),
    });

    // Category-based grouping rule
    this.optimizationRules.push({
      name: 'category_grouping',
      priority: 2,
      condition: (items, _context) => {
        return (
          items.length >= this.config.minBatchSize &&
          this.hasCategoryData(items)
        );
      },
      grouper: (items, _context) => this.groupByCategory(items),
      estimator: group => this.estimateCategoryProcessingTime(group),
    });

    // Priority-based grouping rule
    this.optimizationRules.push({
      name: 'priority_grouping',
      priority: 3,
      condition: (items, _context) => {
        return items.length >= this.config.minBatchSize;
      },
      grouper: (items, _context) => this.groupByPriority(items),
      estimator: group => this.estimatePriorityProcessingTime(group),
    });

    // Mixed optimization rule (fallback)
    this.optimizationRules.push({
      name: 'mixed_optimization',
      priority: 4,
      condition: (items, _context) => {
        return items.length > 0;
      },
      grouper: (items, _context) => this.groupByMixedStrategy(items),
      estimator: group => this.estimateMixedProcessingTime(group),
    });
  }

  private async optimizeGrouping(
    items: Array<{ data: T; metadata: any }>
  ): Promise<BatchGroup<T>[]> {
    const allGroups: BatchGroup<T>[] = [];

    // Apply optimization rules in priority order
    const sortedRules = [...this.optimizationRules].sort(
      (a, b) => a.priority - b.priority
    );
    let remainingItems = [...items];

    for (const rule of sortedRules) {
      if (remainingItems.length === 0) break;

      const dataItems = remainingItems.map(item => item.data);
      if (rule.condition(dataItems, this.processingContext)) {
        const groups = rule.grouper(dataItems, this.processingContext);

        // Remove grouped items from remaining
        const groupedData = new Set(groups.flatMap(g => g.items));
        remainingItems = remainingItems.filter(
          item => !groupedData.has(item.data)
        );

        allGroups.push(...groups);

        // Update metrics
        groups.forEach(group => {
          if (group.metadata.location) {
            this.batchingMetrics.locationGroups[
              this.getLocationKey(group.metadata.location)
            ] =
              (this.batchingMetrics.locationGroups[
                this.getLocationKey(group.metadata.location)
              ] || 0) + 1;
          }
          if (group.metadata.category) {
            this.batchingMetrics.categoryGroups[group.metadata.category] =
              (this.batchingMetrics.categoryGroups[group.metadata.category] ||
                0) + 1;
          }
        });

        this.emit('rule_applied', {
          ruleName: rule.name,
          groupsCreated: groups.length,
          itemsGrouped: groupedData.size,
        });
      }
    }

    return allGroups;
  }

  private selectBestGroup(): BatchGroup<T> | null {
    if (this.processingContext.pendingGroups.size === 0) {
      return null;
    }

    const groups = Array.from(this.processingContext.pendingGroups.values());

    // Score groups based on multiple criteria
    const scoredGroups = groups.map(group => ({
      group,
      score: this.calculateGroupScore(group),
    }));

    // Sort by score (higher is better)
    scoredGroups.sort((a, b) => b.score - a.score);

    return scoredGroups[0]?.group || null;
  }

  private calculateGroupScore(group: BatchGroup<T>): number {
    let score = 0;

    // Priority weight
    if (group.metadata.priority) {
      score += this.config.priorityWeights[group.metadata.priority] * 10;
    }

    // Size efficiency (prefer optimal batch sizes)
    const sizeScore =
      Math.min(group.items.length / this.config.maxBatchSize, 1) * 20;
    score += sizeScore;

    // Age factor (older groups get higher priority)
    const ageMs = Date.now() - group.createdAt;
    const ageScore = Math.min(ageMs / this.config.batchTimeout, 1) * 15;
    score += ageScore;

    // Confidence in grouping
    score += group.metadata.confidence * 5;

    return score;
  }

  private async createProcessingBatch(
    group: BatchGroup<T>
  ): Promise<ProcessingBatch<T>> {
    return {
      id: `batch-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      items: group.items,
      priority: group.metadata.priority || 'medium',
      strategy: group.strategy,
      createdAt: Date.now(),
      estimatedProcessingTime: group.metadata.estimatedTime,
      metadata: {
        location: group.metadata.location
          ? this.getLocationKey(group.metadata.location)
          : undefined,
        category: group.metadata.category,
        retryCount: 0,
      },
    };
  }

  private updateBatchingMetrics(batch: ProcessingBatch<T>, results: any): void {
    this.batchingMetrics.totalBatches++;

    // Update average batch size
    const currentAvg = this.batchingMetrics.averageBatchSize;
    this.batchingMetrics.averageBatchSize =
      (currentAvg * (this.batchingMetrics.totalBatches - 1) +
        batch.items.length) /
      this.batchingMetrics.totalBatches;

    // Update average processing time
    const timeAvg = this.batchingMetrics.averageProcessingTime;
    this.batchingMetrics.averageProcessingTime =
      (timeAvg * (this.batchingMetrics.totalBatches - 1) +
        results.processingTime) /
      this.batchingMetrics.totalBatches;

    // Update success rate
    const currentSuccessCount =
      this.batchingMetrics.successRate *
      (this.batchingMetrics.totalBatches - 1);
    const newSuccessCount = currentSuccessCount + (results.success ? 1 : 0);
    this.batchingMetrics.successRate =
      newSuccessCount / this.batchingMetrics.totalBatches;

    // Update priority distribution
    this.batchingMetrics.priorityDistribution[batch.priority]++;
  }

  private async learnFromBatch(
    batch: ProcessingBatch<T>,
    results: any
  ): Promise<void> {
    // Adjust batch size based on performance
    if (this.config.optimization.adaptiveSizing) {
      if (
        results.processingTime > batch.estimatedProcessingTime * 1.5 &&
        batch.items.length > this.config.minBatchSize
      ) {
        // Processing took much longer than expected, consider smaller batches
        this.config.maxBatchSize = Math.max(
          this.config.minBatchSize,
          Math.floor(this.config.maxBatchSize * 0.9)
        );
      } else if (
        results.processingTime < batch.estimatedProcessingTime * 0.7 &&
        batch.items.length < 100
      ) {
        // Processing was much faster than expected, consider larger batches
        this.config.maxBatchSize = Math.min(
          100,
          Math.floor(this.config.maxBatchSize * 1.1)
        );
      }
    }

    this.emit('learning_applied', {
      batchId: batch.id,
      adjustment: 'batch_size',
      newMaxSize: this.config.maxBatchSize,
    });
  }

  private startOptimization(): void {
    this.optimizationInterval = setInterval(() => {
      if (!this.destroyed) {
        this.performOptimization();
      }
    }, this.config.optimization.interval);
  }

  private performOptimization(): void {
    // Check if any groups are ready for processing
    for (const [groupId, group] of this.processingContext.pendingGroups) {
      const age = Date.now() - group.createdAt;
      if (age > this.config.batchTimeout && !group.readyForProcessing) {
        group.readyForProcessing = true;
        this.emit('group_ready', { groupId, age });
      }
    }

    // Adaptive batch size adjustment
    if (this.config.optimization.adaptiveSizing) {
      this.adjustBatchSizeBasedOnPerformance();
    }
  }

  private adjustBatchSizeBasedOnPerformance(): void {
    const metrics = this.getMetrics();

    if (metrics.averageProcessingTime > 15000) {
      // > 15 seconds
      this.config.maxBatchSize = Math.max(
        this.config.minBatchSize,
        Math.floor(this.config.maxBatchSize * 0.8)
      );
    } else if (
      metrics.averageProcessingTime < 5000 &&
      metrics.context.successRate > 0.9
    ) {
      // < 5 seconds and high success
      this.config.maxBatchSize = Math.min(
        100,
        Math.floor(this.config.maxBatchSize * 1.2)
      );
    }
  }

  // Grouping strategy implementations
  private hasLocationData(items: T[]): boolean {
    // Would check if items have location data
    return items.length > 0; // Simplified
  }

  private hasCategoryData(items: T[]): boolean {
    // Would check if items have category data
    return items.length > 0; // Simplified
  }

  private groupByLocation(items: T[]): BatchGroup<T>[] {
    const groups: BatchGroup<T>[] = [];
    const locationMap = new Map<string, T[]>();

    // Group items by location (simplified implementation)
    items.forEach(item => {
      const locationKey = 'default-location'; // Would extract actual location
      if (!locationMap.has(locationKey)) {
        locationMap.set(locationKey, []);
      }
      locationMap.get(locationKey)!.push(item);
    });

    // Create batch groups from location groups
    for (const [location, locationItems] of locationMap) {
      if (locationItems.length >= this.config.minBatchSize) {
        groups.push({
          id: `location-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          strategy: 'location_based',
          items: locationItems.slice(0, this.config.maxBatchSize),
          metadata: {
            location,
            estimatedTime: this.estimateLocationProcessingTime({
              items: locationItems,
            } as any),
            confidence: 0.8,
          },
          createdAt: Date.now(),
          readyForProcessing: false,
        });
      }
    }

    return groups;
  }

  private groupByCategory(items: T[]): BatchGroup<T>[] {
    const groups: BatchGroup<T>[] = [];
    const categoryMap = new Map<string, T[]>();

    // Group items by category (simplified implementation)
    items.forEach(item => {
      const category = 'default-category'; // Would extract actual category
      if (!categoryMap.has(category)) {
        categoryMap.set(category, []);
      }
      categoryMap.get(category)!.push(item);
    });

    // Create batch groups from category groups
    for (const [category, categoryItems] of categoryMap) {
      if (categoryItems.length >= this.config.minBatchSize) {
        groups.push({
          id: `category-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          strategy: 'category_based',
          items: categoryItems.slice(0, this.config.maxBatchSize),
          metadata: {
            category,
            estimatedTime: this.estimateCategoryProcessingTime({
              items: categoryItems,
            } as any),
            confidence: 0.7,
          },
          createdAt: Date.now(),
          readyForProcessing: false,
        });
      }
    }

    return groups;
  }

  private groupByPriority(items: T[]): BatchGroup<T>[] {
    const groups: BatchGroup<T>[] = [];
    const priorityMap = new Map<CachePriority, T[]>();

    // Group items by priority (simplified implementation)
    items.forEach(item => {
      const priority: CachePriority = 'medium'; // Would extract actual priority
      if (!priorityMap.has(priority)) {
        priorityMap.set(priority, []);
      }
      priorityMap.get(priority)!.push(item);
    });

    // Create batch groups from priority groups
    for (const [priority, priorityItems] of priorityMap) {
      if (priorityItems.length >= this.config.minBatchSize) {
        groups.push({
          id: `priority-${priority}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          strategy: 'priority_based',
          items: priorityItems.slice(0, this.config.maxBatchSize),
          metadata: {
            priority,
            estimatedTime: this.estimatePriorityProcessingTime({
              metadata: { priority },
            } as any),
            confidence: 0.6,
          },
          createdAt: Date.now(),
          readyForProcessing: false,
        });
      }
    }

    return groups;
  }

  private groupByMixedStrategy(items: T[]): BatchGroup<T>[] {
    // Fallback strategy - create simple batches
    const groups: BatchGroup<T>[] = [];

    for (let i = 0; i < items.length; i += this.config.maxBatchSize) {
      const batchItems = items.slice(i, i + this.config.maxBatchSize);

      groups.push({
        id: `mixed-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 9)}`,
        strategy: 'mixed_optimization',
        items: batchItems,
        metadata: {
          estimatedTime: this.estimateMixedProcessingTime({
            items: batchItems,
          } as any),
          confidence: 0.5,
        },
        createdAt: Date.now(),
        readyForProcessing: false,
      });
    }

    return groups;
  }

  // Time estimation methods
  private estimateLocationProcessingTime(group: BatchGroup<T>): number {
    return group.items.length * 2000; // 2 seconds per item for location-based
  }

  private estimateCategoryProcessingTime(group: BatchGroup<T>): number {
    return group.items.length * 2500; // 2.5 seconds per item for category-based
  }

  private estimatePriorityProcessingTime(group: BatchGroup<T>): number {
    const baseTime = 2000;
    const priorityMultiplier =
      group.metadata.priority === 'high'
        ? 0.8
        : group.metadata.priority === 'critical'
          ? 0.6
          : 1.0;
    return group.items.length * baseTime * priorityMultiplier;
  }

  private estimateMixedProcessingTime(group: BatchGroup<T>): number {
    return group.items.length * 3000; // 3 seconds per item for mixed strategy
  }

  // Efficiency calculation methods
  private calculateAverageGroupSize(): number {
    if (this.processingContext.pendingGroups.size === 0) return 0;

    const totalItems = Array.from(
      this.processingContext.pendingGroups.values()
    ).reduce((sum, group) => sum + group.items.length, 0);

    return totalItems / this.processingContext.pendingGroups.size;
  }

  private calculateGroupingEfficiency(): number {
    // Simplified efficiency calculation
    const optimalBatchSize = Math.floor(this.config.maxBatchSize * 0.8);
    const averageSize = this.calculateAverageGroupSize();

    if (averageSize === 0) return 0;

    return Math.min(1, averageSize / optimalBatchSize);
  }

  private calculateLocationGroupingEfficiency(): number {
    const locationGroups = Object.keys(
      this.batchingMetrics.locationGroups
    ).length;
    const totalGroups = this.batchingMetrics.totalBatches;

    if (totalGroups === 0) return 0;

    // Higher ratio of location groups indicates better location-based efficiency
    return Math.min(1, (locationGroups / totalGroups) * 2);
  }

  private calculateCategoryGroupingEfficiency(): number {
    const categoryGroups = Object.keys(
      this.batchingMetrics.categoryGroups
    ).length;
    const totalGroups = this.batchingMetrics.totalBatches;

    if (totalGroups === 0) return 0;

    // Higher ratio of category groups indicates better category-based efficiency
    return Math.min(1, (categoryGroups / totalGroups) * 2);
  }

  private getLocationKey(location: any): string {
    if (typeof location === 'string') return location;
    if (location?.city && location?.state)
      return `${location.city}, ${location.state}`;
    if (location?.coordinates)
      return `${location.coordinates.lat},${location.coordinates.lng}`;
    return 'unknown';
  }
}
