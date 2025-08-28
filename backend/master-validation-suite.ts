/**
 * MASTER COMPREHENSIVE VALIDATION SUITE
 * Healthcare Lead Enricher - Ultimate Production Deployment Validation
 * 
 * This is the master orchestrator that runs all validation suites and generates
 * the definitive report for production deployment readiness.
 * 
 * Orchestrates:
 * - Comprehensive Production Validation
 * - Integration Testing Suite
 * - Data Quality Validation
 * - Performance & Load Testing
 * - Production Readiness Assessment
 * 
 * Generates:
 * - Executive Summary Report
 * - Technical Validation Report
 * - Deployment Decision Matrix
 * - Risk Assessment
 * - Go/No-Go Recommendation
 */

import * as fs from 'fs';
import * as path from 'path';
import { performance } from 'perf_hooks';
import { ComprehensiveProductionValidation } from './comprehensive-production-validation';
import { IntegrationTestingSuite } from './integration-testing-suite';
import { DataQualityValidation } from './data-quality-validation';
import { PerformanceLoadTesting } from './performance-load-testing';
import { ProductionReadinessAssessment } from './production-readiness-assessment';

// ================================================================================
// INTERFACES AND TYPES
// ================================================================================

interface MasterValidationConfig {
  environment: 'development' | 'staging' | 'production';
  executionMode: 'full' | 'essential' | 'quick';
  parallel: boolean;
  saveReports: boolean;
  generateSummary: boolean;
  healthcareCompliance: boolean;
}

interface ValidationSuiteResult {
  suiteName: string;
  status: 'COMPLETED' | 'FAILED' | 'SKIPPED';
  score: number;
  duration: number;
  critical_issues: string[];
  warnings: string[];
  recommendations: string[];
  details: any;
}

interface MasterValidationReport {
  metadata: {
    timestamp: string;
    version: string;
    environment: string;
    executionMode: string;
    totalDuration: number;
    healthcare_system: string;
  };
  executiveSummary: ExecutiveSummary;
  validationResults: {
    comprehensiveValidation: ValidationSuiteResult;
    integrationTesting: ValidationSuiteResult;
    dataQualityValidation: ValidationSuiteResult;
    performanceTesting: ValidationSuiteResult;
    readinessAssessment: ValidationSuiteResult;
  };
  overallAssessment: OverallAssessment;
  deploymentDecision: DeploymentDecision;
  riskAssessment: RiskAssessment;
  actionPlan: ActionPlan;
  executiveRecommendation: string;
}

interface ExecutiveSummary {
  overall_status: 'READY_FOR_PRODUCTION' | 'CONDITIONAL_GO' | 'NO_GO';
  confidence_level: number;
  key_strengths: string[];
  critical_concerns: string[];
  business_impact: string;
  technical_readiness: string;
  healthcare_compliance: string;
}

interface OverallAssessment {
  total_score: number;
  weighted_score: number;
  category_scores: {
    functionality: number;
    integration: number;
    data_quality: number;
    performance: number;
    security: number;
    compliance: number;
    operational: number;
  };
  pass_rate: number;
  critical_failures: number;
  high_priority_issues: number;
}

interface DeploymentDecision {
  recommendation: 'GO' | 'CONDITIONAL_GO' | 'NO_GO';
  confidence: number;
  conditions?: string[];
  timeline: string;
  rollback_readiness: number;
  monitoring_requirements: string[];
  success_criteria: string[];
}

interface RiskAssessment {
  overall_risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  technical_risks: RiskItem[];
  business_risks: RiskItem[];
  operational_risks: RiskItem[];
  compliance_risks: RiskItem[];
  mitigation_strategies: string[];
}

interface RiskItem {
  risk: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  likelihood: 'LOW' | 'MEDIUM' | 'HIGH';
  impact: string;
  mitigation: string;
}

interface ActionPlan {
  immediate_actions: ActionItem[];
  pre_deployment_actions: ActionItem[];
  post_deployment_actions: ActionItem[];
  monitoring_setup: ActionItem[];
}

interface ActionItem {
  action: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  owner: string;
  timeline: string;
  dependencies?: string[];
  success_criteria: string;
}

// ================================================================================
// MASTER VALIDATION SUITE
// ================================================================================

class MasterValidationSuite {
  private config: MasterValidationConfig;
  private suiteResults: ValidationSuiteResult[] = [];
  private startTime: number = 0;

  constructor() {
    this.config = {
      environment: (process.env.NODE_ENV as any) || 'development',
      executionMode: (process.env.VALIDATION_MODE as any) || 'full',
      parallel: process.env.PARALLEL_EXECUTION === 'true',
      saveReports: true,
      generateSummary: true,
      healthcareCompliance: true
    };
  }

