/**
 * Production Logging Configuration
 * Structured logging with healthcare compliance and audit trail support
 */

import winston from 'winston';
import path from 'path';

// Logging interfaces
interface _LogEntry {
  timestamp: string;
  level: string;
  service: string;
  message: string;
  environment?: string;
  version?: string;
  pid?: number;
  hostname?: string;
  correlationId?: string;
  user?: {
    id?: string;
    email?: string;
    ip?: string;
  };
  healthcare?: {
    jobId?: number;
    leadId?: string;
    dataType: string;
    complianceLevel: string;
  };
  [key: string]: unknown;
}

interface LogMeta {
  correlationId?: string;
  requestId?: string;
  userId?: string;
  userEmail?: string;
  userIp?: string;
  jobId?: number;
  leadId?: string;
  healthcareData?: {
    type: string;
    [key: string]: unknown;
  };
  complianceLevel?: string;
  [key: string]: unknown;
}

// Custom log levels for healthcare compliance
const customLevels = {
  levels: {
    error: 0,
    warn: 1,
    info: 2,
    audit: 3,
    compliance: 4,
    debug: 5
  },
  colors: {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    audit: 'blue',
    compliance: 'magenta',
    debug: 'cyan'
  }
};

// Add colors to winston
winston.addColors(customLevels.colors);

// Custom format for structured logging
const structuredFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf((info: winston.Logform.TransformableInfo) => {
    const { timestamp, level, message, ...meta } = info as LogMeta & winston.Logform.TransformableInfo;
    
    // Structure log entry for healthcare compliance
    const logEntry: _LogEntry = {
      timestamp: timestamp as string,
      level: level.toUpperCase(),
      message: message as string,
      service: 'lead-enricher',
      environment: process.env.NODE_ENV || 'development',
      version: process.env.npm_package_version || '1.0.0',
      pid: process.pid,
      hostname: require('os').hostname(),
      ...meta
    };

    // Add correlation ID if available
    if (meta.correlationId || meta.requestId) {
      logEntry.correlationId = meta.correlationId || meta.requestId;
    }

    // Add user context for audit logs
    if (meta.userId || meta.userEmail) {
      logEntry.user = {
        id: meta.userId,
        email: meta.userEmail,
        ip: meta.userIp
      };
    }

    // Add healthcare-specific context
    if (meta.jobId || meta.leadId || meta.healthcareData) {
      logEntry.healthcare = {
        jobId: meta.jobId,
        leadId: meta.leadId,
        dataType: meta.healthcareData?.type || 'unknown',
        complianceLevel: meta.complianceLevel || 'standard'
      };
    }

    return JSON.stringify(logEntry);
  })
);

// Audit log format for healthcare compliance
const auditFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.printf((info) => {
    const auditEntry = {
      timestamp: info.timestamp,
      level: 'AUDIT',
      action: info.action,
      resource: info.resource,
      user: info.user || { id: 'system', type: 'system' },
      result: info.result || 'success',
      details: info.details || {},
      ip: info.ip || 'unknown',
      userAgent: info.userAgent,
      correlationId: info.correlationId,
      healthcare: {
        dataType: info.healthcareDataType,
        complianceRequired: info.complianceRequired || true,
        retentionPeriod: info.retentionPeriod || '7years',
        encryptionLevel: info.encryptionLevel || 'standard'
      },
      service: 'lead-enricher',
      environment: process.env.NODE_ENV || 'development'
    };

    return JSON.stringify(auditEntry);
  })
);

// File rotation configuration
const getRotateFileOptions = (filename: string) => ({
  filename: path.join(process.cwd(), 'logs', filename),
  handleExceptions: true,
  handleRejections: true,
  maxSize: process.env.LOG_MAX_FILE_SIZE || '100MB',
  maxFiles: parseInt(process.env.LOG_RETENTION_DAYS || '90', 10),
  tailable: true,
  zippedArchive: true,
});

// Production transports
const productionTransports: winston.transport[] = [
  // Console transport for container logs
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.simple()
    ),
    level: process.env.LOG_LEVEL || 'info'
  }),

  // Combined application logs
  new winston.transports.File({
    ...getRotateFileOptions('combined.log'),
    format: structuredFormat,
    level: 'info'
  }),

  // Error logs
  new winston.transports.File({
    ...getRotateFileOptions('error.log'),
    format: structuredFormat,
    level: 'error'
  }),

  // Audit logs for healthcare compliance
  new winston.transports.File({
    ...getRotateFileOptions('audit.log'),
    format: auditFormat,
    level: 'audit'
  }),

  // Compliance logs for healthcare regulatory requirements
  new winston.transports.File({
    ...getRotateFileOptions('compliance.log'),
    format: auditFormat,
    level: 'compliance'
  }),

  // Scraping operation logs
  new winston.transports.File({
    ...getRotateFileOptions('scraping.log'),
    format: structuredFormat,
    level: 'info'
  }),

  // Security logs
  new winston.transports.File({
    ...getRotateFileOptions('security.log'),
    format: structuredFormat,
    level: 'warn'
  }),

  // Performance logs
  new winston.transports.File({
    ...getRotateFileOptions('performance.log'),
    format: structuredFormat,
    level: 'info'
  })
];

// Create logs directory if it doesn't exist
const logsDir = path.join(process.cwd(), 'logs');
if (!require('fs').existsSync(logsDir)) {
  require('fs').mkdirSync(logsDir, { recursive: true });
}

// Production logger configuration
export const productionLoggerConfig = {
  levels: customLevels.levels,
  level: process.env.LOG_LEVEL || 'info',
  format: structuredFormat,
  defaultMeta: {
    service: 'lead-enricher',
    environment: process.env.NODE_ENV || 'production',
    version: process.env.npm_package_version || '1.0.0'
  },
  transports: productionTransports,
  exitOnError: false,
  handleExceptions: true,
  handleRejections: true,
};

// Specialized loggers for different aspects
export const auditLogger = winston.createLogger({
  levels: customLevels.levels,
  level: 'audit',
  format: auditFormat,
  transports: [
    new winston.transports.File({
      ...getRotateFileOptions('audit.log'),
      format: auditFormat
    })
  ],
  exitOnError: false
});

export const complianceLogger = winston.createLogger({
  levels: customLevels.levels,
  level: 'compliance',
  format: auditFormat,
  transports: [
    new winston.transports.File({
      ...getRotateFileOptions('compliance.log'),
      format: auditFormat
    })
  ],
  exitOnError: false
});

export const securityLogger = winston.createLogger({
  levels: customLevels.levels,
  level: 'warn',
  format: structuredFormat,
  transports: [
    new winston.transports.File({
      ...getRotateFileOptions('security.log'),
      format: structuredFormat
    })
  ],
  exitOnError: false
});

export const performanceLogger = winston.createLogger({
  levels: customLevels.levels,
  level: 'info',
  format: structuredFormat,
  transports: [
    new winston.transports.File({
      ...getRotateFileOptions('performance.log'),
      format: structuredFormat
    })
  ],
  exitOnError: false
});

export default productionLoggerConfig;