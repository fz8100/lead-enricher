/**
 * Production Configuration for Healthcare Lead Enricher System
 * Comprehensive configuration for production deployment with healthcare compliance
 */

export interface ProductionConfig {
  database: {
    connectionPoolSize: number;
    queryTimeout: number;
    backupSchedule: string;
    encryptionAtRest: boolean;
    retryAttempts: number;
    connectionTimeout: number;
  };
  api: {
    rateLimiting: RateLimitConfig;
    authentication: AuthConfig;
    corsSettings: CorsConfig;
    healthChecks: HealthCheckConfig;
    requestTimeout: number;
  };
  monitoring: {
    metricsCollection: boolean;
    errorTracking: boolean;
    performanceMonitoring: boolean;
    alertingThresholds: AlertConfig;
    healthCheckInterval: number;
  };
  healthcare: {
    dataRetention: DataRetentionConfig;
    auditLogging: boolean;
    complianceReporting: boolean;
    encryptSensitiveData: boolean;
  };
  security: {
    enableHTTPS: boolean;
    secureHeaders: boolean;
    inputValidation: boolean;
    dataEncryption: boolean;
  };
  performance: {
    processingThresholds: ProcessingThresholds;
    resourceLimits: ResourceLimits;
    antiDetection: AntiDetectionConfig;
  };
}

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipFailedRequests: boolean;
  skipSuccessfulRequests: boolean;
}

interface AuthConfig {
  sessionTimeout: number;
  jwtExpiration: number;
  requireAuthentication: boolean;
  enableTwoFactor: boolean;
}

interface CorsConfig {
  origin: string[];
  credentials: boolean;
  methods: string[];
  allowedHeaders: string[];
}

interface HealthCheckConfig {
  endpoints: string[];
  timeout: number;
  retryAttempts: number;
  criticalServices: string[];
}

interface AlertConfig {
  processingSpeedThreshold: number;
  errorRateThreshold: number;
  responseTimeThreshold: number;
  memoryUsageThreshold: number;
  blockingRateThreshold: number;
  diskSpaceThreshold: number;
}

interface DataRetentionConfig {
  retentionPeriodDays: number;
  archiveAfterDays: number;
  enableAutoCleanup: boolean;
  backupBeforeCleanup: boolean;
}

interface ProcessingThresholds {
  minLeadsPerHour: number;
  maxConcurrentJobs: number;
  maxProcessingTime: number;
  accuracyThreshold: number;
}

interface ResourceLimits {
  maxMemoryUsage: number;
  maxCpuUsage: number;
  maxDiskUsage: number;
  maxDatabaseConnections: number;
}

interface AntiDetectionConfig {
  enableProxyRotation: boolean;
  maxConcurrentRequests: number;
  requestDelayMs: number;
  enableUserAgentRotation: boolean;
  enableHeaderRandomization: boolean;
}

const productionConfig: ProductionConfig = {
  database: {
    connectionPoolSize: parseInt(process.env.DATABASE_POOL_SIZE || '20', 10),
    queryTimeout: parseInt(process.env.DATABASE_QUERY_TIMEOUT || '30000', 10),
    backupSchedule: process.env.BACKUP_SCHEDULE || '0 2 * * *',
    encryptionAtRest: process.env.DATABASE_ENABLE_ENCRYPTION === 'true',
    retryAttempts: 3,
    connectionTimeout: 10000,
  },
  api: {
    rateLimiting: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
      maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
      skipFailedRequests: false,
      skipSuccessfulRequests: false,
    },
    authentication: {
      sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
      jwtExpiration: 8 * 60 * 60 * 1000, // 8 hours
      requireAuthentication: true,
      enableTwoFactor: false,
    },
    corsSettings: {
      origin: [process.env.FRONTEND_URL || 'https://your-domain.com'],
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    },
    healthChecks: {
      endpoints: ['/health', '/health/api', '/health/database', '/health/system'],
      timeout: parseInt(process.env.HEALTH_CHECK_TIMEOUT || '5000', 10),
      retryAttempts: 3,
      criticalServices: ['database', 'redis', 'api'],
    },
    requestTimeout: parseInt(process.env.API_REQUEST_TIMEOUT || '10000', 10),
  },
  monitoring: {
    metricsCollection: process.env.ENABLE_METRICS === 'true',
    errorTracking: process.env.ENABLE_ERROR_TRACKING === 'true',
    performanceMonitoring: process.env.ENABLE_PERFORMANCE_MONITORING === 'true',
    alertingThresholds: {
      processingSpeedThreshold: parseInt(process.env.PROCESSING_SPEED_THRESHOLD || '50', 10),
      errorRateThreshold: parseFloat(process.env.ERROR_RATE_THRESHOLD || '0.1'),
      responseTimeThreshold: parseInt(process.env.API_RESPONSE_TIME_THRESHOLD || '500', 10),
      memoryUsageThreshold: parseFloat(process.env.MEMORY_USAGE_THRESHOLD || '0.8'),
      blockingRateThreshold: parseFloat(process.env.BLOCKING_RATE_THRESHOLD || '0.15'),
      diskSpaceThreshold: 0.85, // 85%
    },
    healthCheckInterval: parseInt(process.env.HEALTH_CHECK_INTERVAL || '30000', 10),
  },
  healthcare: {
    dataRetention: {
      retentionPeriodDays: parseInt(process.env.DATA_RETENTION_DAYS || '2555', 10), // 7 years
      archiveAfterDays: 365, // 1 year
      enableAutoCleanup: false, // Manual cleanup for healthcare data
      backupBeforeCleanup: true,
    },
    auditLogging: process.env.ENABLE_AUDIT_LOGGING === 'true',
    complianceReporting: process.env.ENABLE_COMPLIANCE_REPORTING === 'true',
    encryptSensitiveData: process.env.AUDIT_LOG_ENCRYPTION === 'true',
  },
  security: {
    enableHTTPS: true,
    secureHeaders: true,
    inputValidation: true,
    dataEncryption: true,
  },
  performance: {
    processingThresholds: {
      minLeadsPerHour: parseInt(process.env.PROCESSING_SPEED_THRESHOLD || '50', 10),
      maxConcurrentJobs: 5,
      maxProcessingTime: 30 * 60 * 1000, // 30 minutes
      accuracyThreshold: 0.9, // 90%
    },
    resourceLimits: {
      maxMemoryUsage: parseFloat(process.env.MEMORY_USAGE_THRESHOLD || '0.8'),
      maxCpuUsage: 0.8, // 80%
      maxDiskUsage: 0.85, // 85%
      maxDatabaseConnections: parseInt(process.env.DATABASE_POOL_SIZE || '20', 10),
    },
    antiDetection: {
      enableProxyRotation: process.env.ENABLE_PROXY_ROTATION === 'true',
      maxConcurrentRequests: parseInt(process.env.MAX_CONCURRENT_REQUESTS || '5', 10),
      requestDelayMs: parseInt(process.env.REQUEST_DELAY_MS || '2000', 10),
      enableUserAgentRotation: process.env.USER_AGENT_ROTATION === 'true',
      enableHeaderRandomization: true,
    },
  },
};

export default productionConfig;