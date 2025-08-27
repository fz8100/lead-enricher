/**
 * Address Parser Utility
 * Parses and normalizes address strings for location matching and validation
 */

import { logger } from './logger';
import { 
  AddressParsingResult, 
  AddressComponent, 
  PhoneNumberResult,
  HealthcareLocationPatterns 
} from '../types/location.types';

// US state abbreviations and full names
const US_STATES: Record<string, string> = {
  'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas', 'CA': 'California',
  'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware', 'FL': 'Florida', 'GA': 'Georgia',
  'HI': 'Hawaii', 'ID': 'Idaho', 'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa',
  'KS': 'Kansas', 'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine', 'MD': 'Maryland',
  'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota', 'MS': 'Mississippi', 'MO': 'Missouri',
  'MT': 'Montana', 'NE': 'Nebraska', 'NV': 'Nevada', 'NH': 'New Hampshire', 'NJ': 'New Jersey',
  'NM': 'New Mexico', 'NY': 'New York', 'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio',
  'OK': 'Oklahoma', 'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island', 'SC': 'South Carolina',
  'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas', 'UT': 'Utah', 'VT': 'Vermont',
  'VA': 'Virginia', 'WA': 'Washington', 'WV': 'West Virginia', 'WI': 'Wisconsin', 'WY': 'Wyoming',
  'DC': 'District of Columbia'
};

// Reverse mapping for state names to abbreviations
const STATE_NAME_TO_ABBR = Object.fromEntries(
  Object.entries(US_STATES).map(([abbr, name]) => [name.toLowerCase(), abbr])
);

// Healthcare-specific location patterns
export const HEALTHCARE_PATTERNS: HealthcareLocationPatterns = {
  medicalBuildings: [
    'medical plaza', 'medical center', 'health center', 'medical building',
    'professional building', 'physicians plaza', 'doctors building',
    'healthcare center', 'wellness center', 'medical complex'
  ],
  practiceSuffixes: [
    'md', 'do', 'dds', 'dmd', 'pc', 'pa', 'associates', 'clinic', 'practice',
    'medical group', 'health group', 'physicians', 'specialists'
  ],
  addressKeywords: [
    'suite', 'ste', 'unit', 'apt', 'building', 'bldg', 'floor', 'fl',
    'room', 'rm', 'office', 'off', '#', 'number', 'no'
  ],
  phonePatterns: [
    /^\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})$/,
    /^\+?1[-.\s]?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})$/,
    /^([0-9]{3})[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})$/
  ],
  excludePatterns: [
    'p.o. box', 'po box', 'post office box', 'private mailbox', 'pmb'
  ]
};

export class AddressParser {
  /**
   * Parse a complete address string into components
   */
  public static parseAddress(addressString: string): AddressParsingResult {
    if (!addressString || typeof addressString !== 'string') {
      return {
        confidence: 0,
        components: []
      };
    }

    const cleaned = this.cleanAddressString(addressString);
    const components: AddressComponent[] = [];

    // Extract ZIP code first (most reliable identifier)
    const zipResult = this.extractZipCode(cleaned);
    if (zipResult.zipCode) {
      components.push({
        type: 'zip_code',
        value: zipResult.zipCode,
        confidence: 0.9
      });
    }

    // Extract state
    const stateResult = this.extractState(zipResult.remaining);
    if (stateResult.state) {
      components.push({
        type: 'state',
        value: stateResult.state,
        confidence: 0.85
      });
    }

    // Extract city
    const cityResult = this.extractCity(stateResult.remaining);
    if (cityResult.city) {
      components.push({
        type: 'city',
        value: cityResult.city,
        confidence: 0.8
      });
    }

    // Extract street address
    const streetResult = this.extractStreetAddress(cityResult.remaining);
    if (streetResult.streetAddress) {
      components.push({
        type: 'street_name',
        value: streetResult.streetAddress,
        confidence: 0.75
      });
    }

    // Calculate overall confidence
    const confidence = this.calculateAddressConfidence(components, cleaned);

    const result: AddressParsingResult = {
      streetAddress: streetResult.streetAddress,
      city: cityResult.city,
      state: stateResult.state,
      stateAbbreviation: this.getStateAbbreviation(stateResult.state),
      zipCode: zipResult.zipCode,
      zipCodeExtension: zipResult.extension,
      country: 'United States', // Assuming US addresses
      confidence,
      components
    };

    // Extract street number and name if possible
    const streetComponents = this.parseStreetAddress(streetResult.streetAddress);
    if (streetComponents.streetNumber) {
      result.streetNumber = streetComponents.streetNumber;
    }
    if (streetComponents.streetName) {
      result.streetName = streetComponents.streetName;
    }

    logger.debug('Address parsed', { 
      original: addressString, 
      parsed: result,
      confidence
    });

    return result;
  }

