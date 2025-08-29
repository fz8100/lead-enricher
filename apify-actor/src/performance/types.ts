/**
 * Performance and Caching Type Definitions
 * Type-safe interfaces for performance optimization and caching system
 */

// Cache configuration
export interface CacheConfiguration {
  // Multi-level cache settings
  levels: {
    l1: {
      name: 'memory';
      ttl: number; // seconds
      maxSize: number; // items
      checkInterval: number; // seconds
    };
    l2: {
      name: 'lru';
      max: number; // items
      ttl: number; // milliseconds
      updateAgeOnGet: boolean;
      sizeCalculation: boolean;
    };
    l3?: {
      name: 'disk';
      path: string;
      maxSize: number; // bytes
      ttl: number; // seconds
    };
  };

  // Cache strategies by data type
  strategies: {
    businessData: {
      ttl: number;
      priority: CachePriority;
      invalidationRules: string[];
      compression: boolean;
    };
    searchResults: {
      ttl: number;
      priority: CachePriority;
      invalidationRules: string[];
      compression: boolean;
    };
    sessionData: {
      ttl: number;
      priority: CachePriority;
      invalidationRules: string[];
      compression: boolean;
    };
    proxyData: {
      ttl: number;
      priority: CachePriority;
      invalidationRules: string[];
      compression: boolean;
    };
  };

  // Performance settings
  compression: {
    enabled: boolean;
    algorithm: 'gzip' | 'brotli' | 'lz4';
    threshold: number; // bytes
  };
  analytics: {
    enabled: boolean;
    retentionDays: number;
    metrics: string[];
  };
  cleanup: {
    interval: number; // seconds
    aggressiveCleanup: boolean;
    memoryThreshold: number; // percentage
  };
}

export type CachePriority = 'low' | 'medium' | 'high' | 'critical';

export interface CacheKey {
  type:
    | 'business'
    | 'search'
    | 'session'
    | 'proxy'
    | 'geocoding'
    | 'validation';
  platform?: 'google' | 'yelp';
  identifier: string;
  version?: string;
  metadata?: Record<string, any>;
}

export interface CacheItem<T = any> {
  data: T;
  metadata: {
    key: string;
    createdAt: number;
    lastAccessed: number;
    accessCount: number;
    size: number;
    priority: CachePriority;
    tags: string[];
    ttl: number;
    compressed: boolean;
    level: 'l1' | 'l2' | 'l3';
  };
}

export interface CacheMetrics {
  totalItems: number;
  totalSize: number;
  hitRate: number;
  missRate: number;
  evictionRate: number;
  compressionRatio: number;
  averageAccessTime: number;
  levelDistribution: {
    l1: { items: number; hitRate: number; size: number };
    l2: { items: number; hitRate: number; size: number };
    l3?: { items: number; hitRate: number; size: number };
  };
  performance: {
    gets: { count: number; avgTime: number };
    sets: { count: number; avgTime: number };
    deletes: { count: number; avgTime: number };
  };
}

// Concurrent processing configuration
export interface ConcurrencyConfiguration {
  // Request batching
  batching: {
    enabled: boolean;
    maxBatchSize: number;
    minBatchSize: number;
    batchTimeout: number; // ms
    strategy: 'location' | 'category' | 'mixed' | 'priority';
  };

  // Connection pooling
  connectionPool: {
    maxConnections: number;
    maxConnectionsPerHost: number;
    connectionTimeout: number; // ms
    keepAlive: boolean;
    keepAliveTimeout: number; // ms
    reuseConnections: boolean;
  };

  // Queue management
  queues: {
    high: { maxSize: number; timeout: number };
    medium: { maxSize: number; timeout: number };
    low: { maxSize: number; timeout: number };
  };

  // Resource limits
  resources: {
    maxMemoryMB: number;
    maxConcurrentRequests: number;
    maxRequestsPerSecond: number;
    cpuThrottleThreshold: number; // percentage
  };

  // Circuit breaker
  circuitBreaker: {
    enabled: boolean;
    failureThreshold: number;
    timeoutMs: number;
    resetTimeoutMs: number;
  };
}

export interface ProcessingBatch<T> {
  id: string;
  items: T[];
  priority: CachePriority;
  strategy: BatchStrategy;
  createdAt: number;
  estimatedProcessingTime: number;
  metadata: {
    location?: string;
    category?: string;
    platform?: string;
    retryCount: number;
  };
}