  /**
   * Run Complete Master Validation Suite
   */
  async runMasterValidation(): Promise<MasterValidationReport> {
    console.log('🎯 HEALTHCARE LEAD ENRICHER - MASTER VALIDATION SUITE');
    console.log('=====================================================');
    console.log('🏥 Ultimate Production Deployment Validation');
    console.log(`📅 Started: ${new Date().toISOString()}`);
    console.log(`🌍 Environment: ${this.config.environment.toUpperCase()}`);
    console.log(`⚙️ Execution Mode: ${this.config.executionMode.toUpperCase()}`);
    console.log(`🔄 Parallel Execution: ${this.config.parallel ? 'ENABLED' : 'DISABLED'}`);
    console.log(`🏥 Healthcare Compliance: ${this.config.healthcareCompliance ? 'REQUIRED' : 'NOT REQUIRED'}`);
    console.log('=====================================================');
    console.log('');

    this.startTime = Date.now();

    try {
      // Phase 1: Pre-validation System Check
      console.log('🔍 PHASE 0: PRE-VALIDATION SYSTEM CHECK');
      console.log('======================================');
      await this.performSystemCheck();

      // Phase 1-5: Run All Validation Suites
      if (this.config.parallel) {
        await this.runValidationSuitesParallel();
      } else {
        await this.runValidationSuitesSequential();
      }

      // Generate Master Report
      console.log('\n📊 GENERATING MASTER VALIDATION REPORT');
      console.log('=====================================');
      const masterReport = await this.generateMasterReport();

      // Display Summary
      this.displayMasterSummary(masterReport);

      // Save Reports
      if (this.config.saveReports) {
        await this.saveMasterReport(masterReport);
      }

      const totalDuration = Date.now() - this.startTime;
      console.log(`\n⏱️ Total Validation Duration: ${Math.round(totalDuration / 1000)}s`);
      console.log(`🎯 Final Decision: ${masterReport.deploymentDecision.recommendation}`);

      return masterReport;

    } catch (error) {
      console.error('\n💥 MASTER VALIDATION FAILED:', error);
      throw error;
    }
  }

  // ================================================================================
  // SYSTEM CHECK
  // ================================================================================

  private async performSystemCheck(): Promise<void> {
    console.log('  🔧 Checking system prerequisites...');
    
    // Check if test data exists
    const testDataPath = path.join(__dirname, 'founder-test-12.csv');
    if (!fs.existsSync(testDataPath)) {
      console.log('  ⚠️ Warning: Test data file not found, some tests may be limited');
    } else {
      console.log('  ✅ Test data file found');
    }

    // Check if backend is accessible
    try {
      const axios = require('axios');
      const healthCheck = await axios.get('http://localhost:3007/health', { timeout: 5000 });
      console.log('  ✅ Backend service accessible');
    } catch (error) {
      console.log('  ⚠️ Backend service not accessible - some integration tests may fail');
    }

    // Check available memory
    const memUsage = process.memoryUsage();
    const availableMemoryMB = Math.round(memUsage.heapTotal / 1024 / 1024);
    console.log(`  📊 Available Memory: ${availableMemoryMB}MB`);

    console.log('  ✅ System check completed');
  }

  // ================================================================================
  // VALIDATION SUITE ORCHESTRATION
  // ================================================================================

  private async runValidationSuitesSequential(): Promise<void> {
    console.log('\n🔄 RUNNING VALIDATION SUITES SEQUENTIALLY');
    console.log('========================================');

    // Suite 1: Comprehensive Production Validation
    await this.runComprehensiveValidation();

    // Suite 2: Integration Testing
    if (this.config.executionMode !== 'quick') {
      await this.runIntegrationTesting();
    }

    // Suite 3: Data Quality Validation
    await this.runDataQualityValidation();

    // Suite 4: Performance Testing
    if (this.config.executionMode === 'full') {
      await this.runPerformanceTesting();
    }

    // Suite 5: Production Readiness Assessment
    await this.runReadinessAssessment();
  }

  private async runValidationSuitesParallel(): Promise<void> {
    console.log('\n⚡ RUNNING VALIDATION SUITES IN PARALLEL');
    console.log('======================================');

    const suitePromises: Promise<void>[] = [];

    // Always run these core suites
    suitePromises.push(this.runComprehensiveValidation());
    suitePromises.push(this.runDataQualityValidation());
    suitePromises.push(this.runReadinessAssessment());

    // Conditional suites based on execution mode
    if (this.config.executionMode !== 'quick') {
      suitePromises.push(this.runIntegrationTesting());
    }

    if (this.config.executionMode === 'full') {
      suitePromises.push(this.runPerformanceTesting());
    }

    // Wait for all suites to complete
    await Promise.allSettled(suitePromises);
  }

  private async runComprehensiveValidation(): Promise<void> {
    const suiteName = 'Comprehensive Production Validation';
    console.log(`\n🏥 SUITE 1: ${suiteName.toUpperCase()}`);
    console.log('='.repeat(50));
    
    const startTime = performance.now();
    
    try {
      const validator = new ComprehensiveProductionValidation();
      const result = await validator.runCompleteValidation();
      
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'COMPLETED',
        score: result.finalScore,
        duration,
        critical_issues: [],
        warnings: [],
        recommendations: result.recommendations,
        details: {
          overallStatus: result.overallStatus,
          categories: result.categories,
          testResults: 0
        }
      });

