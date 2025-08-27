/**
 * Multi-Factor Matching Engine for Healthcare Lead Enrichment
 * Orchestrates phone, name, address, and website matching with confidence scoring
 */

import { 
  MatchingResult,
  MatchingContext,
  ConfidenceLevel,
  MatchValidationResult,
  ValidationIssue,
  ConfidenceConfig,
  GeographicConfig,
  FuzzyMatchingConfig
} from '../types/matching.types';
import { PhoneMatchingService } from './phone-matching.service';
import { NameMatchingService } from './name-matching.service';
import { AddressMatchingService } from './address-matching.service';
import { 
  normalizeWebsiteUrl, 
  extractDomainFromEmail, 
  compareWebsiteDomains 
} from '../utils/normalization';
import { logger } from '../utils/logger';

export class MatchingService {
  private phoneMatchingService: PhoneMatchingService;
  private nameMatchingService: NameMatchingService;
  private addressMatchingService: AddressMatchingService;

  // Default confidence configuration for healthcare matching
  private readonly defaultConfig: ConfidenceConfig = {
    weights: {
      phoneMatch: 0.40,    // 40% - Most reliable identifier
      nameMatch: 0.25,     // 25% - Healthcare-specific patterns
      addressMatch: 0.20,  // 20% - Geographic validation
      websiteMatch: 0.15   // 15% - Domain consistency
    },
    thresholds: {
      high: 85,      // 85-100: Auto-accept
      medium: 70,    // 70-84: Accept with logging
      low: 50,       // 50-69: Flag for manual review
      reject: 50     // <50: Mark as no match
    },
    penalties: {
      distancePerMile: 0.5,        // 0.5 point penalty per mile
      missingData: 5,              // 5 point penalty for missing data
      commonWordsOnly: 10,         // 10 point penalty for generic matches
      multiplePhones: 3            // 3 point penalty for conflicting phones
    },
    bonuses: {
      multipleMatchSources: 5,     // 5 point bonus for consistent sources
      healthcareSpecificMatch: 3,  // 3 point bonus for healthcare patterns
      exactPhoneAndName: 8,        // 8 point bonus for exact phone + name
      websiteConsistency: 2        // 2 point bonus for website consistency
    }
  };

  constructor() {
    this.phoneMatchingService = new PhoneMatchingService();
    this.nameMatchingService = new NameMatchingService();
    this.addressMatchingService = new AddressMatchingService();
    
    logger.info('MatchingService initialized with healthcare-optimized configuration');
  }

  /**
   * Performs comprehensive matching between Apollo CSV lead and listing data
   */
  async matchLead(context: MatchingContext): Promise<MatchingResult> {
    const startTime = Date.now();
    context.startTime = startTime;

    try {
      logger.info('Starting comprehensive lead matching', {
        leadId: context.leadId,
        platform: context.platform,
        apolloOrg: context.apolloData.organizationName,
        listingName: context.listingData.businessName
      });

      // Initialize result structure
      const result: MatchingResult = {
        phoneScore: 0,
        nameScore: 0,
        addressScore: 0,
        websiteScore: 0,
        totalConfidence: 0,
        confidenceLevel: 'manual_review',
        matchFactors: {
          phoneMatch: {
            score: 0,
            exact: false,
            normalized: false,
            source: 'csv',
            confidence: 0,
            validationFlags: []
          },
          nameMatch: {
            score: 0,
            exactMatch: false,
            fuzzyScore: 0,
            normalizedMatch: false,
            healthcareContext: false,
            matchedComponents: {
              doctorName: false,
              practiceType: false,
              businessSuffix: false,
              locationName: false,
              specialtyMatch: false
            },
            validationFlags: []
          },
          addressMatch: {
            score: 0,
            exactMatch: false,
            normalizedMatch: false,
            distanceMiles: 0,
            zipCodeMatch: false,
            cityMatch: false,
            stateMatch: false,
            streetMatch: false,
            validationFlags: []
          },
          websiteMatch: {
            score: 0,
            domainMatch: 'none',
            redirectValidated: false,
            subdomainMatch: false,
            validationFlags: []
          }
        },
        validationFlags: [],
        processingTime: 0
      };

      // Perform individual matching operations in parallel for efficiency
      const [phoneResult, nameResult, addressResult, websiteResult] = await Promise.all([
        this.phoneMatchingService.matchPhoneNumbers(context),
        this.nameMatchingService.matchBusinessNames(context),
        this.addressMatchingService.matchAddresses(context),
        this.matchWebsites(context)
      ]);

      // Populate results
      result.matchFactors.phoneMatch = phoneResult;
      result.matchFactors.nameMatch = nameResult;
      result.matchFactors.addressMatch = addressResult;
      result.matchFactors.websiteMatch = websiteResult;

      // Calculate weighted scores
      result.phoneScore = phoneResult.score;
      result.nameScore = nameResult.score;
      result.addressScore = addressResult.score;
      result.websiteScore = websiteResult.score;

      // Calculate total confidence with weighted factors
      result.totalConfidence = this.calculateTotalConfidence(result);

      // Apply bonuses and penalties
      result.totalConfidence = this.applyConfidenceAdjustments(result, context);

      // Determine confidence level
      result.confidenceLevel = this.determineConfidenceLevel(result.totalConfidence);

      // Collect all validation flags
      result.validationFlags = this.collectValidationFlags(result);

      result.processingTime = Date.now() - startTime;

      logger.info('Lead matching completed', {
        leadId: context.leadId,
        platform: context.platform,
        totalConfidence: result.totalConfidence,
        confidenceLevel: result.confidenceLevel,
        phoneScore: result.phoneScore,
        nameScore: result.nameScore,
        addressScore: result.addressScore,
        websiteScore: result.websiteScore,
        processingTime: result.processingTime
      });

      return result;

    } catch (error) {
      logger.error('Lead matching failed', {
        leadId: context.leadId,
        platform: context.platform,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime
      });

      return this.createErrorResult(startTime);
    }
  }

