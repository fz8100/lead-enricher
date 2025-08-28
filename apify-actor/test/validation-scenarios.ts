/**
 * Validation Scenarios for Production Testing
 * Comprehensive test scenarios covering real-world data patterns
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

export interface ValidationScenario {
  name: string;
  description: string;
  testData: any[];
  expectedResults: {
    minSuccessRate: number;
    maxProcessingTime: number;
    qualityMetrics: {
      avgConfidence: number;
      highConfidenceCount: number;
      requiresReviewCount: number;
    };
  };
  validationRules: ValidationRule[];
}

export interface ValidationRule {
  field: string;
  rule: 'required' | 'format' | 'length' | 'pattern';
  parameters?: any;
  errorMessage: string;
}

export class ValidationScenarioRunner {
  private scenariosPath: string;

  constructor(scenariosPath?: string) {
    this.scenariosPath = scenariosPath || join(__dirname, 'test-data');
  }

  /**
   * Get healthcare-focused validation scenarios
   */
  getHealthcareScenarios(): ValidationScenario[] {
    return [
      {
        name: 'Complete Healthcare Data',
        description: 'Healthcare organizations with complete contact information',
        testData: this.loadTestData('healthcare-test-leads.json'),
        expectedResults: {
          minSuccessRate: 0.85,
          maxProcessingTime: 10000,
          qualityMetrics: {
            avgConfidence: 0.82,
            highConfidenceCount: 12, // Leads with >0.85 confidence
            requiresReviewCount: 3   // Leads requiring manual review
          }
        },
        validationRules: [
          {
            field: 'organization_name',
            rule: 'required',
            errorMessage: 'Organization name is required for healthcare entities'
          },
          {
            field: 'specialty',
            rule: 'pattern',
            parameters: { pattern: /^[A-Za-z\s]+$/ },
            errorMessage: 'Healthcare specialty should contain only letters and spaces'
          },
          {
            field: 'phone',
            rule: 'format',
            parameters: { format: 'phone' },
            errorMessage: 'Phone number format is invalid'
          }
        ]
      },

      {
        name: 'Specialty Healthcare Practices',
        description: 'Specialized medical practices with varying online presence',
        testData: this.loadTestData('healthcare-test-leads.json').filter(
          (lead: any) => lead.specialty && !['General Practice', 'Hospital'].includes(lead.specialty)
        ),
        expectedResults: {
          minSuccessRate: 0.75,
          maxProcessingTime: 8000,
          qualityMetrics: {
            avgConfidence: 0.78,
            highConfidenceCount: 8,
            requiresReviewCount: 5
          }
        },
        validationRules: [
          {
            field: 'specialty',
            rule: 'required',
            errorMessage: 'Specialty is required for specialized practices'
          },
          {
            field: 'city',
            rule: 'required',
            errorMessage: 'City is required for location-based matching'
          }
        ]
      },

      {
        name: 'Hospital and Large Healthcare Systems',
        description: 'Hospitals and healthcare systems with strong online presence',
        testData: this.loadTestData('healthcare-test-leads.json').filter(
          (lead: any) => lead.specialty === 'Hospital' || 
                       lead.organization_name?.toLowerCase().includes('hospital') ||
                       lead.organization_name?.toLowerCase().includes('medical center') ||
                       lead.organization_name?.toLowerCase().includes('health system')
        ),
        expectedResults: {
          minSuccessRate: 0.90,
          maxProcessingTime: 6000,
          qualityMetrics: {
            avgConfidence: 0.88,
            highConfidenceCount: 4,
            requiresReviewCount: 0
          }
        },
        validationRules: [
          {
            field: 'organization_name',
            rule: 'length',
            parameters: { min: 5, max: 100 },
            errorMessage: 'Hospital name should be between 5 and 100 characters'
          }
        ]
      }
    ];
  }

  /**
   * Get edge case validation scenarios
   */
  getEdgeCaseScenarios(): ValidationScenario[] {
    return [
      {
        name: 'Data Quality Edge Cases',
        description: 'Edge cases including malformed data, special characters, and missing fields',
        testData: this.loadTestData('edge-case-test-leads.json'),
        expectedResults: {
          minSuccessRate: 0.60, // Lower success rate expected for edge cases
          maxProcessingTime: 15000,
          qualityMetrics: {
            avgConfidence: 0.55,
            highConfidenceCount: 5,
            requiresReviewCount: 12
          }
        },
        validationRules: [
          {
            field: 'organization_name',
            rule: 'length',
            parameters: { min: 1, max: 200 },
            errorMessage: 'Organization name should be between 1 and 200 characters'
          },
          {
            field: 'phone',
            rule: 'format',
            parameters: { allowEmpty: true },
            errorMessage: 'Phone number format is invalid when provided'
          }
        ]
      },

      {
        name: 'Security and Injection Tests',
        description: 'Test scenarios for SQL injection, XSS, and other security concerns',
        testData: this.loadTestData('edge-case-test-leads.json').filter(
          (lead: any) => ['sql_injection_attempt', 'xss_attempt'].includes(lead.test_case)
        ),
        expectedResults: {
          minSuccessRate: 0.50, // Security edge cases may fail processing
          maxProcessingTime: 5000,
          qualityMetrics: {
            avgConfidence: 0.32,
            highConfidenceCount: 0,
            requiresReviewCount: 2
          }
        },
        validationRules: [
          {
            field: 'organization_name',
            rule: 'pattern',
            parameters: { 
              blacklist: ['<script', 'javascript:', 'DROP TABLE', 'SELECT *', 'INSERT INTO'] 
            },
            errorMessage: 'Organization name contains potentially malicious content'
          }
        ]
      },

      {
        name: 'International and Non-Standard Data',
        description: 'International addresses, Unicode characters, and non-standard formats',
        testData: this.loadTestData('edge-case-test-leads.json').filter(
          (lead: any) => ['international_data', 'unicode_characters', 'emoji_characters'].includes(lead.test_case)
        ),
        expectedResults: {
          minSuccessRate: 0.65,
          maxProcessingTime: 7000,
          qualityMetrics: {
            avgConfidence: 0.67,
            highConfidenceCount: 1,
            requiresReviewCount: 2
          }
        },
        validationRules: [
          {
            field: 'city',
            rule: 'pattern',
            parameters: { pattern: /^[\p{L}\p{N}\s\-.,'']+$/u },
            errorMessage: 'City name contains invalid characters'
          }
        ]
      }
    ];
  }

  /**
   * Get performance test scenarios
   */
  getPerformanceScenarios(): ValidationScenario[] {
    const baseData = this.loadTestData('healthcare-test-leads.json');
    
    return [
      {
        name: 'Small Batch Performance',
        description: 'Performance test with small batch size (10 leads)',
        testData: baseData.slice(0, 10),
        expectedResults: {
          minSuccessRate: 0.85,
          maxProcessingTime: 30000, // 30 seconds for 10 leads
          qualityMetrics: {
            avgConfidence: 0.82,
            highConfidenceCount: 7,
            requiresReviewCount: 2
          }
        },
        validationRules: []
      },

      {
        name: 'Medium Batch Performance',
        description: 'Performance test with medium batch size (50 leads)',
        testData: this.generateScaledTestData(baseData, 50),
        expectedResults: {
          minSuccessRate: 0.80,
          maxProcessingTime: 120000, // 2 minutes for 50 leads
          qualityMetrics: {
            avgConfidence: 0.78,
            highConfidenceCount: 35,
            requiresReviewCount: 10
          }
        },
        validationRules: []
      },

      {
        name: 'Large Batch Performance',
        description: 'Performance test with large batch size (100 leads)',
        testData: this.generateScaledTestData(baseData, 100),
        expectedResults: {
          minSuccessRate: 0.75,
          maxProcessingTime: 300000, // 5 minutes for 100 leads
          qualityMetrics: {
            avgConfidence: 0.75,
            highConfidenceCount: 65,
            requiresReviewCount: 25
          }
        },
        validationRules: []
      }
    ];
  }

  /**
   * Get stress test scenarios
   */
  getStressTestScenarios(): ValidationScenario[] {
    const baseData = this.loadTestData('healthcare-test-leads.json');
    
    return [
      {
        name: 'High Volume Stress Test',
        description: 'Stress test with 500 leads to test system limits',
        testData: this.generateScaledTestData(baseData, 500),
        expectedResults: {
          minSuccessRate: 0.70,
          maxProcessingTime: 900000, // 15 minutes for 500 leads
          qualityMetrics: {
            avgConfidence: 0.72,
            highConfidenceCount: 300,
            requiresReviewCount: 150
          }
        },
        validationRules: []
      },

      {
        name: 'Memory Pressure Test',
        description: 'Test with large individual records to stress memory usage',
        testData: this.generateLargeRecordTestData(50),
        expectedResults: {
          minSuccessRate: 0.75,
          maxProcessingTime: 180000, // 3 minutes for 50 large records
          qualityMetrics: {
            avgConfidence: 0.74,
            highConfidenceCount: 30,
            requiresReviewCount: 15
          }
        },
        validationRules: []
      }
    ];
  }

  /**
   * Validate test results against scenario expectations
   */
  validateResults(scenario: ValidationScenario, results: any): {
    passed: boolean;
    issues: string[];
    metrics: any;
  } {
    const issues: string[] = [];
    
    // Check success rate
    const successRate = results.successful / results.total;
    if (successRate < scenario.expectedResults.minSuccessRate) {
      issues.push(`Success rate ${(successRate * 100).toFixed(1)}% below expected ${(scenario.expectedResults.minSuccessRate * 100).toFixed(1)}%`);
    }

    // Check processing time
    if (results.duration > scenario.expectedResults.maxProcessingTime) {
      issues.push(`Processing time ${results.duration}ms exceeded limit ${scenario.expectedResults.maxProcessingTime}ms`);
    }

    // Check quality metrics
    if (results.avgConfidence < scenario.expectedResults.qualityMetrics.avgConfidence) {
      issues.push(`Average confidence ${results.avgConfidence.toFixed(2)} below expected ${scenario.expectedResults.qualityMetrics.avgConfidence.toFixed(2)}`);
    }

    // Validate against rules
    for (const rule of scenario.validationRules) {
      const ruleViolations = this.checkValidationRule(rule, scenario.testData);
      if (ruleViolations.length > 0) {
        issues.push(`Validation rule violation for ${rule.field}: ${ruleViolations.length} cases`);
      }
    }

    return {
      passed: issues.length === 0,
      issues,
      metrics: {
        successRate,
        duration: results.duration,
        avgConfidence: results.avgConfidence,
        validationViolations: scenario.validationRules.reduce((acc, rule) => {
          acc[rule.field] = this.checkValidationRule(rule, scenario.testData).length;
          return acc;
        }, {} as Record<string, number>)
      }
    };
  }

  /**
   * Load test data from JSON file
   */
  private loadTestData(filename: string): any[] {
    const filePath = join(this.scenariosPath, filename);
    
    if (!existsSync(filePath)) {
      console.warn(`Test data file not found: ${filePath}`);
      return [];
    }

    try {
      const content = readFileSync(filePath, 'utf8');
      return JSON.parse(content);
    } catch (error) {
      console.error(`Error loading test data from ${filename}:`, error);
      return [];
    }
  }

  /**
   * Generate scaled test data by duplicating and modifying base data
   */
  private generateScaledTestData(baseData: any[], targetCount: number): any[] {
    const scaledData: any[] = [];
    
    while (scaledData.length < targetCount) {
      for (const item of baseData) {
        if (scaledData.length >= targetCount) break;
        
        const scaledItem = {
          ...item,
          organization_name: `${item.organization_name} - Copy ${scaledData.length + 1}`,
          test_variant: scaledData.length + 1
        };
        
        scaledData.push(scaledItem);
      }
    }
    
    return scaledData;
  }

  /**
   * Generate test data with large records for memory testing
   */
  private generateLargeRecordTestData(count: number): any[] {
    const largeData: any[] = [];
    
    for (let i = 0; i < count; i++) {
      largeData.push({
        organization_name: `Large Record Test Corp ${i + 1}`,
        city: 'Test City',
        state: 'TS',
        phone: `+1-555-${String(i).padStart(4, '0')}`,
        description: 'A'.repeat(10000), // 10KB description
        metadata: {
          largeArray: Array.from({ length: 1000 }, (_, j) => ({
            id: j,
            value: `test_value_${j}`,
            data: 'X'.repeat(100)
          }))
        },
        test_case: 'large_record',
        expected_confidence: 0.75
      });
    }
    
    return largeData;
  }

  /**
   * Check validation rule against test data
   */
  private checkValidationRule(rule: ValidationRule, testData: any[]): any[] {
    const violations: any[] = [];
    
    for (const item of testData) {
      const fieldValue = item[rule.field];
      
      switch (rule.rule) {
        case 'required':
          if (!fieldValue || (typeof fieldValue === 'string' && fieldValue.trim() === '')) {
            violations.push(item);
          }
          break;
          
        case 'length':
          if (fieldValue && rule.parameters) {
            const length = String(fieldValue).length;
            if ((rule.parameters.min && length < rule.parameters.min) ||
                (rule.parameters.max && length > rule.parameters.max)) {
              violations.push(item);
            }
          }
          break;
          
        case 'pattern':
          if (fieldValue && rule.parameters) {
            if (rule.parameters.pattern && !rule.parameters.pattern.test(String(fieldValue))) {
              violations.push(item);
            }
            if (rule.parameters.blacklist) {
              const value = String(fieldValue).toLowerCase();
              for (const blacklisted of rule.parameters.blacklist) {
                if (value.includes(blacklisted.toLowerCase())) {
                  violations.push(item);
                  break;
                }
              }
            }
          }
          break;
          
        case 'format':
          if (fieldValue && rule.parameters?.format === 'phone') {
            const phoneRegex = /^\+?1?[-.\s]?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}$/;
            if (!phoneRegex.test(String(fieldValue))) {
              violations.push(item);
            }
          }
          break;
      }
    }
    
    return violations;
  }
}

export default ValidationScenarioRunner;