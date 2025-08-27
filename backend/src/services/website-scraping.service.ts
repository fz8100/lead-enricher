/**
 * Website Scraping Service
 * Extracts location and contact information from business websites
 */

import { logger } from '../utils/logger';
import { WebsiteScrapingResult, ProcessingLead } from '../types/workflow.types';
import { LocationData } from '../types';

interface ScrapingConfig {
  timeout: number;
  maxRetries: number;
  userAgent: string;
  maxContentLength: number;
}

export class WebsiteScrapingService {
  private config: ScrapingConfig = {
    timeout: 15000,     // 15 seconds
    maxRetries: 2,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    maxContentLength: 500000  // 500KB limit
  };

  /**
   * Scrape websites for multiple leads
   */
  public async scrapeWebsitesForLeads(leads: ProcessingLead[]): Promise<WebsiteScrapingResult[]> {
    const results: WebsiteScrapingResult[] = [];
    
    logger.info('Starting website scraping', { leadCount: leads.length });

    // Process leads with domains
    const leadsWithDomains = leads.filter(lead => lead.domain);
    
    for (const lead of leadsWithDomains) {
      try {
        const result = await this.scrapeWebsiteForLead(lead);
        results.push(result);
        
        // Add delay between requests to be respectful
        await this.delay(1000 + Math.random() * 2000); // 1-3 second delay
        
      } catch (error) {
        logger.error('Website scraping failed for lead', {
          leadId: lead.id,
          domain: lead.domain,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        
        results.push({
          leadId: lead.id,
          domain: lead.domain || 'unknown',
          success: false,
          scrapingMethod: 'direct_parsing',
          timestamp: new Date(),
          errors: [error instanceof Error ? error.message : 'Unknown error']
        });
      }
    }

    logger.info('Website scraping completed', {
      totalLeads: leads.length,
      leadsWithDomains: leadsWithDomains.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    });

    return results;
  }

  /**
   * Scrape website for a single lead
   */
  public async scrapeWebsiteForLead(lead: ProcessingLead): Promise<WebsiteScrapingResult> {
    if (!lead.domain) {
      return {
        leadId: lead.id,
        domain: 'unknown',
        success: false,
        scrapingMethod: 'direct_parsing',
        timestamp: new Date(),
        errors: ['No domain available for scraping']
      };
    }

    // Try different URL variations
    const urlsToTry = [
      `https://${lead.domain}`,
      `https://www.${lead.domain}`,
      `http://${lead.domain}`,
      `http://www.${lead.domain}`
    ];

    for (const url of urlsToTry) {
      try {
        const result = await this.scrapeWebsiteUrl(lead.id, url);
        if (result.success) {
          return result;
        }
      } catch (error) {
        logger.debug('URL scraping failed, trying next', { url, error: error instanceof Error ? error.message : 'Unknown' });
        continue;
      }
    }

    return {
      leadId: lead.id,
      domain: lead.domain,
      success: false,
      scrapingMethod: 'direct_parsing',
      timestamp: new Date(),
      errors: [`Failed to scrape any URL variation for domain: ${lead.domain}`]
    };
  }

  /**
   * Scrape a specific URL for location and contact information
   */
  private async scrapeWebsiteUrl(leadId: number, url: string): Promise<WebsiteScrapingResult> {
    const result: WebsiteScrapingResult = {
      leadId,
      domain: new URL(url).hostname,
      success: false,
      scrapingMethod: 'direct_parsing',
      timestamp: new Date()
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': this.config.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'DNT': '1',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
        }
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        result.errors = [`HTTP ${response.status}: ${response.statusText}`];
        return result;
      }

      // Check content length
      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength) > this.config.maxContentLength) {
        result.errors = ['Content too large to process'];
        return result;
      }

      const html = await response.text();
      
      // Parse the HTML content
      result.location = this.extractLocationData(html);
      result.contactInfo = this.extractContactInfo(html);
      result.businessInfo = this.extractBusinessInfo(html);
      