  /**
   * Matches website domains between Apollo email and listing website
   */
  private async matchWebsites(context: MatchingContext) {
    const maxScore = 15; // 15% weight
    
    try {
      const apolloDomain = extractDomainFromEmail(context.apolloData.email);
      const listingWebsite = context.listingData.website;
      
      const result = {
        score: 0,
        domainMatch: 'none' as 'none' | 'exact' | 'subdomain' | 'redirect',
        redirectValidated: false,
        subdomainMatch: false,
        originalWebsite: apolloDomain,
        foundWebsite: listingWebsite,
        normalizedOriginal: apolloDomain ? normalizeWebsiteUrl(apolloDomain) : undefined,
        normalizedFound: listingWebsite ? normalizeWebsiteUrl(listingWebsite) : undefined,
        validationFlags: [] as string[]
      };

      // No website data to match
      if (!apolloDomain && !listingWebsite) {
        result.validationFlags.push('no_website_data');
        return result;
      }

      // Only one website available
      if (!apolloDomain || !listingWebsite) {
        result.validationFlags.push('single_website_source');
        result.score = 1; // Small score for having at least one website
        return result;
      }

      // Compare domains
      const domainComparison = compareWebsiteDomains(apolloDomain, listingWebsite);
      
      if (domainComparison.exactMatch) {
        result.domainMatch = 'exact';
        result.score = maxScore;
        result.validationFlags.push('exact_domain_match');
        
        logger.debug('Exact website domain match found', {
          leadId: context.leadId,
          apolloDomain,
          listingWebsite
        });
      } else if (domainComparison.subdomainMatch) {
        result.domainMatch = 'subdomain';
        result.subdomainMatch = true;
        result.score = Math.round(maxScore * 0.8); // 80% of max score
        result.validationFlags.push('subdomain_match');
        
        logger.debug('Subdomain website match found', {
          leadId: context.leadId,
          apolloDomain,
          listingWebsite
        });
      } else if (domainComparison.similarity > 0.7) {
        result.score = Math.round(maxScore * domainComparison.similarity * 0.6);
        result.validationFlags.push('similar_domain');
        
        logger.debug('Similar website domain found', {
          leadId: context.leadId,
          apolloDomain,
          listingWebsite,
          similarity: domainComparison.similarity
        });
      } else {
        result.validationFlags.push('domain_mismatch');
        
        logger.debug('Website domains do not match', {
          leadId: context.leadId,
          apolloDomain,
          listingWebsite
        });
      }

      // TODO: Add redirect validation by actually checking if domains redirect to each other
      // This would require HTTP requests and should be implemented with proper rate limiting

      return result;

    } catch (error) {
      logger.error('Website matching failed', {
        leadId: context.leadId,
        error: error instanceof Error ? error.message : String(error)
      });

      return {
        score: 0,
        domainMatch: 'none' as 'none' | 'exact' | 'subdomain' | 'redirect',
        redirectValidated: false,
        subdomainMatch: false,
        validationFlags: ['website_matching_error']
      };
    }
  }

