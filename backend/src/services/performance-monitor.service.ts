/**
 * Performance Monitoring Service
 * Tracks and optimizes lead processing performance in real-time
 */

import { logger } from '../utils/logger';

interface PerformanceMetrics {
  // Processing rates
  currentLeadsPerSecond: number;
  currentLeadsPerMinute: number;
  projectedLeadsPerHour: number;
  
  // Memory usage
  memoryUsage: NodeJS.MemoryUsage;
  memoryEfficiency: number;
  
  // Success rates
  overallSuccessRate: number;
  googlePlacesSuccessRate: number;
  yelpSuccessRate: number;
  
  // Timing metrics
  averageProcessingTime: number;
  averageDelayTime: number;
  
  // Performance indicators
  targetAchievement: number; // Percentage of target rate achieved
  performanceGrade: 'A' | 'B' | 'C' | 'D' | 'F';
  bottleneckStages: string[];
  
  // Recommendations
  recommendations: string[];
}

interface StageMetrics {
  stageName: string;
  totalTime: number;
  averageTime: number;
  successCount: number;
  failureCount: number;
  lastExecuted: Date;
}

export class PerformanceMonitorService {
  private metrics: PerformanceMetrics;
  private stageMetrics: Map<string, StageMetrics> = new Map();
  private processingStartTime: number = 0;
  private totalLeadsProcessed: number = 0;
  private targetLeadsPerHour: number = 100;
  
  // Performance thresholds
  private readonly EXCELLENT_RATE = 150; // leads per hour
  private readonly GOOD_RATE = 100;
  private readonly ACCEPTABLE_RATE = 60;
  private readonly POOR_RATE = 30;
  
  constructor(targetRate: number = 100) {
    this.targetLeadsPerHour = targetRate;
    this.metrics = this.initializeMetrics();
    this.processingStartTime = Date.now();
  }

  /**
   * Start monitoring a processing session
   */
  public startSession(totalLeads: number): void {
    this.processingStartTime = Date.now();
    this.totalLeadsProcessed = 0;
    this.stageMetrics.clear();
    
    logger.info('Performance monitoring session started', {
      totalLeads,
      targetRate: this.targetLeadsPerHour
    });
  }

  /**
   * Record stage execution time and results
   */
  public recordStage(
    stageName: string, 
    executionTime: number, 
    successCount: number, 
    failureCount: number
  ): void {
    const existing = this.stageMetrics.get(stageName);
    
    if (existing) {
      existing.totalTime += executionTime;
      existing.averageTime = existing.totalTime / (existing.successCount + existing.failureCount + successCount + failureCount);
      existing.successCount += successCount;
      existing.failureCount += failureCount;
      existing.lastExecuted = new Date();
    } else {
      this.stageMetrics.set(stageName, {
        stageName,
        totalTime: executionTime,
        averageTime: executionTime / (successCount + failureCount || 1),
        successCount,
        failureCount,
        lastExecuted: new Date()
      });
    }
    
    this.updateMetrics();
  }

  /**
   * Update lead processing count
   */
  public recordLeadProcessed(successful: boolean = true): void {
    this.totalLeadsProcessed++;
    this.updateMetrics();
    
    // Log progress every 10 leads
    if (this.totalLeadsProcessed % 10 === 0) {
      const currentRate = this.metrics.projectedLeadsPerHour;
      const efficiency = this.metrics.targetAchievement;
      
      logger.info('Processing progress update', {
        processed: this.totalLeadsProcessed,
        currentRate: `${currentRate} leads/hour`,
        efficiency: `${efficiency.toFixed(1)}%`,
        grade: this.metrics.performanceGrade
      });
    }
  }

  /**
   * Get current performance metrics
   */
  public getMetrics(): PerformanceMetrics {
    this.updateMetrics();
    return { ...this.metrics };
  }

  /**
   * Get stage-specific performance data
   */
  public getStageMetrics(): StageMetrics[] {
    return Array.from(this.stageMetrics.values());
  }

