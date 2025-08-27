/**
 * Health Monitoring API Routes
 * Provides comprehensive health status and performance metrics for all services
 */

import express, { Request, Response } from 'express';
import { checkDatabaseHealth } from '../models/database';
import { logger } from '../utils/logger';

const router = express.Router();

// Import service classes for health checks (these would be instantiated in your main app)
// For now, we'll create a placeholder that can be injected with actual instances

interface DatabaseHealthStatus {
  status: string;
  connected?: boolean;
  optimizerStatus?: string;
  queryCount?: number;
  averageExecutionTime?: number;
  connectionUtilization?: number;
  error?: string;
}

interface GeocodingHealthStatus {
  status: string;
  apiKeyConfigured?: boolean;
  cacheHitRate?: number;
  requestsInWindow?: number;
  error?: string;
}

interface RedirectValidationHealthStatus {
  status: string;
  cacheHitRate?: number;
  currentConcurrency?: number;
  maxConcurrency?: number;
  error?: string;
}

interface ConnectionPoolHealthStatus {
  status: string;
  successRate?: number;
  averageResponseTime?: number;
  activeConnections?: number;
  queueLength?: number;
  error?: string;
}

interface IntelligentCacheHealthStatus {
  status: string;
  hitRate?: number;
  memoryUsage?: number;
  l1Utilization?: number;
  l2Utilization?: number;
  error?: string;
}

interface AntiDetectionHealthStatus {
  status: string;
  circuitBreakersHealthy?: boolean;
  rateLimitingHealthy?: boolean;
  sessionManagementHealthy?: boolean;
  timingHealthy?: boolean;
  addressGeocodingStatus?: string;
  error?: string;
}

interface MatchingHealthStatus {
  status: string;
  addressGeocodingStatus?: string;
  redirectValidationStatus?: string;
  error?: string;
}

interface ServiceHealthStatuses {
  database: DatabaseHealthStatus;
  geocoding: GeocodingHealthStatus;
  redirectValidation: RedirectValidationHealthStatus;
  connectionPool: ConnectionPoolHealthStatus;
  intelligentCache: IntelligentCacheHealthStatus;
  antiDetection: AntiDetectionHealthStatus;
  matching: MatchingHealthStatus;
}

interface ServiceInstances {
  geocodingService?: {
    getHealthStatus: () => {
      status: string;
      apiKeyConfigured: boolean;
      cacheStats: { hitRate: number };
      rateLimitStatus: { currentRequests: number };
    };
    getCacheStats?: () => { hitRate: number };
    clearCache?: () => void;
  };
  redirectValidationService?: {
    getStats: () => {
      healthStatus: string;
      cacheStats: { hitRate: number };
      rateLimitStats: { currentConcurrency: number; maxConcurrency: number };
    };
    clearCache?: () => void;
  };
  connectionPoolService?: {
    getHealthStatus: () => {
      status: string;
      metrics: {
        successRate: number;
        averageResponseTime: number;
        activeConnections: number;
        queueLength: number;
      };
      recommendations?: string[];
    };
    getStats?: () => {
      cacheStats: { hitRate: number };
    };
    clearCache?: () => void;
  };
  intelligentCacheService?: {
    getHealthStatus: () => {
      status: string;
      metrics: {
        hitRate: number;
        memoryUsage: number;
        l1Utilization: number;
        l2Utilization: number;
      };
      recommendations?: string[];
    };
    getStats?: () => {
      hitRate: number;
      memoryUsage: number;
      l1Utilization: number;
      l2Utilization: number;
    };
    getAnalytics?: () => {
      patterns: any[];
      recommendations: string[];
    };
    clearAll?: () => void;
  };
  antiDetectionService?: {
    getHealthStatus: () => {
      status: string;
      componentHealth: {
        circuitBreakers: boolean;
        rateLimiting: boolean;
        sessionManagement: boolean;
        timing: boolean;
      };
      metrics: {
        addressGeocodingStatus: string;
      };
      recommendations?: string[];
    };
    getStats?: () => {
      connectionPool?: {
        cacheStats: { hitRate: number };
      };
    };
    getConnectionPoolHealth?: () => {
      status: string;
      metrics: any;
    };
    clearCache?: () => void;
  };
  matchingService?: {
    getServiceHealthStatus: () => {
      overall: string;
      components: {
        addressGeocoding: { status: string };
        redirectValidation: { healthStatus: string };
      };
    };
  };
  addressMatchingService?: {
    getHealthStatus: () => { status: string };
    getGeocodingHealthStatus?: () => {
      status: string;
      apiKeyConfigured: boolean;
    };
    getGeocodingCacheStats?: () => {
      hitRate: number;
      totalRequests: number;
    };
  };
}