  /**
   * Calculates total confidence using weighted scores
   */
  private calculateTotalConfidence(result: MatchingResult): number {
    const weights = this.defaultConfig.weights;
    
    const weightedScore = 
      (result.phoneScore * weights.phoneMatch) +
      (result.nameScore * weights.nameMatch) +
      (result.addressScore * weights.addressMatch) +
      (result.websiteScore * weights.websiteMatch);

    return Math.min(100, Math.max(0, weightedScore));
  }

  /**
   * Applies bonuses and penalties to confidence score
   */
  private applyConfidenceAdjustments(result: MatchingResult, context: MatchingContext): number {
    let adjustedConfidence = result.totalConfidence;
    const bonuses = this.defaultConfig.bonuses;
    const penalties = this.defaultConfig.penalties;

    // Apply bonuses
    if (result.matchFactors.phoneMatch.exact && result.matchFactors.nameMatch.exactMatch) {
      adjustedConfidence += bonuses.exactPhoneAndName;
      result.validationFlags.push('exact_phone_name_bonus');
    }

    if (result.matchFactors.nameMatch.healthcareContext) {
      adjustedConfidence += bonuses.healthcareSpecificMatch;
      result.validationFlags.push('healthcare_context_bonus');
    }

    if (result.matchFactors.phoneMatch.source === 'multiple') {
      adjustedConfidence += bonuses.multipleMatchSources;
      result.validationFlags.push('multiple_sources_bonus');
    }

    if (result.matchFactors.websiteMatch.domainMatch === 'exact' && result.nameScore > 15) {
      adjustedConfidence += bonuses.websiteConsistency;
      result.validationFlags.push('website_consistency_bonus');
    }

    // Apply penalties
    if (result.matchFactors.addressMatch.distanceMiles > 5) {
      const distancePenalty = Math.min(15, result.matchFactors.addressMatch.distanceMiles * penalties.distancePerMile);
      adjustedConfidence -= distancePenalty;
      result.validationFlags.push('distance_penalty');
    }

    // Missing data penalties
    let missingDataCount = 0;
    if (!context.apolloData.organizationPhone && !context.listingData.phoneNumber) missingDataCount++;
    if (!context.apolloData.organizationName && !context.listingData.businessName) missingDataCount++;
    if (!context.apolloData.city && !context.listingData.address) missingDataCount++;
    if (!context.apolloData.email && !context.listingData.website) missingDataCount++;

    if (missingDataCount > 1) {
      adjustedConfidence -= penalties.missingData;
      result.validationFlags.push('missing_data_penalty');
    }

    // Generic name matching penalty
    if (result.matchFactors.nameMatch.validationFlags.includes('common_words_only')) {
      adjustedConfidence -= penalties.commonWordsOnly;
    }

    return Math.min(100, Math.max(0, adjustedConfidence));
  }

  /**
   * Determines confidence level based on score
   */
  private determineConfidenceLevel(confidence: number): ConfidenceLevel {
    const thresholds = this.defaultConfig.thresholds;

    if (confidence >= thresholds.high) return 'high';
    if (confidence >= thresholds.medium) return 'medium';
    if (confidence >= thresholds.low) return 'low';
    return 'manual_review';
  }

  /**
   * Collects all validation flags from individual matching results
   */
  private collectValidationFlags(result: MatchingResult): string[] {
    const allFlags = new Set<string>();

    // Collect flags from each matching component
    result.matchFactors.phoneMatch.validationFlags.forEach(flag => allFlags.add(flag));
    result.matchFactors.nameMatch.validationFlags.forEach(flag => allFlags.add(flag));
    result.matchFactors.addressMatch.validationFlags.forEach(flag => allFlags.add(flag));
    result.matchFactors.websiteMatch.validationFlags.forEach(flag => allFlags.add(flag));

    return Array.from(allFlags);
  }

  /**
   * Creates an error result when matching fails
   */
  private createErrorResult(startTime: number): MatchingResult {
    return {
      phoneScore: 0,
      nameScore: 0,
      addressScore: 0,
      websiteScore: 0,
      totalConfidence: 0,
      confidenceLevel: 'manual_review',
      matchFactors: {
        phoneMatch: {
          score: 0,
          exact: false,
          normalized: false,
          source: 'csv',
          confidence: 0,
          validationFlags: ['matching_error']
        },
        nameMatch: {
          score: 0,
          exactMatch: false,
          fuzzyScore: 0,
          normalizedMatch: false,
          healthcareContext: false,
          matchedComponents: {
            doctorName: false,
            practiceType: false,
            businessSuffix: false,
            locationName: false,
            specialtyMatch: false
          },
          validationFlags: ['matching_error']
        },
        addressMatch: {
          score: 0,
          exactMatch: false,
          normalizedMatch: false,
          distanceMiles: 0,
          zipCodeMatch: false,
          cityMatch: false,
          stateMatch: false,
          streetMatch: false,
          validationFlags: ['matching_error']
        },
        websiteMatch: {
          score: 0,
          domainMatch: 'none',
          redirectValidated: false,
          subdomainMatch: false,
          validationFlags: ['matching_error']
        }
      },
      validationFlags: ['matching_error'],
      processingTime: Date.now() - startTime
    };
  }