  /**
   * Clean and normalize address string
   */
  private static cleanAddressString(address: string): string {
    return address
      .trim()
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/,\s*,/g, ',') // Remove double commas
      .replace(/[,;]\s*$/, '') // Remove trailing comma/semicolon
      .replace(/^\s*,\s*/, ''); // Remove leading comma
  }

  /**
   * Extract ZIP code from address string
   */
  private static extractZipCode(address: string): {
    zipCode?: string;
    extension?: string;
    remaining: string;
  } {
    // US ZIP code patterns: 12345 or 12345-6789
    const zipPatterns = [
      /\b(\d{5})-(\d{4})\b/, // ZIP+4
      /\b(\d{5})\b(?!\d)/, // 5-digit ZIP
    ];

    for (const pattern of zipPatterns) {
      const match = address.match(pattern);
      if (match) {
        const zipCode = match[1];
        const extension = match[2] || undefined;
        const remaining = address.replace(match[0], '').trim();
        
        return { zipCode, extension, remaining };
      }
    }

    return { remaining: address };
  }

  /**
   * Extract state from address string
   */
  private static extractState(address: string): {
    state?: string;
    remaining: string;
  } {
    // Try state abbreviations first
    for (const [abbr, fullName] of Object.entries(US_STATES)) {
      const patterns = [
        new RegExp(`\\b${abbr}\\b`, 'i'),
        new RegExp(`\\b${fullName}\\b`, 'i')
      ];

      for (const pattern of patterns) {
        if (pattern.test(address)) {
          const remaining = address.replace(pattern, '').trim();
          return { state: fullName, remaining };
        }
      }
    }

    return { remaining: address };
  }

  /**
   * Extract city from address string
   */
  private static extractCity(address: string): {
    city?: string;
    remaining: string;
  } {
    // City is typically the last component before state/ZIP
    // Look for patterns like "Dallas," or "Dallas TX"
    const parts = address.split(',').map(part => part.trim()).filter(Boolean);
    
    if (parts.length >= 2) {
      // Assume the last meaningful part before state is the city
      const potentialCity = parts[parts.length - 1];
      
      // Validate it looks like a city name (not a street address)
      if (this.looksLikeCity(potentialCity)) {
        const remaining = parts.slice(0, -1).join(',').trim();
        return { city: this.normalizeCity(potentialCity), remaining };
      }
    }

    // Fallback: try to extract city from end of string
    const words = address.split(/\s+/);
    if (words.length >= 2) {
      const lastTwo = words.slice(-2).join(' ');
      if (this.looksLikeCity(lastTwo)) {
        const remaining = words.slice(0, -2).join(' ').trim();
        return { city: this.normalizeCity(lastTwo), remaining };
      }
    }

    return { remaining: address };
  }

  /**
   * Extract street address from remaining string
   */
  private static extractStreetAddress(address: string): {
    streetAddress?: string;
    remaining: string;
  } {
    if (!address.trim()) {
      return { remaining: address };
    }

    // Clean up the remaining address string
    const cleaned = address
      .replace(/^[,\s]+/, '')
      .replace(/[,\s]+$/, '')
      .trim();

    if (cleaned && this.looksLikeStreetAddress(cleaned)) {
      return { streetAddress: this.normalizeStreetAddress(cleaned), remaining: '' };
    }

    return { remaining: address };
  }

  /**
   * Parse street address into number and name components
   */
  private static parseStreetAddress(streetAddress?: string): {
    streetNumber?: string;
    streetName?: string;
  } {
    if (!streetAddress) return {};

    // Pattern: "123 Main Street" or "123A Main St Apt 4"
    const match = streetAddress.match(/^(\d+[A-Z]?)\s+(.+)$/i);
    if (match) {
      const streetNumber = match[1];
      const streetName = match[2].replace(/\s+(apt|suite|ste|unit|#).*$/i, '').trim();
      return { streetNumber, streetName };
    }

    // If no number found, return the whole thing as street name
    return { streetName: streetAddress };
  }

  /**
   * Check if a string looks like a city name
   */
  private static looksLikeCity(text: string): boolean {
    // Cities typically don't contain numbers at the beginning
    // and don't contain common street suffixes
    const streetSuffixes = ['st', 'street', 'ave', 'avenue', 'rd', 'road', 'dr', 'drive', 'ln', 'lane'];
    const normalized = text.toLowerCase().trim();
    
    // Exclude if starts with number
    if (/^\d/.test(normalized)) return false;
    
    // Exclude if contains common street suffixes
    if (streetSuffixes.some(suffix => normalized.includes(suffix))) return false;
    
    // Exclude if too short or contains special characters
    if (normalized.length < 2 || /[^\w\s-]/.test(normalized)) return false;
    
    return true;
  }

  /**
   * Check if a string looks like a street address
   */
  private static looksLikeStreetAddress(text: string): boolean {
    // Street addresses typically start with numbers or contain address keywords
    const addressKeywords = HEALTHCARE_PATTERNS.addressKeywords;
    const normalized = text.toLowerCase();
    
    // Starts with number
    if (/^\d/.test(text)) return true;
    
    // Contains address keywords
    if (addressKeywords.some(keyword => normalized.includes(keyword))) return true;
    
    // Contains common street suffixes
    const streetSuffixes = ['street', 'st', 'avenue', 'ave', 'road', 'rd', 'drive', 'dr', 'lane', 'ln', 'way', 'blvd', 'boulevard'];
    if (streetSuffixes.some(suffix => normalized.includes(suffix))) return true;
    
    return false;
  }

  /**
   * Normalize city name
   */
  private static normalizeCity(city: string): string {
    return city
      .trim()
      .replace(/[,]/g, '')
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  /**
   * Normalize street address
   */
  private static normalizeStreetAddress(streetAddress: string): string {
    return streetAddress
      .trim()
      .replace(/\s+/g, ' ')
      .split(' ')
      .map(word => {
        // Don't capitalize common abbreviations
        const lower = word.toLowerCase();
        if (['apt', 'ste', 'suite', 'unit', 'bldg', 'fl', 'floor'].includes(lower)) {
          return lower === 'ste' ? 'Ste' : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        }
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ');
  }

  /**
   * Get state abbreviation from full state name
   */
  private static getStateAbbreviation(stateName?: string): string | undefined {
    if (!stateName) return undefined;
    return STATE_NAME_TO_ABBR[stateName.toLowerCase()] || 
           Object.keys(US_STATES).find(abbr => US_STATES[abbr] === stateName);
  }

  /**
   * Calculate overall confidence score for address parsing
   */
  private static calculateAddressConfidence(components: AddressComponent[], original: string): number {
    if (components.length === 0) return 0;

    // Base score on number and quality of components found
    let score = 0;
    const weights = { zip_code: 0.3, state: 0.25, city: 0.25, street_name: 0.2 };
    
    for (const component of components) {
      const weight = weights[component.type as keyof typeof weights] || 0.1;
      score += component.confidence * weight;
    }

    // Bonus for complete address
    const hasStreet = components.some(c => c.type === 'street_name');
    const hasCity = components.some(c => c.type === 'city');
    const hasState = components.some(c => c.type === 'state');
    const hasZip = components.some(c => c.type === 'zip_code');

    if (hasStreet && hasCity && hasState && hasZip) {
      score += 0.2; // Complete address bonus
    }

    // Penalty for very short or suspicious input
    if (original.length < 10) score *= 0.7;
    if (original.split(' ').length < 3) score *= 0.8;

    return Math.min(1, Math.max(0, score));
  }

  /**
   * Parse phone number and validate format
   */
  public static parsePhoneNumber(phoneString: string): PhoneNumberResult {
    if (!phoneString || typeof phoneString !== 'string') {
      return {
        original: '',
        cleaned: '',
        formatted: '',
        isValid: false,
        isProbablyBusiness: false,
        confidence: 0
      };
    }

    const original = phoneString.trim();
    
    // Clean phone number (remove all non-digits except +)
    const cleaned = original.replace(/[^\d+]/g, '');
    
    // Try to match against US phone patterns
    for (const pattern of HEALTHCARE_PATTERNS.phonePatterns) {
      const match = original.match(pattern);
      if (match) {
        const digits = cleaned.replace(/^\+?1/, ''); // Remove country code
        
        if (digits.length === 10) {
          const formatted = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
          const isProbablyBusiness = this.isBusinessPhone(original);
          
          return {
            original,
            cleaned: digits,
            formatted,
            isValid: true,
            isProbablyBusiness,
            confidence: 0.9
          };
        }
      }
    }

    // If no standard pattern matches, still try to extract digits
    const digitsOnly = cleaned.replace(/^\+?1/, '');
    if (digitsOnly.length === 10) {
      const formatted = `${digitsOnly.slice(0, 3)}-${digitsOnly.slice(3, 6)}-${digitsOnly.slice(6)}`;
      return {
        original,
        cleaned: digitsOnly,
        formatted,
        isValid: true,
        isProbablyBusiness: this.isBusinessPhone(original),
        confidence: 0.7
      };
    }

    return {
      original,
      cleaned,
      formatted: original,
      isValid: false,
      isProbablyBusiness: false,
      confidence: 0
    };
  }

  /**
   * Determine if a phone number is likely a business number
   */
  private static isBusinessPhone(phoneString: string): boolean {
    const businessIndicators = [
      /\bext\b/i, /\bextension\b/i, /\bx\d+\b/i, // Extensions
      /\bmain\b/i, /\boffice\b/i, /\breception\b/i, // Business terms
      /\b(800|888|877|866|855|844|833|822)\b/, // Toll-free numbers
    ];

    return businessIndicators.some(pattern => pattern.test(phoneString));
  }

  /**
   * Validate US ZIP code format
   */
  public static validateZipCode(zipCode: string): {
    isValid: boolean;
    format: '5-digit' | '9-digit' | 'invalid';
    normalized?: string;
  } {
    if (!zipCode) {
      return { isValid: false, format: 'invalid' };
    }

    const cleaned = zipCode.replace(/[^\d-]/g, '');
    
    if (/^\d{5}$/.test(cleaned)) {
      return { isValid: true, format: '5-digit', normalized: cleaned };
    }
    
    if (/^\d{5}-\d{4}$/.test(cleaned)) {
      return { isValid: true, format: '9-digit', normalized: cleaned };
    }
    
    if (/^\d{9}$/.test(cleaned)) {
      const normalized = `${cleaned.slice(0, 5)}-${cleaned.slice(5)}`;
      return { isValid: true, format: '9-digit', normalized };
    }

    return { isValid: false, format: 'invalid' };
  }

  /**
   * Extract all potential addresses from text content
   */
  public static extractAddressesFromText(text: string): AddressParsingResult[] {
    if (!text) return [];

    const addresses: AddressParsingResult[] = [];
    
    // Split text into potential address chunks
    const chunks = text.split(/[;\n]/).map(chunk => chunk.trim()).filter(Boolean);
    
    for (const chunk of chunks) {
      // Look for patterns that suggest an address
      if (this.containsAddressPattern(chunk)) {
        const parsed = this.parseAddress(chunk);
        if (parsed.confidence > 0.5) {
          addresses.push(parsed);
        }
      }
    }

    // Remove duplicates based on similarity
    return this.deduplicateAddresses(addresses);
  }

  /**
   * Check if text contains address-like patterns
   */
  private static containsAddressPattern(text: string): boolean {
    // Look for ZIP codes, state names, or common address components
    return /\b\d{5}(-\d{4})?\b/.test(text) || // ZIP code
           Object.values(US_STATES).some(state => 
             new RegExp(`\\b${state}\\b`, 'i').test(text)
           ) ||
           Object.keys(US_STATES).some(abbr => 
             new RegExp(`\\b${abbr}\\b`, 'i').test(text)
           ) ||
           /\b\d+\s+\w+\s+(street|st|avenue|ave|road|rd|drive|dr|lane|ln)\b/i.test(text);
  }

  /**
   * Remove duplicate addresses based on similarity
   */
  private static deduplicateAddresses(addresses: AddressParsingResult[]): AddressParsingResult[] {
    const unique: AddressParsingResult[] = [];
    
    for (const address of addresses) {
      const isDuplicate = unique.some(existing => 
        this.addressesSimilar(address, existing)
      );
      
      if (!isDuplicate) {
        unique.push(address);
      }
    }
    
    return unique.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Check if two addresses are similar (likely the same location)
   */
  private static addressesSimilar(addr1: AddressParsingResult, addr2: AddressParsingResult): boolean {
    // Same ZIP code is strong indicator
    if (addr1.zipCode && addr2.zipCode && addr1.zipCode === addr2.zipCode) {
      return true;
    }
    
    // Same city and state
    if (addr1.city && addr2.city && addr1.state && addr2.state) {
      return addr1.city.toLowerCase() === addr2.city.toLowerCase() &&
             addr1.state.toLowerCase() === addr2.state.toLowerCase();
    }
    
    return false;
  }
}