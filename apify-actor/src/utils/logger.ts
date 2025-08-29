/**
 * Enhanced Logger for Apify Actor with Backend Integration
 * Provides healthcare-compliant structured logging compatible with backend utilities
 */

import { Actor } from 'apify';

// Import backend logger types and interfaces for compatibility
export interface LogContext {
  [key: string]: unknown;
}

export interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context?: LogContext;
  timestamp: string;
  actorRunId?: string;
}

// Healthcare data types for compliance logging (compatible with backend)
const HEALTHCARE_DATA_TYPES = {
  LEAD_DATA: 'lead_data',
  BUSINESS_INFO: 'business_info',
  CONTACT_DATA: 'contact_data',
  SCRAPING_RESULT: 'scraping_result',
  USER_ACTION: 'user_action',
  SYSTEM_ACCESS: 'system_access',
} as const;

type HealthcareDataType =
  (typeof HEALTHCARE_DATA_TYPES)[keyof typeof HEALTHCARE_DATA_TYPES];

// User interface compatible with backend logging
export interface User {
  id: string;
  email?: string;
  type?: string;
}

class Logger {
  private runId: string;
  private startTime: Date;

  constructor() {
    this.runId = Actor.getEnv().actorRunId || 'unknown';
    this.startTime = new Date();
  }

