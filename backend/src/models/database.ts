/**
 * Database Connection and Prisma Client
 * Centralized database access with connection management
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { DatabaseOptimizerService } from '../services/database-optimizer.service';

import type { Prisma } from '@prisma/client';

// Create global Prisma client instance
let prisma: PrismaClient;
let databaseOptimizer: DatabaseOptimizerService;

// Performance optimized configuration
const prismaConfig: Prisma.PrismaClientOptions = {
  log: [
    { emit: 'event' as const, level: 'query' as const },
    { emit: 'event' as const, level: 'error' as const },
    { emit: 'event' as const, level: 'info' as const },
    { emit: 'event' as const, level: 'warn' as const },
  ],
  errorFormat: 'pretty' as const,
  datasourceUrl: process.env.DATABASE_URL,
};

// Initialize Prisma client
function createPrismaClient(): PrismaClient {
  if (process.env.NODE_ENV === 'production') {
    // Production configuration
    return new PrismaClient({
      ...prismaConfig,
      log: ['error', 'warn'],
    });
  } else {
    // Development configuration with query logging
    const client = new PrismaClient(prismaConfig);

    // Log database queries in development
    try {
      client.$on('query' as never, (e: Prisma.QueryEvent) => {
        logger.debug('Database Query', {
          query: e.query,
          params: e.params,
          duration: `${e.duration}ms`,
          timestamp: e.timestamp,
        });
      });

      client.$on('error' as never, (e: Prisma.LogEvent) => {
        logger.error('Database Error', {
          message: e.message,
          timestamp: e.timestamp,
        });
      });

      client.$on('info' as never, (e: Prisma.LogEvent) => {
        logger.info('Database Info', {
          message: e.message,
          timestamp: e.timestamp,
        });
      });

      client.$on('warn' as never, (e: Prisma.LogEvent) => {
        logger.warn('Database Warning', {
          message: e.message,
          timestamp: e.timestamp,
        });
      });
    } catch (error) {
      logger.warn('Failed to setup database event listeners', { error });
    }

    return client;
  }
}

// Get or create Prisma client instance
export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    prisma = createPrismaClient();
    logger.info('Prisma client initialized');
  }
  return prisma;
}

// Get or create database optimizer instance
export function getDatabaseOptimizer(): DatabaseOptimizerService {
  if (!databaseOptimizer) {
    const client = getPrismaClient();
    databaseOptimizer = new DatabaseOptimizerService(client, {
      caching: {
        enabled: process.env.NODE_ENV === 'production',
        defaultTTL: 300, // 5 minutes
        maxCacheSize: 2000,
        queryTypes: {
          select: true,
          count: true,
          aggregate: true
        }
      },
      pooling: {
        maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS || '50'),
        connectionTimeout: 30000,
        idleTimeout: 600000,
        lifetimeTimeout: 3600000
      },
      optimization: {
        enableSlowQueryLogging: true,
        slowQueryThreshold: parseInt(process.env.SLOW_QUERY_THRESHOLD || '1000'),
        enableQueryPlan: process.env.NODE_ENV === 'development',
        batchingEnabled: true,
        maxBatchSize: 100
      },
      monitoring: {
        enabled: true,
        sampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
        metricsRetention: 24 * 60 * 60 * 1000
      }
    });
    logger.info('Database optimizer initialized');
  }
  return databaseOptimizer;
}

// Connect to database
export async function connectDatabase(): Promise<void> {
  try {
    const client = getPrismaClient();
    await client.$connect();
    logger.info('Database connected successfully');
  } catch (error) {
    logger.error('Failed to connect to database', error);
    throw error;
  }
}

// Disconnect from database
export async function disconnectDatabase(): Promise<void> {
  try {
    if (databaseOptimizer) {
      databaseOptimizer.destroy();
    }
    if (prisma) {
      await prisma.$disconnect();
      logger.info('Database disconnected');
    }
  } catch (error) {
    logger.error('Error disconnecting from database', error);
    throw error;
  }
}

// Health check for database connection
export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  optimizerHealth?: ReturnType<typeof databaseOptimizer.getHealthStatus>;
  performance?: ReturnType<typeof databaseOptimizer.getMetrics>;
}> {
  try {
    const client = getPrismaClient();
    await client.$queryRaw`SELECT 1`;
    
    const optimizer = getDatabaseOptimizer();
    const optimizerHealth = optimizer.getHealthStatus();
    const performance = optimizer.getMetrics();
    
    return {
      connected: true,
      optimizerHealth,
      performance
    };
  } catch (error) {
    logger.error('Database health check failed', error);
    return { connected: false };
  }
}

// Export configured Prisma client and optimizer
export const db = getPrismaClient();
export const dbOptimizer = getDatabaseOptimizer();

// Graceful shutdown handling
process.on('beforeExit', async () => {
  await disconnectDatabase();
});

process.on('SIGINT', async () => {
  await disconnectDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await disconnectDatabase();
  process.exit(0);
});

export default db;