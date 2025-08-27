/**
 * Anti-Detection System TypeScript Type Definitions
 * Comprehensive types for all anti-detection components
 */

// User Agent Management Types
export interface UserAgentInfo {
  userAgent: string;
  platform: 'Windows' | 'macOS' | 'Linux' | 'iOS' | 'Android';
  browser: 'Chrome' | 'Firefox' | 'Safari' | 'Edge';
  version: string;
  mobile: boolean;
  weight: number;
}

export interface BrowserHeaders {
  'User-Agent': string;
  'Accept': string;
  'Accept-Language': string;
  'Accept-Encoding': string;
  'DNT': string;
  'Connection': string;
  'Upgrade-Insecure-Requests': string;
  'Sec-Fetch-Dest'?: string;
  'Sec-Fetch-Mode'?: string;
  'Sec-Fetch-Site'?: string;
  'Sec-Fetch-User'?: string;
  'Cache-Control'?: string;
  'sec-ch-ua'?: string;
  'sec-ch-ua-mobile'?: string;
  'sec-ch-ua-platform'?: string;
}

// Request Timing Types
export interface RequestTimingConfig {
  baseDelay: number;
  minDelay: number;
  maxDelay: number;
  jitterPercent: number;
  backoffMultiplier: number;
  maxBackoffDelay: number;
  healthcareSlowdown: number;
  peakHoursMultiplier: number;
}

export interface TimingStats {
  totalRequests: number;
  averageDelay: number;
  totalDelayTime: number;
  backoffApplied: number;
  peakHourRequests: number;
  healthcareRequests: number;
}

// Session Management Types
export interface SessionConfig {
  sessionDuration: number;
  maxRequestsPerSession: number;
  cookieTimeout: number;
  rotationStrategy: 'time' | 'requests' | 'hybrid';
  sessionCooldown: number;
  persistCookies: boolean;
  simulateHumanBehavior: boolean;
}

export interface SessionInfo {
  id: string;
  startTime: number;
  requestCount: number;
  userAgent: UserAgentInfo;
  cookieCount: number;
  isExpired: boolean;
  lastActivity: number;
  domain: string;
}

export interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  averageSessionDuration: number;
  averageRequestsPerSession: number;
  totalCookiesSaved: number;
  sessionRotations: number;
}

// Header Randomization Types
export interface RandomizedHeaders {
  'User-Agent': string;
  'Accept': string;
  'Accept-Language': string;
  'Accept-Encoding': string;
  'Connection': string;
  'Upgrade-Insecure-Requests'?: string;
  'Sec-Fetch-Dest'?: string;
  'Sec-Fetch-Mode'?: string;
  'Sec-Fetch-Site'?: string;
  'Sec-Fetch-User'?: string;
  'Cache-Control'?: string;
  'DNT'?: string;
  'Referer'?: string;
  'sec-ch-ua'?: string;
  'sec-ch-ua-mobile'?: string;
  'sec-ch-ua-platform'?: string;
  'sec-ch-ua-platform-version'?: string;
  'X-Requested-With'?: string;
  'Pragma'?: string;
  'Priority'?: string;
}

export interface HeaderRandomizationConfig {
  includeSecFetchHeaders: boolean;
  includeClientHints: boolean;
  includeDNT: boolean;
  includeReferer: boolean;
  randomizeOrder: boolean;
  healthcareOptimizations: boolean;
}

// Circuit Breaker Types
export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerConfig {
  failureThreshold: number;
  successThreshold: number;
  timeout: number;
  monitoringPeriod: number;
  healthCheckInterval: number;
}

export interface CircuitBreakerStats {
  state: CircuitBreakerState;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  timeouts: number;
  circuitOpenedCount: number;
  lastFailureTime: number;
  lastSuccessTime: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  uptime: number;
}

export interface FailureType {
  type: 'rate_limit' | 'blocked' | 'timeout' | 'server_error' | 'network_error' | 'captcha';
  severity: 'low' | 'medium' | 'high' | 'critical';
  retryable: boolean;
  backoffMultiplier: number;
}

// Rate Limiting Types
export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipOnSuccess: boolean;
  healthcareMultiplier: number;
  platformLimits: Record<string, {
    maxRequests: number;
    windowMs: number;
  }>;
  adaptiveScaling: boolean;
  burstAllowance: number;
  peakHourAdjustment: number;
}

export interface RateLimitState {
  requests: Array<{
    timestamp: number;
    platform: string;
    success: boolean;
    isHealthcare: boolean;
  }>;
  currentWindowStart: number;
  successRate: number;
  consecutiveFailures: number;
  isInBurst: boolean;
  peakHourActive: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number;
  reason?: string;
  currentRate: number;
  recommendedDelay: number;
}

