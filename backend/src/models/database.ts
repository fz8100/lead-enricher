/**
 * Database Connection and Prisma Client
 * Centralized database access with connection management
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

// Create global Prisma client instance
let prisma: PrismaClient;

// Prisma client configuration
import type { Prisma } from '@prisma/client';

// Performance optimized configuration
const prismaConfig = {
  log: [
    { emit: 'event' as const, level: 'query' as const },
    { emit: 'event' as const, level: 'error' as const },
    { emit: 'event' as const, level: 'info' as const },
    { emit: 'event' as const, level: 'warn' as const },
  ],
  errorFormat: 'pretty' as const,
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
    client.$on('query', (e: Prisma.QueryEvent) => {
      logger.debug('Database Query', {
        query: e.query,
        params: e.params,
        duration: `${e.duration}ms`,
        timestamp: e.timestamp,
      });
    });

    client.$on('error', (e: Prisma.LogEvent) => {
      logger.error('Database Error', {
        message: e.message,
        timestamp: e.timestamp,
      });
    });

    client.$on('info', (e: Prisma.LogEvent) => {
      logger.info('Database Info', {
        message: e.message,
        timestamp: e.timestamp,
      });
    });

    client.$on('warn', (e: Prisma.LogEvent) => {
      logger.warn('Database Warning', {
        message: e.message,
        timestamp: e.timestamp,
      });
    });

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
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const client = getPrismaClient();
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error('Database health check failed', error);
    return false;
  }
}

// Export configured Prisma client
export const db = getPrismaClient();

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