      result.success = true;
      
      // Determine scraping method based on what was found
      if (html.includes('application/ld+json')) {
        result.scrapingMethod = 'structured_data';
      } else if (result.location || result.contactInfo?.address) {
        result.scrapingMethod = 'direct_parsing';
      } else {
        result.scrapingMethod = 'ai_extraction';
      }

      logger.debug('Website scraping successful', {
        leadId,
        url,
        hasLocation: !!result.location,
        hasContact: !!result.contactInfo,
        hasBusiness: !!result.businessInfo,
        method: result.scrapingMethod
      });

      return result;

    } catch (error) {
      result.errors = [error instanceof Error ? error.message : 'Unknown error'];
      logger.error('Website scraping error', {
        leadId,
        url,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return result;
    }
  }

  /**
   * Extract location data from HTML content
   */
  private extractLocationData(html: string): LocationData | undefined {
    const location: LocationData = {};

    // Try to extract from structured data first
    const structuredLocation = this.extractFromStructuredData(html);
    if (structuredLocation) {
      return structuredLocation;
    }

    // Extract address patterns
    const addressPatterns = [
      // Standard US address patterns
      /(\d+\s+[A-Za-z\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)\.?)/gi,
      
      // Address in HTML structure
      /<address[^>]*>([\s\S]*?)<\/address>/gi,
      
      // Common address classes/IDs
      /class=["\'][^"\']*address[^"\']*["\'][^>]*>([^<]+)/gi,
      /id=["\'][^"\']*address[^"\']*["\'][^>]*>([^<]+)/gi,
    ];

    for (const pattern of addressPatterns) {
      const matches = html.match(pattern);
      if (matches) {
        // Clean up the first match
        const addressText = matches[0].replace(/<[^>]*>/g, '').trim();
        if (addressText.length > 10 && addressText.length < 200) {
          location.address = addressText;
          break;
        }
      }
    }

    // Extract city, state, zip from various patterns
    const cityStateZipPatterns = [
      /([A-Za-z\s]+),\s*([A-Z]{2})\s*(\d{5}(?:-\d{4})?)/g,
      /([A-Za-z\s]+)\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)/g,
    ];

    for (const pattern of cityStateZipPatterns) {
      const matches = html.match(pattern);
      if (matches) {
        const match = matches[0];
        const parts = match.match(/([A-Za-z\s]+)[\s,]+([A-Z]{2})[\s,]+(\d{5}(?:-\d{4})?)/);
        if (parts) {
          location.city = parts[1].trim();
          location.state = parts[2].trim();
          location.zipCode = parts[3].trim();
          break;
        }
      }
    }

    // Extract phone numbers
    const phonePatterns = [
      /(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g,
      /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g,
    ];

    // Return location data if we found anything useful
    if (location.address || location.city || location.state || location.zipCode) {
      return location;
    }

    return undefined;
  }

  /**
   * Extract structured data (JSON-LD, microdata)
   */
  private extractFromStructuredData(html: string): LocationData | undefined {
    try {
      // Extract JSON-LD
      const jsonLdMatches = html.match(/<script type=["\']application\/ld\+json["\'][^>]*>([\s\S]*?)<\/script>/gi);
      
      if (jsonLdMatches) {
        for (const match of jsonLdMatches) {
          const jsonContent = match.replace(/<script[^>]*>/, '').replace(/<\/script>/, '');
          try {
            const data = JSON.parse(jsonContent);
            const location = this.extractLocationFromJsonLd(data);
            if (location) {
              return location;
            }
          } catch (parseError) {
            continue;
          }
        }
      }
    } catch (error) {
      logger.debug('Error extracting structured data', { error });
    }

    return undefined;
  }

  /**
   * Extract location from JSON-LD structured data
   */
  private extractLocationFromJsonLd(data: any): LocationData | undefined {
    try {
      const location: LocationData = {};

      // Handle different JSON-LD structures
      if (data.address) {
        if (typeof data.address === 'string') {
          location.address = data.address;
        } else if (data.address.streetAddress || data.address.addressLocality) {
          if (data.address.streetAddress) location.address = data.address.streetAddress;
          if (data.address.addressLocality) location.city = data.address.addressLocality;
          if (data.address.addressRegion) location.state = data.address.addressRegion;
          if (data.address.postalCode) location.zipCode = data.address.postalCode;
          if (data.address.addressCountry) location.country = data.address.addressCountry;
        }
      }

      // Handle location data in different properties
      if (data.location && data.location.address) {
        const addr = data.location.address;
        if (addr.streetAddress) location.address = addr.streetAddress;
        if (addr.addressLocality) location.city = addr.addressLocality;
        if (addr.addressRegion) location.state = addr.addressRegion;
        if (addr.postalCode) location.zipCode = addr.postalCode;
      }

      // Handle coordinates
      if (data.geo && (data.geo.latitude || data.geo.longitude)) {
        location.coordinates = {
          lat: parseFloat(data.geo.latitude),
          lng: parseFloat(data.geo.longitude)
        };
      }

      return Object.keys(location).length > 0 ? location : undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Extract contact information from HTML
   */
  private extractContactInfo(html: string): { phone?: string; email?: string; address?: string } | undefined {
    const contact: { phone?: string; email?: string; address?: string } = {};

    // Extract phone numbers
    const phonePatterns = [
      /(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g,
      /tel:([+]?[\d\s\-\(\)\.]+)/gi,
    ];

    for (const pattern of phonePatterns) {
      const match = html.match(pattern);
      if (match) {
        // Clean up phone number
        const phone = match[0].replace(/[^\d+]/g, '');
        if (phone.length >= 10) {
          contact.phone = phone;
          break;
        }
      }
    }

    // Extract email addresses
    const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const emailMatches = html.match(emailPattern);
    if (emailMatches) {
      // Find the first business email (avoid generic emails)
      const businessEmails = emailMatches.filter(email => 
        !email.includes('noreply') && 
        !email.includes('support') && 
        !email.includes('admin') &&
        !email.includes('info@')
      );
      if (businessEmails.length > 0) {
        contact.email = businessEmails[0];
      } else if (emailMatches.length > 0) {
        contact.email = emailMatches[0];
      }
    }

    return Object.keys(contact).length > 0 ? contact : undefined;
  }

  /**
   * Extract business information from HTML
   */
  private extractBusinessInfo(html: string): { name?: string; description?: string; services?: string[] } | undefined {
    const business: { name?: string; description?: string; services?: string[] } = {};

    // Extract business name from title tag
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch) {
      business.name = titleMatch[1].trim();
    }

    // Extract meta description
    const descMatch = html.match(/<meta\s+name=["\']description["\']\s+content=["\']([^"\']+)["\'][^>]*>/i);
    if (descMatch) {
      business.description = descMatch[1].trim();
    }

    return Object.keys(business).length > 0 ? business : undefined;
  }

  /**
   * Add delay between requests
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get scraping statistics
   */
  public getScrapingStats(results: WebsiteScrapingResult[]): {
    total: number;
    successful: number;
    failed: number;
    successRate: number;
    withLocation: number;
    withContact: number;
    withBusiness: number;
    methodBreakdown: Record<string, number>;
  } {
    const stats = {
      total: results.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      successRate: 0,
      withLocation: results.filter(r => r.location).length,
      withContact: results.filter(r => r.contactInfo).length,
      withBusiness: results.filter(r => r.businessInfo).length,
      methodBreakdown: {} as Record<string, number>
    };

    stats.successRate = stats.total > 0 ? Math.round((stats.successful / stats.total) * 100) : 0;

    // Count methods used
    for (const result of results) {
      const method = result.scrapingMethod;
      stats.methodBreakdown[method] = (stats.methodBreakdown[method] || 0) + 1;
    }

    return stats;
  }
}