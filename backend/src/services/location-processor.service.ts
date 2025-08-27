/**
 * Location Processor Service
 * Main service that coordinates domain extraction, website scraping, and location data processing
 */

import { logger } from '../utils/logger';
import { WebsiteScraperService } from './website-scraper.service';
import { AddressParser } from '../utils/address-parser';
import { 
  extractDomainFromEmail, 
  isBusinessEmail,
  getBusinessEmailConfidence 
} from '../utils/free-email-domains';
import {
  LocationExtractionSummary,
  LocationExtractionBatch,
  WebsiteLocationData,
  LocationSource,
  LocationSourceInfo,
  LocationValidationResult,
  LocationConfidence
} from '../types/location.types';
import { ApolloLeadData } from '../types';

export class LocationProcessorService {
  private websiteScraper: WebsiteScraperService;

  constructor() {
    this.websiteScraper = new WebsiteScraperService({
      timeout: 10000,
      maxRetries: 2,
      enableJavaScript: false
    });

    logger.info('LocationProcessorService initialized');
  }

  /**
   * Process location extraction for a single lead
   */
  public async processLeadLocation(
    leadId: number,
    leadData: ApolloLeadData
  ): Promise<LocationExtractionSummary> {
    const startTime = Date.now();
    
    logger.info('Processing lead location', { 
      leadId, 
      organizationName: leadData.organization_name,
      email: leadData.email 
    });

    const summary: LocationExtractionSummary = {
      leadId,
      domain: '',
      extractionAttempted: false,
      extractionSuccessful: false,
      locationFound: false,
      confidence: 0,
      extractionTime: 0,
      fallbackToCsv: false,
      errors: []
    };

    try {
      // Step 1: Extract domain from business email
      const businessEmail = leadData.email;
      if (!businessEmail) {
        summary.errors?.push('No business email available for domain extraction');
        summary.fallbackToCsv = true;
        summary.csvLocationUsed = this.extractCsvLocation(leadData);
        summary.extractionTime = Date.now() - startTime;
        return summary;
      }

      const domain = extractDomainFromEmail(businessEmail);
      const businessAnalysis = isBusinessEmail(businessEmail);

      if (!domain || !businessAnalysis.isBusinessEmail || businessAnalysis.confidence < 0.5) {
        summary.errors?.push('No viable domain found from business email');
        summary.fallbackToCsv = true;
        summary.csvLocationUsed = this.extractCsvLocation(leadData);
        summary.extractionTime = Date.now() - startTime;
        return summary;
      }

      summary.domain = domain;
      summary.extractionAttempted = true;

      // Step 2: Generate website URLs and attempt scraping
      const websiteUrls = this.generateWebsiteUrls(domain);
      let websiteData: WebsiteLocationData | undefined;

      for (const websiteUrl of websiteUrls) {
        try {
          const scrapingResult = await this.websiteScraper.scrapeWebsiteLocation(
            websiteUrl,
            leadData.organization_name
          );

          if (scrapingResult.success && scrapingResult.locationData) {
            websiteData = scrapingResult.locationData;
            break; // Success! Stop trying other URLs
          }

          if (!scrapingResult.websiteAccessible) {
            summary.errors?.push(`Website not accessible: ${websiteUrl}`);
          }
        } catch (error) {
          summary.errors?.push(`Scraping failed for ${websiteUrl}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Step 3: Process results
      if (websiteData) {
        // Validate and enhance the extracted location data
        const validatedLocation = await this.validateAndEnhanceLocation(
          websiteData,
          leadData
        );

        summary.extractionSuccessful = true;
        summary.locationFound = true;
        summary.confidence = validatedLocation.confidence;
        summary.websiteData = validatedLocation;

        logger.info('Location extraction successful', {
          leadId,
          domain: domain,
          confidence: validatedLocation.confidence,
          source: validatedLocation.source
        });
      } else {
        // Step 4: Fallback to CSV location data
        summary.fallbackToCsv = true;
        summary.csvLocationUsed = this.extractCsvLocation(leadData);
        
        if (summary.csvLocationUsed && (summary.csvLocationUsed.city || summary.csvLocationUsed.state)) {
          summary.locationFound = true;
          summary.confidence = 0.6; // Medium confidence for CSV data
        }

        logger.info('Falling back to CSV location data', {
          leadId,
          domain: domain,
          csvLocation: summary.csvLocationUsed
        });
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      summary.errors?.push(`Processing failed: ${errorMessage}`);
      
      logger.error('Location processing failed', { 
        leadId, 
        error: errorMessage 
      });

      // Fallback to CSV data even on error
      summary.fallbackToCsv = true;
      summary.csvLocationUsed = this.extractCsvLocation(leadData);
    }

    summary.extractionTime = Date.now() - startTime;
    return summary;
  }

  /**
   * Process location extraction for multiple leads (batch processing)
   */
  public async processLeadLocationBatch(
    jobId: number,
    leads: Array<{ id: number; data: ApolloLeadData }>
  ): Promise<LocationExtractionBatch> {
    const startTime = Date.now();
    
    logger.info('Starting batch location processing', { 
      jobId, 
      totalLeads: leads.length 
    });

    const batch: LocationExtractionBatch = {
      jobId,
      totalLeads: leads.length,
      processedLeads: 0,
      successfulExtractions: 0,
      failedExtractions: 0,
      averageConfidence: 0,
      processingTime: 0,
      results: []
    };

    let totalConfidence = 0;

    for (const lead of leads) {
      try {
        const result = await this.processLeadLocation(lead.id, lead.data);
        batch.results.push(result);
        batch.processedLeads++;

        if (result.extractionSuccessful) {
          batch.successfulExtractions++;
        } else {
          batch.failedExtractions++;
        }

        totalConfidence += result.confidence;

        // Add small delay to avoid overwhelming target websites
        await this.delay(500);

        // Log progress every 10 leads
        if (batch.processedLeads % 10 === 0) {
          logger.info('Batch processing progress', {
            jobId,
            processed: batch.processedLeads,
            total: batch.totalLeads,
            successRate: (batch.successfulExtractions / batch.processedLeads * 100).toFixed(1)
          });
        }

      } catch (error) {
        batch.failedExtractions++;
        batch.processedLeads++;
        
        logger.error('Lead processing failed in batch', {
          jobId,
          leadId: lead.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    batch.averageConfidence = batch.processedLeads > 0 ? totalConfidence / batch.processedLeads : 0;
    batch.processingTime = Date.now() - startTime;

    logger.info('Batch location processing completed', {
      jobId,
      totalLeads: batch.totalLeads,
      successfulExtractions: batch.successfulExtractions,
      failedExtractions: batch.failedExtractions,
      averageConfidence: batch.averageConfidence.toFixed(2),
      processingTime: batch.processingTime
    });

    return batch;
  }

  /**
   * Validate and enhance extracted location data
   */
  private async validateAndEnhanceLocation(
    locationData: WebsiteLocationData,
    leadData: ApolloLeadData
  ): Promise<WebsiteLocationData> {
    // Create a copy to avoid mutating the original
    const enhanced: WebsiteLocationData = { ...locationData };

    try {
      // Validate address components
      if (enhanced.fullAddress) {
        const validation = this.validateLocation(enhanced);
        if (!validation.isValid && validation.suggestions?.correctedAddress) {
          // Try to use corrected address
          const corrected = AddressParser.parseAddress(validation.suggestions.correctedAddress);
          if (corrected.confidence > enhanced.confidence) {
            enhanced.streetAddress = corrected.streetAddress;
            enhanced.city = corrected.city;
            enhanced.state = corrected.state;
            enhanced.zipCode = corrected.zipCode;
            enhanced.fullAddress = validation.suggestions.correctedAddress;
          }
        }
      }

      // Cross-validate with CSV data to boost confidence
      const csvLocation = this.extractCsvLocation(leadData);
      if (csvLocation) {
        const csvMatch = this.compareLocations(enhanced, csvLocation);
        if (csvMatch > 0.7) {
          enhanced.confidence = Math.min(1, enhanced.confidence + 0.1);
        }
      }

      // Calculate final confidence score
      enhanced.confidence = this.calculateFinalConfidence(enhanced, leadData);

    } catch (error) {
      logger.debug('Location enhancement failed', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }

    return enhanced;
  }

  /**
   * Extract location data from CSV fields
   */
  private extractCsvLocation(leadData: ApolloLeadData): {
    city?: string;
    state?: string;
    zipCode?: string;
  } | undefined {
    const city = leadData.city?.trim();
    const state = leadData.organization_state?.trim();
    const zipCode = leadData.organization_postal_code?.trim();

    if (!city && !state && !zipCode) {
      return undefined;
    }

    return { city, state, zipCode };
  }

  /**
   * Compare website location with CSV location for validation
   */
  private compareLocations(
    websiteLocation: WebsiteLocationData,
    csvLocation: { city?: string; state?: string; zipCode?: string }
  ): number {
    let matchScore = 0;
    let comparisons = 0;

    // Compare city
    if (websiteLocation.city && csvLocation.city) {
      comparisons++;
      if (websiteLocation.city.toLowerCase() === csvLocation.city.toLowerCase()) {
        matchScore += 1;
      } else if (this.isSimilarString(websiteLocation.city, csvLocation.city)) {
        matchScore += 0.7;
      }
    }

    // Compare state
    if (websiteLocation.state && csvLocation.state) {
      comparisons++;
      if (websiteLocation.state.toLowerCase() === csvLocation.state.toLowerCase()) {
        matchScore += 1;
      } else if (this.isStateVariation(websiteLocation.state, csvLocation.state)) {
        matchScore += 1;
      }
    }

    // Compare ZIP code
    if (websiteLocation.zipCode && csvLocation.zipCode) {
      comparisons++;
      if (websiteLocation.zipCode === csvLocation.zipCode) {
        matchScore += 1;
      } else if (websiteLocation.zipCode.substring(0, 5) === csvLocation.zipCode.substring(0, 5)) {
        matchScore += 0.8; // Same 5-digit ZIP
      }
    }

    return comparisons > 0 ? matchScore / comparisons : 0;
  }

  /**
   * Check if two strings are similar (for city name variations)
   */
  private isSimilarString(str1: string, str2: string, threshold: number = 0.8): boolean {
    const normalized1 = str1.toLowerCase().replace(/[^a-z]/g, '');
    const normalized2 = str2.toLowerCase().replace(/[^a-z]/g, '');
    
    if (normalized1 === normalized2) return true;
    
    // Simple Levenshtein distance check
    const distance = this.levenshteinDistance(normalized1, normalized2);
    const maxLength = Math.max(normalized1.length, normalized2.length);
    const similarity = 1 - distance / maxLength;
    
    return similarity >= threshold;
  }

  /**
   * Check if two state values represent the same state (abbreviation vs full name)
   */
  private isStateVariation(state1: string, state2: string): boolean {
    const stateMapping: Record<string, string> = {
      'texas': 'tx', 'california': 'ca', 'florida': 'fl', 'new york': 'ny',
      'illinois': 'il', 'pennsylvania': 'pa', 'ohio': 'oh', 'georgia': 'ga',
      'north carolina': 'nc', 'michigan': 'mi', 'new jersey': 'nj', 'virginia': 'va',
      'washington': 'wa', 'arizona': 'az', 'massachusetts': 'ma', 'tennessee': 'tn',
      'indiana': 'in', 'missouri': 'mo', 'maryland': 'md', 'wisconsin': 'wi'
    };

    const norm1 = state1.toLowerCase().trim();
    const norm2 = state2.toLowerCase().trim();
    
    if (norm1 === norm2) return true;
    
    // Check if one is abbreviation and other is full name
    return (stateMapping[norm1] === norm2) || (stateMapping[norm2] === norm1);
  }

  /**
   * Calculate Levenshtein distance between two strings
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));

    for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + indicator
        );
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Validate location data
   */
  private validateLocation(locationData: WebsiteLocationData): LocationValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate ZIP code format
    if (locationData.zipCode) {
      const zipValidation = AddressParser.validateZipCode(locationData.zipCode);
      if (!zipValidation.isValid) {
        errors.push('Invalid ZIP code format');
      }
    }

    // Validate phone numbers
    if (locationData.phoneNumbers) {
      for (const phone of locationData.phoneNumbers) {
        const phoneValidation = AddressParser.parsePhoneNumber(phone);
        if (!phoneValidation.isValid) {
          warnings.push(`Invalid phone number format: ${phone}`);
        }
      }
    }

    // Check for completeness
    if (!locationData.city) warnings.push('Missing city');
    if (!locationData.state) warnings.push('Missing state');
    if (!locationData.streetAddress) warnings.push('Missing street address');

    return {
      isValid: errors.length === 0,
      validationErrors: errors,
      suggestions: warnings.length > 0 ? { alternativeFormats: warnings } : undefined
    };
  }

  /**
   * Calculate final confidence score considering all factors
   */
  private calculateFinalConfidence(
    locationData: WebsiteLocationData,
    leadData: ApolloLeadData
  ): number {
    let confidence = locationData.confidence;

    // Bonus for complete address
    let completeness = 0;
    if (locationData.streetAddress) completeness += 0.25;
    if (locationData.city) completeness += 0.25;
    if (locationData.state) completeness += 0.25;
    if (locationData.zipCode) completeness += 0.25;
    
    confidence += completeness * 0.2; // Up to 20% bonus for completeness

    // Bonus for phone numbers
    if (locationData.phoneNumbers && locationData.phoneNumbers.length > 0) {
      confidence += 0.1;
    }

    // Bonus for coordinates
    if (locationData.coordinates) {
      confidence += 0.05;
    }

    // Source reliability bonus already included in base confidence

    // Ensure confidence stays within bounds
    return Math.min(1, Math.max(0, confidence));
  }

  /**
   * Get location source priority order
   */
  public getLocationSourcePriority(): LocationSource[] {
    return ['website', 'csv', 'geocoded', 'inferred'];
  }

  /**
   * Create location source info
   */
  public createLocationSourceInfo(
    source: LocationSource,
    data: Partial<WebsiteLocationData>,
    confidence: number
  ): LocationSourceInfo {
    return {
      source,
      confidence,
      data,
      timestamp: new Date()
    };
  }

  /**
   * Utility method to add delay between requests
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generate possible website URLs from domain
   */
  private generateWebsiteUrls(domain: string): string[] {
    const normalizedDomain = domain.toLowerCase().trim().replace(/^www\./, '');
    
    return [
      `https://www.${normalizedDomain}`,
      `https://${normalizedDomain}`,
      `http://www.${normalizedDomain}`,
      `http://${normalizedDomain}`,
    ];
  }

  /**
   * Get processing statistics
   */
  public getProcessingStats(): {
    totalLeadsProcessed: number;
    successfulExtractions: number;
    failedExtractions: number;
    averageProcessingTime: number;
    averageConfidence: number;
  } {
    // This would be implemented with actual tracking in a production system
    return {
      totalLeadsProcessed: 0,
      successfulExtractions: 0,
      failedExtractions: 0,
      averageProcessingTime: 0,
      averageConfidence: 0
    };
  }
}