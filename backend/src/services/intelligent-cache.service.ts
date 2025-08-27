/**
 * Intelligent Caching System for Lead Enrichment
 * Provides multi-level caching for Google Places, Yelp results, and matching data
 */

import NodeCache from 'node-cache';
import { LRUCache } from 'lru-cache';
import { logger } from '../utils/logger';

export interface CacheConfig {
  // L1 Cache (Memory - Fast access)
  l1: {
    ttl: number;
    maxSize: number;
    checkperiod: number;
  };
  
  // L2 Cache (LRU - Larger capacity)
  l2: {
    max: number;
    ttl: number;
    updateAgeOnGet: boolean;
  };
  
  // Cache strategies
  strategies: {
    searchResults: {
      ttl: number;
      priority: 'high' | 'medium' | 'low';
      invalidationRules: string[];
    };
    matchingResults: {
      ttl: number;
      priority: 'high' | 'medium' | 'low';
      invalidationRules: string[];
    };
    profileData: {
      ttl: number;
      priority: 'high' | 'medium' | 'low';
      invalidationRules: string[];
    };
    geocodingResults: {
      ttl: number;
      priority: 'high' | 'medium' | 'low';
      invalidationRules: string[];
    };
  };
  
  // Performance settings
  compression: boolean;
  prefetch: boolean;
  analytics: boolean;
}

export interface CacheKey {
  type: 'search' | 'match' | 'profile' | 'geocoding' | 'redirect';
  platform?: 'google' | 'yelp';
  identifier: string;
  version?: string;
}

export interface CacheItem<T = any> {
  data: T;
  metadata: {
    createdAt: number;
    lastAccessed: number;
    accessCount: number;
    size: number;
    priority: 'high' | 'medium' | 'low';
    tags: string[];
  };
}

export interface CacheStats {
  l1Stats: {
    keys: number;
    hits: number;
    misses: number;
    hitRate: number;
    memoryUsage: number;
  };
  l2Stats: {
    size: number;
    max: number;
    hits: number;
    misses: number;
    hitRate: number;
  };
  totalStats: {
    totalHits: number;
    totalMisses: number;
    overallHitRate: number;
    memoryEfficiency: number;
  };
  performanceMetrics: {
    averageGetTime: number;
    averageSetTime: number;
    invalidationCount: number;
    prefetchHits: number;
  };
}

export interface CacheAnalytics {
  popularKeys: Array<{
    key: string;
    accessCount: number;
    lastAccessed: number;
  }>;
  hitRateByType: Record<string, number>;
  memoryUsageByType: Record<string, number>;
  invalidationReasons: Record<string, number>;
}

