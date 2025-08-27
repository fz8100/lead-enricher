/**
 * Global Error Handler Middleware
 * Provides consistent error handling across the application
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { Prisma } from '@prisma/client';

// Custom error class for application-specific errors
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public code?: string;

  constructor(message: string, statusCode: number = 500, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.code = code;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// Error response interface
interface ErrorResponse {
  error: string;
  message: string;
  status: number;
  timestamp: string;
  path?: string;
  code?: string;
  details?: unknown;
  requestId?: string;
}

// Development error response with stack trace
interface DevelopmentErrorResponse extends ErrorResponse {
  stack?: string;
}

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void => {
  // Generate unique request ID for tracking
  const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Default error values
  let statusCode = 500;
  let message = 'Internal Server Error';
  let code: string | undefined;
  let details: unknown;

  // Handle different types of errors
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // Handle Prisma database errors
    ({ statusCode, message, code, details } = handlePrismaError(err));
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Database validation error';
    code = 'DATABASE_VALIDATION_ERROR';
    details = err.message;
  } else if (err.name === 'ValidationError') {
    // Handle validation errors (Joi/Zod)
    statusCode = 400;
    message = 'Validation Error';
    code = 'VALIDATION_ERROR';
    details = err.message;
  } else if (err.name === 'MulterError') {
    // Handle file upload errors
    statusCode = 400;
    message = 'File upload error';
    code = 'FILE_UPLOAD_ERROR';
    details = err.message;
  } else if (err.name === 'SyntaxError' && err.message.includes('JSON')) {
    // Handle JSON parsing errors
    statusCode = 400;
    message = 'Invalid JSON in request body';
    code = 'INVALID_JSON';
  } else if (err.name === 'UnauthorizedError') {
    statusCode = 401;
    message = 'Unauthorized';
    code = 'UNAUTHORIZED';
  } else if (err.name === 'ForbiddenError') {
    statusCode = 403;
    message = 'Forbidden';
    code = 'FORBIDDEN';
  }

  // Log the error with context
  const errorContext = {
    requestId,
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    body: req.method !== 'GET' ? req.body : undefined,
    params: req.params,
    query: req.query,
    statusCode,
    code,
    details,
  };

  if (statusCode >= 500) {
    logger.error('Server Error', {
      ...errorContext,
      error: err.message,
      stack: err.stack,
    });
  } else {
    logger.warn('Client Error', {
      ...errorContext,
      error: err.message,
    });
  }

  // Prepare error response
  const errorResponse: ErrorResponse = {
    error: getErrorType(statusCode),
    message,
    status: statusCode,
    timestamp: new Date().toISOString(),
    path: req.path,
    code,
    requestId,
  };

  // Add details in development mode
  if (details && (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test')) {
    errorResponse.details = details;
  }

  // Add stack trace in development mode
  if (process.env.NODE_ENV === 'development') {
    (errorResponse as DevelopmentErrorResponse).stack = err.stack;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

// Handle Prisma-specific errors
function handlePrismaError(err: Prisma.PrismaClientKnownRequestError): {
  statusCode: number;
  message: string;
  code: string;
  details: unknown;
} {
  switch (err.code) {
    case 'P2000':
      return {
        statusCode: 400,
        message: 'The provided value is too long for the field',
        code: 'VALUE_TOO_LONG',
        details: err.meta,
      };
    case 'P2001':
      return {
        statusCode: 404,
        message: 'Record not found',
        code: 'RECORD_NOT_FOUND',
        details: err.meta,
      };
    case 'P2002':
      return {
        statusCode: 409,
        message: 'A record with this value already exists',
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        details: err.meta,
      };
    case 'P2003':
      return {
        statusCode: 400,
        message: 'Foreign key constraint violation',
        code: 'FOREIGN_KEY_VIOLATION',
        details: err.meta,
      };
    case 'P2025':
      return {
        statusCode: 404,
        message: 'Record to update/delete not found',
        code: 'RECORD_NOT_FOUND',
        details: err.meta,
      };
    default:
      return {
        statusCode: 500,
        message: 'Database error',
        code: 'DATABASE_ERROR',
        details: process.env.NODE_ENV === 'development' ? err.meta : undefined,
      };
  }
}

// Get error type based on status code
function getErrorType(statusCode: number): string {
  if (statusCode >= 400 && statusCode < 500) {
    return 'Client Error';
  } else if (statusCode >= 500) {
    return 'Server Error';
  }
  return 'Unknown Error';
}

// Helper function to create and throw app errors
export const createError = (message: string, statusCode: number = 500, code?: string): never => {
  throw new AppError(message, statusCode, code);
};

// Async error wrapper to catch promises automatically
export const catchAsync = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// 404 handler for unmatched routes
export const notFoundHandler = (req: Request, res: Response, next: NextFunction): void => {
  const error = new AppError(`Route ${req.originalUrl} not found`, 404, 'ROUTE_NOT_FOUND');
  next(error);
};