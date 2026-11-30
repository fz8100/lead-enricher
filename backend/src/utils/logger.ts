/**
 * Enhanced Winston Logger Configuration
 * Provides structured logging with healthcare compliance and audit trail support
 */

import winston from 'winston';
import path from 'path';
import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { productionLoggerConfig, auditLogger, complianceLogger, securityLogger, performanceLogger } from '../logging/production.config';
// Import types to ensure global Express augmentation is loaded
import '../types/index';

// Define enhanced log levels for healthcare compliance
const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  audit: 3,
  compliance: 4,
  debug: 5,
};

// Healthcare data types for compliance logging
const HEALTHCARE_DATA_TYPES = {
  LEAD_DATA: 'lead_data',
  BUSINESS_INFO: 'business_info',
  CONTACT_DATA: 'contact_data',
  SCRAPING_RESULT: 'scraping_result',
  USER_ACTION: 'user_action',
  SYSTEM_ACCESS: 'system_access'
} as const;

type HealthcareDataType = typeof HEALTHCARE_DATA_TYPES[keyof typeof HEALTHCARE_DATA_TYPES];

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../../logs');

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let log = `${timestamp} [${level}]: ${message}`;
    
    // Add metadata if present
    if (Object.keys(meta).length > 0) {
      log += ` ${JSON.stringify(meta, null, 2)}`;
    }
    
    return log;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create the enhanced logger with healthcare compliance support
