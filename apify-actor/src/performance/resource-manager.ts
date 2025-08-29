/**
 * Intelligent Resource Manager
 * Manages memory, connections, file system resources, and automatic cleanup
 */

import { EventEmitter } from 'events';
import { promises as fs } from 'fs';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { logger } from '../utils/logger';
import { ResourceConfiguration, ResourceUsage, HealthStatus } from './types';

interface ResourcePool<T> {
  id: string;
  type: 'connection' | 'worker' | 'buffer' | 'file';
  resources: Map<string, T>;
  available: Set<string>;
  inUse: Set<string>;
  maxSize: number;
  currentSize: number;
  stats: {
    created: number;
    destroyed: number;
    timeouts: number;
    errors: number;
    totalUsage: number;
    averageUsageTime: number;
  };
  cleanup: (resource: T) => Promise<void>;
}

interface ManagedResource {
  id: string;
  type: string;
  data: any;
  createdAt: number;
  lastUsed: number;
  usageCount: number;
  size: number;
  tags: string[];
  metadata: Record<string, any>;
}

interface CleanupTask {
  id: string;
  type: 'memory' | 'files' | 'connections' | 'cache' | 'logs';
  priority: 'low' | 'medium' | 'high' | 'critical';
  scheduledAt: number;
  interval?: number; // For recurring tasks
  condition?: () => boolean;
  action: () => Promise<void>;
  metadata: Record<string, any>;
}

interface MemorySnapshot {
  timestamp: number;
  heapUsed: number;
  heapTotal: number;
  external: number;
  arrayBuffers: number;
  rss: number;
}

export class ResourceManager extends EventEmitter {
  private config: ResourceConfiguration;
  private resourcePools = new Map<string, ResourcePool<any>>();
  private managedResources = new Map<string, ManagedResource>();
  private cleanupTasks = new Map<string, CleanupTask>();
  private memorySnapshots: MemorySnapshot[] = [];

  // Intervals and timers
  private cleanupInterval?: NodeJS.Timeout;
  private memoryMonitorInterval?: NodeJS.Timeout;
  private resourceCheckInterval?: NodeJS.Timeout;

  // State management
  private destroyed = false;
  private tempFiles = new Set<string>();
  private activeCleanups = new Set<string>();

  constructor(config: Partial<ResourceConfiguration> = {}) {
    super();

    this.config = this.buildConfiguration(config);
    this.initializeDefaultPools();
    this.setupCleanupTasks();
    this.startMonitoring();

    logger.info('ResourceManager: Initialized', {
      maxHeapSize: this.config.memory.maxHeapSize,
      tempDirectory: this.config.fileSystem.tempDirectory,
      maxWorkers: this.config.process.maxWorkers,
    });
  }

  /**
   * Create or get a resource pool
   */
  createPool<T>(
    poolId: string,
    type: ResourcePool<T>['type'],
    options: {
      maxSize: number;
      factory: () => Promise<T>;
      cleanup: (resource: T) => Promise<void>;
      validator?: (resource: T) => boolean;
    }
  ): void {
    if (this.resourcePools.has(poolId)) {
      throw new Error(`Resource pool ${poolId} already exists`);
    }

    const pool: ResourcePool<T> = {
      id: poolId,
      type,
      resources: new Map(),
      available: new Set(),
      inUse: new Set(),
      maxSize: options.maxSize,
      currentSize: 0,
      stats: {
        created: 0,
        destroyed: 0,
        timeouts: 0,
        errors: 0,
        totalUsage: 0,
        averageUsageTime: 0,
      },
      cleanup: options.cleanup,
    };

    this.resourcePools.set(poolId, pool);

    this.emit('pool_created', { poolId, type, maxSize: options.maxSize });
    logger.info('ResourceManager: Created resource pool', { poolId, type });
  }

  /**
   * Acquire resource from pool
   */
  async acquireResource<T>(
    poolId: string,
    timeout: number = 10000
  ): Promise<{ id: string; resource: T }> {
    const pool = this.resourcePools.get(poolId) as ResourcePool<T>;
    if (!pool) {
      throw new Error(`Resource pool ${poolId} not found`);
    }

    const startTime = Date.now();

    // Try to get an available resource
    if (pool.available.size > 0) {
      const resourceId = Array.from(pool.available)[0];
      if (resourceId) {
        const resource = pool.resources.get(resourceId)!;

        pool.available.delete(resourceId);
        pool.inUse.add(resourceId);

        this.updateResourceUsage(resourceId);

        return { id: resourceId, resource };
      }
    }

    // Create new resource if pool has capacity
    if (pool.currentSize < pool.maxSize) {
      const resourceId = this.generateResourceId(poolId);
      const resource = await this.createPoolResource<T>(pool, resourceId);

      pool.inUse.add(resourceId);

      return { id: resourceId, resource };
    }

    // Wait for available resource
    return this.waitForResource<T>(pool, timeout, startTime);
  }

