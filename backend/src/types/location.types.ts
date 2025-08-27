/**
 * Location Types for Website Location Extraction
 * Defines interfaces for domain extraction, website scraping, and location processing
 */

// Domain extraction result
export interface DomainExtractionResult {
  domain: string;
  isBusinessDomain: boolean;
  isFreeEmail: boolean;
  confidence: number;
}

// Website location data extracted from business websites
export interface WebsiteLocationData {
  fullAddress?: string;
  streetAddress?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  phoneNumbers?: string[];
  coordinates?: { lat: number; lng: number };
  confidence: number;
  source: 'contact-page' | 'footer' | 'about' | 'header' | 'schema' | 'meta';
  extractedAt: Date;
  websiteUrl: string;
}

// Website scraping result
export interface WebsiteScrapingResult {
  success: boolean;
  locationData?: WebsiteLocationData;
  error?: string;
  websiteAccessible: boolean;
  redirectUrl?: string;
  scrapingTime: number; // milliseconds
}

// Address parsing result
export interface AddressParsingResult {
  streetNumber?: string;
  streetName?: string;
  streetAddress?: string;
  city?: string;
  state?: string;
  stateAbbreviation?: string;
  zipCode?: string;
  zipCodeExtension?: string;
  country?: string;
  confidence: number;
  components: AddressComponent[];
}

// Individual address component
export interface AddressComponent {
  type: 'street_number' | 'street_name' | 'city' | 'state' | 'zip_code' | 'country';
  value: string;
  confidence: number;
}

// Phone number parsing result
export interface PhoneNumberResult {
  original: string;
  cleaned: string;
  formatted: string;
  isValid: boolean;
  isProbablyBusiness: boolean;
  confidence: number;
}

// Geocoding result
export interface GeocodingResult {
  lat: number;
  lng: number;
  accuracy: 'exact' | 'approximate' | 'city' | 'state';
  source: 'extracted' | 'geocoded';
}

// Website analysis result
export interface WebsiteAnalysis {
  domain: string;
  isAccessible: boolean;
  hasContactPage: boolean;
  hasAboutPage: boolean;
  hasLocationInfo: boolean;
  hasBusinessSchema: boolean;
  redirectChain?: string[];
  responseTime: number;
  contentLanguage?: string;
}

// Location confidence scoring
export interface LocationConfidence {
  overall: number;
  factors: {
    addressCompleteness: number;
    addressFormat: number;
    phoneNumberMatch: number;
    businessNameMatch: number;
    sourceReliability: number;
    contentConsistency: number;
  };
  flags: string[];
}

// Free email provider configuration
export interface FreeEmailProvider {
  domain: string;
  provider: string;
  isBusinessFriendly: boolean; // Some free providers are used by small businesses
  alternativeIndicator?: string; // e.g., "info@", "contact@" might indicate business use
}

// Website scraping configuration
export interface ScrapingConfig {
  timeout: number; // milliseconds
  maxRetries: number;
  userAgent: string;
  followRedirects: boolean;
  maxRedirects: number;
  enableJavaScript: boolean;
  waitForContent: number; // milliseconds to wait for dynamic content
}

// Healthcare-specific location patterns
export interface HealthcareLocationPatterns {
  medicalBuildings: string[]; // "Medical Plaza", "Health Center", "Medical Building"
  practiceSuffixes: string[]; // "MD", "DDS", "PC", "Associates", "Clinic"
  addressKeywords: string[]; // "Suite", "Unit", "Building", "Floor"
  phonePatterns: RegExp[];
  excludePatterns: string[]; // Patterns to exclude (e.g., home addresses)
}

// Location validation result
export interface LocationValidationResult {
  isValid: boolean;
  validationErrors: string[];
  suggestions?: {
    correctedAddress?: string;
    alternativeFormats?: string[];
  };
  uspsValidation?: {
    isDeliverable: boolean;
    correctedAddress?: string;
  };
}

// Website location extraction summary
export interface LocationExtractionSummary {
  leadId: number;
  domain: string;
  extractionAttempted: boolean;
  extractionSuccessful: boolean;
  locationFound: boolean;
  confidence: number;
  extractionTime: number;
  websiteData?: WebsiteLocationData;
  fallbackToCsv: boolean;
  csvLocationUsed?: {
    city?: string;
    state?: string;
    zipCode?: string;
  };
  errors?: string[];
}

// Location source priority
export type LocationSource = 'website' | 'csv' | 'geocoded' | 'inferred';

export interface LocationSourceInfo {
  source: LocationSource;
  confidence: number;
  data: Partial<WebsiteLocationData>;
  timestamp: Date;
}

// Batch processing result
export interface LocationExtractionBatch {
  jobId: number;
  totalLeads: number;
  processedLeads: number;
  successfulExtractions: number;
  failedExtractions: number;
  averageConfidence: number;
  processingTime: number;
  results: LocationExtractionSummary[];
}