export const logger = winston.createLogger(
  process.env.NODE_ENV === 'production' 
    ? productionLoggerConfig 
    : {
        levels: logLevels,
        level: process.env.LOG_LEVEL || 'info',
        format: fileFormat,
        defaultMeta: {
          service: 'lead-enricher-backend',
          version: process.env.npm_package_version || '1.0.0',
        },
  transports: [
    // Console transport for development
    new winston.transports.Console({
      format: consoleFormat,
      level: process.env.NODE_ENV === 'production' ? 'warn' : 'debug',
    }),

    // Error log file
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
    }),

    // Combined log file
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 10,
    }),

    // Application-specific logs
    new winston.transports.File({
      filename: path.join(logsDir, 'scraping.log'),
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json(),
        winston.format((info) => {
          // Only log scraping-related messages
          return info.category === 'scraping' ? info : false;
        })()
      ),
      maxsize: 50 * 1024 * 1024, // 50MB for scraping logs
      maxFiles: 20,
    }),
  ],

  // Handle exceptions and rejections
  exceptionHandlers: [
    new winston.transports.File({ 
      filename: path.join(logsDir, 'exceptions.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
  ],
  
  rejectionHandlers: [
    new winston.transports.File({ 
      filename: path.join(logsDir, 'rejections.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
  ],
});

// Create specialized loggers for different components
export const scrapingLogger = logger.child({ category: 'scraping' });
export const apiLogger = logger.child({ category: 'api' });
export const dbLogger = logger.child({ category: 'database' });

// Export production-specific loggers
export { auditLogger, complianceLogger, securityLogger, performanceLogger };

// Healthcare compliance audit logging functions
export const logAuditEvent = ({
  action,
  resource,
  user,
  result = 'success',
  details = {},
  ip,
  userAgent,
  correlationId,
  healthcareDataType,
  complianceRequired = true
}: {
  action: string;
  resource: string;
  user: { id: string; email?: string; type?: string };
  result?: 'success' | 'failure' | 'denied';
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  correlationId?: string;
  healthcareDataType?: HealthcareDataType;
  complianceRequired?: boolean;
}) => {
  auditLogger.log('audit', 'Healthcare audit event', {
    action,
    resource,
    user,
    result,
    details,
    ip,
    userAgent,
    correlationId,
    healthcareDataType,
    complianceRequired,
    retentionPeriod: '7years',
    encryptionLevel: 'standard'
  });
};

// Healthcare compliance logging
export const logComplianceEvent = ({
  event,
  complianceType,
  status,
  details,
  user,
  correlationId
}: {
  event: string;
  complianceType: 'data_retention' | 'access_control' | 'audit_trail' | 'data_encryption';
  status: 'compliant' | 'non_compliant' | 'warning';
  details: Record<string, unknown>;
  user?: { id: string; email?: string };
  correlationId?: string;
}) => {
  complianceLogger.log('compliance', 'Healthcare compliance event', {
    event,
    complianceType,
    status,
    details,
    user,
    correlationId,
    complianceRequired: true,
    retentionPeriod: '7years'
  });
};

// Security event logging
export const logSecurityEvent = ({
  event,
  severity,
  source,
  details,
  user,
  ip,
  userAgent,
  blocked = false
}: {
  event: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  source: string;
  details: Record<string, unknown>;
  user?: { id: string; email?: string };
  ip?: string;
  userAgent?: string;
  blocked?: boolean;
}) => {
  securityLogger.warn('Security event detected', {
    event,
    severity,
    source,
    details,
    user,
    ip,
    userAgent,
    blocked,
    timestamp: new Date().toISOString()
  });
};

// Performance event logging
export const logPerformanceEvent = ({
  operation,
  duration,
  resource,
  metadata,
  threshold,
  correlationId
}: {
  operation: string;
  duration: number;
  resource: string;
  metadata?: Record<string, unknown>;
  threshold?: number;
  correlationId?: string;
}) => {
  const isSlowOperation = threshold && duration > threshold;
  
  performanceLogger.info('Performance metric', {
    operation,
    duration,
    resource,
    metadata,
    threshold,
    correlationId,
    slow: isSlowOperation,
    timestamp: new Date().toISOString()
  });
  
  if (isSlowOperation) {
    logger.warn('Slow operation detected', {
      operation,
      duration,
      threshold,
      resource,
      correlationId
    });
  }
};

// Data access logging for healthcare compliance
export const logDataAccess = ({
  userId,
  userEmail,
  action,
  resourceType,
  resourceId,
  ip,
  userAgent,
  correlationId,
  healthcareDataType,
  result = 'success'
}: {
  userId: string;
  userEmail?: string;
  action: 'read' | 'write' | 'delete' | 'export' | 'import';
  resourceType: 'job' | 'lead' | 'config' | 'user';
  resourceId: string;
  ip?: string;
  userAgent?: string;
  correlationId?: string;
  healthcareDataType?: HealthcareDataType;
  result?: 'success' | 'failure' | 'denied';
}) => {
  logAuditEvent({
    action: `data_${action}`,
    resource: `${resourceType}:${resourceId}`,
    user: { id: userId, email: userEmail, type: 'user' },
    result,
    details: {
      resourceType,
      resourceId,
      dataAccess: true
    },
    ip,
    userAgent,
    correlationId,
    healthcareDataType,
    complianceRequired: true
  });
};

// Enhanced job logging with healthcare compliance
export const logHealthcareJobStart = ({
  jobId,
  userId,
  filename,
  totalRecords,
  healthcareDataPresent,
  correlationId
}: {
  jobId: number;
  userId?: string;
  filename: string;
  totalRecords: number;
  healthcareDataPresent: boolean;
  correlationId?: string;
}) => {
  const logData = {
    jobId,
    userId,
    filename,
    totalRecords,
    healthcareDataPresent,
    correlationId,
    timestamp: new Date().toISOString()
  };
  
  scrapingLogger.info('Healthcare job started', logData);
  
  if (healthcareDataPresent) {
    logAuditEvent({
      action: 'job_start',
      resource: `job:${jobId}`,
      user: { id: userId || 'system', type: userId ? 'user' : 'system' },
      details: {
        filename,
        totalRecords,
        healthcareDataProcessing: true
      },
      ...(correlationId && { correlationId }),
      healthcareDataType: HEALTHCARE_DATA_TYPES.LEAD_DATA,
      complianceRequired: true
    });
  }
};

// Generate correlation ID for request tracing
export const generateCorrelationId = (): string => {
  return crypto.randomBytes(16).toString('hex');
};

// Enhanced error logging with security context
export const logEnhancedError = ({
  error,
  context,
  userId,
  correlationId,
  securityRelevant = false,
  healthcareDataInvolved = false
}: {
  error: Error;
  context: Record<string, unknown>;
  userId?: string;
  correlationId?: string;
  securityRelevant?: boolean;
  healthcareDataInvolved?: boolean;
}) => {
  const errorData = {
    message: error.message,
    stack: error.stack,
    context,
    userId,
    correlationId,
    securityRelevant,
    healthcareDataInvolved,
    timestamp: new Date().toISOString()
  };
  
  logger.error('Enhanced error logged', errorData);
  
  if (securityRelevant) {
    logSecurityEvent({
      event: 'application_error',
      severity: 'medium',
      source: 'application',
      details: {
        error: error.message,
        context
      },
      ...(userId && { user: { id: userId } })
    });
  }
  
  if (healthcareDataInvolved) {
    logComplianceEvent({
      event: 'healthcare_data_error',
      complianceType: 'data_encryption',
      status: 'warning',
      details: {
        error: error.message,
        context,
        requiresReview: true
      },
      ...(userId && { user: { id: userId } }),
      ...(correlationId && { correlationId })
    });
  }
};

// Helper functions for common logging patterns
export const logJobStart = (jobId: number, filename: string, totalRecords: number) => {
  scrapingLogger.info('Job Started', {
    jobId,
    filename,
    totalRecords,
    timestamp: new Date().toISOString(),
  });
};

export const logJobProgress = (jobId: number, processed: number, total: number, successful: number, failed: number) => {
  scrapingLogger.info('Job Progress', {
    jobId,
    processed,
    total,
    successful,
    failed,
    percentage: Math.round((processed / total) * 100),
    timestamp: new Date().toISOString(),
  });
};

export const logJobComplete = (jobId: number, duration: number, successful: number, failed: number) => {
  scrapingLogger.info('Job Completed', {
    jobId,
    duration,
    successful,
    failed,
    successRate: Math.round((successful / (successful + failed)) * 100),
    timestamp: new Date().toISOString(),
  });
};

export const logScrapingError = (leadId: number, platform: string, error: Error, context?: Record<string, unknown>) => {
  scrapingLogger.error('Scraping Error', {
    leadId,
    platform,
    error: error.message,
    stack: error.stack,
    context,
    timestamp: new Date().toISOString(),
  });
};

export const logMatchFound = (leadId: number, platform: string, confidence: number, businessName: string, correlationId?: string) => {
  const logData = {
    leadId,
    platform,
    confidence,
    businessName,
    correlationId,
    timestamp: new Date().toISOString(),
  };
  
  scrapingLogger.info('Match Found', logData);
  
  // Log data access for healthcare compliance
  logDataAccess({
    userId: 'system',
    action: 'write',
    resourceType: 'lead',
    resourceId: leadId.toString(),
    ...(correlationId && { correlationId }),
    healthcareDataType: HEALTHCARE_DATA_TYPES.SCRAPING_RESULT,
    result: 'success'
  });
};

// Export healthcare data types for use in other modules
export { HEALTHCARE_DATA_TYPES };
export type { HealthcareDataType };

// Enhanced request logging middleware helper
export const createRequestLogger = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const correlationId = generateCorrelationId();
    req.correlationId = correlationId;
    
    const startTime = Date.now();
    
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      
      const logData = {
        method: req.method,
        url: req.url,
        statusCode: res.statusCode,
        duration,
        correlationId,
        userAgent: req.get('User-Agent'),
        ip: req.ip || req.connection.remoteAddress,
        userId: req.user?.id,
        timestamp: new Date().toISOString()
      };
      
      apiLogger.info('HTTP Request', logData);
      
      // Log slow requests as performance events
      if (duration > 1000) {
        logPerformanceEvent({
          operation: `${req.method} ${req.url}`,
          duration,
          resource: 'api_endpoint',
          threshold: 1000,
          correlationId,
          metadata: {
            statusCode: res.statusCode,
            userAgent: req.get('User-Agent')
          }
        });
      }
      
      // Log failed requests as security events if relevant
      if (res.statusCode >= 400) {
        logSecurityEvent({
          event: 'http_error',
          severity: res.statusCode >= 500 ? 'high' : 'medium',
          source: 'api',
          details: {
            method: req.method,
            url: req.url,
            statusCode: res.statusCode,
            duration
          },
          ...(req.user && { 
            user: { 
              id: String(req.user.id), 
              email: req.user.email ? String(req.user.email) : undefined
            }
          }),
          ip: req.ip || req.connection.remoteAddress,
          userAgent: req.get('User-Agent')
        });
      }
    });
    
    next();
  };
};

// Export default logger
export default logger;