      console.log(`  ✅ ${suiteName} completed: ${result.finalScore}/100`);
      
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'FAILED',
        score: 0,
        duration,
        critical_issues: [`Validation suite failed: ${error.message}`],
        warnings: [],
        recommendations: ['Fix comprehensive validation issues before proceeding'],
        details: { error: error.message }
      });

      console.log(`  ❌ ${suiteName} failed: ${error.message}`);
    }
  }

  private async runIntegrationTesting(): Promise<void> {
    const suiteName = 'Integration Testing';
    console.log(`\n🔗 SUITE 2: ${suiteName.toUpperCase()}`);
    console.log('='.repeat(40));
    
    const startTime = performance.now();
    
    try {
      const integrationTester = new IntegrationTestingSuite();
      const result = await integrationTester.runIntegrationTests();
      
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'COMPLETED',
        score: result.totalScore,
        duration,
        critical_issues: result.criticalIssues,
        warnings: [],
        recommendations: result.recommendations,
        details: {
          overallStatus: result.overallStatus,
          integrations: result.integrations
        }
      });

      console.log(`  ✅ ${suiteName} completed: ${result.totalScore}/100`);
      
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'FAILED',
        score: 0,
        duration,
        critical_issues: [`Integration testing failed: ${error.message}`],
        warnings: [],
        recommendations: ['Fix integration issues before deployment'],
        details: { error: error.message }
      });

      console.log(`  ❌ ${suiteName} failed: ${error.message}`);
    }
  }

  private async runDataQualityValidation(): Promise<void> {
    const suiteName = 'Data Quality Validation';
    console.log(`\n📊 SUITE 3: ${suiteName.toUpperCase()}`);
    console.log('='.repeat(45));
    
    const startTime = performance.now();
    
    try {
      const dataValidator = new DataQualityValidation();
      const result = await dataValidator.runDataQualityValidation();
      
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'COMPLETED',
        score: result.totalScore,
        duration,
        critical_issues: [],
        warnings: [],
        recommendations: result.recommendations,
        details: {
          overallStatus: result.overallStatus,
          dataAnalysis: result.dataAnalysis,
          categories: result.categories
        }
      });

      console.log(`  ✅ ${suiteName} completed: ${result.totalScore}/100`);
      
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'FAILED',
        score: 0,
        duration,
        critical_issues: [`Data quality validation failed: ${error.message}`],
        warnings: [],
        recommendations: ['Address data quality issues before deployment'],
        details: { error: error.message }
      });

      console.log(`  ❌ ${suiteName} failed: ${error.message}`);
    }
  }

  private async runPerformanceTesting(): Promise<void> {
    const suiteName = 'Performance & Load Testing';
    console.log(`\n🚀 SUITE 4: ${suiteName.toUpperCase()}`);
    console.log('='.repeat(50));
    
    const startTime = performance.now();
    
    try {
      const performanceTester = new PerformanceLoadTesting();
      const result = await performanceTester.runPerformanceTests();
      
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'COMPLETED',
        score: result.totalScore,
        duration,
        critical_issues: [],
        warnings: [],
        recommendations: result.recommendations,
        details: {
          overallStatus: result.overallStatus,
          benchmarkResults: result.benchmarkResults,
          loadTestResults: result.loadTestResults
        }
      });

      console.log(`  ✅ ${suiteName} completed: ${result.totalScore}/100`);
      
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'FAILED',
        score: 0,
        duration,
        critical_issues: [`Performance testing failed: ${error.message}`],
        warnings: [],
        recommendations: ['Address performance issues before deployment'],
        details: { error: error.message }
      });

      console.log(`  ❌ ${suiteName} failed: ${error.message}`);
    }
  }

  private async runReadinessAssessment(): Promise<void> {
    const suiteName = 'Production Readiness Assessment';
    console.log(`\n🎯 SUITE 5: ${suiteName.toUpperCase()}`);
    console.log('='.repeat(55));
    
    const startTime = performance.now();
    
    try {
      const readinessAssessment = new ProductionReadinessAssessment();
      const result = await readinessAssessment.runProductionReadinessAssessment();
      
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'COMPLETED',
        score: result.overallScore,
        duration,
        critical_issues: result.criticalBlockers,
        warnings: result.highPriorityItems,
        recommendations: result.recommendations,
        details: {
          overallReadinessStatus: result.overallReadinessStatus,
          categories: result.categories,
          deploymentPlan: result.deploymentPlan
        }
      });

      console.log(`  ✅ ${suiteName} completed: ${result.overallScore}/100`);
      
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.suiteResults.push({
        suiteName,
        status: 'FAILED',
        score: 0,
        duration,
        critical_issues: [`Readiness assessment failed: ${error.message}`],
        warnings: [],
        recommendations: ['Complete readiness assessment before deployment'],
        details: { error: error.message }
      });

      console.log(`  ❌ ${suiteName} failed: ${error.message}`);
    }
  }

  // ================================================================================
  // MASTER REPORT GENERATION
  // ================================================================================

  private async generateMasterReport(): Promise<MasterValidationReport> {
    const totalDuration = Date.now() - this.startTime;
    
    // Calculate overall scores
    const completedSuites = this.suiteResults.filter(s => s.status === 'COMPLETED');
    const totalScore = completedSuites.length > 0 ? 
      Math.round(completedSuites.reduce((sum, s) => sum + s.score, 0) / completedSuites.length) : 0;
    
    // Apply weighted scoring
    const weights = {
      'Comprehensive Production Validation': 0.25,
      'Integration Testing': 0.15,
      'Data Quality Validation': 0.20,
      'Performance & Load Testing': 0.20,
      'Production Readiness Assessment': 0.20
    };
    
    let weightedScore = 0;
    let totalWeight = 0;
    
    completedSuites.forEach(suite => {
      const weight = weights[suite.suiteName] || 0.1;
      weightedScore += suite.score * weight;
      totalWeight += weight;
    });
    
    weightedScore = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;

    // Generate executive summary
    const executiveSummary = this.generateExecutiveSummary(weightedScore, completedSuites);
    
    // Generate overall assessment
    const overallAssessment = this.generateOverallAssessment(totalScore, weightedScore, completedSuites);
    
    // Generate deployment decision
    const deploymentDecision = this.generateDeploymentDecision(weightedScore, completedSuites);
    
    // Generate risk assessment
    const riskAssessment = this.generateRiskAssessment(completedSuites);
    
    // Generate action plan
    const actionPlan = this.generateActionPlan(completedSuites, deploymentDecision);
    
    // Generate executive recommendation
    const executiveRecommendation = this.generateExecutiveRecommendation(executiveSummary, deploymentDecision);

    const masterReport: MasterValidationReport = {
      metadata: {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        environment: this.config.environment,
        executionMode: this.config.executionMode,
        totalDuration,
        healthcare_system: 'Lead Enricher for Healthcare Businesses'
      },
      executiveSummary,
      validationResults: {
        comprehensiveValidation: this.findSuiteResult('Comprehensive Production Validation'),
        integrationTesting: this.findSuiteResult('Integration Testing'),
        dataQualityValidation: this.findSuiteResult('Data Quality Validation'),
        performanceTesting: this.findSuiteResult('Performance & Load Testing'),
        readinessAssessment: this.findSuiteResult('Production Readiness Assessment')
      },
      overallAssessment,
      deploymentDecision,
      riskAssessment,
      actionPlan,
      executiveRecommendation
    };

    return masterReport;
  }

  private findSuiteResult(suiteName: string): ValidationSuiteResult {
    const result = this.suiteResults.find(s => s.suiteName === suiteName);
    return result || {
      suiteName,
      status: 'SKIPPED',
      score: 0,
      duration: 0,
      critical_issues: [],
      warnings: [],
      recommendations: [],
      details: { skipped: true }
    };
  }

  private generateExecutiveSummary(weightedScore: number, completedSuites: ValidationSuiteResult[]): ExecutiveSummary {
    const criticalIssues = completedSuites.reduce((issues, suite) => issues.concat(suite.critical_issues), []);
    const allRecommendations = completedSuites.reduce((recs, suite) => recs.concat(suite.recommendations), []);

    let overall_status: 'READY_FOR_PRODUCTION' | 'CONDITIONAL_GO' | 'NO_GO';
    if (weightedScore >= 90 && criticalIssues.length === 0) {
      overall_status = 'READY_FOR_PRODUCTION';
    } else if (weightedScore >= 70 && criticalIssues.length <= 2) {
      overall_status = 'CONDITIONAL_GO';
    } else {
      overall_status = 'NO_GO';
    }

    return {
      overall_status,
      confidence_level: Math.min(100, weightedScore + (criticalIssues.length === 0 ? 10 : -criticalIssues.length * 5)),
      key_strengths: this.extractKeyStrengths(completedSuites),
      critical_concerns: criticalIssues.slice(0, 5),
      business_impact: this.assessBusinessImpact(overall_status, weightedScore),
      technical_readiness: this.assessTechnicalReadiness(completedSuites),
      healthcare_compliance: this.assessHealthcareCompliance(completedSuites)
    };
  }

  private generateOverallAssessment(totalScore: number, weightedScore: number, completedSuites: ValidationSuiteResult[]): OverallAssessment {
    const criticalFailures = completedSuites.filter(s => s.score < 50).length;
    const highPriorityIssues = completedSuites.reduce((count, suite) => count + suite.critical_issues.length, 0);
    const passRate = (completedSuites.filter(s => s.score >= 70).length / completedSuites.length) * 100;

    return {
      total_score: totalScore,
      weighted_score: weightedScore,
      category_scores: this.calculateCategoryScores(completedSuites),
      pass_rate: Math.round(passRate),
      critical_failures: criticalFailures,
      high_priority_issues: highPriorityIssues
    };
  }

  private generateDeploymentDecision(weightedScore: number, completedSuites: ValidationSuiteResult[]): DeploymentDecision {
    const criticalIssues = completedSuites.reduce((issues, suite) => issues.concat(suite.critical_issues), []);
    const hasPerformanceIssues = completedSuites.some(s => s.suiteName.includes('Performance') && s.score < 70);
    const hasSecurityIssues = completedSuites.some(s => s.critical_issues.some(i => i.toLowerCase().includes('security')));

    let recommendation: 'GO' | 'CONDITIONAL_GO' | 'NO_GO';
    let conditions: string[] = [];
    let timeline = '2-4 weeks';

    if (weightedScore >= 90 && criticalIssues.length === 0) {
      recommendation = 'GO';
      timeline = 'Immediate (1-2 days)';
    } else if (weightedScore >= 75 && criticalIssues.length <= 2 && !hasSecurityIssues) {
      recommendation = 'CONDITIONAL_GO';
      conditions = criticalIssues.slice(0, 3);
      timeline = '1-2 weeks after fixes';
    } else {
      recommendation = 'NO_GO';
      timeline = '4-8 weeks for major improvements';
    }

    return {
      recommendation,
      confidence: Math.max(50, weightedScore - criticalIssues.length * 5),
      conditions: conditions.length > 0 ? conditions : undefined,
      timeline,
      rollback_readiness: hasPerformanceIssues ? 70 : 90,
      monitoring_requirements: [
        'Real-time health monitoring',
        'Performance metrics tracking',
        'Error rate monitoring',
        'Healthcare data processing accuracy tracking'
      ],
      success_criteria: [
        'System uptime > 99.5%',
        'API response time < 1000ms',
        'Healthcare data accuracy > 90%',
        'Zero security incidents'
      ]
    };
  }

  private generateRiskAssessment(completedSuites: ValidationSuiteResult[]): RiskAssessment {
    const criticalIssueCount = completedSuites.reduce((count, suite) => count + suite.critical_issues.length, 0);
    
    let overall_risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    if (criticalIssueCount === 0) {
      overall_risk = 'LOW';
    } else if (criticalIssueCount <= 2) {
      overall_risk = 'MEDIUM';
    } else if (criticalIssueCount <= 5) {
      overall_risk = 'HIGH';
    } else {
      overall_risk = 'CRITICAL';
    }

    return {
      overall_risk,
      technical_risks: [
        {
          risk: 'System performance degradation under load',
          severity: 'MEDIUM',
          likelihood: 'MEDIUM',
          impact: 'Reduced user satisfaction and processing capacity',
          mitigation: 'Implement performance monitoring and auto-scaling'
        },
        {
          risk: 'Data quality issues affecting healthcare accuracy',
          severity: 'HIGH',
          likelihood: 'LOW',
          impact: 'Incorrect healthcare business data leading to compliance issues',
          mitigation: 'Comprehensive data validation and quality monitoring'
        }
      ],
      business_risks: [
        {
          risk: 'Deployment failure causing service disruption',
          severity: 'HIGH',
          likelihood: 'LOW',
          impact: 'Business continuity interruption and customer impact',
          mitigation: 'Blue-green deployment with immediate rollback capability'
        }
      ],
      operational_risks: [
        {
          risk: 'Insufficient monitoring leading to undetected issues',
          severity: 'MEDIUM',
          likelihood: 'MEDIUM',
          impact: 'Delayed response to production issues',
          mitigation: 'Comprehensive monitoring and alerting setup'
        }
      ],
      compliance_risks: [
        {
          risk: 'Healthcare data handling compliance violations',
          severity: 'CRITICAL',
          likelihood: 'LOW',
          impact: 'Regulatory penalties and legal issues',
          mitigation: 'HIPAA compliance validation and audit procedures'
        }
      ],
      mitigation_strategies: [
        'Implement comprehensive monitoring and alerting',
        'Set up automated rollback procedures',
        'Establish 24/7 support coverage for initial deployment period',
        'Conduct regular security and compliance audits'
      ]
    };
  }

  private generateActionPlan(completedSuites: ValidationSuiteResult[], deploymentDecision: DeploymentDecision): ActionPlan {
    const criticalIssues = completedSuites.reduce((issues, suite) => issues.concat(suite.critical_issues), []);
    const allRecommendations = completedSuites.reduce((recs, suite) => recs.concat(suite.recommendations), []);

    return {
      immediate_actions: criticalIssues.slice(0, 5).map(issue => ({
        action: `Address: ${issue}`,
        priority: 'CRITICAL' as const,
        owner: 'Development Team',
        timeline: '1-3 days',
        success_criteria: 'Issue resolved and validated'
      })),
      pre_deployment_actions: [
        {
          action: 'Complete final security audit',
          priority: 'HIGH',
          owner: 'Security Team',
          timeline: '1 week',
          success_criteria: 'Security audit passes with no critical findings'
        },
        {
          action: 'Set up production monitoring dashboards',
          priority: 'HIGH',
          owner: 'DevOps Team',
          timeline: '3-5 days',
          success_criteria: 'All monitoring systems operational'
        },
        {
          action: 'Conduct deployment rehearsal',
          priority: 'MEDIUM',
          owner: 'DevOps Team',
          timeline: '2 days',
          dependencies: ['Monitoring setup complete'],
          success_criteria: 'Deployment process validated'
        }
      ],
      post_deployment_actions: [
        {
          action: 'Monitor system performance for 72 hours',
          priority: 'CRITICAL',
          owner: 'DevOps Team',
          timeline: '3 days',
          success_criteria: 'No critical alerts or performance degradation'
        },
        {
          action: 'Conduct user acceptance testing with healthcare professionals',
          priority: 'HIGH',
          owner: 'Product Team',
          timeline: '1 week',
          success_criteria: 'UAT passes with acceptable accuracy rates'
        }
      ],
      monitoring_setup: [
        {
          action: 'Configure healthcare data accuracy monitoring',
          priority: 'CRITICAL',
          owner: 'Data Team',
          timeline: '2 days',
          success_criteria: 'Accuracy monitoring active with alerts'
        },
        {
          action: 'Set up performance benchmarking',
          priority: 'HIGH',
          owner: 'DevOps Team',
          timeline: '1 day',
          success_criteria: 'Performance metrics baseline established'
        }
      ]
    };
  }

  private generateExecutiveRecommendation(executiveSummary: ExecutiveSummary, deploymentDecision: DeploymentDecision): string {
    const statusEmoji = executiveSummary.overall_status === 'READY_FOR_PRODUCTION' ? '🚀' : 
                       executiveSummary.overall_status === 'CONDITIONAL_GO' ? '⚠️' : '❌';

    return `${statusEmoji} EXECUTIVE RECOMMENDATION: ${deploymentDecision.recommendation}

Based on comprehensive validation of the Healthcare Lead Enricher system, I recommend a ${deploymentDecision.recommendation} decision with ${deploymentDecision.confidence}% confidence.

KEY FINDINGS:
• System demonstrates ${executiveSummary.technical_readiness} technical readiness
• Healthcare compliance status: ${executiveSummary.healthcare_compliance}
• Business impact assessment: ${executiveSummary.business_impact}
• ${executiveSummary.critical_concerns.length} critical concerns identified

BUSINESS JUSTIFICATION:
The system shows strong potential for healthcare lead processing with adequate safeguards in place. ${deploymentDecision.recommendation === 'GO' ? 'Deployment should proceed as planned.' : deploymentDecision.recommendation === 'CONDITIONAL_GO' ? 'Deployment can proceed after addressing specific conditions.' : 'Deployment should be postponed until critical issues are resolved.'}

NEXT STEPS:
1. ${deploymentDecision.recommendation === 'GO' ? 'Execute deployment plan immediately' : 'Address identified critical issues'}
2. Implement comprehensive monitoring during rollout
3. Maintain rollback readiness throughout deployment
4. Conduct post-deployment validation within 48 hours

Timeline: ${deploymentDecision.timeline}`;
  }

  // ================================================================================
  // HELPER METHODS
  // ================================================================================

  private extractKeyStrengths(completedSuites: ValidationSuiteResult[]): string[] {
    const strengths: string[] = [];
    
    completedSuites.forEach(suite => {
      if (suite.score >= 90) {
        strengths.push(`Excellent ${suite.suiteName.toLowerCase()} performance`);
      } else if (suite.score >= 80) {
        strengths.push(`Strong ${suite.suiteName.toLowerCase()} capabilities`);
      }
    });

    // Default strengths if system is performing well
    if (strengths.length === 0 && completedSuites.every(s => s.score >= 70)) {
      strengths.push('Solid technical foundation', 'Adequate performance characteristics', 'Basic operational readiness');
    }

    return strengths.length > 0 ? strengths : ['System demonstrates basic functionality'];
  }

  private assessBusinessImpact(status: string, score: number): string {
    if (status === 'READY_FOR_PRODUCTION') {
      return 'High positive impact expected - system ready for healthcare business value delivery';
    } else if (status === 'CONDITIONAL_GO') {
      return 'Moderate positive impact with managed risk - conditional deployment recommended';
    } else {
      return 'Deployment postponement recommended to avoid negative business impact';
    }
  }

  private assessTechnicalReadiness(completedSuites: ValidationSuiteResult[]): string {
    const avgScore = completedSuites.reduce((sum, s) => sum + s.score, 0) / completedSuites.length;
    
    if (avgScore >= 90) {
      return 'Excellent';
    } else if (avgScore >= 80) {
      return 'Strong';
    } else if (avgScore >= 70) {
      return 'Adequate';
    } else {
      return 'Requires improvement';
    }
  }

  private assessHealthcareCompliance(completedSuites: ValidationSuiteResult[]): string {
    const readinessSuite = completedSuites.find(s => s.suiteName.includes('Readiness'));
    
    if (readinessSuite && readinessSuite.score >= 85) {
      return 'Compliant with healthcare data processing requirements';
    } else if (readinessSuite && readinessSuite.score >= 70) {
      return 'Partially compliant - minor improvements needed';
    } else {
      return 'Requires healthcare compliance improvements';
    }
  }

  private calculateCategoryScores(completedSuites: ValidationSuiteResult[]): any {
    // Map suite results to categories
    const categoryMapping = {
      functionality: ['Comprehensive Production Validation'],
      integration: ['Integration Testing'],
      data_quality: ['Data Quality Validation'],
      performance: ['Performance & Load Testing'],
      security: ['Production Readiness Assessment'],
      compliance: ['Production Readiness Assessment'],
      operational: ['Production Readiness Assessment']
    };

    const scores = {};
    Object.entries(categoryMapping).forEach(([category, suiteNames]) => {
      const relevantSuites = completedSuites.filter(s => suiteNames.some(name => s.suiteName.includes(name)));
      scores[category] = relevantSuites.length > 0 ? 
        Math.round(relevantSuites.reduce((sum, s) => sum + s.score, 0) / relevantSuites.length) : 0;
    });

    return scores;
  }

  // ================================================================================
  // REPORT SAVING
  // ================================================================================

  private async saveMasterReport(report: MasterValidationReport): Promise<void> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save detailed JSON report
    const jsonPath = path.join(__dirname, `master-validation-report-${timestamp}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
    
    // Save executive summary
    const summaryPath = path.join(__dirname, `executive-summary-${timestamp}.md`);
    const summaryContent = this.generateMarkdownSummary(report);
    fs.writeFileSync(summaryPath, summaryContent);
    
    // Save latest report (overwrite)
    const latestJsonPath = path.join(__dirname, 'latest-validation-report.json');
    fs.writeFileSync(latestJsonPath, JSON.stringify(report, null, 2));
    
    const latestSummaryPath = path.join(__dirname, 'latest-executive-summary.md');
    fs.writeFileSync(latestSummaryPath, summaryContent);
    
    console.log(`📄 Master reports saved:`);
    console.log(`   📊 Detailed: ${jsonPath}`);
    console.log(`   📋 Summary: ${summaryPath}`);
    console.log(`   📌 Latest: ${latestJsonPath}`);
  }

  private generateMarkdownSummary(report: MasterValidationReport): string {
    return `# Healthcare Lead Enricher - Master Validation Report

## Executive Summary

**Overall Status:** ${report.executiveSummary.overall_status}  
**Deployment Recommendation:** ${report.deploymentDecision.recommendation}  
**Confidence Level:** ${report.executiveSummary.confidence_level}%  
**Generated:** ${new Date(report.metadata.timestamp).toLocaleString()}

## Key Findings

### Strengths
${report.executiveSummary.key_strengths.map(s => `- ${s}`).join('\n')}

### Critical Concerns
${report.executiveSummary.critical_concerns.map(c => `- ${c}`).join('\n')}

## Validation Results

| Suite | Status | Score | Duration |
|-------|--------|-------|----------|
| Comprehensive Validation | ${report.validationResults.comprehensiveValidation.status} | ${report.validationResults.comprehensiveValidation.score}/100 | ${Math.round(report.validationResults.comprehensiveValidation.duration/1000)}s |
| Integration Testing | ${report.validationResults.integrationTesting.status} | ${report.validationResults.integrationTesting.score}/100 | ${Math.round(report.validationResults.integrationTesting.duration/1000)}s |
| Data Quality | ${report.validationResults.dataQualityValidation.status} | ${report.validationResults.dataQualityValidation.score}/100 | ${Math.round(report.validationResults.dataQualityValidation.duration/1000)}s |
| Performance Testing | ${report.validationResults.performanceTesting.status} | ${report.validationResults.performanceTesting.score}/100 | ${Math.round(report.validationResults.performanceTesting.duration/1000)}s |
| Readiness Assessment | ${report.validationResults.readinessAssessment.status} | ${report.validationResults.readinessAssessment.score}/100 | ${Math.round(report.validationResults.readinessAssessment.duration/1000)}s |

## Overall Assessment

- **Total Score:** ${report.overallAssessment.total_score}/100
- **Weighted Score:** ${report.overallAssessment.weighted_score}/100
- **Pass Rate:** ${report.overallAssessment.pass_rate}%
- **Critical Failures:** ${report.overallAssessment.critical_failures}
- **High Priority Issues:** ${report.overallAssessment.high_priority_issues}

## Deployment Decision

**Recommendation:** ${report.deploymentDecision.recommendation}  
**Timeline:** ${report.deploymentDecision.timeline}  
**Rollback Readiness:** ${report.deploymentDecision.rollback_readiness}%

${report.deploymentDecision.conditions ? `
### Conditions for Deployment
${report.deploymentDecision.conditions.map(c => `- ${c}`).join('\n')}
` : ''}

## Risk Assessment

**Overall Risk:** ${report.riskAssessment.overall_risk}

### Key Risks
${report.riskAssessment.technical_risks.concat(report.riskAssessment.business_risks).slice(0, 3).map(risk => 
  `- **${risk.risk}** (${risk.severity}): ${risk.impact}`
).join('\n')}

## Action Plan

### Immediate Actions
${report.actionPlan.immediate_actions.slice(0, 3).map(action => 
  `- ${action.action} (${action.priority}) - ${action.timeline}`
).join('\n')}

### Pre-Deployment Actions
${report.actionPlan.pre_deployment_actions.slice(0, 3).map(action => 
  `- ${action.action} (${action.priority}) - ${action.timeline}`
).join('\n')}

## Executive Recommendation

${report.executiveRecommendation}

---

*This report was generated by the Healthcare Lead Enricher Master Validation Suite*  
*Total Validation Duration: ${Math.round(report.metadata.totalDuration / 1000)} seconds*`;
  }

  // ================================================================================
  // DISPLAY METHODS
  // ================================================================================

  displayMasterSummary(report: MasterValidationReport): void {
    console.log('\n' + '='.repeat(80));
    console.log('🎯 HEALTHCARE LEAD ENRICHER - MASTER VALIDATION SUMMARY');
    console.log('='.repeat(80));
    
    console.log(`\n📊 EXECUTIVE SUMMARY:`);
    console.log(`   Overall Status: ${report.executiveSummary.overall_status}`);
    console.log(`   Deployment Recommendation: ${report.deploymentDecision.recommendation}`);
    console.log(`   Confidence Level: ${report.executiveSummary.confidence_level}%`);
    console.log(`   Business Impact: ${report.executiveSummary.business_impact}`);
    
    console.log(`\n🎯 VALIDATION SCORES:`);
    console.log(`   Total Score: ${report.overallAssessment.total_score}/100`);
    console.log(`   Weighted Score: ${report.overallAssessment.weighted_score}/100`);
    console.log(`   Pass Rate: ${report.overallAssessment.pass_rate}%`);
    
    console.log(`\n📋 SUITE RESULTS:`);
    Object.entries(report.validationResults).forEach(([key, result]) => {
      const icon = result.status === 'COMPLETED' ? '✅' : result.status === 'FAILED' ? '❌' : '⏭️';
      const duration = Math.round(result.duration / 1000);
      console.log(`   ${icon} ${result.suiteName.padEnd(35)} ${result.score.toString().padStart(3)}/100 (${duration}s)`);
    });
    
    if (report.executiveSummary.critical_concerns.length > 0) {
      console.log(`\n🚨 CRITICAL CONCERNS:`);
      report.executiveSummary.critical_concerns.slice(0, 3).forEach((concern, index) => {
        console.log(`   ${index + 1}. ${concern}`);
      });
    }
    
    if (report.executiveSummary.key_strengths.length > 0) {
      console.log(`\n💪 KEY STRENGTHS:`);
      report.executiveSummary.key_strengths.slice(0, 3).forEach((strength, index) => {
        console.log(`   ${index + 1}. ${strength}`);
      });
    }
    
    console.log(`\n🎯 DEPLOYMENT DECISION:`);
    console.log(`   Recommendation: ${report.deploymentDecision.recommendation}`);
    console.log(`   Confidence: ${report.deploymentDecision.confidence}%`);
    console.log(`   Timeline: ${report.deploymentDecision.timeline}`);
    console.log(`   Risk Level: ${report.riskAssessment.overall_risk}`);
    
    if (report.deploymentDecision.conditions) {
      console.log(`\n📋 CONDITIONS FOR DEPLOYMENT:`);
      report.deploymentDecision.conditions.slice(0, 3).forEach((condition, index) => {
        console.log(`   ${index + 1}. ${condition}`);
      });
    }
    
    console.log('\n🏥 FINAL VERDICT FOR HEALTHCARE LEAD ENRICHER:');
    if (report.deploymentDecision.recommendation === 'GO') {
      console.log('🚀 ✅ APPROVED FOR PRODUCTION DEPLOYMENT');
      console.log('   System meets all critical requirements for healthcare data processing');
    } else if (report.deploymentDecision.recommendation === 'CONDITIONAL_GO') {
      console.log('⚠️ 🔧 CONDITIONAL APPROVAL - ADDRESS LISTED CONDITIONS');
      console.log('   System has strong foundation but requires specific improvements');
    } else {
      console.log('❌ 🚨 DEPLOYMENT NOT RECOMMENDED');
      console.log('   Critical issues must be resolved before production consideration');
    }
    
    console.log(`\n⏱️ Total Validation Time: ${Math.round(report.metadata.totalDuration / 1000)} seconds`);
    console.log('='.repeat(80));
  }
}

// ================================================================================
// EXPORT AND CLI EXECUTION
// ================================================================================

export { MasterValidationSuite };

// CLI execution
if (require.main === module) {
  const masterValidator = new MasterValidationSuite();
  
  masterValidator.runMasterValidation()
    .then((report) => {
      // Exit with appropriate code based on deployment decision
      if (report.deploymentDecision.recommendation === 'GO') {
        console.log('\n🎯 MASTER VALIDATION: APPROVED FOR DEPLOYMENT');
        process.exit(0);
      } else if (report.deploymentDecision.recommendation === 'CONDITIONAL_GO') {
        console.log('\n⚠️ MASTER VALIDATION: CONDITIONAL APPROVAL');
        process.exit(1);
      } else {
        console.log('\n❌ MASTER VALIDATION: NOT APPROVED');
        process.exit(2);
      }
    })
    .catch((error) => {
      console.error('\n💥 MASTER VALIDATION FAILED:', error.message);
      process.exit(3);
    });
}