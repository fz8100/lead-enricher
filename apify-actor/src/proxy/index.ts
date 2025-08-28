/**
 * Proxy Management System Index
 * Exports all proxy management components for the Apify Actor
 */

// Core proxy management
export { ProxyManager } from './proxy-manager';
export type { ProxyManagerConfig, ProxyHealthMetrics, ProxyEscalationResult } from './proxy-manager';

// Detection and anti-detection
export { DetectionPatterns } from './detection-patterns';
export type { DetectionResult, DetectionStats, AntiDetectionPattern } from './detection-patterns';

// Session management
export { SessionManager } from './session-manager';
export type { SessionConfig, CookieData, SessionStats } from './session-manager';

// Cost tracking
export { CostTracker } from './cost-tracker';
export type { 
  CostConfig, 
  RequestCostData, 
  CostPrediction, 
  CostAlert, 
  CostMetrics 
} from './cost-tracker';

// Anti-detection bridge
export { AntiDetectionBridge } from './anti-detection-bridge';
export type { 
  ApifyAntiDetectionConfig, 
  ApifyScrapingResult 
} from './anti-detection-bridge';

// Apify proxy integration
export { ApifyProxyIntegration } from './apify-proxy-integration';
export type { 
  ApifyProxyConfig, 
  ProxyGroupMetrics, 
  ProxyGroupHealth 
} from './apify-proxy-integration';

// Health monitoring
export { ProxyHealthMonitor } from './proxy-health-monitor';
export type { 
  HealthMetric,
  ProxyHealthStatus,
  HealthIssue,
  HealthAlert,
  MonitoringConfig
} from './proxy-health-monitor';

// Re-export types from actor types for convenience
export type {
  ProxyConfig,
  ScrapingSession,
  AntiDetectionPattern,
  CostMetrics
} from '../types/actor.types';