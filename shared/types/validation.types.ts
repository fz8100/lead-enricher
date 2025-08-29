/**
 * Validation and Testing Types
 * Shared types for all validation, testing, and monitoring modules
 */

// ========================================
// COMMON TEST RESULT INTERFACES
// ========================================

export interface BaseTestResult {
  testName: string;
  category: string;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  score: number;
  duration: number;
  issues?: string[];
  recommendations?: string[];
}

export interface DetailedTestResult extends BaseTestResult {
  details: TestDetails;
}

export interface TestDetails {
  description?: string;
  expectedResult?: unknown;
  actualResult?: unknown;
  errorMessage?: string;
  metrics?: Record<string, number>;
  metadata?: Record<string, unknown>;
}

// ========================================
// PERFORMANCE TESTING TYPES
// ========================================

export interface PerformanceMetrics {
  processingSpeed: number; // leads per hour
  memoryUsage: number; // GB
  cpuUsage: number; // percentage
  responseTime: number; // milliseconds
  throughput: number; // requests per second
  concurrentUsers: number;
  errorRate: number; // percentage
}

export interface PerformanceBenchmark {
  testName: string;
  expected: number;
  actual: number;
  unit: string;
  passed: boolean;
  threshold: number;
}

export interface LoadTestScenario {
  name: string;
  concurrentUsers: number;
  duration: number; // seconds
  rampUpTime: number; // seconds
}

export interface SystemLimits {
  maxConcurrentJobs: number;
  maxMemoryUsage: number; // GB
  maxCpuUsage: number; // percentage
  maxProcessingTime: number; // minutes
  recommendations: string[];
}

// ========================================
// SECURITY TESTING TYPES
// ========================================

export interface SecurityTest extends BaseTestResult {
  securityLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  vulnerabilities: SecurityVulnerability[];
}

export interface SecurityVulnerability {
  type: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  location?: string;
  remediation?: string;
}

export interface SecurityAssessment {
  overallScore: number;
  securityLevel: 'SECURE' | 'MODERATE_RISK' | 'HIGH_RISK' | 'CRITICAL_RISK';
  vulnerabilities: SecurityVulnerability[];
  recommendations: string[];
  complianceChecks: ComplianceCheck[];
}

export interface ComplianceCheck {
  standard: string; // GDPR, HIPAA, etc.
  requirement: string;
  compliant: boolean;
  notes?: string;
}

// ========================================
// DATA QUALITY TYPES
// ========================================

export interface DataQualityMetrics {
  accuracy: number; // percentage
  completeness: number; // percentage
  consistency: number; // percentage
  validity: number; // percentage
  uniqueness: number; // percentage
}

export interface EnrichedRecord {
  originalData: Record<string, unknown>;
  enrichedData: Record<string, unknown>;
  qualityScore: number;
  confidenceScore: number;
  matchFactors: MatchFactors;
  validationResults: ValidationResult[];
}

export interface MatchFactors {
  phoneMatch: {
    score: number;
    found: boolean;
    matchedPhone?: string;
  };
  nameMatch: {
    score: number;
    similarity: number;
    matchedName?: string;
  };
  addressMatch: {
    score: number;
    distance?: number;
    matchedAddress?: string;
  };
  websiteMatch: {
    score: number;
    domainMatch: boolean;
    matchedUrl?: string;
  };
  categoryMatch: {
    score: number;
    matched: boolean;
    categories?: string[];
  };
}

export interface ValidationResult {
  field: string;
  isValid: boolean;
  errorMessage?: string;
  suggestedValue?: unknown;
}

// ========================================
// HEALTHCARE VALIDATION TYPES
// ========================================

export interface HealthcareValidation {
  isHealthcareBusiness: boolean;
  businessType: string;
  specialties: string[];
  certifications: string[];
  complianceStatus: 'COMPLIANT' | 'NON_COMPLIANT' | 'UNKNOWN';
  hipaaCompliance: boolean;
}

export interface HealthcarePattern {
  organizationName: string;
  expectedBusinessType: string;
  expectedWebsitePattern?: RegExp;
  expectedPhoneFormat?: RegExp;
  industry: string;
  confidenceThreshold: number;
  requiredCertifications?: string[];
}