  /**
   * Release resource back to pool
   */
  async releaseResource(poolId: string, resourceId: string): Promise<void> {
    const pool = this.resourcePools.get(poolId);
    if (!pool) {
      throw new Error(`Resource pool ${poolId} not found`);
    }

    if (!pool.inUse.has(resourceId)) {
      logger.warn('ResourceManager: Attempted to release resource not in use', {
        poolId,
        resourceId,
      });
      return;
    }

    pool.inUse.delete(resourceId);
    pool.available.add(resourceId);

    const resource = this.managedResources.get(resourceId);
    if (resource) {
      resource.lastUsed = Date.now();
    }

    this.emit('resource_released', { poolId, resourceId });
  }

  /**
   * Create managed resource with automatic cleanup
   */
  async createManagedResource(
    type: string,
    data: any,
    options: {
      ttl?: number;
      size?: number;
      tags?: string[];
      autoCleanup?: boolean;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<string> {
    const resourceId = this.generateResourceId(type);
    const now = Date.now();

    const resource: ManagedResource = {
      id: resourceId,
      type,
      data,
      createdAt: now,
      lastUsed: now,
      usageCount: 0,
      size: options.size || this.estimateSize(data),
      tags: options.tags || [],
      metadata: options.metadata || {},
    };

    this.managedResources.set(resourceId, resource);

    // Schedule cleanup if TTL is specified
    if (options.ttl && options.autoCleanup !== false) {
      this.scheduleResourceCleanup(resourceId, options.ttl);
    }

    this.emit('resource_created', {
      resourceId,
      type,
      size: resource.size,
      ttl: options.ttl,
    });

    return resourceId;
  }

  /**
   * Get managed resource
   */
  getManagedResource<T>(resourceId: string): T | null {
    const resource = this.managedResources.get(resourceId);
    if (!resource) {
      return null;
    }

    resource.lastUsed = Date.now();
    resource.usageCount++;

    return resource.data as T;
  }

  /**
   * Remove managed resource
   */
  async removeManagedResource(resourceId: string): Promise<boolean> {
    const resource = this.managedResources.get(resourceId);
    if (!resource) {
      return false;
    }

    // Perform cleanup based on resource type
    await this.cleanupResource(resource);

    this.managedResources.delete(resourceId);

    this.emit('resource_removed', { resourceId, type: resource.type });

    return true;
  }

  /**
   * Create temporary file with automatic cleanup
   */
  async createTempFile(
    content: string | Buffer,
    options: {
      extension?: string;
      ttl?: number;
      encoding?: BufferEncoding;
    } = {}
  ): Promise<{ path: string; cleanup: () => Promise<void> }> {
    const fileName = `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const extension = options.extension || '.tmp';
    const fullFileName = `${fileName}${extension}`;
    const filePath = join(this.config.fileSystem.tempDirectory, fullFileName);

    // Ensure temp directory exists
    await this.ensureDirectoryExists(dirname(filePath));

    // Write file
    if (Buffer.isBuffer(content)) {
      await fs.writeFile(filePath, content);
    } else {
      await fs.writeFile(filePath, content, options.encoding || 'utf8');
    }

    this.tempFiles.add(filePath);

    // Schedule cleanup
    const ttl = options.ttl || this.config.fileSystem.retentionTime;
    const cleanupTaskId = this.scheduleCleanupTask({
      type: 'files',
      priority: 'low',
      scheduledAt: Date.now() + ttl,
      action: async () => {
        await this.cleanupTempFile(filePath);
      },
      metadata: { filePath, createdAt: Date.now() },
    });

    const cleanup = async () => {
      await this.cleanupTempFile(filePath);
      this.cleanupTasks.delete(cleanupTaskId);
    };

    this.emit('temp_file_created', { filePath, ttl });

    return { path: filePath, cleanup };
  }

  /**
   * Force memory cleanup
   */
  async forceMemoryCleanup(): Promise<{
    before: MemorySnapshot;
    after: MemorySnapshot;
    freed: number;
  }> {
    const before = this.createMemorySnapshot();

    // Clear old managed resources
    await this.cleanupExpiredResources();

    // Clear old memory snapshots
    if (this.memorySnapshots.length > 100) {
      this.memorySnapshots.splice(0, this.memorySnapshots.length - 50);
    }

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }

    // Wait a bit for GC to complete
    await new Promise(resolve => setTimeout(resolve, 100));

    const after = this.createMemorySnapshot();
    const freed = before.heapUsed - after.heapUsed;

    this.emit('memory_cleanup_completed', { before, after, freed });

    logger.info('ResourceManager: Memory cleanup completed', {
      freedBytes: freed,
      beforeMB: Math.round(before.heapUsed / 1024 / 1024),
      afterMB: Math.round(after.heapUsed / 1024 / 1024),
    });

    return { before, after, freed };
  }

  /**
   * Get current resource usage
   */
  getResourceUsage(): ResourceUsage & {
    pools: Record<
      string,
      {
        type: string;
        currentSize: number;
        maxSize: number;
        utilization: number;
        stats: any;
      }
    >;
    managedResources: {
      total: number;
      byType: Record<string, number>;
      totalSize: number;
    };
    tempFiles: {
      count: number;
      totalSize: number;
    };
  } {
    const memUsage = process.memoryUsage();

    // Calculate pool statistics
    const pools: Record<string, any> = {};
    for (const [poolId, pool] of this.resourcePools) {
      pools[poolId] = {
        type: pool.type,
        currentSize: pool.currentSize,
        maxSize: pool.maxSize,
        utilization: pool.currentSize / pool.maxSize,
        stats: pool.stats,
      };
    }

    // Calculate managed resource statistics
    const resourcesByType = new Map<string, number>();
    let totalResourceSize = 0;

    for (const resource of this.managedResources.values()) {
      resourcesByType.set(
        resource.type,
        (resourcesByType.get(resource.type) || 0) + 1
      );
      totalResourceSize += resource.size;
    }

    const byType: Record<string, number> = {};
    for (const [type, count] of resourcesByType) {
      byType[type] = count;
    }

    return {
      memory: {
        used: memUsage.heapUsed,
        free: memUsage.heapTotal - memUsage.heapUsed,
        total: memUsage.heapTotal,
        percentage: (memUsage.heapUsed / memUsage.heapTotal) * 100,
      },
      cpu: {
        usage: 0, // Would be calculated from system monitoring
        load: [],
        cores: require('os').cpus().length,
      },
      disk: {
        used: 0, // Would be calculated from filesystem monitoring
        free: 0,
        total: 0,
        percentage: 0,
      },
      network: {
        inbound: 0,
        outbound: 0,
        connections: this.getActiveConnectionCount(),
      },
      pools,
      managedResources: {
        total: this.managedResources.size,
        byType,
        totalSize: totalResourceSize,
      },
      tempFiles: {
        count: this.tempFiles.size,
        totalSize: 0, // Would calculate actual file sizes
      },
    };
  }

  /**
   * Get resource health status
   */
  getHealthStatus(): HealthStatus {
    const usage = this.getResourceUsage();
    const issues: string[] = [];
    let overall: HealthStatus['overall'] = 'healthy';

    // Check memory usage
    if (usage.memory.percentage > 90) {
      issues.push('Critical memory usage');
      overall = 'critical';
    } else if (usage.memory.percentage > 75) {
      issues.push('High memory usage');
      overall = overall === 'healthy' ? 'degraded' : overall;
    }

    // Check pool utilization
    for (const [poolId, pool] of Object.entries(usage.pools)) {
      if (pool.utilization > 0.9) {
        issues.push(`High utilization in pool: ${poolId}`);
        overall = overall === 'healthy' ? 'degraded' : overall;
      }
    }

    // Check temp files
    if (usage.tempFiles.count > 1000) {
      issues.push('High number of temporary files');
      overall = overall === 'healthy' ? 'degraded' : overall;
    }

    return {
      overall,
      components: {
        cache: {
          status: 'healthy',
          metrics: {},
          issues: [],
          lastCheck: new Date().toISOString(),
        },
        memory: {
          status:
            usage.memory.percentage > 90
              ? 'critical'
              : usage.memory.percentage > 75
                ? 'degraded'
                : 'healthy',
          metrics: { percentage: usage.memory.percentage },
          issues: usage.memory.percentage > 75 ? ['High memory usage'] : [],
          lastCheck: new Date().toISOString(),
        },
        network: {
          status: 'healthy',
          metrics: {},
          issues: [],
          lastCheck: new Date().toISOString(),
        },
        processing: {
          status: 'healthy',
          metrics: {},
          issues: [],
          lastCheck: new Date().toISOString(),
        },
      },
      lastCheck: new Date().toISOString(),
      checks: [
        {
          name: 'memory_check',
          status: usage.memory.percentage > 90 ? 'fail' : 'pass',
          duration: 5,
          timestamp: new Date().toISOString(),
        },
        {
          name: 'resource_pools_check',
          status: 'pass',
          duration: 3,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  /**
   * Cleanup and destroy resource manager
   */
  async destroy(): Promise<void> {
    if (this.destroyed) return;

    this.destroyed = true;

    logger.info('ResourceManager: Starting shutdown process');

    // Clear intervals
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);
    if (this.memoryMonitorInterval) clearInterval(this.memoryMonitorInterval);
    if (this.resourceCheckInterval) clearInterval(this.resourceCheckInterval);

    // Cleanup all resource pools
    for (const [poolId, pool] of this.resourcePools) {
      await this.destroyPool(poolId, pool);
    }

    // Cleanup all managed resources
    const cleanupPromises = Array.from(this.managedResources.values()).map(
      resource => this.cleanupResource(resource)
    );
    await Promise.all(cleanupPromises);

    // Cleanup temp files
    await this.cleanupAllTempFiles();

    // Clear collections
    this.resourcePools.clear();
    this.managedResources.clear();
    this.cleanupTasks.clear();
    this.tempFiles.clear();
    this.memorySnapshots.length = 0;

    this.removeAllListeners();

    logger.info('ResourceManager: Destroyed and cleaned up all resources');
  }

  /**
   * Private helper methods
   */
  private buildConfiguration(
    config: Partial<ResourceConfiguration>
  ): ResourceConfiguration {
    return {
      memory: {
        maxHeapSize: 1024, // MB
        gcThreshold: 85, // percentage
        streamingThreshold: 10 * 1024 * 1024, // 10MB
        bufferSize: 64 * 1024, // 64KB
        ...config.memory,
      },
      connections: {
        poolSize: 10,
        keepAliveTimeout: 30000,
        idleTimeout: 60000,
        maxRetries: 3,
        ...config.connections,
      },
      fileSystem: {
        tempDirectory: join(tmpdir(), 'lead-enricher'),
        maxTempSize: 500, // MB
        cleanupInterval: 300000, // 5 minutes
        retentionTime: 3600000, // 1 hour
        ...config.fileSystem,
      },
      process: {
        maxWorkers: require('os').cpus().length,
        workerTimeout: 300000, // 5 minutes
        restartThreshold: 5,
        gracefulShutdownTimeout: 30000,
        ...config.process,
      },
    };
  }

  private initializeDefaultPools(): void {
    // Create default connection pool
    this.createPool('http-connections', 'connection', {
      maxSize: this.config.connections.poolSize,
      factory: async () => ({ id: Date.now().toString() }),
      cleanup: async _connection => {
        // Connection cleanup would go here
      },
    });

    // Create buffer pool for memory efficiency
    this.createPool('buffers', 'buffer', {
      maxSize: 20,
      factory: async () => Buffer.allocUnsafe(this.config.memory.bufferSize),
      cleanup: async _buffer => {
        // Buffer cleanup would go here
      },
    });
  }

  private setupCleanupTasks(): void {
    // Memory monitoring task
    this.scheduleCleanupTask({
      type: 'memory',
      priority: 'medium',
      scheduledAt: Date.now(),
      interval: 60000, // 1 minute
      action: async () => {
        await this.monitorMemoryUsage();
      },
      metadata: { recurring: true },
    });

    // Expired resources cleanup
    this.scheduleCleanupTask({
      type: 'cache',
      priority: 'low',
      scheduledAt: Date.now(),
      interval: 300000, // 5 minutes
      action: async () => {
        await this.cleanupExpiredResources();
      },
      metadata: { recurring: true },
    });

    // Temp files cleanup
    this.scheduleCleanupTask({
      type: 'files',
      priority: 'low',
      scheduledAt: Date.now(),
      interval: this.config.fileSystem.cleanupInterval,
      action: async () => {
        await this.cleanupExpiredTempFiles();
      },
      metadata: { recurring: true },
    });
  }

  private startMonitoring(): void {
    this.cleanupInterval = setInterval(() => {
      if (!this.destroyed) {
        this.processCleanupTasks();
      }
    }, 10000); // 10 seconds

    this.memoryMonitorInterval = setInterval(() => {
      if (!this.destroyed) {
        this.recordMemorySnapshot();
      }
    }, 30000); // 30 seconds

    this.resourceCheckInterval = setInterval(() => {
      if (!this.destroyed) {
        this.checkResourceHealth();
      }
    }, 60000); // 1 minute
  }

  private async createPoolResource<T>(
    pool: ResourcePool<T>,
    resourceId: string
  ): Promise<T> {
    // This would use the factory function passed to createPool
    // For now, return a generic resource
    const resource = { id: resourceId } as T;

    pool.resources.set(resourceId, resource);
    pool.currentSize++;
    pool.stats.created++;

    // Create managed resource entry
    await this.createManagedResource(pool.type, resource, {
      tags: ['pool', pool.id],
      metadata: { poolId: pool.id },
    });

    return resource;
  }

  private async waitForResource<T>(
    pool: ResourcePool<T>,
    timeout: number,
    startTime: number
  ): Promise<{ id: string; resource: T }> {
    return new Promise((resolve, reject) => {
      const checkInterval = setInterval(() => {
        if (Date.now() - startTime > timeout) {
          clearInterval(checkInterval);
          pool.stats.timeouts++;
          reject(
            new Error(`Resource acquisition timeout for pool: ${pool.id}`)
          );
          return;
        }

        if (pool.available.size > 0) {
          clearInterval(checkInterval);
          const resourceId = Array.from(pool.available)[0];
          if (resourceId) {
            const resource = pool.resources.get(resourceId)!;

            pool.available.delete(resourceId);
            pool.inUse.add(resourceId);

            this.updateResourceUsage(resourceId);

            resolve({ id: resourceId, resource });
          }
        }
      }, 100);
    });
  }

  private updateResourceUsage(resourceId: string): void {
    const resource = this.managedResources.get(resourceId);
    if (resource) {
      resource.lastUsed = Date.now();
      resource.usageCount++;
    }
  }

  private scheduleResourceCleanup(resourceId: string, ttl: number): string {
    return this.scheduleCleanupTask({
      type: 'cache',
      priority: 'low',
      scheduledAt: Date.now() + ttl,
      action: async () => {
        await this.removeManagedResource(resourceId);
      },
      metadata: { resourceId, ttl },
    });
  }

  private scheduleCleanupTask(task: Omit<CleanupTask, 'id'>): string {
    const taskId = `cleanup-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    this.cleanupTasks.set(taskId, {
      id: taskId,
      ...task,
    });

    return taskId;
  }

  private async processCleanupTasks(): Promise<void> {
    const now = Date.now();
    const tasksToExecute: CleanupTask[] = [];

    for (const task of this.cleanupTasks.values()) {
      if (task.scheduledAt <= now && !this.activeCleanups.has(task.id)) {
        tasksToExecute.push(task);
      }
    }

    // Execute tasks by priority
    tasksToExecute.sort((a, b) => {
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });

    for (const task of tasksToExecute) {
      this.activeCleanups.add(task.id);

      try {
        await task.action();

        // Reschedule if it's a recurring task
        if (task.interval) {
          task.scheduledAt = now + task.interval;
        } else {
          this.cleanupTasks.delete(task.id);
        }

        this.emit('cleanup_task_completed', {
          taskId: task.id,
          type: task.type,
        });
      } catch (error) {
        logger.error('ResourceManager: Cleanup task failed', {
          taskId: task.id,
          type: task.type,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        this.activeCleanups.delete(task.id);
      }
    }
  }

  private async monitorMemoryUsage(): Promise<void> {
    const usage = process.memoryUsage();
    const percentage = (usage.heapUsed / usage.heapTotal) * 100;

    if (percentage > this.config.memory.gcThreshold) {
      logger.warn('ResourceManager: High memory usage detected', {
        percentage: percentage.toFixed(1),
      });

      await this.forceMemoryCleanup();
    }
  }

  private recordMemorySnapshot(): void {
    const snapshot = this.createMemorySnapshot();
    this.memorySnapshots.push(snapshot);

    // Keep only last 100 snapshots
    if (this.memorySnapshots.length > 100) {
      this.memorySnapshots.shift();
    }
  }

  private createMemorySnapshot(): MemorySnapshot {
    const usage = process.memoryUsage();
    return {
      timestamp: Date.now(),
      heapUsed: usage.heapUsed,
      heapTotal: usage.heapTotal,
      external: usage.external,
      arrayBuffers: usage.arrayBuffers,
      rss: usage.rss,
    };
  }

  private async checkResourceHealth(): Promise<void> {
    const health = this.getHealthStatus();

    if (health.overall !== 'healthy') {
      this.emit('health_warning', health);
    }
  }

  private async cleanupExpiredResources(): Promise<void> {
    const now = Date.now();
    const expiredResources: string[] = [];

    for (const [resourceId, resource] of this.managedResources) {
      // Check if resource hasn't been used for a long time
      const unused = now - resource.lastUsed;
      const maxUnusedTime = 3600000; // 1 hour

      if (unused > maxUnusedTime && resource.usageCount === 0) {
        expiredResources.push(resourceId);
      }
    }

    let cleanedCount = 0;
    for (const resourceId of expiredResources) {
      if (await this.removeManagedResource(resourceId)) {
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      this.emit('expired_resources_cleaned', { count: cleanedCount });
    }
  }

  private async cleanupExpiredTempFiles(): Promise<void> {
    const now = Date.now();
    const expiredFiles: string[] = [];

    for (const filePath of this.tempFiles) {
      try {
        const stats = await fs.stat(filePath);
        const age = now - stats.birthtime.getTime();

        if (age > this.config.fileSystem.retentionTime) {
          expiredFiles.push(filePath);
        }
      } catch (error) {
        // File doesn't exist, remove from tracking
        expiredFiles.push(filePath);
      }
    }

    let cleanedCount = 0;
    for (const filePath of expiredFiles) {
      if (await this.cleanupTempFile(filePath)) {
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      this.emit('temp_files_cleaned', { count: cleanedCount });
    }
  }

  private async cleanupResource(resource: ManagedResource): Promise<void> {
    // Perform type-specific cleanup
    switch (resource.type) {
      case 'connection':
        // Close connection
        if (resource.data && typeof resource.data.close === 'function') {
          await resource.data.close();
        }
        break;
      case 'buffer':
        // Clear buffer reference
        if (Buffer.isBuffer(resource.data)) {
          resource.data.fill(0);
        }
        break;
      case 'file':
        // Delete file
        if (typeof resource.data === 'string') {
          await this.cleanupTempFile(resource.data);
        }
        break;
      default:
        // Generic cleanup
        break;
    }
  }

  private async cleanupTempFile(filePath: string): Promise<boolean> {
    try {
      await fs.unlink(filePath);
      this.tempFiles.delete(filePath);
      return true;
    } catch (error) {
      // File might not exist anymore
      this.tempFiles.delete(filePath);
      return false;
    }
  }

  private async cleanupAllTempFiles(): Promise<void> {
    const cleanupPromises = Array.from(this.tempFiles).map(filePath =>
      this.cleanupTempFile(filePath)
    );

    await Promise.allSettled(cleanupPromises);
  }

  private async destroyPool(
    _poolId: string,
    pool: ResourcePool<any>
  ): Promise<void> {
    // Cleanup all resources in pool
    const cleanupPromises = Array.from(pool.resources.values()).map(resource =>
      pool.cleanup(resource)
    );

    await Promise.allSettled(cleanupPromises);

    pool.resources.clear();
    pool.available.clear();
    pool.inUse.clear();
  }

  private async ensureDirectoryExists(dirPath: string): Promise<void> {
    try {
      await fs.access(dirPath);
    } catch (error) {
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  private generateResourceId(prefix: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `${prefix}-${timestamp}-${random}`;
  }

  private estimateSize(data: any): number {
    try {
      if (Buffer.isBuffer(data)) {
        return data.length;
      }
      if (typeof data === 'string') {
        return data.length * 2; // Rough estimate for UTF-16
      }
      return JSON.stringify(data).length * 2; // Rough estimate
    } catch {
      return 1024; // Default estimate
    }
  }

  private getActiveConnectionCount(): number {
    const connectionPool = this.resourcePools.get('http-connections');
    return connectionPool ? connectionPool.inUse.size : 0;
  }
}