let serviceInstances: ServiceInstances = {};

/**
 * Initialize service instances for health monitoring
 */
export function initializeHealthMonitoring(instances: ServiceInstances): void {
  serviceInstances = instances;
  logger.info('Health monitoring initialized with service instances');
}

/**
 * GET /api/health - Overall system health status
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const healthStatus: {
      status: string;
      timestamp: string;
      version: string;
      environment: string;
      uptime: number;
      memory: NodeJS.MemoryUsage;
      services: ServiceHealthStatuses;
    } = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      services: {
        database: { status: 'unknown' },
        geocoding: { status: 'unknown' },
        redirectValidation: { status: 'unknown' },
        connectionPool: { status: 'unknown' },
        intelligentCache: { status: 'unknown' },
        antiDetection: { status: 'unknown' },
        matching: { status: 'unknown' }
      }
    };

    // Check database health
    try {
      const dbHealth = await checkDatabaseHealth();
      healthStatus.services.database = {
        status: dbHealth.connected ? 'healthy' : 'critical',
        connected: dbHealth.connected,
        optimizerStatus: dbHealth.optimizerHealth?.status,
        queryCount: dbHealth.performance?.queryCount,
        averageExecutionTime: dbHealth.performance?.averageExecutionTime,
        connectionUtilization: dbHealth.performance?.connectionUtilization
      };
    } catch (error) {
      healthStatus.services.database = {
        status: 'critical',
        error: error instanceof Error ? error.message : 'Unknown database error'
      };
    }

    // Check geocoding service health
    if (serviceInstances.geocodingService) {
      try {
        const geocodingHealth = serviceInstances.geocodingService.getHealthStatus();
        healthStatus.services.geocoding = {
          status: geocodingHealth.status,
          apiKeyConfigured: geocodingHealth.apiKeyConfigured,
          cacheHitRate: geocodingHealth.cacheStats.hitRate,
          requestsInWindow: geocodingHealth.rateLimitStatus.currentRequests
        };
      } catch (error) {
        healthStatus.services.geocoding = {
          status: 'critical',
          error: 'Failed to get geocoding health status'
        };
      }
    }

    // Check redirect validation service health
    if (serviceInstances.redirectValidationService) {
      try {
        const redirectStats = serviceInstances.redirectValidationService.getStats();
        healthStatus.services.redirectValidation = {
          status: redirectStats.healthStatus,
          cacheHitRate: redirectStats.cacheStats.hitRate,
          currentConcurrency: redirectStats.rateLimitStats.currentConcurrency,
          maxConcurrency: redirectStats.rateLimitStats.maxConcurrency
        };
      } catch (error) {
        healthStatus.services.redirectValidation = {
          status: 'critical',
          error: 'Failed to get redirect validation status'
        };
      }
    }

    // Check connection pool service health
    if (serviceInstances.connectionPoolService) {
      try {
        const poolHealth = serviceInstances.connectionPoolService.getHealthStatus();
        healthStatus.services.connectionPool = {
          status: poolHealth.status,
          successRate: poolHealth.metrics.successRate,
          averageResponseTime: poolHealth.metrics.averageResponseTime,
          activeConnections: poolHealth.metrics.activeConnections,
          queueLength: poolHealth.metrics.queueLength
        };
      } catch (error) {
        healthStatus.services.connectionPool = {
          status: 'critical',
          error: 'Failed to get connection pool status'
        };
      }
    }

    // Check intelligent cache service health
    if (serviceInstances.intelligentCacheService) {
      try {
        const cacheHealth = serviceInstances.intelligentCacheService.getHealthStatus();
        healthStatus.services.intelligentCache = {
          status: cacheHealth.status,
          hitRate: cacheHealth.metrics.hitRate,
          memoryUsage: cacheHealth.metrics.memoryUsage,
          l1Utilization: cacheHealth.metrics.l1Utilization,
          l2Utilization: cacheHealth.metrics.l2Utilization
        };
      } catch (error) {
        healthStatus.services.intelligentCache = {
          status: 'critical',
          error: 'Failed to get cache status'
        };
      }
    }

    // Check anti-detection service health
    if (serviceInstances.antiDetectionService) {
      try {
        const antiDetectionHealth = serviceInstances.antiDetectionService.getHealthStatus();
        healthStatus.services.antiDetection = {
          status: antiDetectionHealth.status,
          circuitBreakersHealthy: antiDetectionHealth.componentHealth.circuitBreakers,
          rateLimitingHealthy: antiDetectionHealth.componentHealth.rateLimiting,
          sessionManagementHealthy: antiDetectionHealth.componentHealth.sessionManagement,
          timingHealthy: antiDetectionHealth.componentHealth.timing
        };
      } catch (error) {
        healthStatus.services.antiDetection = {
          status: 'critical',
          error: 'Failed to get anti-detection status'
        };
      }
    }

    // Check matching service health
    if (serviceInstances.matchingService) {
      try {
        const matchingHealth = serviceInstances.matchingService.getServiceHealthStatus();
        healthStatus.services.matching = {
          status: matchingHealth.overall,
          addressGeocodingStatus: matchingHealth.components.addressGeocoding.status,
          redirectValidationStatus: matchingHealth.components.redirectValidation.healthStatus
        };
      } catch (error) {
        healthStatus.services.matching = {
          status: 'critical',
          error: 'Failed to get matching service status'
        };
      }
    }

    // Determine overall system health
    const serviceStatuses = Object.values(healthStatus.services).map(s => s.status);
    if (serviceStatuses.includes('critical')) {
      healthStatus.status = 'critical';
    } else if (serviceStatuses.includes('degraded')) {
      healthStatus.status = 'degraded';
    } else {
      healthStatus.status = 'healthy';
    }

    const statusCode = healthStatus.status === 'critical' ? 503 : 200;
    res.status(statusCode).json(healthStatus);

  } catch (error) {
    logger.error('Health check failed', {
      error: error instanceof Error ? error.message : String(error)
    });

    res.status(503).json({
      status: 'critical',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/health/detailed - Detailed performance metrics
 */