// ========================================
// INTEGRATION TESTING TYPES
// ========================================

export interface IntegrationTest extends BaseTestResult {
  endpoint: string;
  method: string;
  requestData?: unknown;
  responseData?: unknown;
  statusCode: number;
  responseTime: number;
}

export interface ApiEndpoint {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  description: string;
  expectedStatus: number;
  testData?: unknown;
}

export interface DatabaseTest extends BaseTestResult {
  query: string;
  resultCount: number;
  executionTime: number;
  constraints: ConstraintCheck[];
}

export interface ConstraintCheck {
  constraintName: string;
  isValid: boolean;
  violationCount: number;
  details?: string;
}

// ========================================
// DEPLOYMENT READINESS TYPES
// ========================================

export interface DeploymentReadiness {
  isReady: boolean;
  readinessScore: number;
  blockers: DeploymentBlocker[];
  warnings: DeploymentWarning[];
  recommendations: string[];
  checklist: DeploymentChecklistItem[];
}

export interface DeploymentBlocker {
  category: string;
  issue: string;
  severity: 'BLOCKER' | 'CRITICAL' | 'HIGH';
  remediation: string;
}

export interface DeploymentWarning {
  category: string;
  issue: string;
  impact: string;
  recommendation: string;
}

export interface DeploymentChecklistItem {
  item: string;
  completed: boolean;
  notes?: string;
}

// ========================================
// MONITORING TYPES
// ========================================

export interface MonitoringAlert {
  id: string;
  type: 'ERROR' | 'WARNING' | 'INFO';
  source: string;
  message: string;
  timestamp: Date;
  resolved: boolean;
  metadata?: Record<string, unknown>;
}

export interface SystemMetrics {
  cpu: number;
  memory: number;
  disk: number;
  network: NetworkMetrics;
  database: DatabaseMetrics;
}

export interface NetworkMetrics {
  bytesIn: number;
  bytesOut: number;
  requestsPerSecond: number;
  averageLatency: number;
}

export interface DatabaseMetrics {
  connections: number;
  queryTime: number;
  lockWaitTime: number;
  cacheHitRatio: number;
}

// ========================================
// EXPORT AND REPORTING TYPES
// ========================================

export interface ValidationReport {
  timestamp: string;
  overallStatus: 'PASSED' | 'FAILED' | 'WARNING';
  totalScore: number;
  categories: ValidationCategory[];
  summary: ReportSummary;
  recommendations: string[];
  actionItems: string[];
}

export interface ValidationCategory {
  name: string;
  score: number;
  status: 'PASSED' | 'FAILED' | 'WARNING';
  tests: BaseTestResult[];
  summary: string;
  criticalIssues: string[];
}

export interface ReportSummary {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  warningTests: number;
  executionTime: number;
  testCoverage: number;
}

// ========================================
// CONFIGURATION TYPES
// ========================================

export interface ValidationConfig {
  baseUrl: string;
  testDataPath: string;
  timeouts: {
    short: number;
    medium: number;
    long: number;
  };
  thresholds: QualityThresholds;
  healthcarePatterns: HealthcarePattern[];
  endpoints: ApiEndpoint[];
}

export interface QualityThresholds {
  overallAccuracy: number;
  websiteAccuracy: number;
  phoneAccuracy: number;
  addressAccuracy: number;
  confidenceScore: number;
  dataCompleteness: number;
  performanceScore: number;
  securityScore: number;
}

// ========================================
// JOB PROCESSING TYPES
// ========================================

export interface JobExecutionMetrics {
  jobId: string;
  totalRecords: number;
  processedRecords: number;
  successfulRecords: number;
  failedRecords: number;
  averageProcessingTime: number;
  totalExecutionTime: number;
  memoryPeakUsage: number;
  errorRate: number;
}

export interface ProcessingError {
  recordId?: string;
  errorType: string;
  errorMessage: string;
  stackTrace?: string;
  timestamp: Date;
  retryCount: number;
}

export interface BatchProcessingResult {
  batchId: string;
  totalBatches: number;
  currentBatch: number;
  recordsInBatch: number;
  processedInBatch: number;
  batchStartTime: Date;
  batchEndTime?: Date;
  errors: ProcessingError[];
}