  /**
   * Identify performance bottlenecks
   */
  public identifyBottlenecks(): string[] {
    const bottlenecks: string[] = [];
    const stages = Array.from(this.stageMetrics.values());
    
    // Find slowest stages
    const sortedStages = stages.sort((a, b) => b.averageTime - a.averageTime);
    
    if (sortedStages.length > 0) {
      const slowestStage = sortedStages[0];
      if (slowestStage.averageTime > 5000) { // More than 5 seconds average
        bottlenecks.push(`${slowestStage.stageName} (${(slowestStage.averageTime / 1000).toFixed(1)}s avg)`);
      }
    }
    
    // Check success rates
    stages.forEach(stage => {
      const total = stage.successCount + stage.failureCount;
      const successRate = total > 0 ? (stage.successCount / total) * 100 : 0;
      
      if (successRate < 70) {
        bottlenecks.push(`${stage.stageName} low success rate (${successRate.toFixed(1)}%)`);
      }
    });
    
    // Check memory usage
    if (this.metrics.memoryUsage.heapUsed > 1024 * 1024 * 1024) { // 1GB
      bottlenecks.push('High memory usage detected');
    }
    
    return bottlenecks;
  }

  /**
   * Generate performance optimization recommendations
   */
  public generateRecommendations(): string[] {
    const recommendations: string[] = [];
    const bottlenecks = this.identifyBottlenecks();
    
    // Rate-based recommendations
    if (this.metrics.projectedLeadsPerHour < this.POOR_RATE) {
      recommendations.push('Critical: Processing rate is very low. Consider increasing concurrency and reducing delays.');
    } else if (this.metrics.projectedLeadsPerHour < this.ACCEPTABLE_RATE) {
      recommendations.push('Warning: Processing rate is below target. Review anti-detection settings.');
    }
    
    // Memory recommendations
    if (this.metrics.memoryUsage.heapUsed > 512 * 1024 * 1024) { // 512MB
      recommendations.push('High memory usage detected. Consider implementing streaming processing for large datasets.');
    }
    
    // Success rate recommendations
    if (this.metrics.overallSuccessRate < 80) {
      recommendations.push('Low success rate detected. Review search strategies and error handling.');
    }
    
    // Healthcare optimization
    if (this.hasHealthcareLeads()) {
      recommendations.push('Healthcare leads detected. Enable fast-track processing for medical practices.');
    }
    
    // Concurrent processing recommendations
    if (this.metrics.projectedLeadsPerHour < this.targetLeadsPerHour) {
      recommendations.push('Consider increasing concurrent processing limits to improve throughput.');
    }
    
    return recommendations;
  }

  /**
   * Get performance grade based on current metrics
   */
  public getPerformanceGrade(): 'A' | 'B' | 'C' | 'D' | 'F' {
    const rate = this.metrics.projectedLeadsPerHour;
    
    if (rate >= this.EXCELLENT_RATE) return 'A';
    if (rate >= this.GOOD_RATE) return 'B';
    if (rate >= this.ACCEPTABLE_RATE) return 'C';
    if (rate >= this.POOR_RATE) return 'D';
    return 'F';
  }

  /**
   * Generate performance report
   */
  public generateReport(): {
    summary: string;
    metrics: PerformanceMetrics;
    stages: StageMetrics[];
    bottlenecks: string[];
    recommendations: string[];
  } {
    const metrics = this.getMetrics();
    const stages = this.getStageMetrics();
    const bottlenecks = this.identifyBottlenecks();
    const recommendations = this.generateRecommendations();
    
    const summary = `Performance Grade: ${metrics.performanceGrade} | ` +
                   `Rate: ${metrics.projectedLeadsPerHour} leads/hour | ` +
                   `Efficiency: ${metrics.targetAchievement.toFixed(1)}% | ` +
                   `Success Rate: ${metrics.overallSuccessRate.toFixed(1)}%`;
    
    return {
      summary,
      metrics,
      stages,
      bottlenecks,
      recommendations
    };
  }