router.get('/detailed', async (req: Request, res: Response) => {
  try {
    const detailedMetrics: {
      timestamp: string;
      system: any;
      services: any;
    } = {
      timestamp: new Date().toISOString(),
      system: {
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        platform: process.platform,
        version: process.version,
        environment: process.env.NODE_ENV
      },
      services: {}
    };

    // Database metrics
    try {
      const dbHealth = await checkDatabaseHealth();
      detailedMetrics.services.database = {
        connected: dbHealth.connected,
        optimizer: dbHealth.optimizerHealth,
        performance: dbHealth.performance
      };
    } catch (error) {
      detailedMetrics.services.database = {
        error: 'Failed to get database metrics'
      };
    }

    // Geocoding service metrics
    if (serviceInstances.geocodingService) {
      try {
        detailedMetrics.services.geocoding = {
          health: serviceInstances.geocodingService.getHealthStatus(),
          cacheStats: serviceInstances.geocodingService.getCacheStats?.() || { hitRate: 0 }
        };
      } catch (error) {
        detailedMetrics.services.geocoding = {
          error: 'Failed to get geocoding metrics'
        };
      }
    }

    // Redirect validation metrics
    if (serviceInstances.redirectValidationService) {
      try {
        detailedMetrics.services.redirectValidation = 
          serviceInstances.redirectValidationService.getStats();
      } catch (error) {
        detailedMetrics.services.redirectValidation = {
          error: 'Failed to get redirect validation metrics'
        };
      }
    }

    // Connection pool metrics
    if (serviceInstances.connectionPoolService) {
      try {
        detailedMetrics.services.connectionPool = {
          health: serviceInstances.connectionPoolService.getHealthStatus(),
          stats: serviceInstances.connectionPoolService.getStats?.() || { cacheStats: { hitRate: 0 } }
        };
      } catch (error) {
        detailedMetrics.services.connectionPool = {
          error: 'Failed to get connection pool metrics'
        };
      }
    }

    // Intelligent cache metrics
    if (serviceInstances.intelligentCacheService) {
      try {
        detailedMetrics.services.intelligentCache = {
          health: serviceInstances.intelligentCacheService.getHealthStatus(),
          stats: serviceInstances.intelligentCacheService.getStats?.() || { hitRate: 0, memoryUsage: 0, l1Utilization: 0, l2Utilization: 0 },
          analytics: serviceInstances.intelligentCacheService.getAnalytics?.() || { patterns: [], recommendations: [] }
        };
      } catch (error) {
        detailedMetrics.services.intelligentCache = {
          error: 'Failed to get cache metrics'
        };
      }
    }

    // Anti-detection service metrics
    if (serviceInstances.antiDetectionService) {
      try {
        detailedMetrics.services.antiDetection = {
          health: serviceInstances.antiDetectionService.getHealthStatus(),
          stats: serviceInstances.antiDetectionService.getStats?.() || {},
          connectionPoolHealth: serviceInstances.antiDetectionService.getConnectionPoolHealth?.() || { status: 'unknown', metrics: {} }
        };
      } catch (error) {
        detailedMetrics.services.antiDetection = {
          error: 'Failed to get anti-detection metrics'
        };
      }
    }

    // Address matching service metrics
    if (serviceInstances.addressMatchingService) {
      try {
        detailedMetrics.services.addressMatching = {
          geocodingHealth: serviceInstances.addressMatchingService.getGeocodingHealthStatus?.() || { status: 'unknown', apiKeyConfigured: false },
          geocodingCache: serviceInstances.addressMatchingService.getGeocodingCacheStats?.() || { hitRate: 0, totalRequests: 0 }
        };
      } catch (error) {
        detailedMetrics.services.addressMatching = {
          error: 'Failed to get address matching metrics'
        };
      }
    }

    res.json(detailedMetrics);

  } catch (error) {
    logger.error('Detailed health check failed', {
      error: error instanceof Error ? error.message : String(error)
    });

    res.status(500).json({
      error: 'Failed to get detailed metrics',
      message: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/health/cache - Cache performance metrics
 */
router.get('/cache', async (req: Request, res: Response) => {
  try {
    const cacheMetrics: {
      timestamp: string;
      caches: any;
    } = {
      timestamp: new Date().toISOString(),
      caches: {}
    };

    // Geocoding cache
    if (serviceInstances.geocodingService) {
      try {
        cacheMetrics.caches.geocoding = serviceInstances.geocodingService.getCacheStats?.() || { hitRate: 0 };
      } catch (error) {
        cacheMetrics.caches.geocoding = { error: 'Failed to get geocoding cache stats' };
      }
    }

    // Redirect validation cache
    if (serviceInstances.redirectValidationService) {
      try {
        cacheMetrics.caches.redirectValidation = 
          serviceInstances.redirectValidationService.getStats().cacheStats;
      } catch (error) {
        cacheMetrics.caches.redirectValidation = { error: 'Failed to get redirect cache stats' };
      }
    }

    // Connection pool cache
    if (serviceInstances.connectionPoolService) {
      try {
        const poolStats = serviceInstances.connectionPoolService.getStats?.();
        cacheMetrics.caches.connectionPool = poolStats?.cacheStats || { hitRate: 0 };
      } catch (error) {
        cacheMetrics.caches.connectionPool = { error: 'Failed to get connection pool cache stats' };
      }
    }

    // Intelligent cache
    if (serviceInstances.intelligentCacheService) {
      try {
        cacheMetrics.caches.intelligent = {
          stats: serviceInstances.intelligentCacheService.getStats?.() || { hitRate: 0, memoryUsage: 0, l1Utilization: 0, l2Utilization: 0 },
          analytics: serviceInstances.intelligentCacheService.getAnalytics?.() || { patterns: [], recommendations: [] }
        };
      } catch (error) {
        cacheMetrics.caches.intelligent = { error: 'Failed to get intelligent cache stats' };
      }
    }

    // Anti-detection service cache
    if (serviceInstances.antiDetectionService) {
      try {
        const stats = serviceInstances.antiDetectionService.getStats?.();
        if (stats?.connectionPool) {
          cacheMetrics.caches.antiDetection = stats.connectionPool.cacheStats;
        }
      } catch (error) {
        cacheMetrics.caches.antiDetection = { error: 'Failed to get anti-detection cache stats' };
      }
    }

    res.json(cacheMetrics);

  } catch (error) {
    logger.error('Cache metrics check failed', {
      error: error instanceof Error ? error.message : String(error)
    });

    res.status(500).json({
      error: 'Failed to get cache metrics',
      message: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * POST /api/health/cache/clear - Clear all caches
 */
router.post('/cache/clear', async (req: Request, res: Response) => {
  try {
    const clearedCaches = [];

    // Clear geocoding cache
    if (serviceInstances.geocodingService) {
      try {
        serviceInstances.geocodingService.clearCache?.();
        clearedCaches.push('geocoding');
      } catch (error) {
        logger.warn('Failed to clear geocoding cache', { error });
      }
    }

    // Clear redirect validation cache
    if (serviceInstances.redirectValidationService) {
      try {
        serviceInstances.redirectValidationService.clearCache?.();
        clearedCaches.push('redirectValidation');
      } catch (error) {
        logger.warn('Failed to clear redirect validation cache', { error });
      }
    }

    // Clear connection pool cache
    if (serviceInstances.connectionPoolService) {
      try {
        serviceInstances.connectionPoolService.clearCache?.();
        clearedCaches.push('connectionPool');
      } catch (error) {
        logger.warn('Failed to clear connection pool cache', { error });
      }
    }

    // Clear intelligent cache
    if (serviceInstances.intelligentCacheService) {
      try {
        serviceInstances.intelligentCacheService.clearAll?.();
        clearedCaches.push('intelligent');
      } catch (error) {
        logger.warn('Failed to clear intelligent cache', { error });
      }
    }

    // Clear anti-detection cache
    if (serviceInstances.antiDetectionService) {
      try {
        serviceInstances.antiDetectionService.clearCache?.();
        clearedCaches.push('antiDetection');
      } catch (error) {
        logger.warn('Failed to clear anti-detection cache', { error });
      }
    }

    logger.info('Caches cleared', { clearedCaches });

    res.json({
      success: true,
      clearedCaches,
      timestamp: new Date().toISOString(),
      message: `Successfully cleared ${clearedCaches.length} cache(s)`
    });

  } catch (error) {
    logger.error('Cache clear operation failed', {
      error: error instanceof Error ? error.message : String(error)
    });

    res.status(500).json({
      success: false,
      error: 'Failed to clear caches',
      message: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/health/recommendations - Get performance recommendations
 */
router.get('/recommendations', async (req: Request, res: Response) => {
  try {
    const recommendations: {
      timestamp: string;
      system: string[];
      services: any;
    } = {
      timestamp: new Date().toISOString(),
      system: [],
      services: {}
    };

    // System-level recommendations
    const memoryUsage = process.memoryUsage();
    const memoryUsagePercent = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;
    
    if (memoryUsagePercent > 80) {
      recommendations.system.push('High memory usage detected - consider increasing heap size or optimizing memory usage');
    }
    
    if (process.uptime() < 300) { // Less than 5 minutes
      recommendations.system.push('System recently started - allow time for caches to warm up');
    }

    // Service-specific recommendations
    try {
      const dbHealth = await checkDatabaseHealth();
      if (dbHealth.optimizerHealth?.recommendations) {
        recommendations.services.database = dbHealth.optimizerHealth.recommendations;
      }
    } catch (error) {
      recommendations.services.database = ['Unable to get database recommendations'];
    }

    // Geocoding service recommendations
    if (serviceInstances.geocodingService) {
      try {
        const geocodingHealth = serviceInstances.geocodingService.getHealthStatus();
        if (geocodingHealth.status !== 'healthy') {
          recommendations.services.geocoding = ['Review geocoding service configuration and API key'];
        }
        if (geocodingHealth.cacheStats.hitRate < 0.3) {
          recommendations.services.geocoding = recommendations.services.geocoding || [];
          recommendations.services.geocoding.push('Low cache hit rate - consider increasing cache TTL');
        }
      } catch (error) {
        recommendations.services.geocoding = ['Unable to assess geocoding service'];
      }
    }

    // Connection pool recommendations
    if (serviceInstances.connectionPoolService) {
      try {
        const poolHealth = serviceInstances.connectionPoolService.getHealthStatus();
        recommendations.services.connectionPool = poolHealth.recommendations || [];
      } catch (error) {
        recommendations.services.connectionPool = ['Unable to assess connection pool'];
      }
    }

    // Intelligent cache recommendations
    if (serviceInstances.intelligentCacheService) {
      try {
        const cacheHealth = serviceInstances.intelligentCacheService.getHealthStatus();
        recommendations.services.intelligentCache = cacheHealth.recommendations || [];
      } catch (error) {
        recommendations.services.intelligentCache = ['Unable to assess intelligent cache'];
      }
    }

    // Anti-detection service recommendations
    if (serviceInstances.antiDetectionService) {
      try {
        const antiDetectionHealth = serviceInstances.antiDetectionService.getHealthStatus();
        recommendations.services.antiDetection = antiDetectionHealth.recommendations || [];
      } catch (error) {
        recommendations.services.antiDetection = ['Unable to assess anti-detection service'];
      }
    }

    res.json(recommendations);

  } catch (error) {
    logger.error('Recommendations check failed', {
      error: error instanceof Error ? error.message : String(error)
    });

    res.status(500).json({
      error: 'Failed to get recommendations',
      message: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
});

export default router;