export type BatchStrategy =
  | 'location_based'
  | 'category_based'
  | 'priority_based'
  | 'mixed_optimization';

export interface BatchingMetrics {
  totalBatches: number;
  averageBatchSize: number;
  averageProcessingTime: number;
  successRate: number;
  locationGroups: Record<string, number>;
  categoryGroups: Record<string, number>;
  priorityDistribution: Record<CachePriority, number>;
}

// Performance monitoring
export interface PerformanceConfiguration {
  // Real-time metrics
  monitoring: {
    enabled: boolean;
    interval: number; // ms
    historySize: number;
    alertThresholds: {
      responseTime: number; // ms
      errorRate: number; // percentage
      memoryUsage: number; // percentage
      cpuUsage: number; // percentage
    };
  };

  // Memory optimization
  memory: {
    gcInterval: number; // ms
    heapThreshold: number; // percentage
    streamingThreshold: number; // bytes
    compressionEnabled: boolean;
  };

  // Performance tracking
  tracking: {
    trackRequests: boolean;
    trackBatches: boolean;
    trackCache: boolean;
    trackResources: boolean;
    exportInterval: number; // ms
  };
}

export interface PerformanceMetrics {
  // Current state
  currentMetrics: {
    requestsPerSecond: number;
    averageResponseTime: number;
    errorRate: number;
    memoryUsage: NodeJS.MemoryUsage;
    cpuUsage: number;
    activeBatches: number;
    queueSizes: Record<string, number>;
  };

  // Historical data
  historical: {
    timestamps: number[];
    responseTimeHistory: number[];
    errorRateHistory: number[];
    memoryHistory: number[];
    cpuHistory: number[];
  };

  // Performance grades
  grades: {
    overall: PerformanceGrade;
    responseTime: PerformanceGrade;
    throughput: PerformanceGrade;
    reliability: PerformanceGrade;
    efficiency: PerformanceGrade;
  };

  // Bottlenecks and recommendations
  bottlenecks: BottleneckAnalysis[];
  recommendations: PerformanceRecommendation[];
}

export type PerformanceGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface BottleneckAnalysis {
  type: 'memory' | 'cpu' | 'network' | 'cache' | 'queue';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  impact: number; // percentage
  suggestedFix: string;
  location: string;
}

export interface PerformanceRecommendation {
  category: 'caching' | 'concurrency' | 'batching' | 'memory' | 'network';
  priority: CachePriority;
  title: string;
  description: string;
  expectedImprovement: number; // percentage
  implementationCost: 'low' | 'medium' | 'high';
  actions: string[];
}

// Resource management
export interface ResourceConfiguration {
  // Memory management
  memory: {
    maxHeapSize: number; // MB
    gcThreshold: number; // percentage
    streamingThreshold: number; // bytes
    bufferSize: number; // bytes
  };

  // Connection management
  connections: {
    poolSize: number;
    keepAliveTimeout: number; // ms
    idleTimeout: number; // ms
    maxRetries: number;
  };

  // File system
  fileSystem: {
    tempDirectory: string;
    maxTempSize: number; // MB
    cleanupInterval: number; // ms
    retentionTime: number; // ms
  };

  // Process management
  process: {
    maxWorkers: number;
    workerTimeout: number; // ms
    restartThreshold: number; // failures
    gracefulShutdownTimeout: number; // ms
  };
}

export interface ResourceUsage {
  memory: {
    used: number; // bytes
    free: number; // bytes
    total: number; // bytes
    percentage: number;
  };
  cpu: {
    usage: number; // percentage
    load: number[];
    cores: number;
  };
  disk: {
    used: number; // bytes
    free: number; // bytes
    total: number; // bytes
    percentage: number;
  };
  network: {
    inbound: number; // bytes/sec
    outbound: number; // bytes/sec
    connections: number;
  };
}

// Queue management
export interface QueueConfiguration {
  priorities: {
    high: { weight: number; timeout: number };
    medium: { weight: number; timeout: number };
    low: { weight: number; timeout: number };
  };
  processing: {
    concurrency: number;
    batchSize: number;
    retryAttempts: number;
    retryDelay: number; // ms
  };
  overflow: {
    strategy: 'reject' | 'spill' | 'priority_drop';
    maxSize: number;
    spillLocation?: string;
  };
}

