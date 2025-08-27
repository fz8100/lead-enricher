/**
 * Database Performance Optimizer Service
 * Provides query optimization, caching, and performance monitoring for database operations
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { IntelligentCacheService, CacheKey } from './intelligent-cache.service';

export interface DatabaseOptimizerConfig {
  // Query caching
  caching: {
    enabled: boolean;
    defaultTTL: number;
    maxCacheSize: number;
    queryTypes: {
      select: boolean;
      count: boolean;
      aggregate: boolean;
    };
  };
  
  // Connection pooling
  pooling: {
    maxConnections: number;
    connectionTimeout: number;
    idleTimeout: number;
    lifetimeTimeout: number;
  };
  
  // Query optimization
  optimization: {
    enableSlowQueryLogging: boolean;
    slowQueryThreshold: number;
    enableQueryPlan: boolean;
    batchingEnabled: boolean;
    maxBatchSize: number;
  };
  
  // Performance monitoring
  monitoring: {
    enabled: boolean;
    sampleRate: number;
    metricsRetention: number;
  };
}

export interface QueryMetrics {
  queryCount: number;
  averageExecutionTime: number;
  slowQueryCount: number;
  cacheHitRate: number;
  connectionUtilization: number;
  errorRate: number;
}

export interface DatabaseHealth {
  status: 'healthy' | 'degraded' | 'critical';
  connectionPool: {
    active: number;
    idle: number;
    total: number;
    maxConnections: number;
  };
  queryPerformance: QueryMetrics;
  recommendations: string[];
}

interface QueryCacheEntry {
  result: any;
  executionTime: number;
  timestamp: number;
  queryHash: string;
}

interface BatchOperation {
  operation: 'create' | 'update' | 'upsert' | 'delete';
  model: string;
  data: any[];
  resolve: (result: any) => void;
  reject: (error: Error) => void;
  timestamp: number;
}

export class DatabaseOptimizerService {
  private prisma: PrismaClient;
  private cacheService: IntelligentCacheService;
  private config: DatabaseOptimizerConfig;
  private metrics: QueryMetrics;
  private batchQueues: Map<string, BatchOperation[]> = new Map();
  private queryHistory: Array<{ query: string; duration: number; timestamp: number }> = [];
  private connectionStats = {
    activeConnections: 0,
    totalQueries: 0,
    errors: 0
  };

  constructor(prisma: PrismaClient, config: Partial<DatabaseOptimizerConfig> = {}) {
    this.prisma = prisma;
    this.config = {
      caching: {
        enabled: true,
        defaultTTL: 300, // 5 minutes
        maxCacheSize: 1000,
        queryTypes: {
          select: true,
          count: true,
          aggregate: true
        }
      },
      pooling: {
        maxConnections: 50,
        connectionTimeout: 30000,
        idleTimeout: 600000, // 10 minutes
        lifetimeTimeout: 3600000 // 1 hour
      },
      optimization: {
        enableSlowQueryLogging: true,
        slowQueryThreshold: 1000, // 1 second
        enableQueryPlan: process.env.NODE_ENV === 'development',
        batchingEnabled: true,
        maxBatchSize: 100
      },
      monitoring: {
        enabled: true,
        sampleRate: 1.0,
        metricsRetention: 24 * 60 * 60 * 1000 // 24 hours
      },
      ...config
    };

    // Initialize cache service
    this.cacheService = new IntelligentCacheService({
      l1: {
        ttl: this.config.caching.defaultTTL,
        maxSize: this.config.caching.maxCacheSize,
        checkperiod: 60
      },
      strategies: {
        searchResults: {
          ttl: 900, // 15 minutes for search results
          priority: 'high',
          invalidationRules: ['data_update']
        },
        matchingResults: {
          ttl: 1800, // 30 minutes for matching results
          priority: 'medium',
          invalidationRules: ['algorithm_update']
        },
        profileData: {
          ttl: 3600, // 1 hour for profile data
          priority: 'high',
          invalidationRules: ['profile_update']
        },
        geocodingResults: {
          ttl: 86400, // 24 hours for geocoding
          priority: 'medium',
          invalidationRules: ['map_update']
        }
      }
    });

    // Initialize metrics
    this.metrics = {
      queryCount: 0,
      averageExecutionTime: 0,
      slowQueryCount: 0,
      cacheHitRate: 0,
      connectionUtilization: 0,
      errorRate: 0
    };

    // Start batch processing
    this.startBatchProcessing();

    // Setup query monitoring
    this.setupQueryMonitoring();

    logger.info('DatabaseOptimizerService: Initialized with performance optimizations', {
      caching: this.config.caching.enabled,
      batching: this.config.optimization.batchingEnabled,
      monitoring: this.config.monitoring.enabled,
      maxConnections: this.config.pooling.maxConnections
    });
  }

  /**
   * Execute optimized query with caching and performance monitoring
   */
  async executeQuery<T>(
    queryFn: () => Promise<T>,
    cacheKey?: CacheKey,
    options: {
      skipCache?: boolean;
      cacheTTL?: number;
      timeout?: number;
    } = {}
  ): Promise<T> {
    const startTime = Date.now();
    const queryId = Math.random().toString(36).substr(2, 9);
    
    try {
      // Check cache first if enabled
      if (this.config.caching.enabled && cacheKey && !options.skipCache) {
        const cachedResult = await this.cacheService.get<T>(cacheKey);
        if (cachedResult !== null) {
          this.updateCacheMetrics(true);
          logger.debug('DatabaseOptimizerService: Cache hit', { cacheKey });
          return cachedResult;
        }
        this.updateCacheMetrics(false);
      }

      // Execute query with monitoring
      this.connectionStats.activeConnections++;
      this.connectionStats.totalQueries++;

      const result = await this.executeWithTimeout(queryFn, options.timeout);
      const executionTime = Date.now() - startTime;

      // Update metrics
      this.updateQueryMetrics(executionTime);

      // Log slow queries
      if (this.config.optimization.enableSlowQueryLogging && 
          executionTime > this.config.optimization.slowQueryThreshold) {
        this.logSlowQuery(queryId, executionTime, cacheKey);
      }

      // Cache result if applicable
      if (this.config.caching.enabled && cacheKey && result !== null) {
        await this.cacheService.set(cacheKey, result, {
          customTTL: options.cacheTTL || this.config.caching.defaultTTL,
          tags: this.generateCacheTags(cacheKey)
        });
      }

      logger.debug('DatabaseOptimizerService: Query executed successfully', {
        queryId,
        executionTime,
        cached: !!cacheKey
      });

      return result;

    } catch (error) {
      this.connectionStats.errors++;
      const executionTime = Date.now() - startTime;
      
      logger.error('DatabaseOptimizerService: Query execution failed', {
        queryId,
        executionTime,
        error: error instanceof Error ? error.message : String(error)
      });
      
      throw error;
    } finally {
      this.connectionStats.activeConnections--;
    }
  }

  /**
   * Execute batch operations for improved performance
   */
  async executeBatch<T>(
    operations: Array<{
      operation: 'create' | 'update' | 'upsert' | 'delete';
      model: string;
      data: any;
    }>,
    options: {
      maxBatchSize?: number;
      timeout?: number;
    } = {}
  ): Promise<T[]> {
    if (!this.config.optimization.batchingEnabled) {
      throw new Error('Batching is disabled');
    }

    const maxBatchSize = options.maxBatchSize || this.config.optimization.maxBatchSize;
    const results: T[] = [];

    // Group operations by model and operation type
    const groupedOps = this.groupOperations(operations);

    for (const [key, ops] of groupedOps.entries()) {
      const [model, operation] = key.split(':');
      
      // Process in batches
      for (let i = 0; i < ops.length; i += maxBatchSize) {
        const batch = ops.slice(i, i + maxBatchSize);
        const batchResult = await this.processBatch<T>(model, operation as any, batch, options.timeout);
        results.push(...(batchResult as T[]));
      }
    }

    return results;
  }

  /**
   * Optimize query by adding indexes and analyzing execution plan
   */
  async optimizeQuery(query: string, params?: any[]): Promise<{
    optimizedQuery: string;
    suggestedIndexes: string[];
    executionPlan?: any;
    estimatedImprovement: number;
  }> {
    try {
      const startTime = Date.now();
      
      // Analyze query structure
      const analysis = this.analyzeQuery(query);
      const suggestedIndexes = this.suggestIndexes(analysis);
      
      // Get execution plan if enabled
      let executionPlan;
      if (this.config.optimization.enableQueryPlan) {
        executionPlan = await this.getExecutionPlan(query, params);
      }

      const optimizedQuery = this.generateOptimizedQuery(query, analysis);
      const estimatedImprovement = this.estimateImprovement(analysis);

      logger.info('DatabaseOptimizerService: Query optimization completed', {
        originalQuery: query.substring(0, 100),
        suggestedIndexes: suggestedIndexes.length,
        estimatedImprovement,
        analysisTime: Date.now() - startTime
      });

      return {
        optimizedQuery,
        suggestedIndexes,
        executionPlan,
        estimatedImprovement
      };

    } catch (error) {
      logger.error('DatabaseOptimizerService: Query optimization failed', {
        query: query.substring(0, 100),
        error: error instanceof Error ? error.message : String(error)
      });
      
      return {
        optimizedQuery: query,
        suggestedIndexes: [],
        estimatedImprovement: 0
      };
    }
  }

  /**
   * Invalidate cache by patterns or tags
   */
  async invalidateCache(options: {
    tags?: string[];
    patterns?: string[];
    keys?: CacheKey[];
  }): Promise<number> {
    let invalidatedCount = 0;

    if (options.tags) {
      invalidatedCount += await this.cacheService.invalidateByTags(options.tags);
    }

    if (options.keys) {
      for (const key of options.keys) {
        if (await this.cacheService.delete(key)) {
          invalidatedCount++;
        }
      }
    }

    logger.info('DatabaseOptimizerService: Cache invalidated', {
      invalidatedCount,
      tags: options.tags?.length || 0,
      keys: options.keys?.length || 0
    });

    return invalidatedCount;
  }

  /**
   * Get database health status
   */
  getHealthStatus(): DatabaseHealth {
    const connectionUtilization = this.connectionStats.activeConnections / 
      this.config.pooling.maxConnections;
    
    const recommendations: string[] = [];
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';

    // Check connection utilization
    if (connectionUtilization > 0.8) {
      recommendations.push('High connection utilization detected');
      status = connectionUtilization > 0.9 ? 'critical' : 'degraded';
    }

    // Check error rate
    if (this.metrics.errorRate > 0.05) { // 5%
      recommendations.push('High error rate detected');
      status = 'degraded';
    }

    // Check query performance
    if (this.metrics.averageExecutionTime > this.config.optimization.slowQueryThreshold) {
      recommendations.push('Slow average query execution time');
      status = 'degraded';
    }

    // Check cache performance
    if (this.metrics.cacheHitRate < 0.3) { // 30%
      recommendations.push('Low cache hit rate - consider cache optimization');
    }

    return {
      status,
      connectionPool: {
        active: this.connectionStats.activeConnections,
        idle: this.config.pooling.maxConnections - this.connectionStats.activeConnections,
        total: this.config.pooling.maxConnections,
        maxConnections: this.config.pooling.maxConnections
      },
      queryPerformance: { ...this.metrics },
      recommendations
    };
  }

  /**
   * Get performance metrics
   */
  getMetrics(): QueryMetrics & {
    cacheStats: any;
    connectionStats: any;
    recentQueries: any;
  } {
    return {
      ...this.metrics,
      cacheStats: this.cacheService.getStats(),
      connectionStats: { ...this.connectionStats },
      recentQueries: [...this.queryHistory.slice(-100)] // Last 100 queries
    };
  }

  /**
   * Private helper methods
   */
  private async executeWithTimeout<T>(
    queryFn: () => Promise<T>, 
    timeout?: number
  ): Promise<T> {
    if (!timeout) {
      return await queryFn();
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Query timeout after ${timeout}ms`));
      }, timeout);

      queryFn()
        .then(result => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch(error => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }

  private updateQueryMetrics(executionTime: number): void {
    this.metrics.queryCount++;
    
    // Update average execution time
    this.metrics.averageExecutionTime = (
      (this.metrics.averageExecutionTime * (this.metrics.queryCount - 1)) + executionTime
    ) / this.metrics.queryCount;

    // Check for slow query
    if (executionTime > this.config.optimization.slowQueryThreshold) {
      this.metrics.slowQueryCount++;
    }

    // Update connection utilization
    this.metrics.connectionUtilization = this.connectionStats.activeConnections / 
      this.config.pooling.maxConnections;

    // Update error rate
    this.metrics.errorRate = this.connectionStats.totalQueries > 0 ? 
      this.connectionStats.errors / this.connectionStats.totalQueries : 0;

    // Store query history for monitoring
    if (this.config.monitoring.enabled) {
      this.queryHistory.push({
        query: 'query', // Simplified for now
        duration: executionTime,
        timestamp: Date.now()
      });

      // Cleanup old entries
      const cutoff = Date.now() - this.config.monitoring.metricsRetention;
      this.queryHistory = this.queryHistory.filter(entry => entry.timestamp > cutoff);
    }
  }

  private updateCacheMetrics(hit: boolean): void {
    const cacheStats = this.cacheService.getStats();
    this.metrics.cacheHitRate = cacheStats.totalStats.overallHitRate;
  }

  private logSlowQuery(queryId: string, executionTime: number, cacheKey?: CacheKey): void {
    this.metrics.slowQueryCount++;
    
    logger.warn('DatabaseOptimizerService: Slow query detected', {
      queryId,
      executionTime,
      threshold: this.config.optimization.slowQueryThreshold,
      cacheKey: cacheKey ? `${cacheKey.type}:${cacheKey.identifier}` : undefined
    });
  }

  private generateCacheTags(cacheKey: CacheKey): string[] {
    const tags: string[] = [cacheKey.type];
    if (cacheKey.platform) {
      tags.push(cacheKey.platform);
    }
    return tags;
  }

  private groupOperations(operations: any[]): Map<string, any[]> {
    const grouped = new Map();
    
    for (const op of operations) {
      const key = `${op.model}:${op.operation}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key).push(op.data);
    }
    
    return grouped;
  }

  private async processBatch<T>(
    model: string, 
    operation: string, 
    data: any[], 
    timeout?: number
  ): Promise<T[]> {
    // This is a simplified implementation
    // In practice, you would use Prisma's batch operations
    const startTime = Date.now();
    
    try {
      let result: any;
      
      switch (operation) {
        case 'create':
          result = await (this.prisma as any)[model].createMany({
            data,
            skipDuplicates: true
          });
          break;
        case 'update':
          // Batch updates would require individual operations
          result = await Promise.all(
            data.map(item => (this.prisma as any)[model].update(item))
          );
          break;
        default:
          throw new Error(`Unsupported batch operation: ${operation}`);
      }
      
      const executionTime = Date.now() - startTime;
      logger.debug('DatabaseOptimizerService: Batch operation completed', {
        model,
        operation,
        count: data.length,
        executionTime
      });
      
      return result;
      
    } catch (error) {
      logger.error('DatabaseOptimizerService: Batch operation failed', {
        model,
        operation,
        count: data.length,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  private analyzeQuery(query: string): any {
    // Simplified query analysis
    const analysis = {
      hasWhere: query.toLowerCase().includes('where'),
      hasJoin: query.toLowerCase().includes('join'),
      hasOrderBy: query.toLowerCase().includes('order by'),
      hasGroupBy: query.toLowerCase().includes('group by'),
      tables: this.extractTables(query),
      columns: this.extractColumns(query)
    };
    
    return analysis;
  }

  private suggestIndexes(analysis: any): string[] {
    const indexes: string[] = [];
    
    // Suggest indexes based on WHERE clauses
    if (analysis.hasWhere) {
      for (const table of analysis.tables) {
        indexes.push(`CREATE INDEX idx_${table}_query ON ${table}(id, created_at)`);
      }
    }
    
    // Suggest composite indexes for JOINs
    if (analysis.hasJoin) {
      indexes.push('Consider composite indexes for JOIN columns');
    }
    
    return indexes;
  }

  private async getExecutionPlan(query: string, params?: any[]): Promise<any> {
    try {
      // This would be database-specific
      // For SQLite: EXPLAIN QUERY PLAN
      // For PostgreSQL: EXPLAIN ANALYZE
      return { plan: 'execution plan would go here' };
    } catch (error) {
      logger.warn('Failed to get execution plan', { error });
      return null;
    }
  }

  private generateOptimizedQuery(query: string, analysis: any): string {
    let optimized = query;
    
    // Add LIMIT if missing for potentially large result sets
    if (!query.toLowerCase().includes('limit') && 
        (query.toLowerCase().includes('select') && !query.toLowerCase().includes('count'))) {
      optimized += ' LIMIT 1000';
    }
    
    return optimized;
  }

  private estimateImprovement(analysis: any): number {
    let improvement = 0;
    
    if (analysis.hasWhere) improvement += 0.3;
    if (analysis.hasJoin) improvement += 0.5;
    if (analysis.hasOrderBy) improvement += 0.2;
    
    return Math.min(improvement, 0.8); // Max 80% improvement
  }

  private extractTables(query: string): string[] {
    // Simplified table extraction
    const matches = query.match(/from\s+(\w+)/gi);
    return matches ? matches.map(m => m.split(' ')[1].toLowerCase()) : [];
  }

  private extractColumns(query: string): string[] {
    // Simplified column extraction
    const matches = query.match(/select\s+(.*?)\s+from/gi);
    if (!matches) return [];
    
    const columnsStr = matches[0].replace(/select\s+/i, '').replace(/\s+from/i, '');
    return columnsStr.split(',').map(c => c.trim());
  }

  private startBatchProcessing(): void {
    if (!this.config.optimization.batchingEnabled) return;
    
    // Process batch queues every 100ms
    setInterval(() => {
      for (const [key, operations] of this.batchQueues.entries()) {
        if (operations.length > 0) {
          const batch = operations.splice(0, this.config.optimization.maxBatchSize);
          this.processBatchQueue(key, batch);
        }
      }
    }, 100);
  }

  private async processBatchQueue(key: string, operations: BatchOperation[]): Promise<void> {
    try {
      const [model, operation] = key.split(':');
      const data = operations.map(op => op.data);
      
      const results = await this.processBatch(model, operation, data);
      
      // Resolve all promises
      operations.forEach((op, index) => {
        op.resolve(results[index]);
      });
      
    } catch (error) {
      // Reject all promises
      operations.forEach(op => {
        op.reject(error instanceof Error ? error : new Error(String(error)));
      });
    }
  }

  private setupQueryMonitoring(): void {
    if (!this.config.monitoring.enabled) return;

    // Monitor Prisma query events
    this.prisma.$on('query' as never, (e: Prisma.QueryEvent) => {
      if (Math.random() <= this.config.monitoring.sampleRate) {
        this.updateQueryMetrics(e.duration);
        
        if (e.duration > this.config.optimization.slowQueryThreshold) {
          logger.warn('DatabaseOptimizerService: Slow query detected from Prisma', {
            query: e.query.substring(0, 200),
            duration: e.duration,
            params: e.params
          });
        }
      }
    });
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.cacheService.destroy();
    this.batchQueues.clear();
    this.queryHistory = [];
    
    logger.info('DatabaseOptimizerService: Destroyed and cleaned up resources');
  }
}