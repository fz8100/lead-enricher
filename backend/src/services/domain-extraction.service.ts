/**
 * Domain Extraction Service
 * Extracts business domains from email addresses and validates them
 */

import { logger } from '../utils/logger';
import { DomainExtractionResult, ProcessingLead } from '../types/workflow.types';

// Common personal email domains to exclude
const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'aol.com',
  'icloud.com', 'live.com', 'msn.com', 'comcast.net', 'verizon.net',
  'att.net', 'charter.net', 'cox.net', 'earthlink.net', 'sbcglobal.net',
  'protonmail.com', 'yandex.com', 'mail.com', 'zoho.com'
]);

// Generic business domains (less valuable)
const GENERIC_BUSINESS_DOMAINS = new Set([
  'company.com', 'business.com', 'corp.com', 'enterprise.com',
  'organization.org', 'group.com', 'services.com', 'solutions.com'
]);

export class DomainExtractionService {
  /**
   * Extract domains from multiple leads
   */
  public async extractDomainsFromLeads(leads: ProcessingLead[]): Promise<DomainExtractionResult[]> {
    const results: DomainExtractionResult[] = [];
    
    logger.info('Starting domain extraction', { leadCount: leads.length });

    for (const lead of leads) {
      try {
        const result = await this.extractDomainFromLead(lead);
        results.push(result);
      } catch (error) {
        logger.error('Domain extraction failed for lead', {
          leadId: lead.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        // Create failed result
        results.push({
          leadId: lead.id,
          email: lead.email,
          domain: undefined,
          domainType: 'unknown',
          confidence: 0,
          extractionMethod: 'email_domain'
        });
      }
    }

    logger.info('Domain extraction completed', {
      totalLeads: leads.length,
      successful: results.filter(r => r.domain).length,
      failed: results.filter(r => !r.domain).length
    });

    return results;
  }

  /**
   * Extract domain from a single lead
   */
  public async extractDomainFromLead(lead: ProcessingLead): Promise<DomainExtractionResult> {
    // Start with email domain extraction
    if (lead.email) {
      const emailResult = this.extractDomainFromEmail(lead.id, lead.email);
      if (emailResult.domain && emailResult.domainType === 'business') {
        return emailResult;
      }
    }

    // Fallback to organization website search (if we had additional data)
    // For now, we'll use email as the primary source
    return {
      leadId: lead.id,
      email: lead.email,
      domain: undefined,
      domainType: 'unknown',
      confidence: 0,
      extractionMethod: 'email_domain'
    };
  }

  /**
   * Extract domain from email address
   */
  private extractDomainFromEmail(leadId: number, email: string): DomainExtractionResult {
    const result: DomainExtractionResult = {
      leadId,
      email,
      domain: undefined,
      domainType: 'unknown',
      confidence: 0,
      extractionMethod: 'email_domain'
    };

    try {
      // Extract domain from email
      const emailParts = email.toLowerCase().trim().split('@');
      if (emailParts.length !== 2) {
        return result;
      }

      const domain = emailParts[1];
      result.domain = domain;

      // Classify domain type
      if (PERSONAL_EMAIL_DOMAINS.has(domain)) {
        result.domainType = 'personal';
        result.confidence = 95; // High confidence it's personal
      } else if (GENERIC_BUSINESS_DOMAINS.has(domain)) {
        result.domainType = 'generic';
        result.confidence = 40; // Low confidence for business matching
      } else {
        result.domainType = 'business';
        result.confidence = this.calculateDomainConfidence(domain);
      }

      logger.debug('Domain extracted from email', {
        leadId,
        email,
        domain,
        domainType: result.domainType,
        confidence: result.confidence
      });

      return result;

    } catch (error) {
      logger.error('Error extracting domain from email', {
        leadId,
        email,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return result;
    }
  }

  /**
   * Calculate confidence score for business domain
   */
  private calculateDomainConfidence(domain: string): number {
    let confidence = 70; // Base confidence for non-personal domains

    // TLD scoring
    if (domain.endsWith('.com')) {
      confidence += 10;
    } else if (domain.endsWith('.org') || domain.endsWith('.net')) {
      confidence += 5;
    } else if (domain.endsWith('.edu') || domain.endsWith('.gov')) {
      confidence += 15;
    }

    // Length scoring (shorter domains often more established)
    const domainName = domain.split('.')[0];
    if (domainName.length <= 8) {
      confidence += 5;
    } else if (domainName.length > 20) {
      confidence -= 5;
    }

    // Healthcare-specific domain patterns
    if (this.isHealthcareDomain(domain)) {
      confidence += 15;
    }

    // Medical practice patterns
    if (this.isMedicalPracticeDomain(domain)) {
      confidence += 10;
    }

    // Ensure confidence is within bounds
    return Math.min(Math.max(confidence, 0), 100);
  }

  /**
   * Check if domain indicates healthcare business
   */
  private isHealthcareDomain(domain: string): boolean {
    const healthcareKeywords = [
      'health', 'medical', 'clinic', 'hospital', 'dental', 'doctor',
      'physician', 'practice', 'healthcare', 'medicine', 'care',
      'therapy', 'rehabilitation', 'surgery', 'cardiology', 'orthopedic',
      'dermatology', 'pediatric', 'family', 'internal', 'emergency',
      'radiology', 'pathology', 'oncology', 'neurology', 'psychiatry'
    ];

    const domainLower = domain.toLowerCase();
    return healthcareKeywords.some(keyword => domainLower.includes(keyword));
  }

  /**
   * Check if domain indicates medical practice
   */
  private isMedicalPracticeDomain(domain: string): boolean {
    const medicalPatterns = [
      /dr\w*\./,           // dr., drs., drsmith.
      /\w*md\./,           // smithmd., johnsmd.
      /\w*dds\./,          // dental practices
      /\w*dpm\./,          // podiatry practices
      /\w*od\./,           // optometry practices
      /\w*do\./            // osteopathic practices
    ];

    const domainLower = domain.toLowerCase();
    return medicalPatterns.some(pattern => pattern.test(domainLower));
  }

  /**
   * Validate domain by checking if it's reachable
   */
  public async validateDomain(domain: string): Promise<{
    isValid: boolean;
    hasWebsite: boolean;
    redirected?: string;
    error?: string;
  }> {
    try {
      // Simple HTTP check to see if domain is reachable
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      try {
        const response = await fetch(`https://${domain}`, {
          method: 'HEAD',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
          }
        });

        clearTimeout(timeoutId);

        return {
          isValid: true,
          hasWebsite: response.ok,
          redirected: response.redirected ? response.url : undefined
        };

      } catch (fetchError) {
        clearTimeout(timeoutId);
        
        // Try HTTP if HTTPS fails
        try {
          const httpResponse = await fetch(`http://${domain}`, {
            method: 'HEAD',
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
          });

          return {
            isValid: true,
            hasWebsite: httpResponse.ok,
            redirected: httpResponse.redirected ? httpResponse.url : undefined
          };

        } catch (httpError) {
          return {
            isValid: false,
            hasWebsite: false,
            error: fetchError instanceof Error ? fetchError.message : 'Unknown error'
          };
        }
      }

    } catch (error) {
      return {
        isValid: false,
        hasWebsite: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get statistics for domain extraction results
   */
  public getExtractionStats(results: DomainExtractionResult[]): {
    total: number;
    successful: number;
    businessDomains: number;
    personalDomains: number;
    genericDomains: number;
    unknownDomains: number;
    averageConfidence: number;
    healthcareDomains: number;
  } {
    const stats = {
      total: results.length,
      successful: 0,
      businessDomains: 0,
      personalDomains: 0,
      genericDomains: 0,
      unknownDomains: 0,
      averageConfidence: 0,
      healthcareDomains: 0
    };

    let totalConfidence = 0;

    for (const result of results) {
      if (result.domain) {
        stats.successful++;
        totalConfidence += result.confidence;

        switch (result.domainType) {
          case 'business':
            stats.businessDomains++;
            if (this.isHealthcareDomain(result.domain)) {
              stats.healthcareDomains++;
            }
            break;
          case 'personal':
            stats.personalDomains++;
            break;
          case 'generic':
            stats.genericDomains++;
            break;
          case 'unknown':
            stats.unknownDomains++;
            break;
        }
      } else {
        stats.unknownDomains++;
      }
    }

    stats.averageConfidence = stats.successful > 0 
      ? Math.round(totalConfidence / stats.successful) 
      : 0;

    return stats;
  }
}