export interface QueueItem<T> {
  id: string;
  data: T;
  priority: CachePriority;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
  timeout: number;
  callback?: (error?: Error, result?: any) => void;
}

export interface QueueMetrics {
  sizes: Record<string, number>;
  throughput: Record<string, number>;
  latency: Record<string, number>;
  errors: Record<string, number>;
  overflowEvents: number;
  totalProcessed: number;
}

// Cache invalidation
export interface InvalidationConfiguration {
  rules: {
    timeBase: {
      enabled: boolean;
      intervals: Record<string, number>;
    };
    eventBased: {
      enabled: boolean;
      triggers: string[];
    };
    sizeBased: {
      enabled: boolean;
      thresholds: Record<string, number>;
    };
  };
  strategies: {
    lazy: boolean;
    eager: boolean;
    scheduled: boolean;
  };
}

export interface InvalidationEvent {
  type: 'time' | 'event' | 'size' | 'manual';
  target: string | string[];
  timestamp: number;
  reason: string;
  affectedItems: number;
}

// Statistics and analytics
export interface PerformanceStatistics {
  // System overview
  overview: {
    uptime: number;
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
  };

  // Cache statistics
  cache: {
    hitRate: number;
    missRate: number;
    evictionRate: number;
    compressionRatio: number;
    totalSize: number;
  };

  // Concurrency statistics
  concurrency: {
    averageConcurrency: number;
    peakConcurrency: number;
    queueUtilization: number;
    batchEfficiency: number;
  };

  // Resource statistics
  resources: {
    memoryEfficiency: number;
    cpuEfficiency: number;
    networkUtilization: number;
    diskUtilization: number;
  };

  // Time series data
  timeSeries: {
    interval: number; // ms
    dataPoints: Array<{
      timestamp: number;
      responseTime: number;
      throughput: number;
      errorRate: number;
      memoryUsage: number;
    }>;
  };
}

export interface PerformanceReport {
  generatedAt: string;
  period: {
    start: string;
    end: string;
    duration: number; // ms
  };
  summary: {
    grade: PerformanceGrade;
    highlights: string[];
    concerns: string[];
  };
  metrics: PerformanceStatistics;
  recommendations: PerformanceRecommendation[];
  trends: {
    improving: string[];
    declining: string[];
    stable: string[];
  };
}

// Health monitoring
export interface HealthConfiguration {
  checks: {
    interval: number; // ms
    timeout: number; // ms
    retries: number;
  };
  thresholds: {
    responseTime: number; // ms
    errorRate: number; // percentage
    memoryUsage: number; // percentage
    cacheHitRate: number; // percentage
  };
  alerts: {
    enabled: boolean;
    channels: string[];
    cooldownPeriod: number; // ms
  };
}

export interface HealthStatus {
  overall: 'healthy' | 'degraded' | 'critical' | 'unknown';
  components: {
    cache: ComponentHealth;
    memory: ComponentHealth;
    network: ComponentHealth;
    processing: ComponentHealth;
  };
  lastCheck: string;
  checks: HealthCheck[];
}

export interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'critical';
  metrics: Record<string, number>;
  issues: string[];
  lastCheck: string;
}

export interface HealthCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  duration: number; // ms
  details?: Record<string, any>;
  timestamp: string;
}

// Event system
export interface PerformanceEvent {
  id: string;
  type: 'metric' | 'alert' | 'optimization' | 'failure';
  severity: 'info' | 'warn' | 'error' | 'critical';
  source: string;
  message: string;
  data: Record<string, any>;
  timestamp: number;
}

export interface EventSubscription {
  id: string;
  filter: {
    types?: string[];
    severity?: string[];
    sources?: string[];
  };
  callback: (event: PerformanceEvent) => void;
  active: boolean;
}

// Optimization strategies
export interface OptimizationStrategy {
  name: string;
  description: string;
  conditions: Array<{
    metric: string;
    operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte';
    value: number;
  }>;
  actions: Array<{
    type:
      | 'cache_adjust'
      | 'concurrency_adjust'
      | 'memory_cleanup'
      | 'queue_rebalance';
    parameters: Record<string, any>;
  }>;
  cooldown: number; // ms
  priority: number;
}

export interface OptimizationResult {
  strategy: string;
  applied: boolean;
  reason?: string;
  changes: Array<{
    component: string;
    parameter: string;
    oldValue: any;
    newValue: any;
  }>;
  expectedImpact: string;
  timestamp: number;
}