  /**
   * Auto-optimize based on current performance
   */
  public getOptimizationSuggestions(): {
    reducedDelays?: boolean;
    increasedConcurrency?: boolean;
    memoryOptimization?: boolean;
    healthcareFastTrack?: boolean;
  } {
    const suggestions: any = {};
    
    // Suggest delay reduction if performance is poor
    if (this.metrics.projectedLeadsPerHour < this.ACCEPTABLE_RATE) {
      suggestions.reducedDelays = true;
    }
    
    // Suggest increased concurrency if memory allows
    if (this.metrics.memoryUsage.heapUsed < 512 * 1024 * 1024 && 
        this.metrics.projectedLeadsPerHour < this.targetLeadsPerHour) {
      suggestions.increasedConcurrency = true;
    }
    
    // Suggest memory optimization if usage is high
    if (this.metrics.memoryUsage.heapUsed > 1024 * 1024 * 1024) {
      suggestions.memoryOptimization = true;
    }
    
    // Suggest healthcare fast-track
    if (this.hasHealthcareLeads()) {
      suggestions.healthcareFastTrack = true;
    }
    
    return suggestions;
  }

  /**
   * Private helper methods
   */
  private initializeMetrics(): PerformanceMetrics {
    return {
      currentLeadsPerSecond: 0,
      currentLeadsPerMinute: 0,
      projectedLeadsPerHour: 0,
      memoryUsage: process.memoryUsage(),
      memoryEfficiency: 100,
      overallSuccessRate: 0,
      googlePlacesSuccessRate: 0,
      yelpSuccessRate: 0,
      averageProcessingTime: 0,
      averageDelayTime: 0,
      targetAchievement: 0,
      performanceGrade: 'F',
      bottleneckStages: [],
      recommendations: []
    };
  }

  private updateMetrics(): void {
    const elapsedTime = (Date.now() - this.processingStartTime) / 1000; // seconds
    
    if (elapsedTime > 0) {
      this.metrics.currentLeadsPerSecond = this.totalLeadsProcessed / elapsedTime;
      this.metrics.currentLeadsPerMinute = this.metrics.currentLeadsPerSecond * 60;
      this.metrics.projectedLeadsPerHour = this.metrics.currentLeadsPerSecond * 3600;
    }
    
    this.metrics.memoryUsage = process.memoryUsage();
    this.metrics.targetAchievement = (this.metrics.projectedLeadsPerHour / this.targetLeadsPerHour) * 100;
    this.metrics.performanceGrade = this.getPerformanceGrade();
    this.metrics.bottleneckStages = this.identifyBottlenecks();
    this.metrics.recommendations = this.generateRecommendations();
    
    // Calculate success rates
    const stages = Array.from(this.stageMetrics.values());
    let totalSuccess = 0;
    let totalAttempts = 0;
    
    stages.forEach(stage => {
      totalSuccess += stage.successCount;
      totalAttempts += stage.successCount + stage.failureCount;
    });
    
    this.metrics.overallSuccessRate = totalAttempts > 0 ? (totalSuccess / totalAttempts) * 100 : 0;
    
    // Platform-specific success rates
    const googleStage = this.stageMetrics.get('google_places');
    if (googleStage) {
      const googleTotal = googleStage.successCount + googleStage.failureCount;
      this.metrics.googlePlacesSuccessRate = googleTotal > 0 ? (googleStage.successCount / googleTotal) * 100 : 0;
    }
    
    const yelpStage = this.stageMetrics.get('yelp');
    if (yelpStage) {
      const yelpTotal = yelpStage.successCount + yelpStage.failureCount;
      this.metrics.yelpSuccessRate = yelpTotal > 0 ? (yelpStage.successCount / yelpTotal) * 100 : 0;
    }
  }

  private hasHealthcareLeads(): boolean {
    // This would need to be connected to the actual lead data
    // For now, we'll assume healthcare leads are present
    return true;
  }

  /**
   * Export performance data for analysis
   */
  public exportMetrics(): string {
    const report = this.generateReport();
    return JSON.stringify(report, null, 2);
  }
}