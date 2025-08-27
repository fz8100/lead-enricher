/**
 * Comprehensive normalization utilities for phone numbers, addresses, and websites
 * Handles US-specific formatting with healthcare business context
 */

import { 
  PhoneNormalizationConfig, 
  AddressNormalizationConfig 
} from '../types/matching.types';

// Phone number normalization configuration
export const PHONE_NORMALIZATION_CONFIG: PhoneNormalizationConfig = {
  removePatterns: [
    /[\s\-\(\)\.\+]/g,        // Remove spaces, dashes, parens, dots, plus
    /^1/,                      // Remove leading "1" for US numbers
    /[^\d]/g                   // Remove all non-digits (final cleanup)
  ],
  validFormats: [
    /^\d{10}$/,                // 1234567890
    /^1\d{10}$/,               // 11234567890
    /^\+1\d{10}$/              // +11234567890
  ],
  tollFreePatterns: [
    /^1?8(00|44|55|66|77|88)\d{7}$/,  // 800, 844, 855, 866, 877, 888
  ],
  invalidPatterns: [
    /^0{10}$/,                 // All zeros
    /^1{10}$/,                 // All ones
    /^(\d)\1{9}$/,             // All same digit
    /^1?555(01|00)\d{4}$/,     // 555-01xx or 555-00xx (reserved)
    /^1?[2-9]11$/              // x11 numbers (reserved)
  ],
  countryCode: '+1'
};

// Address normalization configuration
export const ADDRESS_NORMALIZATION_CONFIG: AddressNormalizationConfig = {
  streetAbbreviations: {
    'Street': 'St',
    'Avenue': 'Ave',
    'Boulevard': 'Blvd',
    'Drive': 'Dr',
    'Lane': 'Ln',
    'Road': 'Rd',
    'Court': 'Ct',
    'Circle': 'Cir',
    'Place': 'Pl',
    'Terrace': 'Ter',
    'Parkway': 'Pkwy',
    'Highway': 'Hwy',
    'Expressway': 'Expy',
    'Freeway': 'Fwy',
    'Plaza': 'Plz',
    'Square': 'Sq',
    'Trail': 'Trl',
    'Way': 'Way',
    'Alley': 'Aly',
    'Center': 'Ctr',
    'Point': 'Pt',
    'Ridge': 'Rdg',
    'Run': 'Run',
    'Path': 'Path'
  },
  unitVariations: {
    'Suite': ['Ste', 'Suit', '#', 'Unit', 'Su'],
    'Apartment': ['Apt', 'App', '#', 'Unit'],
    'Unit': ['#', 'Suite', 'Ste', 'Apt'],
    'Floor': ['Fl', 'Flr', '#'],
    'Building': ['Bldg', 'Bld', 'B'],
    'Room': ['Rm', 'R'],
    'Office': ['Ofc', 'Off', 'O']
  },
  directionalAbbreviations: {
    'North': 'N',
    'South': 'S',
    'East': 'E',
    'West': 'W',
    'Northeast': 'NE',
    'Northwest': 'NW',
    'Southeast': 'SE',
    'Southwest': 'SW'
  },
  commonMisspellings: {
    'Steet': 'Street',
    'Streeet': 'Street',
    'Avenu': 'Avenue',
    'Aveune': 'Avenue',
    'Boulavard': 'Boulevard',
    'Boulvard': 'Boulevard',
    'Cirle': 'Circle',
    'Cirlce': 'Circle',
    'Palce': 'Place',
    'Plce': 'Place',
    'Raod': 'Road',
    'Rooad': 'Road'
  },
  zipCodeFormats: [
    /^\d{5}$/,                 // 12345
    /^\d{5}-\d{4}$/,           // 12345-6789
    /^\d{5}\s\d{4}$/           // 12345 6789
  ]
};

/**
 * Normalizes a US phone number to a standard 10-digit format
 */
export function normalizePhoneNumber(phone: string | undefined): string {
  if (!phone || typeof phone !== 'string') return '';
  
  let normalized = phone.trim();
  
  // Remove common formatting characters
  PHONE_NORMALIZATION_CONFIG.removePatterns.slice(0, -1).forEach(pattern => {
    normalized = normalized.replace(pattern, '');
  });
  
  // Remove leading country code if present
  if (normalized.length === 11 && normalized.startsWith('1')) {
    normalized = normalized.substring(1);
  }
  
  // Final cleanup - keep only digits
  normalized = normalized.replace(/[^\d]/g, '');
  
  // Validate length
  if (normalized.length !== 10) {
    return '';
  }
  
  // Check for invalid patterns
  for (const pattern of PHONE_NORMALIZATION_CONFIG.invalidPatterns) {
    if (pattern.test(normalized)) {
      return '';
    }
  }
  
  return normalized;
}

