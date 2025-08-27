/**
 * Comprehensive Error Handler
 * Professional error display and recovery for healthcare applications
 */

import React, { useState, useEffect, ReactNode, ErrorInfo } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  Home,
  Bug,
  ExternalLink,
  Copy,
  CheckCircle2,
  XCircle,
  Info,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Phone,
  Mail,
  Shield,
  Clock
} from 'lucide-react';
import { cn } from '@/utils';

export interface ErrorDetails {
  name: string;
  message: string;
  stack?: string;
  code?: string;
  statusCode?: number;
  timestamp: Date;
  userAgent: string;
  url: string;
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, any>;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
  errorId?: string;
}

export interface ErrorPageProps {
  error?: ErrorDetails;
  onRetry?: () => void;
  onReportError?: (error: ErrorDetails) => void;
  showTechnicalDetails?: boolean;
  userFriendlyMessage?: string;
  suggestedActions?: string[];
  supportContact?: {
    email?: string;
    phone?: string;
    hours?: string;
  };
  className?: string;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: (error: ErrorDetails) => ReactNode;
  onError?: (error: ErrorDetails) => void;
  showReportButton?: boolean;
  enableErrorReporting?: boolean;
}

export interface ApiErrorProps {
  error: {
    status?: number;
    code?: string;
    message: string;
    details?: any;
  };
  onRetry?: () => void;
  retryCount?: number;
  maxRetries?: number;
  className?: string;
}

