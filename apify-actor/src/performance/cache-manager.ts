/**
 * Intelligent Multi-Level Cache Manager
 * Provides advanced caching with TTL, LRU, compression, and intelligent eviction
 */

import { LRUCache } from 'lru-cache';
import NodeCache from 'node-cache';
import { createHash } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import { logger } from '../utils/logger';
import {
  CacheConfiguration,
  CacheKey,
  CacheItem,
  CacheMetrics,
  CachePriority,
  PerformanceEvent,
  InvalidationEvent,
} from './types';

export class IntelligentCacheManager {
  private config: CacheConfiguration;
  private l1Cache: NodeCache; // Memory cache - fastest
  private l2Cache: LRUCache<string, CacheItem> = new LRUCache({ max: 1000 }); // LRU cache - larger capacity
  private metrics: CacheMetrics;
  private eventCallbacks: Array<(event: PerformanceEvent) => void> = [];
  private cleanupInterval?: NodeJS.Timeout;
  private metricsUpdateInterval?: NodeJS.Timeout;
  private destroyed = false;

  constructor(config: Partial<CacheConfiguration> = {}) {
    this.config = this.buildConfiguration(config);
    this.metrics = this.initializeMetrics();

    this.initializeL1Cache();
    this.initializeL2Cache();
    this.startPeriodicTasks();

    logger.info('IntelligentCacheManager: Initialized', {
      l1MaxSize: this.config.levels.l1.maxSize,
      l2MaxSize: this.config.levels.l2.max,
      compressionEnabled: this.config.compression.enabled,
      analyticsEnabled: this.config.analytics.enabled,
    });
  }

