/**
 * Concurrent Processing Optimization Manager
 * Manages intelligent request batching, connection pooling, and resource optimization
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import {
  ConcurrencyConfiguration,
  ProcessingBatch,
  BatchStrategy,
  BatchingMetrics,
  CachePriority,
  QueueConfiguration,
  QueueItem,
  QueueMetrics,
  ResourceUsage,
} from './types';

interface ConnectionPool {
  host: string;
  connections: Connection[];
  activeCount: number;
  waitingQueue: QueueItem<any>[];
  lastActivity: number;
  stats: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
  };
}

interface Connection {
  id: string;
  host: string;
  active: boolean;
  created: number;
  lastUsed: number;
  requestCount: number;
  keepAlive: boolean;
}

interface ProcessingTask<T> {
  id: string;
  data: T;
  priority: CachePriority;
  category?: string;
  location?: string;
  estimatedDuration: number;
  maxRetries: number;
  currentRetries: number;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  processor: (data: T) => Promise<any>;
}

export class ConcurrencyManager extends EventEmitter {
  private config: ConcurrencyConfiguration;
  private queueConfig: QueueConfiguration;
  private connectionPools = new Map<string, ConnectionPool>();
  private processingQueues = new Map<CachePriority, QueueItem<any>[]>();
  private activeTasks = new Map<string, ProcessingTask<any>>();
  private batchProcessor?: NodeJS.Timeout;
  private metricsCollector?: NodeJS.Timeout;
  private circuitBreaker = new Map<string, CircuitBreakerState>();
  private destroyed = false;

  // Metrics
  private batchingMetrics: BatchingMetrics = {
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
  private queueMetrics: QueueMetrics = {
    sizes: { high: 0, medium: 0, low: 0 },
    throughput: { high: 0, medium: 0, low: 0 },
    latency: { high: 0, medium: 0, low: 0 },
    errors: { high: 0, medium: 0, low: 0 },
    overflowEvents: 0,
    totalProcessed: 0,
  };
  private resourceUsage: ResourceUsage = {
    memory: { used: 0, free: 0, total: 0, percentage: 0 },
    cpu: { usage: 0, load: [], cores: require('os').cpus().length },
    disk: { used: 0, free: 0, total: 0, percentage: 0 },
    network: { inbound: 0, outbound: 0, connections: 0 },
  };

  constructor(
    config: Partial<ConcurrencyConfiguration> = {},
    queueConfig: Partial<QueueConfiguration> = {}
  ) {
    super();

    this.config = this.buildConfiguration(config);
    this.queueConfig = this.buildQueueConfiguration(queueConfig);

    this.initializeQueues();
    this.startProcessing();
    this.startMetricsCollection();

    logger.info('ConcurrencyManager: Initialized', {
      maxConnections: this.config.connectionPool.maxConnections,
      batchingEnabled: this.config.batching.enabled,
      queuePriorities: Object.keys(this.queueConfig.priorities),
    });
  }

  /**
   * Add task to processing queue with intelligent batching
   */
  async queueTask<T>(
    data: T,
    processor: (data: T) => Promise<any>,
    options: {
      priority?: CachePriority;
      category?: string;
      location?: string;
      timeout?: number;
      retries?: number;
    } = {}
  ): Promise<string> {
    const taskId = this.generateTaskId();
    const priority = options.priority || 'medium';

    const task: ProcessingTask<T> = {
      id: taskId,
      data,
      priority,
      category: options.category,
      location: options.location,
      estimatedDuration: this.estimateProcessingDuration(
        data,
        options.category
      ),
      maxRetries: options.retries || this.queueConfig.processing.retryAttempts,
      currentRetries: 0,
      createdAt: Date.now(),
      processor,
    };

    // Check if batching is beneficial
    if (this.config.batching.enabled && this.shouldBatch(task)) {
      await this.addToBatch(task);
    } else {
      await this.addToQueue(task);
    }

    this.emit('task_queued', { taskId, priority, category: options.category });

    return taskId;
  }

  /**
   * Process batch of similar tasks together
   */
  async processBatch<T>(
    items: T[],
    processor: (batch: T[]) => Promise<any[]>,
    strategy: BatchStrategy = 'mixed_optimization'
  ): Promise<string> {
    const batchId = this.generateBatchId();

    const batch: ProcessingBatch<T> = {
      id: batchId,
      items,
      priority: this.determineBatchPriority(items),
      strategy,
      createdAt: Date.now(),
      estimatedProcessingTime: this.estimateBatchProcessingTime(
        items,
        strategy
      ),
      metadata: {
        retryCount: 0,
      },
    };

    // Group by strategy
    const optimizedBatch = await this.optimizeBatch(batch);

    this.emit('batch_created', {
      batchId,
      itemCount: items.length,
      strategy,
      estimatedTime: batch.estimatedProcessingTime,
    });

    // Process the batch
    try {
      const results = await this.executeBatch(optimizedBatch, processor);

      this.batchingMetrics.totalBatches++;
      this.batchingMetrics.averageBatchSize =
        (this.batchingMetrics.averageBatchSize *
          (this.batchingMetrics.totalBatches - 1) +
          items.length) /
        this.batchingMetrics.totalBatches;

      this.emit('batch_completed', { batchId, results: results.length });

      return batchId;
    } catch (error) {
      this.emit('batch_failed', {
        batchId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get or create connection pool for host
   */
  async getConnection(host: string): Promise<Connection> {
    if (!this.connectionPools.has(host)) {
      await this.createConnectionPool(host);
    }

    const pool = this.connectionPools.get(host)!;

    // Check circuit breaker
    if (this.isCircuitBreakerOpen(host)) {
      throw new Error(`Circuit breaker is open for host: ${host}`);
    }

    // Find available connection or create new one
    let connection = pool.connections.find(conn => !conn.active);

    if (
      !connection &&
      pool.connections.length < this.config.connectionPool.maxConnections
    ) {
      connection = await this.createConnection(host, pool);
    }

    if (!connection) {
      // Wait for available connection
      connection = await this.waitForConnection(host);
    }

    connection.active = true;
    connection.lastUsed = Date.now();
    pool.activeCount++;
    pool.lastActivity = Date.now();

    return connection;
  }

  /**
   * Release connection back to pool
   */
  releaseConnection(connection: Connection, success: boolean = true): void {
    const pool = this.connectionPools.get(connection.host);
    if (!pool) return;

    connection.active = false;
    connection.requestCount++;
    pool.activeCount--;

    // Update stats
    pool.stats.totalRequests++;
    if (success) {
      pool.stats.successfulRequests++;
      this.updateCircuitBreaker(connection.host, true);
    } else {
      pool.stats.failedRequests++;
      this.updateCircuitBreaker(connection.host, false);
    }

    // Check if connection should be closed
    if (
      !connection.keepAlive ||
      connection.requestCount > 1000 ||
      Date.now() - connection.created > 3600000
    ) {
      // 1 hour
      this.closeConnection(connection);
    }

    this.emit('connection_released', {
      connectionId: connection.id,
      host: connection.host,
      success,
    });
  }

  /**
   * Get current processing metrics
   */
  getMetrics(): {
    batching: BatchingMetrics;
    queues: QueueMetrics;
    connections: Record<string, any>;
    circuitBreakers: Record<string, any>;
    resources: ResourceUsage;
  } {
    return {
      batching: { ...this.batchingMetrics },
      queues: { ...this.queueMetrics },
      connections: this.getConnectionMetrics(),
      circuitBreakers: this.getCircuitBreakerMetrics(),
      resources: { ...this.resourceUsage },
    };
  }

  /**
   * Optimize processing based on current metrics
   */
  async optimizeProcessing(): Promise<void> {
    const metrics = this.getMetrics();

    // Adjust batch sizes based on performance
    if (metrics.batching.averageProcessingTime > 10000) {
      // 10 seconds
      this.config.batching.maxBatchSize = Math.max(
        10,
        this.config.batching.maxBatchSize - 5
      );
      logger.info(
        'ConcurrencyManager: Reduced batch size due to high processing time'
      );
    } else if (metrics.batching.averageProcessingTime < 2000) {
      // 2 seconds
      this.config.batching.maxBatchSize = Math.min(
        100,
        this.config.batching.maxBatchSize + 5
      );
      logger.info(
        'ConcurrencyManager: Increased batch size due to low processing time'
      );
    }

    // Adjust connection pool sizes based on utilization
    for (const [host, pool] of this.connectionPools) {
      const utilization = pool.activeCount / pool.connections.length;

      if (
        utilization > 0.9 &&
        pool.connections.length < this.config.connectionPool.maxConnections
      ) {
        await this.expandConnectionPool(host);
      } else if (utilization < 0.3 && pool.connections.length > 5) {
        await this.shrinkConnectionPool(host);
      }
    }

    // Check memory usage and adjust accordingly
    if (this.resourceUsage.memory.percentage > 85) {
      await this.performMemoryOptimization();
    }

    this.emit('optimization_completed', { timestamp: Date.now() });
  }

  /**
   * Get health status of concurrency system
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'overloaded';
    issues: string[];
    recommendations: string[];
    metrics: {
      queueUtilization: number;
      connectionUtilization: number;
      errorRate: number;
      averageResponseTime: number;
    };
  } {
    const metrics = this.getMetrics();
    const issues: string[] = [];
    const recommendations: string[] = [];
    let status: 'healthy' | 'degraded' | 'overloaded' = 'healthy';

    // Check queue sizes
    const totalQueueSize = Object.values(metrics.queues.sizes).reduce(
      (sum, size) => sum + size,
      0
    );
    const maxQueueSize =
      this.config.queues.high.maxSize +
      this.config.queues.medium.maxSize +
      this.config.queues.low.maxSize;
    const queueUtilization = totalQueueSize / maxQueueSize;

    if (queueUtilization > 0.8) {
      issues.push('High queue utilization');
      recommendations.push('Increase processing concurrency or queue sizes');
      status = queueUtilization > 0.95 ? 'overloaded' : 'degraded';
    }

    // Check connection utilization
    let totalConnections = 0;
    let activeConnections = 0;
    for (const pool of this.connectionPools.values()) {
      totalConnections += pool.connections.length;
      activeConnections += pool.activeCount;
    }
    const connectionUtilization =
      totalConnections > 0 ? activeConnections / totalConnections : 0;

    if (connectionUtilization > 0.9) {
      issues.push('High connection utilization');
      recommendations.push('Increase connection pool sizes');
      status = 'degraded';
    }

    // Check error rate
    const totalRequests = Object.values(metrics.queues.throughput).reduce(
      (sum, rate) => sum + rate,
      0
    );
    const totalErrors = Object.values(metrics.queues.errors).reduce(
      (sum, count) => sum + count,
      0
    );
    const errorRate = totalRequests > 0 ? totalErrors / totalRequests : 0;

    if (errorRate > 0.1) {
      issues.push('High error rate detected');
      recommendations.push(
        'Review error patterns and implement better retry logic'
      );
      status = errorRate > 0.2 ? 'overloaded' : 'degraded';
    }

    return {
      status,
      issues,
      recommendations,
      metrics: {
        queueUtilization,
        connectionUtilization,
        errorRate,
        averageResponseTime: metrics.batching.averageProcessingTime,
      },
    };
  }

  /**
   * Cleanup and destroy concurrency manager
   */
  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;

    // Clear intervals
    if (this.batchProcessor) {
      clearInterval(this.batchProcessor);
    }
    if (this.metricsCollector) {
      clearInterval(this.metricsCollector);
    }

    // Close all connections
    for (const pool of this.connectionPools.values()) {
      for (const connection of pool.connections) {
        this.closeConnection(connection);
      }
    }

    // Clear queues
    this.processingQueues.clear();
    this.activeTasks.clear();
    this.connectionPools.clear();

    this.removeAllListeners();

    logger.info('ConcurrencyManager: Destroyed and cleaned up resources');
  }

  /**
   * Private helper methods
   */
  private buildConfiguration(
    config: Partial<ConcurrencyConfiguration>
  ): ConcurrencyConfiguration {
    return {
      batching: {
        enabled: true,
        maxBatchSize: 25,
        minBatchSize: 5,
        batchTimeout: 5000, // 5 seconds
        strategy: 'mixed',
        ...config.batching,
      },
      connectionPool: {
        maxConnections: 10,
        maxConnectionsPerHost: 5,
        connectionTimeout: 30000,
        keepAlive: true,
        keepAliveTimeout: 30000,
        reuseConnections: true,
        ...config.connectionPool,
      },
      queues: {
        high: { maxSize: 1000, timeout: 30000 },
        medium: { maxSize: 5000, timeout: 60000 },
        low: { maxSize: 10000, timeout: 120000 },
        ...config.queues,
      },
      resources: {
        maxMemoryMB: 1024,
        maxConcurrentRequests: 50,
        maxRequestsPerSecond: 10,
        cpuThrottleThreshold: 80,
        ...config.resources,
      },
      circuitBreaker: {
        enabled: true,
        failureThreshold: 5,
        timeoutMs: 60000,
        resetTimeoutMs: 30000,
        ...config.circuitBreaker,
      },
    };
  }

  private buildQueueConfiguration(
    config: Partial<QueueConfiguration>
  ): QueueConfiguration {
    return {
      priorities: {
        high: { weight: 3, timeout: 30000 },
        medium: { weight: 2, timeout: 60000 },
        low: { weight: 1, timeout: 120000 },
        ...config.priorities,
      },
      processing: {
        concurrency: 5,
        batchSize: 10,
        retryAttempts: 3,
        retryDelay: 1000,
        ...config.processing,
      },
      overflow: {
        strategy: 'priority_drop',
        maxSize: 50000,
        ...config.overflow,
      },
    };
  }

  private initializeQueues(): void {
    this.processingQueues.set('high', []);
    this.processingQueues.set('medium', []);
    this.processingQueues.set('low', []);
  }

  private startProcessing(): void {
    this.batchProcessor = setInterval(async () => {
      if (!this.destroyed) {
        await this.processQueues();
      }
    }, 1000);
  }

  private startMetricsCollection(): void {
    this.metricsCollector = setInterval(() => {
      if (!this.destroyed) {
        this.collectMetrics();
      }
    }, 5000);
  }

  private async processQueues(): Promise<void> {
    const priorities: CachePriority[] = ['high', 'medium', 'low'];

    for (const priority of priorities) {
      const queue = this.processingQueues.get(priority);
      if (!queue || queue.length === 0) continue;

      const concurrency = this.getConcurrencyForPriority(priority);
      const activeTasks = Array.from(this.activeTasks.values()).filter(
        task => task.priority === priority
      ).length;

      if (activeTasks < concurrency) {
        const tasksToProcess = Math.min(
          concurrency - activeTasks,
          queue.length
        );

        for (let i = 0; i < tasksToProcess; i++) {
          const queueItem = queue.shift();
          if (queueItem) {
            this.processTask(queueItem);
          }
        }
      }
    }
  }

  private async processTask<T>(queueItem: QueueItem<T>): Promise<void> {
    const task: ProcessingTask<T> = queueItem.data as ProcessingTask<T>;
    task.startedAt = Date.now();
    this.activeTasks.set(task.id, task);

    try {
      const result = await task.processor(task.data);

      task.completedAt = Date.now();
      const duration = task.completedAt - task.startedAt!;

      this.updateProcessingMetrics(task, duration, true);

      if (queueItem.callback) {
        queueItem.callback(undefined, result);
      }

      this.emit('task_completed', {
        taskId: task.id,
        duration,
        priority: task.priority,
      });
    } catch (error) {
      task.currentRetries++;

      if (task.currentRetries < task.maxRetries) {
        // Retry the task
        setTimeout(() => {
          this.addToQueue(task);
        }, this.queueConfig.processing.retryDelay * task.currentRetries);
      } else {
        this.updateProcessingMetrics(task, Date.now() - task.startedAt!, false);

        if (queueItem.callback) {
          queueItem.callback(
            error instanceof Error ? error : new Error(String(error))
          );
        }

        this.emit('task_failed', {
          taskId: task.id,
          error: error instanceof Error ? error.message : String(error),
          retries: task.currentRetries,
        });
      }
    } finally {
      this.activeTasks.delete(task.id);
    }
  }

  private shouldBatch<T>(task: ProcessingTask<T>): boolean {
    if (!this.config.batching.enabled) return false;

    // Check if there are similar tasks waiting
    const queue = this.processingQueues.get(task.priority);
    if (!queue) return false;

    const similarTasks = queue.filter(item => {
      const otherTask = item.data as ProcessingTask<any>;
      return (
        otherTask.category === task.category ||
        otherTask.location === task.location
      );
    });

    return similarTasks.length >= this.config.batching.minBatchSize;
  }

  private async addToBatch<T>(task: ProcessingTask<T>): Promise<void> {
    // Implementation would group similar tasks into batches
    // For now, fall back to regular queue processing
    await this.addToQueue(task);
  }

  private async addToQueue<T>(task: ProcessingTask<T>): Promise<void> {
    const queue = this.processingQueues.get(task.priority);
    if (!queue) return;

    const queueItem: QueueItem<ProcessingTask<T>> = {
      id: task.id,
      data: task,
      priority: task.priority,
      createdAt: task.createdAt,
      attempts: task.currentRetries,
      maxAttempts: task.maxRetries,
      timeout:
        this.queueConfig.priorities[
          task.priority as keyof typeof this.queueConfig.priorities
        ]?.timeout || 30000,
    };

    queue.push(queueItem);
    const priorityKey = task.priority as keyof QueueMetrics['sizes'];
    if (this.queueMetrics.sizes[priorityKey] !== undefined) {
      this.queueMetrics.sizes[priorityKey]++;
    }
  }

  private async createConnectionPool(host: string): Promise<void> {
    const pool: ConnectionPool = {
      host,
      connections: [],
      activeCount: 0,
      waitingQueue: [],
      lastActivity: Date.now(),
      stats: {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        averageResponseTime: 0,
      },
    };

    // Create initial connections
    const initialConnections = Math.min(
      2,
      this.config.connectionPool.maxConnectionsPerHost
    );
    for (let i = 0; i < initialConnections; i++) {
      await this.createConnection(host, pool);
    }

    this.connectionPools.set(host, pool);
  }

  private async createConnection(
    host: string,
    pool: ConnectionPool
  ): Promise<Connection> {
    const connection: Connection = {
      id: `${host}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      host,
      active: false,
      created: Date.now(),
      lastUsed: Date.now(),
      requestCount: 0,
      keepAlive: this.config.connectionPool.keepAlive,
    };

    pool.connections.push(connection);
    return connection;
  }

  private async waitForConnection(host: string): Promise<Connection> {
    return new Promise((resolve, reject) => {
      const pool = this.connectionPools.get(host);
      if (!pool) {
        return reject(new Error(`No pool found for host: ${host}`));
      }

      const timeout = setTimeout(() => {
        reject(new Error(`Connection timeout for host: ${host}`));
      }, this.config.connectionPool.connectionTimeout);

      const checkConnection = () => {
        const availableConnection = pool.connections.find(conn => !conn.active);
        if (availableConnection) {
          clearTimeout(timeout);
          resolve(availableConnection);
        } else {
          setTimeout(checkConnection, 100);
        }
      };

      checkConnection();
    });
  }

  private closeConnection(connection: Connection): void {
    const pool = this.connectionPools.get(connection.host);
    if (!pool) return;

    const index = pool.connections.indexOf(connection);
    if (index > -1) {
      pool.connections.splice(index, 1);
    }
  }

  private getConcurrencyForPriority(priority: CachePriority): number {
    const baseLimit = this.queueConfig.processing.concurrency;
    switch (priority) {
      case 'high':
        return Math.ceil(baseLimit * 0.5);
      case 'medium':
        return Math.ceil(baseLimit * 0.3);
      case 'low':
        return Math.ceil(baseLimit * 0.2);
      default:
        return 1;
    }
  }

  private updateProcessingMetrics<T>(
    task: ProcessingTask<T>,
    duration: number,
    success: boolean
  ): void {
    if (task.category) {
      this.batchingMetrics.categoryGroups[task.category] =
        (this.batchingMetrics.categoryGroups[task.category] || 0) + 1;
    }

    if (task.location) {
      this.batchingMetrics.locationGroups[task.location] =
        (this.batchingMetrics.locationGroups[task.location] || 0) + 1;
    }

    this.batchingMetrics.priorityDistribution[task.priority]++;

    // Update average processing time
    const currentAvg = this.batchingMetrics.averageProcessingTime;
    const totalProcessed = this.queueMetrics.totalProcessed + 1;
    this.batchingMetrics.averageProcessingTime =
      (currentAvg * this.queueMetrics.totalProcessed + duration) /
      totalProcessed;

    this.queueMetrics.totalProcessed++;

    const priorityKey = task.priority as keyof QueueMetrics['throughput'];
    if (success) {
      if (this.queueMetrics.throughput[priorityKey] !== undefined) {
        this.queueMetrics.throughput[priorityKey]++;
      }
    } else {
      if (this.queueMetrics.errors[priorityKey] !== undefined) {
        this.queueMetrics.errors[priorityKey]++;
      }
    }
  }

  private collectMetrics(): void {
    // Update queue sizes
    for (const [priority, queue] of this.processingQueues) {
      this.queueMetrics.sizes[
        priority as keyof typeof this.queueMetrics.sizes
      ] = queue.length;
    }

    // Update resource usage
    const memUsage = process.memoryUsage();
    this.resourceUsage.memory = {
      used: memUsage.heapUsed,
      free: memUsage.heapTotal - memUsage.heapUsed,
      total: memUsage.heapTotal,
      percentage: (memUsage.heapUsed / memUsage.heapTotal) * 100,
    };

    // Update network connections
    this.resourceUsage.network.connections = Array.from(
      this.connectionPools.values()
    ).reduce((total, pool) => total + pool.activeCount, 0);
  }

  private isCircuitBreakerOpen(host: string): boolean {
    if (!this.config.circuitBreaker.enabled) return false;

    const breaker = this.circuitBreaker.get(host);
    if (!breaker) return false;

    return (
      breaker.state === 'open' &&
      Date.now() - breaker.lastFailureTime <
        this.config.circuitBreaker.resetTimeoutMs
    );
  }

  private updateCircuitBreaker(host: string, success: boolean): void {
    if (!this.config.circuitBreaker.enabled) return;

    let breaker = this.circuitBreaker.get(host);
    if (!breaker) {
      breaker = {
        state: 'closed',
        failureCount: 0,
        lastFailureTime: 0,
        successCount: 0,
      };
      this.circuitBreaker.set(host, breaker);
    }

    if (success) {
      breaker.successCount++;
      if (breaker.state === 'half-open' && breaker.successCount >= 3) {
        breaker.state = 'closed';
        breaker.failureCount = 0;
      }
    } else {
      breaker.failureCount++;
      breaker.lastFailureTime = Date.now();

      if (breaker.failureCount >= this.config.circuitBreaker.failureThreshold) {
        breaker.state = 'open';
      }
    }
  }

  private getConnectionMetrics(): Record<string, any> {
    const metrics: Record<string, any> = {};

    for (const [host, pool] of this.connectionPools) {
      metrics[host] = {
        totalConnections: pool.connections.length,
        activeConnections: pool.activeCount,
        stats: pool.stats,
        lastActivity: pool.lastActivity,
      };
    }

    return metrics;
  }

  private getCircuitBreakerMetrics(): Record<string, any> {
    const metrics: Record<string, any> = {};

    for (const [host, breaker] of this.circuitBreaker) {
      metrics[host] = {
        state: breaker.state,
        failureCount: breaker.failureCount,
        successCount: breaker.successCount,
        lastFailureTime: breaker.lastFailureTime,
      };
    }

    return metrics;
  }

  private async expandConnectionPool(_host: string): Promise<void> {
    const pool = this.connectionPools.get(_host);
    if (
      !pool ||
      pool.connections.length >=
        this.config.connectionPool.maxConnectionsPerHost
    ) {
      return;
    }

    await this.createConnection(_host, pool);
    logger.debug('ConcurrencyManager: Expanded connection pool', {
      size: pool.connections.length,
    });
  }

  private async shrinkConnectionPool(host: string): Promise<void> {
    const pool = this.connectionPools.get(host);
    if (!pool || pool.connections.length <= 2) {
      return;
    }

    const idleConnection = pool.connections.find(
      conn => !conn.active && Date.now() - conn.lastUsed > 300000 // 5 minutes
    );

    if (idleConnection) {
      this.closeConnection(idleConnection);
      logger.debug('ConcurrencyManager: Shrunk connection pool', {
        size: pool.connections.length,
      });
    }
  }

  private async performMemoryOptimization(): Promise<void> {
    // Clear inactive connections
    for (const [host, pool] of this.connectionPools) {
      const idleConnections = pool.connections.filter(
        conn => !conn.active && Date.now() - conn.lastUsed > 300000
      );

      idleConnections.forEach(conn => this.closeConnection(conn));
    }

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }

    this.emit('memory_optimization_completed', {
      memoryUsage: process.memoryUsage(),
    });
  }

  private generateTaskId(): string {
    return `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateBatchId(): string {
    return `batch-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private estimateProcessingDuration<T>(data: T, category?: string): number {
    // Base estimate on data type and category
    let baseTime = 1000; // 1 second default

    if (category) {
      switch (category) {
        case 'google':
          baseTime = 2000;
          break;
        case 'yelp':
          baseTime = 3000;
          break;
        case 'validation':
          baseTime = 500;
          break;
        default:
          baseTime = 1500;
          break;
      }
    }

    // Adjust for data size (rough estimate)
    const dataSize = JSON.stringify(data).length;
    const sizeMultiplier = Math.max(1, dataSize / 1000);

    return Math.round(baseTime * sizeMultiplier);
  }

  private determineBatchPriority<T>(items: T[]): CachePriority {
    // Simple heuristic - could be made more sophisticated
    if (items.length < 10) return 'high';
    if (items.length < 50) return 'medium';
    return 'low';
  }

  private estimateBatchProcessingTime<T>(
    items: T[],
    strategy: BatchStrategy
  ): number {
    const baseTimePerItem = 2000; // 2 seconds per item
    const batchOverhead = 5000; // 5 seconds overhead

    let efficiency = 1.0;
    switch (strategy) {
      case 'location_based':
        efficiency = 0.7;
        break;
      case 'category_based':
        efficiency = 0.8;
        break;
      case 'priority_based':
        efficiency = 0.6;
        break;
      case 'mixed_optimization':
        efficiency = 0.75;
        break;
    }

    return Math.round(
      baseTimePerItem * items.length * efficiency + batchOverhead
    );
  }

  private async optimizeBatch<T>(
    batch: ProcessingBatch<T>
  ): Promise<ProcessingBatch<T>> {
    // Implement batch optimization based on strategy
    // For now, return the batch as-is
    return batch;
  }

  private async executeBatch<T>(
    batch: ProcessingBatch<T>,
    processor: (batch: T[]) => Promise<any[]>
  ): Promise<any[]> {
    const startTime = Date.now();

    try {
      const results = await processor(batch.items);
      const duration = Date.now() - startTime;

      this.batchingMetrics.averageProcessingTime =
        (this.batchingMetrics.averageProcessingTime + duration) / 2;

      return results;
    } catch (error) {
      batch.metadata.retryCount++;

      if (batch.metadata.retryCount < 3) {
        // Retry the batch
        await new Promise(resolve =>
          setTimeout(resolve, 2000 * batch.metadata.retryCount)
        );
        return this.executeBatch(batch, processor);
      }

      throw error;
    }
  }
}

interface CircuitBreakerState {
  state: 'open' | 'closed' | 'half-open';
  failureCount: number;
  lastFailureTime: number;
  successCount: number;
}