  /**
   * Generate correlation ID for request tracing (compatible with backend)
   */
  public generateCorrelationId(): string {
    return `actor_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Debug level logging
   */
  public debug(message: string, context?: LogContext): void {
    this.log('debug', message, context);
  }

  /**
   * Info level logging
   */
  public info(message: string, context?: LogContext): void {
    this.log('info', message, context);
  }

  /**
   * Warning level logging
   */
  public warn(message: string, context?: LogContext): void {
    this.log('warn', message, context);
  }

  /**
   * Error level logging
   */
  public error(message: string, context?: LogContext): void {
    this.log('error', message, context);
  }

  /**
   * Log an error object with stack trace
   */
  public exception(error: Error, message?: string, context?: LogContext): void {
    this.log('error', message || error.message, {
      ...context,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
    });
  }

  /**
   * Log performance metrics
   */
  public performance(
    operation: string,
    duration: number,
    context?: LogContext
  ): void {
    this.log('info', `Performance: ${operation}`, {
      ...context,
      performance: {
        operation,
        duration,
        unit: 'ms',
      },
    });
  }

  /**
   * Log progress updates
   */
  public progress(
    operation: string,
    current: number,
    total: number,
    context?: LogContext
  ): void {
    const percentage = Math.round((current / total) * 100);
    this.log('info', `Progress: ${operation}`, {
      ...context,
      progress: {
        operation,
        current,
        total,
        percentage,
        remaining: total - current,
      },
    });
  }

  /**
   * Log request/response information
   */
  public request(
    method: string,
    url: string,
    status?: number,
    duration?: number,
    context?: LogContext
  ): void {
    this.log('info', `${method} ${url}`, {
      ...context,
      request: {
        method,
        url,
        status,
        duration,
      },
    });
  }

  /**
   * Core logging method
   */
  private log(
    level: 'debug' | 'info' | 'warn' | 'error',
    message: string,
    context?: LogContext
  ): void {
    const logEntry: LogEntry = {
      level,
      message,
      context: this.enrichContext(context),
      timestamp: new Date().toISOString(),
      actorRunId: this.runId,
    };

    // Use Apify's built-in logging
    switch (level) {
      case 'debug':
        console.debug(this.formatMessage(logEntry));
        break;
      case 'info':
        console.info(this.formatMessage(logEntry));
        break;
      case 'warn':
        console.warn(this.formatMessage(logEntry));
        break;
      case 'error':
        console.error(this.formatMessage(logEntry));
        break;
    }

    // Store critical logs in key-value store for debugging
    if (level === 'error') {
      this.storeCriticalLog(logEntry).catch(() => {
        // Ignore storage errors to prevent infinite loops
      });
    }
  }

  /**
   * Format log message for console output
   */
  private formatMessage(entry: LogEntry): string {
    const parts = [
      `[${entry.level.toUpperCase()}]`,
      `[${entry.timestamp}]`,
      entry.message,
    ];

    if (entry.context && Object.keys(entry.context).length > 0) {
      parts.push(JSON.stringify(entry.context, null, 2));
    }

    return parts.join(' ');
  }

  /**
   * Enrich context with actor information
   */
  private enrichContext(context?: LogContext): LogContext {
    const baseContext = {
      runId: this.runId,
      uptime: Date.now() - this.startTime.getTime(),
      memory: this.getMemoryUsage(),
    };

    return context ? { ...baseContext, ...context } : baseContext;
  }

  /**
   * Get current memory usage
   */
  private getMemoryUsage(): {
    heapUsed: number;
    heapTotal: number;
    external: number;
  } {
    const usage = process.memoryUsage();
    return {
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024),
      external: Math.round(usage.external / 1024 / 1024),
    };
  }

  /**
   * Store critical logs for debugging
   */
  private async storeCriticalLog(entry: LogEntry): Promise<void> {
    try {
      const keyValueStore = await Actor.openKeyValueStore();
      const logKey = `error_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      await keyValueStore.setValue(logKey, entry);
    } catch (error) {
      // Silently ignore - don't want logging to break the actor
    }
  }

  /**
   * Healthcare compliance audit logging (compatible with backend)
   */
  public logAuditEvent({
    action,
    resource,
    user,
    result = 'success',
    details = {},
    correlationId,
    healthcareDataType,
    complianceRequired = true,
  }: {
    action: string;
    resource: string;
    user: User;
    result?: 'success' | 'failure' | 'denied';
    details?: Record<string, unknown>;
    correlationId?: string;
    healthcareDataType?: HealthcareDataType;
    complianceRequired?: boolean;
  }): void {
    this.log('info', 'Healthcare audit event', {
      action,
      resource,
      user,
      result,
      details,
      correlationId,
      healthcareDataType,
      complianceRequired,
      retentionPeriod: '7years',
      encryptionLevel: 'standard',
    });
  }

  /**
   * Healthcare compliance logging (compatible with backend)
   */
  public logComplianceEvent({
    event,
    complianceType,
    status,
    details,
    user,
    correlationId,
  }: {
    event: string;
    complianceType:
      | 'data_retention'
      | 'access_control'
      | 'audit_trail'
      | 'data_encryption';
    status: 'compliant' | 'non_compliant' | 'warning';
    details: Record<string, unknown>;
    user?: User;
    correlationId?: string;
  }): void {
    this.log('info', 'Healthcare compliance event', {
      event,
      complianceType,
      status,
      details,
      user,
      correlationId,
      complianceRequired: true,
      retentionPeriod: '7years',
    });
  }

  /**
   * Data access logging for healthcare compliance (compatible with backend)
   */
  public logDataAccess({
    userId,
    userEmail,
    action,
    resourceType,
    resourceId,
    correlationId,
    healthcareDataType,
    result = 'success',
  }: {
    userId: string;
    userEmail?: string;
    action: 'read' | 'write' | 'delete' | 'export' | 'import';
    resourceType: 'job' | 'lead' | 'config' | 'user';
    resourceId: string;
    correlationId?: string;
    healthcareDataType?: HealthcareDataType;
    result?: 'success' | 'failure' | 'denied';
  }): void {
    this.logAuditEvent({
      action: `data_${action}`,
      resource: `${resourceType}:${resourceId}`,
      user: { id: userId, email: userEmail, type: 'user' },
      result,
      details: {
        resourceType,
        resourceId,
        dataAccess: true,
      },
      correlationId,
      healthcareDataType,
      complianceRequired: true,
    });
  }

  /**
   * Enhanced healthcare job logging (compatible with backend)
   */
  public logHealthcareJobStart({
    jobId,
    userId,
    filename,
    totalRecords,
    healthcareDataPresent,
    correlationId,
  }: {
    jobId: number;
    userId?: string;
    filename: string;
    totalRecords: number;
    healthcareDataPresent: boolean;
    correlationId?: string;
  }): void {
    const logData = {
      jobId,
      userId,
      filename,
      totalRecords,
      healthcareDataPresent,
      correlationId,
      timestamp: new Date().toISOString(),
    };

    this.info('Healthcare job started', logData);

    if (healthcareDataPresent) {
      this.logAuditEvent({
        action: 'job_start',
        resource: `job:${jobId}`,
        user: { id: userId || 'system', type: userId ? 'user' : 'system' },
        details: {
          filename,
          totalRecords,
          healthcareDataProcessing: true,
        },
        correlationId,
        healthcareDataType: HEALTHCARE_DATA_TYPES.LEAD_DATA,
        complianceRequired: true,
      });
    }
  }

  /**
   * Enhanced error logging with security context (compatible with backend)
   */
  public logEnhancedError({
    error,
    context,
    userId,
    correlationId,
    securityRelevant = false,
    healthcareDataInvolved = false,
  }: {
    error: Error;
    context: Record<string, unknown>;
    userId?: string;
    correlationId?: string;
    securityRelevant?: boolean;
    healthcareDataInvolved?: boolean;
  }): void {
    const errorData = {
      message: error.message,
      stack: error.stack,
      context,
      userId,
      correlationId,
      securityRelevant,
      healthcareDataInvolved,
      timestamp: new Date().toISOString(),
    };

    this.error('Enhanced error logged', errorData);

    if (securityRelevant) {
      this.log('warn', 'Security event detected', {
        event: 'application_error',
        severity: 'medium',
        source: 'application',
        details: {
          error: error.message,
          context,
        },
        user: userId ? { id: userId } : undefined,
      });
    }

    if (healthcareDataInvolved) {
      this.logComplianceEvent({
        event: 'healthcare_data_error',
        complianceType: 'data_encryption',
        status: 'warning',
        details: {
          error: error.message,
          context,
          requiresReview: true,
        },
        user: userId ? { id: userId } : undefined,
        correlationId,
      });
    }
  }

  /**
   * Log match found with healthcare compliance (compatible with backend)
   */
  public logMatchFound(
    leadId: number,
    platform: string,
    confidence: number,
    businessName: string,
    correlationId?: string
  ): void {
    const logData = {
      leadId,
      platform,
      confidence,
      businessName,
      correlationId,
      timestamp: new Date().toISOString(),
    };

    this.info('Match Found', logData);

    // Log data access for healthcare compliance
    this.logDataAccess({
      userId: 'system',
      action: 'write',
      resourceType: 'lead',
      resourceId: leadId.toString(),
      correlationId,
      healthcareDataType: HEALTHCARE_DATA_TYPES.SCRAPING_RESULT,
      result: 'success',
    });
  }

  /**
   * Create a scoped logger with additional context
   */
  public scope(scopeName: string, additionalContext?: LogContext): Logger {
    const scopedLogger = new Logger();
    const originalLog = scopedLogger.log.bind(scopedLogger);

    scopedLogger.log = (level, message, context) => {
      const scopedContext = {
        scope: scopeName,
        ...additionalContext,
        ...context,
      };
      originalLog(level, `[${scopeName}] ${message}`, scopedContext);
    };

    return scopedLogger;
  }

  /**
   * Log actor initialization
   */
  public actorStart(input?: Record<string, unknown>): void {
    this.info('Actor started', {
      input: input ? this.sanitizeInput(input) : undefined,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
      },
    });
  }

  /**
   * Log actor completion
   */
  public actorEnd(results?: Record<string, unknown>[]): void {
    const runtime = Date.now() - this.startTime.getTime();
    this.info('Actor completed', {
      runtime,
      results: results ? this.sanitizeResults(results) : undefined,
      finalMemory: this.getMemoryUsage(),
    });
  }

  /**
   * Sanitize input for logging (remove sensitive data)
   */
  private sanitizeInput(
    input: Record<string, unknown>
  ): Record<string, unknown> {
    const sanitized = { ...input };

    // Remove or mask sensitive fields
    const sensitiveFields = ['apiKey', 'password', 'token', 'secret'];
    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '***masked***';
      }
    }

    // Limit array size in logs
    if (Array.isArray(sanitized.leads) && sanitized.leads.length > 5) {
      sanitized.leads = [
        ...sanitized.leads.slice(0, 3),
        { '...': `${sanitized.leads.length - 3} more items` },
      ];
    }

    return sanitized;
  }

  /**
   * Sanitize results for logging
   */
  private sanitizeResults(
    results: Record<string, unknown>[]
  ): Record<string, unknown> {
    if (Array.isArray(results)) {
      return {
        count: results.length,
        sample: results.slice(0, 3).map((result: Record<string, unknown>) => ({
          organization_name: result.organization_name,
          processing_status: result.processing_status,
          overall_confidence_score: result.overall_confidence_score,
        })),
      };
    }

    return results;
  }
}