  /**
   * Validates a matching result for quality assurance
   */
  async validateMatchingResult(result: MatchingResult, context: MatchingContext): Promise<MatchValidationResult> {
    const issues: ValidationIssue[] = [];
    const recommendations: string[] = [];
    let validationScore = result.totalConfidence;

    // Check for critical issues
    if (result.matchFactors.phoneMatch.validationFlags.includes('phone_mismatch') &&
        result.matchFactors.addressMatch.validationFlags.includes('state_mismatch')) {
      issues.push({
        severity: 'critical',
        type: 'general',
        message: 'Phone and address state mismatch indicates different businesses',
        suggestion: 'Require manual verification before accepting this match',
        affectedScore: 25
      });
      validationScore -= 25;
    }

    // Check for high-risk patterns
    if (result.matchFactors.nameMatch.validationFlags.includes('common_words_only')) {
      issues.push({
        severity: 'high',
        type: 'name',
        message: 'Business name match based only on common words',
        suggestion: 'Verify with additional data points or manual review',
        affectedScore: 15
      });
    }

    // Check for medium-risk patterns
    if (result.matchFactors.addressMatch.distanceMiles > 10) {
      issues.push({
        severity: 'medium',
        type: 'address',
        message: `Businesses are ${result.matchFactors.addressMatch.distanceMiles} miles apart`,
        suggestion: 'Verify if this distance is reasonable for the same business',
        affectedScore: 10
      });
    }

    // Generate recommendations
    if (result.confidenceLevel === 'low') {
      recommendations.push('Consider gathering additional data points for verification');
    }

    if (result.matchFactors.phoneMatch.score === 0) {
      recommendations.push('Phone verification is crucial for healthcare businesses');
    }

    if (!result.matchFactors.nameMatch.healthcareContext) {
      recommendations.push('Verify healthcare business classification');
    }

    const requiresManualReview = 
      issues.some(issue => issue.severity === 'critical') ||
      result.confidenceLevel === 'manual_review' ||
      validationScore < this.defaultConfig.thresholds.low;

    const autoApprove = 
      result.confidenceLevel === 'high' &&
      issues.length === 0 &&
      validationScore >= this.defaultConfig.thresholds.high;

    return {
      isValid: validationScore >= this.defaultConfig.thresholds.reject,
      confidence: result.totalConfidence,
      validationScore: Math.max(0, validationScore),
      issues,
      recommendations,
      requiresManualReview,
      autoApprove
    };
  }

  /**
   * Batch processes multiple leads for matching
   */
  async batchMatchLeads(contexts: MatchingContext[]): Promise<MatchingResult[]> {
    const batchStartTime = Date.now();
    
    logger.info('Starting batch lead matching', {
      batchSize: contexts.length
    });

    try {
      // Process leads with controlled concurrency to avoid overwhelming the system
      const batchSize = 5; // Process 5 leads at a time
      const results: MatchingResult[] = [];

      for (let i = 0; i < contexts.length; i += batchSize) {
        const batch = contexts.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map(context => this.matchLead(context))
        );
        results.push(...batchResults);

        // Log progress
        if (i + batchSize < contexts.length) {
          logger.info('Batch progress', {
            processed: i + batchSize,
            total: contexts.length,
            remaining: contexts.length - (i + batchSize)
          });
        }
      }

      const totalProcessingTime = Date.now() - batchStartTime;
      const averageProcessingTime = totalProcessingTime / contexts.length;

      logger.info('Batch lead matching completed', {
        totalLeads: contexts.length,
        totalProcessingTime,
        averageProcessingTime,
        successCount: results.filter(r => r.confidenceLevel !== 'manual_review').length,
        highConfidenceCount: results.filter(r => r.confidenceLevel === 'high').length
      });

      return results;

    } catch (error) {
      logger.error('Batch lead matching failed', {
        batchSize: contexts.length,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - batchStartTime
      });

      throw error;
    }
  }
}