export interface NetworkErrorProps {
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

// Helper function to generate user-friendly error messages
function getUserFriendlyMessage(error: ErrorDetails): string {
  const { statusCode, code, message } = error;

  // HTTP Status Code Messages
  if (statusCode) {
    switch (statusCode) {
      case 400:
        return 'The request was invalid. Please check your input and try again.';
      case 401:
        return 'You need to log in to access this resource.';
      case 403:
        return 'You don\'t have permission to access this resource.';
      case 404:
        return 'The requested resource was not found.';
      case 408:
        return 'The request timed out. Please try again.';
      case 429:
        return 'Too many requests. Please wait a moment before trying again.';
      case 500:
        return 'An internal server error occurred. Our team has been notified.';
      case 502:
        return 'The server is temporarily unavailable. Please try again later.';
      case 503:
        return 'The service is currently under maintenance. Please try again later.';
      default:
        return `Server error (${statusCode}). Please try again or contact support.`;
    }
  }

  // Application-specific error codes
  if (code) {
    switch (code.toUpperCase()) {
      case 'NETWORK_ERROR':
        return 'Unable to connect to the server. Please check your internet connection.';
      case 'TIMEOUT_ERROR':
        return 'The request took too long to complete. Please try again.';
      case 'VALIDATION_ERROR':
        return 'Some information is missing or incorrect. Please check the form and try again.';
      case 'SCRAPING_BLOCKED':
        return 'Data retrieval was temporarily blocked. The system will retry automatically.';
      case 'RATE_LIMITED':
        return 'Too many requests were made too quickly. Please wait and try again.';
      case 'CSV_PARSE_ERROR':
        return 'There was a problem reading your CSV file. Please check the format and try again.';
      case 'FILE_TOO_LARGE':
        return 'The uploaded file is too large. Please use a smaller file.';
      case 'INVALID_FILE_FORMAT':
        return 'The file format is not supported. Please upload a CSV file.';
      default:
        break;
    }
  }

  // Fallback to original message with improvements
  if (message) {
    // Remove technical jargon and make it more user-friendly
    return message
      .replace(/TypeError:/gi, 'Data format error:')
      .replace(/ReferenceError:/gi, 'Missing information:')
      .replace(/SyntaxError:/gi, 'Format error:')
      .replace(/fetch/gi, 'data retrieval')
      .replace(/axios/gi, 'request')
      .replace(/undefined/gi, 'missing information');
  }

  return 'An unexpected error occurred. Please try again or contact support.';
}

// Get suggested actions based on error type
function getSuggestedActions(error: ErrorDetails): string[] {
  const { statusCode, code } = error;
  const actions: string[] = [];

  if (statusCode) {
    switch (statusCode) {
      case 400:
        actions.push('Check that all required fields are filled out correctly');
        actions.push('Verify that uploaded files are in the correct format');
        break;
      case 401:
        actions.push('Try logging out and logging back in');
        actions.push('Check if your session has expired');
        break;
      case 403:
        actions.push('Contact your administrator for access permissions');
        break;
      case 404:
        actions.push('Check the URL or navigate back to the dashboard');
        actions.push('The resource may have been moved or deleted');
        break;
      case 408:
      case 504:
        actions.push('Check your internet connection');
        actions.push('Try again with a smaller file or dataset');
        break;
      case 429:
        actions.push('Wait a few minutes before trying again');
        actions.push('Reduce the frequency of requests');
        break;
      case 500:
      case 502:
      case 503:
        actions.push('Try again in a few minutes');
        actions.push('Contact support if the problem persists');
        break;
    }
  }

  if (code) {
    switch (code.toUpperCase()) {
      case 'NETWORK_ERROR':
        actions.push('Check your internet connection');
        actions.push('Try refreshing the page');
        actions.push('Disable any VPN or proxy temporarily');
        break;
      case 'CSV_PARSE_ERROR':
        actions.push('Verify your CSV file has the correct headers');
        actions.push('Check for any special characters or formatting issues');
        actions.push('Try exporting the CSV from your source system again');
        break;
      case 'SCRAPING_BLOCKED':
        actions.push('The system will automatically retry');
        actions.push('Consider reducing the processing speed in settings');
        break;
      case 'RATE_LIMITED':
        actions.push('Wait 5-10 minutes before trying again');
        actions.push('Consider processing smaller batches');
        break;
    }
  }

  // Default actions
  if (actions.length === 0) {
    actions.push('Try refreshing the page');
    actions.push('Check your internet connection');
    actions.push('Contact support if the problem continues');
  }

  return actions;
}

// Technical Error Details Component
function TechnicalDetails({ error, className }: { error: ErrorDetails; className?: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyError = async () => {
    const errorText = `
Error: ${error.name}
Message: ${error.message}
Code: ${error.code || 'N/A'}
Status: ${error.statusCode || 'N/A'}
Timestamp: ${error.timestamp.toISOString()}
URL: ${error.url}
User Agent: ${error.userAgent}
Stack: ${error.stack || 'N/A'}
    `.trim();

    try {
      await navigator.clipboard.writeText(errorText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy error details:', err);
    }
  };

  return (
    <div className={cn('healthcare-card', className)}>
      <div className="healthcare-card-header">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center justify-between w-full text-left"
        >
          <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Bug className="w-5 h-5" />
            Technical Details
          </h3>
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-400" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="healthcare-card-body">
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Error Type
                </label>
                <p className="text-gray-900 font-mono">{error.name}</p>
              </div>
              
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Error Code
                </label>
                <p className="text-gray-900 font-mono">{error.code || 'N/A'}</p>
              </div>
              
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Status Code
                </label>
                <p className="text-gray-900 font-mono">{error.statusCode || 'N/A'}</p>
              </div>
              
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Timestamp
                </label>
                <p className="text-gray-900 font-mono">
                  {error.timestamp.toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                Error Message
              </label>
              <div className="bg-gray-50 border rounded-lg p-3">
                <p className="text-sm text-gray-900 font-mono break-all">
                  {error.message}
                </p>
              </div>
            </div>

            {error.stack && (
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                  Stack Trace
                </label>
                <div className="bg-gray-50 border rounded-lg p-3 max-h-48 overflow-y-auto">
                  <pre className="text-xs text-gray-700 font-mono whitespace-pre-wrap">
                    {error.stack}
                  </pre>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-gray-200">
              <p className="text-xs text-gray-500">
                This information helps our team diagnose and fix issues
              </p>
              
              <button
                onClick={handleCopyError}
                className="btn-outline flex items-center gap-2 text-sm"
              >
                {copied ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Details
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Main Error Page Component
export function ErrorPage({
  error,
  onRetry,
  onReportError,
  showTechnicalDetails = false,
  userFriendlyMessage,
  suggestedActions,
  supportContact,
  className
}: ErrorPageProps) {
  const friendlyMessage = userFriendlyMessage || (error ? getUserFriendlyMessage(error) : 'Something went wrong');
  const actions = suggestedActions || (error ? getSuggestedActions(error) : []);

  const handleReportError = () => {
    if (error && onReportError) {
      onReportError(error);
    }
  };

  return (
    <div className={cn('min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8', className)}>
      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="healthcare-card">
          <div className="healthcare-card-body text-center">
            {/* Error Icon */}
            <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-6">
              <AlertTriangle className="w-8 h-8 text-red-600" />
            </div>

            {/* Error Title */}
            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              Oops! Something went wrong
            </h1>

            {/* User-Friendly Message */}
            <div className="mb-8">
              <p className="text-lg text-gray-600 mb-4">
                {friendlyMessage}
              </p>
              
              {error?.statusCode === 503 && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Info className="w-5 h-5 text-blue-600" />
                    <h3 className="font-semibold text-blue-900">System Maintenance</h3>
                  </div>
                  <p className="text-sm text-blue-700">
                    We're currently performing scheduled maintenance to improve your experience. 
                    Service will be restored shortly.
                  </p>
                </div>
              )}
            </div>

            {/* Suggested Actions */}
            {actions.length > 0 && (
              <div className="text-left mb-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Here's what you can try:
                </h3>
                <ul className="space-y-2">
                  {actions.map((action, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0" />
                      <span className="text-gray-700">{action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="btn-primary flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Try Again
                </button>
              )}
              
              <button
                onClick={() => window.location.href = '/'}
                className="btn-outline flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                Go to Dashboard
              </button>
              
              {onReportError && error && (
                <button
                  onClick={handleReportError}
                  className="btn-outline flex items-center justify-center gap-2"
                >
                  <Bug className="w-4 h-4" />
                  Report Issue
                </button>
              )}
            </div>

            {/* Support Contact */}
            {supportContact && (
              <div className="border-t border-gray-200 pt-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center justify-center gap-2">
                  <HelpCircle className="w-5 h-5" />
                  Need Help?
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  {supportContact.email && (
                    <a
                      href={`mailto:${supportContact.email}`}
                      className="flex items-center justify-center gap-2 text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                      {supportContact.email}
                    </a>
                  )}
                  
                  {supportContact.phone && (
                    <a
                      href={`tel:${supportContact.phone}`}
                      className="flex items-center justify-center gap-2 text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      {supportContact.phone}
                    </a>
                  )}
                </div>
                
                {supportContact.hours && (
                  <p className="text-xs text-gray-500 mt-2 flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3" />
                    {supportContact.hours}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Technical Details (Expandable) */}
        {error && showTechnicalDetails && (
          <div className="mt-8">
            <TechnicalDetails error={error} />
          </div>
        )}
      </div>
    </div>
  );
}

// API Error Component (for inline errors)
export function ApiError({ error, onRetry, retryCount = 0, maxRetries = 3, className }: ApiErrorProps) {
  const canRetry = onRetry && retryCount < maxRetries;
  
  return (
    <div className={cn('healthcare-card border-l-4 border-l-red-500', className)}>
      <div className="healthcare-card-body">
        <div className="flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-red-800 mb-1">
              {error.status ? `Error ${error.status}` : 'Request Failed'}
            </h4>
            
            <p className="text-sm text-red-700 mb-3">
              {error.message}
            </p>
            
            {canRetry && (
              <button
                onClick={onRetry}
                className="text-sm text-red-600 hover:text-red-800 font-medium flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Retry ({maxRetries - retryCount} attempts remaining)
              </button>
            )}
            
            {retryCount >= maxRetries && (
              <p className="text-xs text-red-600 font-medium">
                Maximum retry attempts reached. Please contact support.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Network Error Component
export function NetworkError({ onRetry, isRetrying = false, className }: NetworkErrorProps) {
  return (
    <div className={cn('healthcare-card border-l-4 border-l-yellow-500', className)}>
      <div className="healthcare-card-body">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
          
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-yellow-800 mb-1">
              Network Connection Issue
            </h4>
            
            <p className="text-sm text-yellow-700 mb-3">
              Unable to connect to the server. Please check your internet connection.
            </p>
            
            {onRetry && (
              <button
                onClick={onRetry}
                disabled={isRetrying}
                className="text-sm text-yellow-600 hover:text-yellow-800 font-medium flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className={cn('w-3 h-3', isRetrying && 'animate-spin')} />
                {isRetrying ? 'Retrying...' : 'Try Again'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default {
  ErrorPage,
  ApiError,
  NetworkError,
  TechnicalDetails
};