// Anti-Detection Service Types
export interface AntiDetectionConfig {
  userAgentStrategy: 'random' | 'weighted' | 'sequential' | 'session';
  sessionDuration: number;
  maxRequestsPerSession: number;
  sessionRotationStrategy: 'time' | 'requests' | 'hybrid';
  baseDelay: number;
  minDelay: number;
  maxDelay: number;
  healthcareSlowdown: number;
  respectPeakHours: boolean;
  maxRequestsPerMinute: number;
  burstAllowance: number;
  adaptiveRateLimiting: boolean;
  failureThreshold: number;
  recoveryTimeout: number;
  randomizeHeaders: boolean;
  includeReferer: boolean;
  healthcareOptimizations: boolean;
  platformSettings: {
    google: {
      maxRequestsPerMinute: number;
      respectRobotsTxt: boolean;
      preferBusinessHours: boolean;
    };
    yelp: {
      maxRequestsPerMinute: number;
      respectRobotsTxt: boolean;
      preferBusinessHours: boolean;
    };
  };
}

export interface ScrapingContext {
  platform: 'google' | 'yelp';
  operation: 'search' | 'detail' | 'navigation';
  businessName: string;
  isHealthcare: boolean;
  priority: 'low' | 'medium' | 'high';
  retryAttempt: number;
  sessionId?: string;
}

export interface ScrapingRequest {
  url: string;
  context: ScrapingContext;
  customHeaders?: Record<string, string>;
  timeout?: number;
}

export interface ScrapingResponse {
  success: boolean;
  data?: string;
  headers?: Record<string, string>;
  cookies?: string[];
  statusCode?: number;
  responseTime: number;
  error?: {
    type: 'rate_limit' | 'blocked' | 'timeout' | 'network' | 'circuit_open';
    message: string;
    retryable: boolean;
    retryAfter?: number;
  };
}

export interface AntiDetectionStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  circuitBreakerActivations: number;
  sessionRotations: number;
  rateLimitHits: number;
  platformStats: {
    google: PlatformStats;
    yelp: PlatformStats;
  };
  userAgentStats: {
    totalAgents: number;
    currentAgent: UserAgentInfo | null;
    rotationCount: number;
  };
  healthStatus: 'healthy' | 'degraded' | 'critical';
  recommendations: string[];
}

export interface PlatformStats {
  requests: number;
  successes: number;
  failures: number;
  averageResponseTime: number;
  lastRequestTime: number;
  circuitState: CircuitBreakerState;
}

// Healthcare-specific Types
export interface HealthcareScrapingOptions {
  respectMedicalPrivacy: boolean;
  slowdownMultiplier: number;
  avoidPeakHours: boolean;
  preferSecureConnections: boolean;
  minimizeDataCollection: boolean;
  respectRobotsTxt: boolean;
}

export interface HealthcareComplianceCheck {
  isCompliant: boolean;
  issues: string[];
  recommendations: string[];
  riskLevel: 'low' | 'medium' | 'high';
}

// Error Handling Types
export interface AntiDetectionError extends Error {
  type: 'rate_limit' | 'blocked' | 'circuit_open' | 'session_expired' | 'config_invalid';
  platform?: string;
  retryable: boolean;
  retryAfter?: number;
  context?: ScrapingContext;
}

export interface ErrorRecoveryStrategy {
  maxRetries: number;
  backoffStrategy: 'linear' | 'exponential' | 'adaptive';
  fallbackOptions: {
    switchUserAgent: boolean;
    rotateSession: boolean;
    increasedelay: boolean;
    switchPlatform: boolean;
  };
}

// Monitoring and Analytics Types
export interface AntiDetectionMetrics {
  successRate: number;
  averageResponseTime: number;
  blockedRequests: number;
  rateLimitHits: number;
  circuitBreakerActivations: number;
  sessionRotations: number;
  userAgentRotations: number;
  healthcareRequestPercentage: number;
  peakHourRequestPercentage: number;
  platformDistribution: Record<string, number>;
}

export interface PerformanceAnalysis {
  efficiency: number;
  reliability: number;
  stealth: number;
  recommendations: Array<{
    category: 'timing' | 'headers' | 'sessions' | 'rate_limiting';
    priority: 'low' | 'medium' | 'high';
    description: string;
    impact: string;
  }>;
}

// Configuration Validation Types
export interface ConfigValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
}

export interface OptimalConfigRecommendation {
  category: 'conservative' | 'balanced' | 'aggressive';
  config: Partial<AntiDetectionConfig>;
  expectedPerformance: {
    successRate: number;
    requestsPerHour: number;
    detectionRisk: 'low' | 'medium' | 'high';
  };
}

// Integration Types for existing scraping services
export interface LegacyAntiDetectionConfig {
  userAgents: {
    agents: string[];
    rotationStrategy: 'random' | 'sequential' | 'weighted';
    refreshInterval: number;
  };
  requestDelays: {
    minDelay: number;
    maxDelay: number;
    baseDelay: number;
    backoffMultiplier: number;
    jitter: boolean;
  };
  sessionManagement: {
    cookiePersistence: boolean;
    sessionTimeout: number;
    maxRequestsPerSession: number;
    browserHeaders: boolean;
  };
  proxyRotation?: {
    enabled: boolean;
    proxies: string[];
    rotationInterval: number;
    healthCheck: boolean;
  };
}

// Export utility types
export type Platform = 'google' | 'yelp';
export type Priority = 'low' | 'medium' | 'high';
export type HealthStatus = 'healthy' | 'degraded' | 'critical';
export type RequestOperation = 'search' | 'detail' | 'navigation';