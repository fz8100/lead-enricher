/**
 * Website Scraper Service
 * Extracts location data from business websites by analyzing contact pages, footers, and structured data
 */

import axios, { AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import { logger } from '../utils/logger';
import { AddressParser, HEALTHCARE_PATTERNS } from '../utils/address-parser';
import { 
  WebsiteLocationData, 
  WebsiteScrapingResult, 
  WebsiteAnalysis,
  ScrapingConfig,
  GeocodingResult 
} from '../types/location.types';

export class WebsiteScraperService {
  private config: ScrapingConfig;
  private userAgents: string[];

  constructor(config?: Partial<ScrapingConfig>) {
    this.config = {
      timeout: 15000,
      maxRetries: 2,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      followRedirects: true,
      maxRedirects: 3,
      enableJavaScript: false,
      waitForContent: 1000,
      ...config
    };

    this.userAgents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:89.0) Gecko/20100101 Firefox/89.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.1 Safari/605.1.15'
    ];

    logger.info('WebsiteScraperService initialized', { config: this.config });
  }

  /**
   * Scrape location data from a business website
   */
  public async scrapeWebsiteLocation(
    websiteUrl: string, 
    businessName?: string
  ): Promise<WebsiteScrapingResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting website scraping', { websiteUrl, businessName });

      // First, analyze the website structure
      const analysis = await this.analyzeWebsite(websiteUrl);
      
      if (!analysis.isAccessible) {
        return {
          success: false,
          websiteAccessible: false,
          error: 'Website is not accessible',
          scrapingTime: Date.now() - startTime
        };
      }

      // Try different strategies to find location data
      const strategies = [
        () => this.extractFromContactPage(websiteUrl),
        () => this.extractFromAboutPage(websiteUrl),
        () => this.extractFromFooter(websiteUrl),
        () => this.extractFromMainPage(websiteUrl),
        () => this.extractFromStructuredData(websiteUrl)
      ];

      let bestLocationData: WebsiteLocationData | null = null;
      let highestConfidence = 0;

      for (const strategy of strategies) {
        try {
          const locationData = await strategy();
          if (locationData && locationData.confidence > highestConfidence) {
            bestLocationData = locationData;
            highestConfidence = locationData.confidence;
            
            // If we found high-confidence data, we can stop
            if (locationData.confidence >= 0.8) {
              break;
            }
          }
        } catch (error) {
          logger.debug('Strategy failed', { 
            strategy: strategy.name, 
            error: error instanceof Error ? error.message : 'Unknown error' 
          });
        }
      }

      const scrapingTime = Date.now() - startTime;

      if (bestLocationData) {
        logger.info('Location data extracted successfully', {
          websiteUrl,
          confidence: bestLocationData.confidence,
          source: bestLocationData.source,
          scrapingTime
        });

        return {
          success: true,
          locationData: bestLocationData,
          websiteAccessible: true,
          redirectUrl: analysis.redirectChain?.[analysis.redirectChain.length - 1],
          scrapingTime
        };
      }

      logger.warn('No location data found on website', { websiteUrl, scrapingTime });
      return {
        success: false,
        websiteAccessible: true,
        error: 'No location data found on website',
        scrapingTime
      };

    } catch (error) {
      const scrapingTime = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      logger.error('Website scraping failed', { 
        websiteUrl, 
        error: errorMessage,
        scrapingTime 
      });

      return {
        success: false,
        websiteAccessible: false,
        error: errorMessage,
        scrapingTime
      };
    }
  }

  /**
   * Analyze website structure and accessibility
   */
  private async analyzeWebsite(websiteUrl: string): Promise<WebsiteAnalysis> {
    const startTime = Date.now();
    
    try {
      const response = await this.makeRequest(websiteUrl);
      const $ = cheerio.load(response.data);
      
      // Check for various page types
      const hasContactPage = this.hasContactPageLinks($);
      const hasAboutPage = this.hasAboutPageLinks($);
      const hasLocationInfo = this.hasLocationInfoOnPage($);
      const hasBusinessSchema = this.hasBusinessStructuredData($);

      return {
        domain: new URL(websiteUrl).hostname,
        isAccessible: true,
        hasContactPage,
        hasAboutPage,
        hasLocationInfo,
        hasBusinessSchema,
        redirectChain: response.request?.res?.responseUrl ? [response.request.res.responseUrl] : undefined,
        responseTime: Date.now() - startTime,
        contentLanguage: this.detectLanguage($)
      };

    } catch (error) {
      logger.debug('Website analysis failed', { 
        websiteUrl, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });

      return {
        domain: new URL(websiteUrl).hostname,
        isAccessible: false,
        hasContactPage: false,
        hasAboutPage: false,
        hasLocationInfo: false,
        hasBusinessSchema: false,
        responseTime: Date.now() - startTime
      };
    }
  }

  /**
   * Extract location data from contact page
   */
  private async extractFromContactPage(baseUrl: string): Promise<WebsiteLocationData | null> {
    const contactUrls = this.generateContactPageUrls(baseUrl);
    
    for (const contactUrl of contactUrls) {
      try {
        const response = await this.makeRequest(contactUrl);
        const $ = cheerio.load(response.data);
        
        const locationData = this.extractLocationFromHTML($, baseUrl, 'contact-page');
        if (locationData && locationData.confidence > 0.6) {
          return locationData;
        }
      } catch (error) {
        logger.debug('Contact page scraping failed', { 
          contactUrl, 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }

    return null;
  }

  /**
   * Extract location data from about page
   */
  private async extractFromAboutPage(baseUrl: string): Promise<WebsiteLocationData | null> {
    const aboutUrls = this.generateAboutPageUrls(baseUrl);
    
    for (const aboutUrl of aboutUrls) {
      try {
        const response = await this.makeRequest(aboutUrl);
        const $ = cheerio.load(response.data);
        
        const locationData = this.extractLocationFromHTML($, baseUrl, 'about');
        if (locationData && locationData.confidence > 0.5) {
          return locationData;
        }
      } catch (error) {
        logger.debug('About page scraping failed', { 
          aboutUrl, 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }

    return null;
  }

  /**
   * Extract location data from footer
   */
  private async extractFromFooter(baseUrl: string): Promise<WebsiteLocationData | null> {
    try {
      const response = await this.makeRequest(baseUrl);
      const $ = cheerio.load(response.data);
      
      const footerElements = $('footer, .footer, #footer, .site-footer');
      if (footerElements.length === 0) return null;

      const footerHtml = footerElements.html() || '';
      const locationData = this.extractLocationFromText(footerHtml, baseUrl, 'footer');
      
      return locationData;
    } catch (error) {
      logger.debug('Footer scraping failed', { 
        baseUrl, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      return null;
    }
  }

  /**
   * Extract location data from main page
   */
  private async extractFromMainPage(baseUrl: string): Promise<WebsiteLocationData | null> {
    try {
      const response = await this.makeRequest(baseUrl);
      const $ = cheerio.load(response.data);
      
      return this.extractLocationFromHTML($, baseUrl, 'header');
    } catch (error) {
      logger.debug('Main page scraping failed', { 
        baseUrl, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      return null;
    }
  }

  /**
   * Extract location data from structured data (JSON-LD, microdata)
   */
  private async extractFromStructuredData(baseUrl: string): Promise<WebsiteLocationData | null> {
    try {
      const response = await this.makeRequest(baseUrl);
      const $ = cheerio.load(response.data);
      
      // Look for JSON-LD structured data
      const jsonLdScripts = $('script[type="application/ld+json"]');
      
      for (let i = 0; i < jsonLdScripts.length; i++) {
        try {
          const jsonLdContent = $(jsonLdScripts[i]).html();
          if (!jsonLdContent) continue;

          const structuredData = JSON.parse(jsonLdContent);
          const locationData = this.extractLocationFromStructuredData(structuredData, baseUrl);
          
          if (locationData) {
            return locationData;
          }
        } catch (parseError) {
          logger.debug('Failed to parse JSON-LD', { parseError });
        }
      }

      return null;
    } catch (error) {
      logger.debug('Structured data extraction failed', { 
        baseUrl, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      return null;
    }
  }

  /**
   * Extract location from HTML content
   */
  private extractLocationFromHTML(
    $: cheerio.CheerioAPI, 
    websiteUrl: string, 
    source: WebsiteLocationData['source']
  ): WebsiteLocationData | null {
    // Get all text content
    const bodyText = $('body').text();
    
    return this.extractLocationFromText(bodyText, websiteUrl, source);
  }

  /**
   * Extract location from text content
   */
  private extractLocationFromText(
    text: string, 
    websiteUrl: string, 
    source: WebsiteLocationData['source']
  ): WebsiteLocationData | null {
    // Extract all potential addresses
    const addresses = AddressParser.extractAddressesFromText(text);
    
    if (addresses.length === 0) {
      return null;
    }

    // Take the highest confidence address
    const bestAddress = addresses[0];
    
    // Extract phone numbers
    const phoneNumbers = this.extractPhoneNumbers(text);
    
    // Try to extract coordinates if available
    const coordinates = this.extractCoordinates(text);

    const confidence = this.calculateLocationConfidence(bestAddress, phoneNumbers, source);

    return {
      fullAddress: this.buildFullAddress(bestAddress),
      streetAddress: bestAddress.streetAddress,
      city: bestAddress.city,
      state: bestAddress.state,
      zipCode: bestAddress.zipCode,
      phoneNumbers: phoneNumbers.length > 0 ? phoneNumbers : undefined,
      coordinates,
      confidence,
      source,
      extractedAt: new Date(),
      websiteUrl
    };
  }

  /**
   * Extract location from structured data
   */
  private extractLocationFromStructuredData(
    data: any, 
    websiteUrl: string
  ): WebsiteLocationData | null {
    try {
      // Handle arrays of structured data
      if (Array.isArray(data)) {
        for (const item of data) {
          const result = this.extractLocationFromStructuredData(item, websiteUrl);
          if (result) return result;
        }
        return null;
      }

      // Look for business-related types
      const businessTypes = ['LocalBusiness', 'Organization', 'MedicalBusiness', 'Dentist', 'Physician'];
      if (!data['@type'] || !businessTypes.some(type => 
        data['@type'] === type || (Array.isArray(data['@type']) && data['@type'].includes(type))
      )) {
        return null;
      }

      const address = data.address || data.location?.address;
      if (!address) return null;

      let streetAddress: string | undefined;
      let city: string | undefined;
      let state: string | undefined;
      let zipCode: string | undefined;

      if (typeof address === 'string') {
        // Parse string address
        const parsed = AddressParser.parseAddress(address);
        streetAddress = parsed.streetAddress;
        city = parsed.city;
        state = parsed.state;
        zipCode = parsed.zipCode;
      } else if (typeof address === 'object') {
        // Structured address object
        streetAddress = address.streetAddress;
        city = address.addressLocality;
        state = address.addressRegion;
        zipCode = address.postalCode;
      }

      const phoneNumbers: string[] = [];
      if (data.telephone) {
        phoneNumbers.push(data.telephone);
      }

      let coordinates: GeocodingResult | undefined;
      if (data.geo || data.location?.geo) {
        const geo = data.geo || data.location.geo;
        if (geo.latitude && geo.longitude) {
          coordinates = {
            lat: parseFloat(geo.latitude),
            lng: parseFloat(geo.longitude),
            accuracy: 'exact',
            source: 'extracted'
          };
        }
      }

      return {
        fullAddress: this.buildFullAddressFromComponents(streetAddress, city, state, zipCode),
        streetAddress,
        city,
        state,
        zipCode,
        phoneNumbers: phoneNumbers.length > 0 ? phoneNumbers : undefined,
        coordinates,
        confidence: 0.9, // High confidence for structured data
        source: 'schema',
        extractedAt: new Date(),
        websiteUrl
      };

    } catch (error) {
      logger.debug('Structured data parsing failed', { error });
      return null;
    }
  }

  /**
   * Make HTTP request with proper headers and error handling
   */
  private async makeRequest(url: string): Promise<AxiosResponse> {
    const userAgent = this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
    
    return axios.get(url, {
      timeout: this.config.timeout,
      maxRedirects: this.config.maxRedirects,
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'DNT': '1',
        'Connection': 'keep-alive'
      }
    });
  }

  /**
   * Generate possible contact page URLs
   */
  private generateContactPageUrls(baseUrl: string): string[] {
    const base = baseUrl.replace(/\/$/, '');
    return [
      `${base}/contact`,
      `${base}/contact-us`,
      `${base}/contact.html`,
      `${base}/contact.php`,
      `${base}/location`,
      `${base}/locations`,
      `${base}/office`,
      `${base}/offices`,
      `${base}/find-us`
    ];
  }

  /**
   * Generate possible about page URLs
   */
  private generateAboutPageUrls(baseUrl: string): string[] {
    const base = baseUrl.replace(/\/$/, '');
    return [
      `${base}/about`,
      `${base}/about-us`,
      `${base}/about.html`,
      `${base}/about.php`,
      `${base}/our-practice`,
      `${base}/practice`,
      `${base}/clinic`
    ];
  }

  /**
   * Check if page has contact page links
   */
  private hasContactPageLinks($: cheerio.CheerioAPI): boolean {
    const contactKeywords = ['contact', 'location', 'find us', 'office', 'visit'];
    const links = $('a[href]');
    
    for (let i = 0; i < links.length; i++) {
      const linkText = $(links[i]).text().toLowerCase();
      const href = $(links[i]).attr('href')?.toLowerCase() || '';
      
      if (contactKeywords.some(keyword => 
        linkText.includes(keyword) || href.includes(keyword)
      )) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Check if page has about page links
   */
  private hasAboutPageLinks($: cheerio.CheerioAPI): boolean {
    const aboutKeywords = ['about', 'our practice', 'practice', 'clinic', 'team'];
    const links = $('a[href]');
    
    for (let i = 0; i < links.length; i++) {
      const linkText = $(links[i]).text().toLowerCase();
      const href = $(links[i]).attr('href')?.toLowerCase() || '';
      
      if (aboutKeywords.some(keyword => 
        linkText.includes(keyword) || href.includes(keyword)
      )) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Check if page has location information
   */
  private hasLocationInfoOnPage($: cheerio.CheerioAPI): boolean {
    const text = $('body').text();
    
    // Look for ZIP codes or state names
    return /\b\d{5}(-\d{4})?\b/.test(text) ||
           Object.values(HEALTHCARE_PATTERNS.addressKeywords).some(keyword =>
             new RegExp(`\\b${keyword}\\b`, 'i').test(text)
           );
  }

  /**
   * Check if page has business structured data
   */
  private hasBusinessStructuredData($: cheerio.CheerioAPI): boolean {
    const jsonLdScripts = $('script[type="application/ld+json"]');
    
    for (let i = 0; i < jsonLdScripts.length; i++) {
      try {
        const content = $(jsonLdScripts[i]).html();
        if (!content) continue;
        
        const data = JSON.parse(content);
        const businessTypes = ['LocalBusiness', 'Organization', 'MedicalBusiness'];
        
        if (data['@type'] && businessTypes.includes(data['@type'])) {
          return true;
        }
      } catch (error) {
        // Continue checking other scripts
      }
    }
    
    return false;
  }

  /**
   * Detect page language
   */
  private detectLanguage($: cheerio.CheerioAPI): string | undefined {
    return $('html').attr('lang') || $('html').attr('xml:lang') || undefined;
  }

  /**
   * Extract phone numbers from text
   */
  private extractPhoneNumbers(text: string): string[] {
    const phoneNumbers: string[] = [];
    
    for (const pattern of HEALTHCARE_PATTERNS.phonePatterns) {
      const matches = text.matchAll(new RegExp(pattern, 'g'));
      for (const match of matches) {
        const phoneResult = AddressParser.parsePhoneNumber(match[0]);
        if (phoneResult.isValid && !phoneNumbers.includes(phoneResult.formatted)) {
          phoneNumbers.push(phoneResult.formatted);
        }
      }
    }
    
    return phoneNumbers.slice(0, 3); // Limit to 3 phone numbers
  }

  /**
   * Extract coordinates from text (if available)
   */
  private extractCoordinates(text: string): GeocodingResult | undefined {
    // Look for latitude/longitude patterns
    const coordPatterns = [
      /latitude[:\s]*(-?\d+\.?\d*)[,\s]*longitude[:\s]*(-?\d+\.?\d*)/i,
      /lat[:\s]*(-?\d+\.?\d*)[,\s]*lng[:\s]*(-?\d+\.?\d*)/i,
      /(-?\d{1,2}\.\d{4,})[,\s]+(-?\d{1,3}\.\d{4,})/
    ];

    for (const pattern of coordPatterns) {
      const match = text.match(pattern);
      if (match) {
        const lat = parseFloat(match[1]);
        const lng = parseFloat(match[2]);
        
        // Validate coordinate ranges
        if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          return {
            lat,
            lng,
            accuracy: 'exact',
            source: 'extracted'
          };
        }
      }
    }

    return undefined;
  }

  /**
   * Calculate location confidence score
   */
  private calculateLocationConfidence(
    address: any,
    phoneNumbers: string[],
    source: WebsiteLocationData['source']
  ): number {
    let confidence = address.confidence || 0;

    // Boost confidence based on source reliability
    const sourceBonus = {
      'contact-page': 0.2,
      'schema': 0.3,
      'footer': 0.1,
      'about': 0.1,
      'header': 0.05,
      'meta': 0.05
    };

    confidence += sourceBonus[source] || 0;

    // Boost confidence if phone numbers found
    if (phoneNumbers.length > 0) {
      confidence += 0.1;
    }

    // Ensure confidence is between 0 and 1
    return Math.min(1, Math.max(0, confidence));
  }

  /**
   * Build full address string
   */
  private buildFullAddress(addressResult: any): string | undefined {
    if (!addressResult) return undefined;

    const parts = [
      addressResult.streetAddress,
      addressResult.city,
      addressResult.state,
      addressResult.zipCode
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(', ') : undefined;
  }

  /**
   * Build full address from components
   */
  private buildFullAddressFromComponents(
    street?: string,
    city?: string,
    state?: string,
    zip?: string
  ): string | undefined {
    const parts = [street, city, state, zip].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : undefined;
  }

  /**
   * Get scraping statistics
   */
  public getScrapingStats(): {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    lastRequestTime?: Date;
  } {
    // This would be implemented with actual tracking in a production system
    return {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0
    };
  }
}