// Create singleton logger instance
export const logger = new Logger();

// Export healthcare data types for use in other modules (compatible with backend)
export { HEALTHCARE_DATA_TYPES };
export type { HealthcareDataType };

// Export type definitions
export { Logger };

// Backend-compatible utility functions
export const generateCorrelationId = (): string => {
  return `actor_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
};

// Specialized logger instances for different components (compatible with backend)
export const scrapingLogger = logger.scope('scraping');
export const apiLogger = logger.scope('api');
export const actorLogger = logger.scope('actor');

// Helper functions for common logging patterns (compatible with backend)
export const logJobStart = (
  jobId: number,
  filename: string,
  totalRecords: number,
  correlationId?: string
) => {
  scrapingLogger.info('Job Started', {
    jobId,
    filename,
    totalRecords,
    correlationId,
    timestamp: new Date().toISOString(),
  });
};

export const logJobProgress = (
  jobId: number,
  processed: number,
  total: number,
  successful: number,
  failed: number,
  correlationId?: string
) => {
  scrapingLogger.info('Job Progress', {
    jobId,
    processed,
    total,
    successful,
    failed,
    correlationId,
    percentage: Math.round((processed / total) * 100),
    timestamp: new Date().toISOString(),
  });
};

export const logJobComplete = (
  jobId: number,
  duration: number,
  successful: number,
  failed: number,
  correlationId?: string
) => {
  scrapingLogger.info('Job Completed', {
    jobId,
    duration,
    successful,
    failed,
    correlationId,
    successRate: Math.round((successful / (successful + failed)) * 100),
    timestamp: new Date().toISOString(),
  });
};

export const logScrapingError = (
  leadId: number,
  platform: string,
  error: Error,
  correlationId?: string,
  context?: Record<string, unknown>
) => {
  scrapingLogger.error('Scraping Error', {
    leadId,
    platform,
    error: error.message,
    stack: error.stack,
    correlationId,
    context,
    timestamp: new Date().toISOString(),
  });
};