/**
 * Formats a normalized phone number for display
 */
export function formatPhoneNumber(normalized: string): string {
  if (!normalized || normalized.length !== 10) return normalized;
  
  return `(${normalized.slice(0, 3)}) ${normalized.slice(3, 6)}-${normalized.slice(6)}`;
}

/**
 * Checks if a phone number is toll-free
 */
export function isTollFreeNumber(phone: string): boolean {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return false;
  
  return PHONE_NORMALIZATION_CONFIG.tollFreePatterns.some(pattern => 
    pattern.test(normalized) || pattern.test('1' + normalized)
  );
}

/**
 * Validates if a phone number is a valid US format
 */
export function isValidUSPhoneNumber(phone: string): boolean {
  const normalized = normalizePhoneNumber(phone);
  
  if (!normalized || normalized.length !== 10) return false;
  
  // First digit of area code cannot be 0 or 1
  if (normalized[0] === '0' || normalized[0] === '1') return false;
  
  // First digit of exchange cannot be 0 or 1
  if (normalized[3] === '0' || normalized[3] === '1') return false;
  
  return true;
}

/**
 * Normalizes an address for consistent matching
 */
export function normalizeAddress(address: string | undefined): string {
  if (!address || typeof address !== 'string') return '';
  
  let normalized = address.trim();
  
  // Fix common misspellings
  Object.entries(ADDRESS_NORMALIZATION_CONFIG.commonMisspellings).forEach(([wrong, correct]) => {
    const regex = new RegExp(`\\b${wrong}\\b`, 'gi');
    normalized = normalized.replace(regex, correct);
  });
  
  // Normalize directional abbreviations
  Object.entries(ADDRESS_NORMALIZATION_CONFIG.directionalAbbreviations).forEach(([full, abbrev]) => {
    const regex = new RegExp(`\\b${full}\\b`, 'gi');
    normalized = normalized.replace(regex, abbrev);
  });
  
  // Normalize street abbreviations
  Object.entries(ADDRESS_NORMALIZATION_CONFIG.streetAbbreviations).forEach(([full, abbrev]) => {
    const regex = new RegExp(`\\b${full}\\b`, 'gi');
    normalized = normalized.replace(regex, abbrev);
  });
  
  // Normalize unit variations
  Object.entries(ADDRESS_NORMALIZATION_CONFIG.unitVariations).forEach(([primary, variations]) => {
    variations.forEach(variation => {
      const regex = new RegExp(`\\b${variation}\\b`, 'gi');
      normalized = normalized.replace(regex, primary);
    });
  });
  
  // Normalize whitespace and punctuation
  normalized = normalized.replace(/\s+/g, ' ');
  normalized = normalized.replace(/,\s*,/g, ',');
  normalized = normalized.replace(/\.\s*\./g, '.');
  normalized = normalized.trim();
  
  return normalized;
}

/**
 * Extracts ZIP code from an address string
 */
export function extractZipCode(address: string): string {
  if (!address) return '';
  
  const zipPatterns = [
    /\b(\d{5}-\d{4})\b/,       // 12345-6789
    /\b(\d{5})\s*\d{4}\b/,     // 12345 6789
    /\b(\d{5})\b(?!-)/         // 12345 (not followed by dash)
  ];
  
  for (const pattern of zipPatterns) {
    const match = address.match(pattern);
    if (match) {
      return match[1];
    }
  }
  
  return '';
}

/**
 * Extracts city and state from an address string
 */
export function extractCityState(address: string): { city: string; state: string } {
  if (!address) return { city: '', state: '' };
  
  // Pattern: City, State ZIP or City, ST ZIP
  const patterns = [
    /,\s*([^,]+),\s*([A-Z]{2})\s+\d{5}/i,         // ..., City, ST ZIP
    /,\s*([^,]+)\s+([A-Z]{2})\s+\d{5}/i,          // ..., City ST ZIP
    /([^,]+),\s*([A-Z]{2})\s*$/i,                 // City, ST (end of string)
    /([^,]+)\s+([A-Z]{2})\s*$/i                   // City ST (end of string)
  ];
  
  for (const pattern of patterns) {
    const match = address.match(pattern);
    if (match) {
      return {
        city: match[1].trim(),
        state: match[2].trim().toUpperCase()
      };
    }
  }
  
  return { city: '', state: '' };
}