  /**
   * Get item from cache with intelligent fallback
   */
  async get<T>(key: CacheKey): Promise<T | null> {
    const startTime = performance.now();
    const keyString = this.generateKeyString(key);

    try {
      // Try L1 cache first (fastest)
      const l1Item = this.l1Cache.get<CacheItem<T>>(keyString);
      if (l1Item) {
        this.updateItemMetadata(l1Item);
        this.updateMetrics('hit', 'l1', performance.now() - startTime);

        this.emitEvent({
          id: this.generateEventId(),
          type: 'metric',
          severity: 'info',
          source: 'cache-manager',
          message: 'L1 cache hit',
          data: { key: keyString, level: 'l1' },
          timestamp: Date.now(),
        });

        return this.decompressData(l1Item.data, l1Item.metadata.compressed);
      }

      // Try L2 cache
      const l2Item = this.l2Cache.get(keyString);
      if (l2Item) {
        this.updateItemMetadata(l2Item);
        this.updateMetrics('hit', 'l2', performance.now() - startTime);

        // Promote to L1 cache if high priority or frequently accessed
        if (this.shouldPromoteToL1(l2Item)) {
          await this.promoteToL1(keyString, l2Item);
        }

        this.emitEvent({
          id: this.generateEventId(),
          type: 'metric',
          severity: 'info',
          source: 'cache-manager',
          message: 'L2 cache hit, promoted to L1',
          data: { key: keyString, level: 'l2' },
          timestamp: Date.now(),
        });

        return this.decompressData(l2Item.data, l2Item.metadata.compressed);
      }

      // Cache miss
      this.updateMetrics('miss', null, performance.now() - startTime);

      this.emitEvent({
        id: this.generateEventId(),
        type: 'metric',
        severity: 'info',
        source: 'cache-manager',
        message: 'Cache miss',
        data: { key: keyString },
        timestamp: Date.now(),
      });

      return null;
    } catch (error) {
      logger.error('IntelligentCacheManager: Get operation failed', {
        key: keyString,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Set item in cache with intelligent placement and compression
   */
  async set<T>(
    key: CacheKey,
    data: T,
    options: {
      ttl?: number;
      priority?: CachePriority;
      tags?: string[];
      compress?: boolean;
    } = {}
  ): Promise<void> {
    const startTime = performance.now();
    const keyString = this.generateKeyString(key);

    try {
      const strategy = this.getStrategy(key.type);
      const ttl = options.ttl || strategy.ttl;
      const priority = options.priority || strategy.priority;
      const shouldCompress =
        options.compress ??
        (strategy.compression && this.config.compression.enabled);

      const compressedData: T | Buffer = shouldCompress
        ? this.compressData(data)
        : data;

      const cacheItem: CacheItem<T> = {
        data: compressedData as T,
        metadata: {
          key: keyString,
          createdAt: Date.now(),
          lastAccessed: Date.now(),
          accessCount: 1,
          size: this.estimateSize(compressedData),
          priority,
          tags: options.tags || [],
          ttl,
          compressed: shouldCompress,
          level: 'l1',
        },
      };

      // Intelligent placement based on priority and size
      const placementDecision = this.decidePlacement(cacheItem);

      if (placementDecision.l1) {
        this.l1Cache.set(keyString, cacheItem, ttl);
      }

      if (placementDecision.l2) {
        cacheItem.metadata.level = 'l2';
        this.l2Cache.set(keyString, cacheItem);
      }

      this.updateMetrics(
        'set',
        placementDecision.l1 ? 'l1' : 'l2',
        performance.now() - startTime
      );

      this.emitEvent({
        id: this.generateEventId(),
        type: 'metric',
        severity: 'info',
        source: 'cache-manager',
        message: 'Item cached',
        data: {
          key: keyString,
          level: placementDecision.l1 ? 'l1' : 'l2',
          size: cacheItem.metadata.size,
          priority,
          compressed: shouldCompress,
        },
        timestamp: Date.now(),
      });
    } catch (error) {
      logger.error('IntelligentCacheManager: Set operation failed', {
        key: keyString,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Delete item from all cache levels
   */
  async delete(key: CacheKey): Promise<boolean> {
    const keyString = this.generateKeyString(key);

    const l1Deleted = this.l1Cache.del(keyString) > 0;
    const l2Deleted = this.l2Cache.delete(keyString);

    const deleted = l1Deleted || l2Deleted;

    if (deleted) {
      this.emitEvent({
        id: this.generateEventId(),
        type: 'metric',
        severity: 'info',
        source: 'cache-manager',
        message: 'Item deleted',
        data: { key: keyString, l1Deleted, l2Deleted },
        timestamp: Date.now(),
      });
    }

    return deleted;
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateByTags(tags: string[], reason?: string): Promise<number> {
    let invalidatedCount = 0;

    // Invalidate L1 cache
    const l1Keys = this.l1Cache.keys();
    for (const key of l1Keys) {
      const item = this.l1Cache.get<CacheItem>(key);
      if (
        item &&
        item.metadata.tags.some((tag: string) => tags.includes(tag))
      ) {
        this.l1Cache.del(key);
        invalidatedCount++;
      }
    }

    // Invalidate L2 cache
    for (const [key, item] of this.l2Cache.entries()) {
      if (item.metadata.tags.some((tag: string) => tags.includes(tag))) {
        this.l2Cache.delete(key);
        invalidatedCount++;
      }
    }

    const invalidationEvent: InvalidationEvent = {
      type: 'event',
      target: tags,
      timestamp: Date.now(),
      reason: reason || 'Tag-based invalidation',
      affectedItems: invalidatedCount,
    };

    this.emitEvent({
      id: this.generateEventId(),
      type: 'optimization',
      severity: 'info',
      source: 'cache-manager',
      message: 'Cache invalidated by tags',
      data: invalidationEvent,
      timestamp: Date.now(),
    });

    return invalidatedCount;
  }

  /**
   * Bulk cache operations for better performance
   */
  async bulkGet<T>(keys: CacheKey[]): Promise<Map<string, T | null>> {
    const results = new Map<string, T | null>();

    // Batch process keys for better performance
    const batchPromises = keys.map(async key => {
      const keyString = this.generateKeyString(key);
      const value = await this.get<T>(key);
      results.set(keyString, value);
    });

    await Promise.all(batchPromises);
    return results;
  }

  async bulkSet<T>(
    items: Array<{ key: CacheKey; data: T; options?: any }>
  ): Promise<void> {
    const setPromises = items.map(item =>
      this.set(item.key, item.data, item.options)
    );

    await Promise.all(setPromises);
  }

  /**
   * Cache warming - preload frequently accessed data
   */
  async warmCache<T>(
    entries: Array<{ key: CacheKey; dataLoader: () => Promise<T> }>,
    options: { concurrency?: number; priority?: CachePriority } = {}
  ): Promise<void> {
    const { concurrency = 5, priority = 'medium' } = options;

    const chunks = this.chunkArray(entries, concurrency);

    for (const chunk of chunks) {
      const warmPromises = chunk.map(async entry => {
        try {
          const existing = await this.get(entry.key);
          if (!existing) {
            const data = await entry.dataLoader();
            await this.set(entry.key, data, { priority });
          }
        } catch (error) {
          logger.warn('IntelligentCacheManager: Cache warming failed for key', {
            key: this.generateKeyString(entry.key),
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });

      await Promise.all(warmPromises);
    }

    this.emitEvent({
      id: this.generateEventId(),
      type: 'optimization',
      severity: 'info',
      source: 'cache-manager',
      message: 'Cache warming completed',
      data: { entriesWarmed: entries.length },
      timestamp: Date.now(),
    });
  }

  /**
   * Get comprehensive cache statistics
   */
  getMetrics(): CacheMetrics {
    this.updateCurrentMetrics();
    return { ...this.metrics };
  }

  /**
   * Get cache health status
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'critical';
    metrics: {
      hitRate: number;
      memoryUsage: number;
      l1Utilization: number;
      l2Utilization: number;
      compressionRatio: number;
    };
    issues: string[];
    recommendations: string[];
  } {
    const metrics = this.getMetrics();
    const issues: string[] = [];
    const recommendations: string[] = [];
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';

    // Check hit rate
    if (metrics.hitRate < 0.3) {
      issues.push('Low cache hit rate detected');
      recommendations.push(
        'Review cache TTL settings and data access patterns'
      );
      status = 'degraded';
    }

    // Check memory usage
    const l1Utilization =
      metrics.levelDistribution.l1.items / this.config.levels.l1.maxSize;
    const l2Utilization =
      metrics.levelDistribution.l2.items / this.config.levels.l2.max;

    if (l1Utilization > 0.9) {
      issues.push('L1 cache nearly full');
      recommendations.push('Increase L1 cache size or adjust eviction policy');
      status = l1Utilization > 0.95 ? 'critical' : 'degraded';
    }

    if (l2Utilization > 0.9) {
      issues.push('L2 cache nearly full');
      recommendations.push(
        'Increase L2 cache size or enable more aggressive cleanup'
      );
      status = l2Utilization > 0.95 ? 'critical' : status;
    }

    // Check performance
    if (metrics.performance.gets.avgTime > 10) {
      issues.push('High cache access latency');
      recommendations.push('Review cache structure and consider optimization');
      status = 'degraded';
    }

    return {
      status,
      metrics: {
        hitRate: metrics.hitRate,
        memoryUsage: metrics.totalSize / (1024 * 1024), // MB
        l1Utilization,
        l2Utilization,
        compressionRatio: metrics.compressionRatio,
      },
      issues,
      recommendations,
    };
  }

  /**
   * Event subscription for cache monitoring
   */
  subscribe(callback: (event: PerformanceEvent) => void): string {
    const id = this.generateEventId();
    this.eventCallbacks.push(callback);
    return id;
  }

  /**
   * Clear all caches
   */
  clearAll(): void {
    this.l1Cache.flushAll();
    this.l2Cache.clear();

    this.emitEvent({
      id: this.generateEventId(),
      type: 'optimization',
      severity: 'info',
      source: 'cache-manager',
      message: 'All caches cleared',
      data: {},
      timestamp: Date.now(),
    });
  }

  /**
   * Cleanup and destroy cache manager
   */
  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;
    this.clearAll();

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    if (this.metricsUpdateInterval) {
      clearInterval(this.metricsUpdateInterval);
    }

    this.l1Cache.close();
    this.eventCallbacks.length = 0;

    logger.info('IntelligentCacheManager: Destroyed and cleaned up resources');
  }

  /**
   * Private helper methods
   */
  private buildConfiguration(
    config: Partial<CacheConfiguration>
  ): CacheConfiguration {
    return {
      levels: {
        l1: {
          name: 'memory',
          ttl: 300, // 5 minutes
          maxSize: 1000,
          checkInterval: 60,
          ...config.levels?.l1,
        },
        l2: {
          name: 'lru',
          max: 10000,
          ttl: 1800000, // 30 minutes
          updateAgeOnGet: true,
          sizeCalculation: true,
          ...config.levels?.l2,
        },
      },
      strategies: {
        businessData: {
          ttl: 3600, // 1 hour
          priority: 'high',
          invalidationRules: ['business_update', 'location_change'],
          compression: true,
        },
        searchResults: {
          ttl: 900, // 15 minutes
          priority: 'high',
          invalidationRules: ['search_update', 'platform_change'],
          compression: true,
        },
        sessionData: {
          ttl: 300, // 5 minutes
          priority: 'medium',
          invalidationRules: ['session_expired'],
          compression: false,
        },
        proxyData: {
          ttl: 600, // 10 minutes
          priority: 'medium',
          invalidationRules: ['proxy_rotation'],
          compression: false,
        },
        ...config.strategies,
      },
      compression: {
        enabled: true,
        algorithm: 'gzip',
        threshold: 1024, // 1KB
        ...config.compression,
      },
      analytics: {
        enabled: true,
        retentionDays: 7,
        metrics: ['hits', 'misses', 'evictions', 'size'],
        ...config.analytics,
      },
      cleanup: {
        interval: 300, // 5 minutes
        aggressiveCleanup: false,
        memoryThreshold: 85, // percentage
        ...config.cleanup,
      },
    };
  }

  private initializeL1Cache(): void {
    this.l1Cache = new NodeCache({
      stdTTL: this.config.levels.l1.ttl,
      maxKeys: this.config.levels.l1.maxSize,
      deleteOnExpire: true,
      checkperiod: this.config.levels.l1.checkInterval,
      useClones: false, // Performance optimization
    });

    // Set up cache events
    this.l1Cache.on('expired', (key: string, _value: unknown) => {
      this.emitEvent({
        id: this.generateEventId(),
        type: 'metric',
        severity: 'info',
        source: 'cache-manager',
        message: 'L1 cache item expired',
        data: { key, level: 'l1' },
        timestamp: Date.now(),
      });
    });
  }

  private initializeL2Cache(): void {
    this.l2Cache = new LRUCache({
      max: this.config.levels.l2.max,
      ttl: this.config.levels.l2.ttl,
      updateAgeOnGet: this.config.levels.l2.updateAgeOnGet,
      sizeCalculation: (item: CacheItem) => item.metadata.size || 1,
    });
  }

  private initializeMetrics(): CacheMetrics {
    return {
      totalItems: 0,
      totalSize: 0,
      hitRate: 0,
      missRate: 0,
      evictionRate: 0,
      compressionRatio: 0,
      averageAccessTime: 0,
      levelDistribution: {
        l1: { items: 0, hitRate: 0, size: 0 },
        l2: { items: 0, hitRate: 0, size: 0 },
      },
      performance: {
        gets: { count: 0, avgTime: 0 },
        sets: { count: 0, avgTime: 0 },
        deletes: { count: 0, avgTime: 0 },
      },
    };
  }

  private startPeriodicTasks(): void {
    // Cleanup task
    this.cleanupInterval = setInterval(() => {
      if (!this.destroyed) {
        this.performCleanup();
      }
    }, this.config.cleanup.interval * 1000);

    // Metrics update task
    this.metricsUpdateInterval = setInterval(() => {
      if (!this.destroyed) {
        this.updateCurrentMetrics();
      }
    }, 30000); // 30 seconds
  }

  private performCleanup(): void {
    const memoryUsage = process.memoryUsage();
    const memoryPercentage =
      (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;

    if (memoryPercentage > this.config.cleanup.memoryThreshold) {
      this.aggressiveCleanup();
    } else {
      this.regularCleanup();
    }
  }

  private regularCleanup(): void {
    // Remove expired items from L1 cache (handled automatically)
    // Clean up L2 cache based on access patterns
    let cleaned = 0;
    const now = Date.now();

    for (const [key, item] of this.l2Cache.entries()) {
      if (
        item.metadata.priority === 'low' &&
        now - item.metadata.lastAccessed > 3600000
      ) {
        // 1 hour
        this.l2Cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug('IntelligentCacheManager: Regular cleanup completed', {
        itemsCleaned: cleaned,
      });
    }
  }

  private aggressiveCleanup(): void {
    logger.info(
      'IntelligentCacheManager: Starting aggressive cleanup due to memory pressure'
    );

    // More aggressive cleanup when memory usage is high
    let cleaned = 0;
    const now = Date.now();

    for (const [key, item] of this.l2Cache.entries()) {
      if (
        item.metadata.priority !== 'critical' &&
        now - item.metadata.lastAccessed > 1800000
      ) {
        // 30 minutes
        this.l2Cache.delete(key);
        cleaned++;
      }
    }

    this.emitEvent({
      id: this.generateEventId(),
      type: 'optimization',
      severity: 'warn',
      source: 'cache-manager',
      message: 'Aggressive cleanup performed due to memory pressure',
      data: { itemsCleaned: cleaned },
      timestamp: Date.now(),
    });
  }

  private updateCurrentMetrics(): void {
    const l1Stats = this.l1Cache.getStats();
    const l2Size = this.l2Cache.size;

    const totalHits =
      l1Stats.hits + this.metrics.levelDistribution.l2.items * 0.6; // Estimate L2 hits
    const totalRequests = l1Stats.hits + l1Stats.misses;

    this.metrics.totalItems = l1Stats.keys + l2Size;
    this.metrics.hitRate = totalRequests > 0 ? totalHits / totalRequests : 0;
    this.metrics.missRate = 1 - this.metrics.hitRate;

    this.metrics.levelDistribution.l1 = {
      items: l1Stats.keys,
      hitRate: l1Stats.hits / Math.max(l1Stats.hits + l1Stats.misses, 1),
      size: this.estimateL1Size(),
    };

    this.metrics.levelDistribution.l2 = {
      items: l2Size,
      hitRate: 0.6, // Estimated
      size: this.estimateL2Size(),
    };

    this.metrics.totalSize =
      this.metrics.levelDistribution.l1.size +
      this.metrics.levelDistribution.l2.size;
  }

  private generateKeyString(key: CacheKey): string {
    const parts = [
      key.type,
      key.platform || '',
      key.identifier,
      key.version || '',
    ].filter(Boolean);

    return createHash('sha256')
      .update(parts.join(':'))
      .digest('hex')
      .substring(0, 32);
  }

  private getStrategy(type: string): any {
    const strategyMap: Record<string, keyof CacheConfiguration['strategies']> =
      {
        business: 'businessData',
        search: 'searchResults',
        session: 'sessionData',
        proxy: 'proxyData',
      };

    return this.config.strategies[strategyMap[type] || 'businessData'];
  }

  private shouldPromoteToL1(item: CacheItem): boolean {
    return (
      item.metadata.priority === 'high' ||
      item.metadata.priority === 'critical' ||
      item.metadata.accessCount > 5
    );
  }

  private async promoteToL1(key: string, item: CacheItem): Promise<void> {
    const ttl = this.getTtlForPriority(item.metadata.priority);
    this.l1Cache.set(key, item, ttl);
  }

  private getTtlForPriority(priority: CachePriority): number {
    switch (priority) {
      case 'critical':
        return 3600; // 1 hour
      case 'high':
        return 1800; // 30 minutes
      case 'medium':
        return 900; // 15 minutes
      case 'low':
        return 300; // 5 minutes
      default:
        return 600; // 10 minutes
    }
  }

  private decidePlacement(item: CacheItem): { l1: boolean; l2: boolean } {
    const { priority, size } = item.metadata;

    // Always try L1 for critical and high priority items
    if (priority === 'critical' || priority === 'high') {
      return { l1: true, l2: true };
    }

    // Small items go to L1, large items to L2
    if (size < 10240) {
      // 10KB
      return { l1: true, l2: false };
    }

    // Default to L2 for larger, lower priority items
    return { l1: false, l2: true };
  }

  private compressData<T>(data: T): Buffer | T {
    if (!this.config.compression.enabled) return data;

    try {
      const jsonString = JSON.stringify(data);
      if (jsonString.length < this.config.compression.threshold) {
        return data;
      }

      return gzipSync(Buffer.from(jsonString));
    } catch (error) {
      logger.warn('IntelligentCacheManager: Compression failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return data;
    }
  }

  private decompressData<T>(data: T | Buffer, isCompressed: boolean): T {
    if (!isCompressed || !Buffer.isBuffer(data)) {
      return data as T;
    }

    try {
      const decompressed = gunzipSync(data as Buffer);
      return JSON.parse(decompressed.toString()) as T;
    } catch (error) {
      logger.error('IntelligentCacheManager: Decompression failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return data as T;
    }
  }

  private updateItemMetadata(item: CacheItem): void {
    item.metadata.lastAccessed = Date.now();
    item.metadata.accessCount++;
  }

  private updateMetrics(
    operation: 'hit' | 'miss' | 'set' | 'delete',
    _level: 'l1' | 'l2' | null,
    duration: number
  ): void {
    if (operation === 'hit' || operation === 'miss') {
      const perfMetric = this.metrics.performance.gets;
      perfMetric.count++;
      perfMetric.avgTime =
        (perfMetric.avgTime * (perfMetric.count - 1) + duration) /
        perfMetric.count;
    } else if (operation === 'set') {
      const perfMetric = this.metrics.performance.sets;
      perfMetric.count++;
      perfMetric.avgTime =
        (perfMetric.avgTime * (perfMetric.count - 1) + duration) /
        perfMetric.count;
    }
  }

  private estimateSize(data: any): number {
    try {
      if (Buffer.isBuffer(data)) {
        return data.length;
      }
      return JSON.stringify(data).length * 2; // Rough estimate including overhead
    } catch {
      return 1024; // Default estimate
    }
  }

  private estimateL1Size(): number {
    return this.l1Cache.keys().length * 2048; // 2KB average per item
  }

  private estimateL2Size(): number {
    let totalSize = 0;
    for (const [, item] of this.l2Cache.entries()) {
      totalSize += item.metadata.size;
    }
    return totalSize;
  }

  private emitEvent(event: PerformanceEvent): void {
    this.eventCallbacks.forEach(callback => {
      try {
        callback(event);
      } catch (error) {
        logger.warn('IntelligentCacheManager: Event callback failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });
  }

  private generateEventId(): string {
    return `cache-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}