export class IntelligentCacheService {
  private l1Cache: NodeCache; // Fast memory cache
  private l2Cache: LRUCache<string, CacheItem>; // Larger LRU cache
  private config: CacheConfig;
  private stats: CacheStats;
  private analytics: Map<string, any> = new Map();
  private prefetchQueue: Set<string> = new Set();
  
  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      l1: {
        ttl: 300, // 5 minutes
        maxSize: 1000,
        checkperiod: 60
      },
      l2: {
        max: 10000,
        ttl: 1800000, // 30 minutes
        updateAgeOnGet: true
      },
      strategies: {
        searchResults: {
          ttl: 900, // 15 minutes
          priority: 'high',
          invalidationRules: ['location_change', 'platform_update']
        },
        matchingResults: {
          ttl: 3600, // 1 hour
          priority: 'medium',
          invalidationRules: ['profile_update', 'algorithm_change']
        },
        profileData: {
          ttl: 7200, // 2 hours
          priority: 'high',
          invalidationRules: ['data_source_update']
        },
        geocodingResults: {
          ttl: 86400, // 24 hours
          priority: 'medium',
          invalidationRules: ['map_data_update']
        }
      },
      compression: false, // Disabled for performance
      prefetch: true,
      analytics: true,
      ...config
    };

    // Initialize L1 cache (NodeCache)
    this.l1Cache = new NodeCache({
      stdTTL: this.config.l1.ttl,
      maxKeys: this.config.l1.maxSize,
      deleteOnExpire: true,
      checkperiod: this.config.l1.checkperiod,
      useClones: false // For performance
    });

    // Initialize L2 cache (LRU)
    this.l2Cache = new LRUCache({
      max: this.config.l2.max,
      maxSize: this.config.l2.max * 10, // Maximum total size in bytes (10x the item count)
      ttl: this.config.l2.ttl,
      updateAgeOnGet: this.config.l2.updateAgeOnGet,
      sizeCalculation: (item: CacheItem) => item.metadata.size || 1
    });

    // Initialize stats
    this.stats = {
      l1Stats: {
        keys: 0,
        hits: 0,
        misses: 0,
        hitRate: 0,
        memoryUsage: 0
      },
      l2Stats: {
        size: 0,
        max: this.config.l2.max,
        hits: 0,
        misses: 0,
        hitRate: 0
      },
      totalStats: {
        totalHits: 0,
        totalMisses: 0,
        overallHitRate: 0,
        memoryEfficiency: 0
      },
      performanceMetrics: {
        averageGetTime: 0,
        averageSetTime: 0,
        invalidationCount: 0,
        prefetchHits: 0
      }
    };

    logger.info('IntelligentCacheService: Initialized with multi-level caching', {
      l1Size: this.config.l1.maxSize,
      l2Size: this.config.l2.max,
      strategies: Object.keys(this.config.strategies).length,
      prefetchEnabled: this.config.prefetch,
      analyticsEnabled: this.config.analytics
    });
  }

  /**
   * Get item from cache with intelligent fallback
   */
  async get<T>(cacheKey: CacheKey): Promise<T | null> {
    const startTime = Date.now();
    const keyString = this.generateKeyString(cacheKey);

    try {
      // Try L1 cache first (fastest)
      let item = this.l1Cache.get<CacheItem<T>>(keyString);
      if (item) {
        this.stats.l1Stats.hits++;
        this.stats.totalStats.totalHits++;
        this.updateItemMetadata(item);
        
        if (this.config.analytics) {
          this.recordAnalytics(keyString, 'l1_hit');
        }
        
        logger.debug('IntelligentCacheService: L1 cache hit', { key: keyString });
        return item.data;
      }
      this.stats.l1Stats.misses++;

      // Try L2 cache (LRU)
      item = this.l2Cache.get(keyString);
      if (item) {
        this.stats.l2Stats.hits++;
        this.stats.totalStats.totalHits++;
        
        // Promote to L1 cache
        this.l1Cache.set(keyString, item, this.getTTLForKey(cacheKey));
        this.updateItemMetadata(item);
        
        if (this.config.analytics) {
          this.recordAnalytics(keyString, 'l2_hit');
        }
        
        logger.debug('IntelligentCacheService: L2 cache hit, promoted to L1', { key: keyString });
        return item.data;
      }
      this.stats.l2Stats.misses++;
      this.stats.totalStats.totalMisses++;

      // Cache miss
      if (this.config.analytics) {
        this.recordAnalytics(keyString, 'miss');
      }
      
      logger.debug('IntelligentCacheService: Cache miss', { key: keyString });
      return null;

    } finally {
      const duration = Date.now() - startTime;
      this.updatePerformanceMetrics('get', duration);
    }
  }

  /**
   * Set item in cache with intelligent placement
   */
  async set<T>(cacheKey: CacheKey, data: T, options: {
    tags?: string[];
    priority?: 'high' | 'medium' | 'low';
    customTTL?: number;
  } = {}): Promise<void> {
    const startTime = Date.now();
    const keyString = this.generateKeyString(cacheKey);

    try {
      const strategyMap: Record<string, keyof typeof this.config.strategies> = {
        search: 'searchResults',
        match: 'matchingResults', 
        profile: 'profileData',
        geocoding: 'geocodingResults',
        redirect: 'searchResults' // fallback
      };
      const strategyKey = strategyMap[cacheKey.type] || 'searchResults';
      const strategy = this.config.strategies[strategyKey];
      const ttl = options.customTTL || strategy.ttl;
      const priority = options.priority || strategy.priority;
      const size = this.estimateSize(data);

      const cacheItem: CacheItem<T> = {
        data,
        metadata: {
          createdAt: Date.now(),
          lastAccessed: Date.now(),
          accessCount: 0,
          size,
          priority,
          tags: options.tags || []
        }
      };

      // Always set in L1 cache for fast access
      this.l1Cache.set(keyString, cacheItem, ttl);

      // Set in L2 cache based on priority and size
      if (priority === 'high' || size < 1024) { // High priority or small items
        this.l2Cache.set(keyString, cacheItem);
      }

      if (this.config.analytics) {
        this.recordAnalytics(keyString, 'set', { size, priority });
      }

      logger.debug('IntelligentCacheService: Item cached', {
        key: keyString,
        size,
        priority,
        ttl
      });

    } finally {
      const duration = Date.now() - startTime;
      this.updatePerformanceMetrics('set', duration);
    }
  }

  /**
   * Delete item from all cache levels
   */
  async delete(cacheKey: CacheKey): Promise<boolean> {
    const keyString = this.generateKeyString(cacheKey);
    
    const l1Deleted = this.l1Cache.del(keyString) > 0;
    const l2Deleted = this.l2Cache.delete(keyString);
    
    const deleted = l1Deleted || l2Deleted;
    
    if (deleted && this.config.analytics) {
      this.recordAnalytics(keyString, 'delete');
    }
    
    logger.debug('IntelligentCacheService: Item deleted', {
      key: keyString,
      l1Deleted,
      l2Deleted
    });
    
    return deleted;
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateByTags(tags: string[]): Promise<number> {
    let invalidatedCount = 0;

    // Invalidate L1 cache
    const l1Keys = this.l1Cache.keys();
    for (const key of l1Keys) {
      const item = this.l1Cache.get<CacheItem>(key);
      if (item && item.metadata.tags.some(tag => tags.includes(tag))) {
        this.l1Cache.del(key);
        invalidatedCount++;
      }
    }

    // Invalidate L2 cache
    for (const [key, item] of this.l2Cache.entries()) {
      if (item.metadata.tags.some(tag => tags.includes(tag))) {
        this.l2Cache.delete(key);
        invalidatedCount++;
      }
    }

    this.stats.performanceMetrics.invalidationCount += invalidatedCount;

    logger.info('IntelligentCacheService: Cache invalidated by tags', {
      tags,
      invalidatedCount
    });

    return invalidatedCount;
  }

  /**
   * Prefetch related data
   */
  async prefetch(cacheKeys: CacheKey[], prefetchFunction: (key: CacheKey) => Promise<any>): Promise<void> {
    if (!this.config.prefetch) {
      return;
    }

    for (const cacheKey of cacheKeys) {
      const keyString = this.generateKeyString(cacheKey);
      
      if (!this.prefetchQueue.has(keyString) && !(await this.get(cacheKey))) {
        this.prefetchQueue.add(keyString);
        
        // Prefetch in background
        prefetchFunction(cacheKey).then(data => {
          if (data) {
            this.set(cacheKey, data, { priority: 'low' });
            this.stats.performanceMetrics.prefetchHits++;
          }
          this.prefetchQueue.delete(keyString);
        }).catch(error => {
          logger.warn('IntelligentCacheService: Prefetch failed', {
            key: keyString,
            error: error instanceof Error ? error.message : String(error)
          });
          this.prefetchQueue.delete(keyString);
        });
      }
    }
  }

  /**
   * Get comprehensive cache statistics
   */
  getStats(): CacheStats {
    // Update L1 stats
    const l1Stats = this.l1Cache.getStats();
    const l1TotalRequests = l1Stats.hits + l1Stats.misses;
    
    this.stats.l1Stats = {
      keys: l1Stats.keys,
      hits: l1Stats.hits,
      misses: l1Stats.misses,
      hitRate: l1TotalRequests > 0 ? l1Stats.hits / l1TotalRequests : 0,
      memoryUsage: this.estimateMemoryUsage()
    };

    // Update L2 stats
    this.stats.l2Stats.size = this.l2Cache.size;

    // Update total stats
    const totalRequests = this.stats.totalStats.totalHits + this.stats.totalStats.totalMisses;
    this.stats.totalStats.overallHitRate = totalRequests > 0 ? 
      this.stats.totalStats.totalHits / totalRequests : 0;

    // Calculate memory efficiency
    const totalMemory = this.stats.l1Stats.memoryUsage;
    const totalItems = this.stats.l1Stats.keys + this.stats.l2Stats.size;
    this.stats.totalStats.memoryEfficiency = totalItems > 0 ? totalMemory / totalItems : 0;

    return { ...this.stats };
  }

  /**
   * Get cache analytics
   */
  getAnalytics(): CacheAnalytics {
    if (!this.config.analytics) {
      return {
        popularKeys: [],
        hitRateByType: {},
        memoryUsageByType: {},
        invalidationReasons: {}
      };
    }

    // Calculate popular keys
    const popularKeys = Array.from(this.analytics.entries())
      .filter(([_, data]) => data.type === 'access')
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10)
      .map(([key, data]) => ({
        key,
        accessCount: data.count,
        lastAccessed: data.lastAccessed
      }));

    // Calculate hit rates by type
    const hitRateByType: Record<string, number> = {};
    const memoryUsageByType: Record<string, number> = {};
    const invalidationReasons: Record<string, number> = {};

    for (const [key, data] of this.analytics.entries()) {
      if (data.type === 'hit_rate') {
        hitRateByType[key] = data.rate;
      } else if (data.type === 'memory_usage') {
        memoryUsageByType[key] = data.usage;
      } else if (data.type === 'invalidation') {
        invalidationReasons[key] = data.count;
      }
    }

    return {
      popularKeys,
      hitRateByType,
      memoryUsageByType,
      invalidationReasons
    };
  }

  /**
   * Clear all caches
   */
  clearAll(): void {
    this.l1Cache.flushAll();
    this.l2Cache.clear();
    this.prefetchQueue.clear();
    
    if (this.config.analytics) {
      this.analytics.clear();
    }

    logger.info('IntelligentCacheService: All caches cleared');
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
    };
    recommendations: string[];
  } {
    const stats = this.getStats();
    const recommendations: string[] = [];
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';

    // Check hit rate
    if (stats.totalStats.overallHitRate < 0.3) {
      recommendations.push('Consider increasing cache TTL or reviewing cache strategies');
      status = 'degraded';
    }

    // Check memory usage
    const memoryUsagePercent = stats.l1Stats.memoryUsage / (this.config.l1.maxSize * 1024);
    if (memoryUsagePercent > 0.9) {
      recommendations.push('High memory usage detected, consider increasing cache size');
      status = memoryUsagePercent > 0.95 ? 'critical' : 'degraded';
    }

    // Check utilization
    const l1Utilization = stats.l1Stats.keys / this.config.l1.maxSize;
    const l2Utilization = stats.l2Stats.size / stats.l2Stats.max;

    if (l1Utilization > 0.9) {
      recommendations.push('L1 cache is nearly full, consider increasing size');
    }

    if (l2Utilization > 0.9) {
      recommendations.push('L2 cache is nearly full, consider increasing size');
    }

    return {
      status,
      metrics: {
        hitRate: stats.totalStats.overallHitRate,
        memoryUsage: memoryUsagePercent,
        l1Utilization,
        l2Utilization
      },
      recommendations
    };
  }

  /**
   * Private helper methods
   */
  private generateKeyString(cacheKey: CacheKey): string {
    const parts = [cacheKey.type, cacheKey.platform, cacheKey.identifier, cacheKey.version]
      .filter(Boolean);
    return parts.join(':');
  }

  private getTTLForKey(cacheKey: CacheKey): number {
    const strategyMap: Record<string, keyof typeof this.config.strategies> = {
      search: 'searchResults',
      match: 'matchingResults', 
      profile: 'profileData',
      geocoding: 'geocodingResults',
      redirect: 'searchResults'
    };
    const strategyKey = strategyMap[cacheKey.type];
    const strategy = strategyKey ? this.config.strategies[strategyKey] : null;
    return strategy ? strategy.ttl : this.config.l1.ttl;
  }

  private estimateSize(data: any): number {
    try {
      return JSON.stringify(data).length;
    } catch {
      return 1024; // Default size estimate
    }
  }

  private estimateMemoryUsage(): number {
    // Rough estimation of memory usage
    return this.l1Cache.keys().length * 1024; // 1KB per item estimate
  }

  private updateItemMetadata(item: CacheItem): void {
    item.metadata.lastAccessed = Date.now();
    item.metadata.accessCount++;
  }

  private updatePerformanceMetrics(operation: 'get' | 'set', duration: number): void {
    const metricKey = operation === 'get' ? 'averageGetTime' : 'averageSetTime';
    const current = this.stats.performanceMetrics[metricKey];
    this.stats.performanceMetrics[metricKey] = (current + duration) / 2;
  }

  private recordAnalytics(key: string, action: string, metadata: any = {}): void {
    if (!this.config.analytics) return;

    const existing = this.analytics.get(key) || { count: 0, lastAccessed: 0 };
    this.analytics.set(key, {
      ...existing,
      count: existing.count + 1,
      lastAccessed: Date.now(),
      action,
      ...metadata
    });
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.clearAll();
    this.l1Cache.close();
    logger.info('IntelligentCacheService: Destroyed and cleaned up resources');
  }
}