/**
 * Normalizes a website URL/domain for matching
 */
export function normalizeWebsiteUrl(url: string | undefined): string {
  if (!url || typeof url !== 'string') return '';
  
  let normalized = url.trim().toLowerCase();
  
  // Remove protocol
  normalized = normalized.replace(/^https?:\/\//, '');
  
  // Remove www prefix
  normalized = normalized.replace(/^www\./, '');
  
  // Remove trailing slash and path
  normalized = normalized.replace(/\/.*$/, '');
  
  // Remove port number
  normalized = normalized.replace(/:\d+$/, '');
  
  return normalized;
}

/**
 * Extracts domain from an email address
 */
export function extractDomainFromEmail(email: string | undefined): string {
  if (!email || typeof email !== 'string') return '';
  
  const match = email.match(/@([^@]+)$/);
  if (!match) return '';
  
  return normalizeWebsiteUrl(match[1]);
}

/**
 * Compares two normalized domains for matching
 */
export function compareWebsiteDomains(domain1: string, domain2: string): {
  exactMatch: boolean;
  subdomainMatch: boolean;
  similarity: number;
} {
  if (!domain1 || !domain2) {
    return { exactMatch: false, subdomainMatch: false, similarity: 0 };
  }
  
  const norm1 = normalizeWebsiteUrl(domain1);
  const norm2 = normalizeWebsiteUrl(domain2);
  
  // Exact match
  if (norm1 === norm2) {
    return { exactMatch: true, subdomainMatch: false, similarity: 1 };
  }
  
  // Subdomain match
  const isSubdomain = norm1.endsWith('.' + norm2) || norm2.endsWith('.' + norm1) ||
                     norm1.includes('.' + norm2) || norm2.includes('.' + norm1);
  
  if (isSubdomain) {
    return { exactMatch: false, subdomainMatch: true, similarity: 0.8 };
  }
  
  // Calculate string similarity
  const similarity = calculateStringSimilarity(norm1, norm2);
  
  return { exactMatch: false, subdomainMatch: false, similarity };
}

/**
 * Calculates string similarity using Levenshtein distance
 */
export function calculateStringSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  if (str1 === str2) return 1;
  
  const matrix = [];
  const len1 = str1.length;
  const len2 = str2.length;
  
  // Initialize matrix
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  // Calculate distances
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  
  const maxLen = Math.max(len1, len2);
  const distance = matrix[len1][len2];
  
  return 1 - (distance / maxLen);
}

/**
 * Calculates geographic distance between two points in miles
 */
export function calculateDistance(
  lat1: number, 
  lng1: number, 
  lat2: number, 
  lng2: number
): number {
  const R = 3959; // Earth's radius in miles
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
           Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
           Math.sin(dLng / 2) * Math.sin(dLng / 2);
           
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return R * c;
}

/**
 * Converts degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Validates ZIP code format
 */
export function isValidZipCode(zipCode: string): boolean {
  if (!zipCode) return false;
  
  return ADDRESS_NORMALIZATION_CONFIG.zipCodeFormats.some(format => 
    format.test(zipCode.trim())
  );
}

/**
 * Removes stop words from a string for better matching
 */
export function removeStopWords(text: string, stopWords: string[] = []): string {
  if (!text) return '';
  
  const defaultStopWords = [
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'up', 'about', 'into', 'through', 'during',
    'before', 'after', 'above', 'below', 'between', 'among', 'under', 'over'
  ];
  
  const allStopWords = [...defaultStopWords, ...stopWords];
  const words = text.toLowerCase().split(/\s+/);
  
  const filtered = words.filter(word => 
    word.length > 0 && !allStopWords.includes(word)
  );
  
  return filtered.join(' ');
}

/**
 * Normalizes text for fuzzy matching (removes punctuation, extra spaces, etc.)
 */
export function normalizeForMatching(text: string): string {
  if (!text) return '';
  
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')  // Replace punctuation with spaces
    .replace(/\s+/g, ' ')      // Normalize whitespace
    .trim();
}