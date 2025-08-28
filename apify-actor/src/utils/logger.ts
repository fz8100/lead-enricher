/**
 * Logger utility for Apify Actor
 * Provides structured logging for the lead enrichment actor
 */

import { Actor } from 'apify';

export interface LogContext {
  [key: string]: any;
}

export interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context?: LogContext;
  timestamp: string;
  actorRunId?: string;
}

class Logger {
  private runId: string;
  private startTime: Date;

  constructor() {
    this.runId = Actor.getEnv().actorRunId || 'unknown';
    this.startTime = new Date();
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
        stack: error.stack
      }
    });
  }

  /**
   * Log performance metrics
   */
  public performance(operation: string, duration: number, context?: LogContext): void {
    this.log('info', `Performance: ${operation}`, {
      ...context,
      performance: {
        operation,
        duration,
        unit: 'ms'
      }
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
        remaining: total - current
      }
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
        duration
      }
    });
  }

  /**
   * Core logging method
   */
  private log(level: 'debug' | 'info' | 'warn' | 'error', message: string, context?: LogContext): void {
    const logEntry: LogEntry = {
      level,
      message,
      context: this.enrichContext(context),
      timestamp: new Date().toISOString(),
      actorRunId: this.runId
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
      entry.message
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
      memory: this.getMemoryUsage()
    };

    return context ? { ...baseContext, ...context } : baseContext;
  }

  /**
   * Get current memory usage
   */
  private getMemoryUsage(): { heapUsed: number; heapTotal: number; external: number } {
    const usage = process.memoryUsage();
    return {
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024),
      external: Math.round(usage.external / 1024 / 1024)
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
   * Create a scoped logger with additional context
   */
  public scope(scopeName: string, additionalContext?: LogContext): Logger {
    const scopedLogger = new Logger();
    const originalLog = scopedLogger.log.bind(scopedLogger);
    
    scopedLogger.log = (level, message, context) => {
      const scopedContext = {
        scope: scopeName,
        ...additionalContext,
        ...context
      };
      originalLog(level, `[${scopeName}] ${message}`, scopedContext);
    };

    return scopedLogger;
  }

  /**
   * Log actor initialization
   */
  public actorStart(input?: any): void {
    this.info('Actor started', {
      input: input ? this.sanitizeInput(input) : undefined,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      }
    });
  }

  /**
   * Log actor completion
   */
  public actorEnd(results?: any): void {
    const runtime = Date.now() - this.startTime.getTime();
    this.info('Actor completed', {
      runtime,
      results: results ? this.sanitizeResults(results) : undefined,
      finalMemory: this.getMemoryUsage()
    });
  }

  /**
   * Sanitize input for logging (remove sensitive data)
   */
  private sanitizeInput(input: any): any {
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
        { '...': `${sanitized.leads.length - 3} more items` }
      ];
    }

    return sanitized;
  }

  /**
   * Sanitize results for logging
   */
  private sanitizeResults(results: any): any {
    if (Array.isArray(results)) {
      return {
        count: results.length,
        sample: results.slice(0, 3).map((result: any) => ({
          organization_name: result.organization_name,
          processing_status: result.processing_status,
          overall_confidence_score: result.overall_confidence_score
        }))
      };
    }

    return results;
  }
}

// Create singleton logger instance
export const logger = new Logger();

// Export type definitions
export type { LogContext, LogEntry };
export { Logger };