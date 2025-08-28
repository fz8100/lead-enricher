/**
 * Matching-specific types for ultra-high accuracy healthcare lead matching
 * Implements comprehensive confidence scoring and validation
 */

export interface MatchingResult {
  phoneScore: number;           // 0-40 points (40% weight)
  nameScore: number;            // 0-25 points (25% weight)
  addressScore: number;         // 0-20 points (20% weight)
  websiteScore: number;         // 0-15 points (15% weight)
  totalConfidence: number;      // 0-100 total score
  confidenceLevel: ConfidenceLevel;
  matchFactors: DetailedMatchFactors;
  validationFlags: string[];    // Warnings or concerns about the match
  processingTime: number;       // milliseconds taken for matching
}

// ConfidenceLevel type definition
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'manual_review';

// Add missing type definitions
export type DomainMatchType = 'exact' | 'subdomain' | 'none' | 'redirect';

export interface DetailedMatchFactors {
  phoneMatch: PhoneMatchDetails;
  nameMatch: NameMatchDetails;
  addressMatch: AddressMatchDetails;
  websiteMatch: WebsiteMatchDetails;
}

export interface PhoneMatchDetails {
  score: number;                // 0-40
  exact: boolean;               // Exact match found
  normalized: boolean;          // Match after normalization
  source: PhoneMatchSource;     // Where the matching phone was found
  originalPhone?: string;       // Phone from Apollo CSV
  foundPhone?: string;          // Phone from listing
  normalizedOriginal?: string;  // Normalized Apollo phone
  normalizedFound?: string;     // Normalized listing phone
  confidence: number;           // 0-1 confidence in this phone match
  validationFlags: string[];    // Issues like "toll_free", "invalid_format"
}

export type PhoneMatchSource = 'csv' | 'website' | 'listing' | 'multiple';

export interface NameMatchDetails {
  score: number;                // 0-25
  exactMatch: boolean;          // Exact string match
  fuzzyScore: number;           // 0-1 fuzzy matching score
  normalizedMatch: boolean;     // Match after healthcare normalization
  healthcareContext: boolean;   // Healthcare-specific patterns applied
  originalName?: string;        // Business name from Apollo CSV
  foundName?: string;          // Business name from listing
  normalizedOriginal?: string; // Normalized Apollo name
  normalizedFound?: string;    // Normalized listing name
  matchedComponents: NameMatchComponents;
  validationFlags: string[];   // Issues like "common_words_only", "abbreviation_mismatch"
}

export interface NameMatchComponents {
  doctorName: boolean;         // Doctor's name matched
  practiceType: boolean;       // Practice type matched (dental, medical, etc.)
  businessSuffix: boolean;     // LLC, PC, etc. matched
  locationName: boolean;       // Geographic identifiers matched
  specialtyMatch: boolean;     // Medical specialty matched
}

export interface AddressMatchDetails {
  score: number;               // 0-20
  exactMatch: boolean;         // Exact address match
  normalizedMatch: boolean;    // Match after normalization
  distanceMiles: number;       // Geographic distance
  zipCodeMatch: boolean;       // ZIP codes match
  cityMatch: boolean;          // Cities match
  stateMatch: boolean;         // States match
  streetMatch: boolean;        // Street addresses match
  originalAddress?: string;    // Address from Apollo CSV
  foundAddress?: string;       // Address from listing
  normalizedOriginal?: string; // Normalized Apollo address
  normalizedFound?: string;    // Normalized listing address
  coordinates?: {
    original?: { lat: number; lng: number };
    found?: { lat: number; lng: number };
  };
  validationFlags: string[];   // Issues like "distance_too_far", "different_zip"
}

export interface WebsiteMatchDetails {
  score: number;               // 0-15
  domainMatch: DomainMatchType;
  redirectValidated: boolean;  // Checked for redirects
  subdomainMatch: boolean;     // Subdomain variation
  originalWebsite?: string;    // Website from Apollo email domain
  foundWebsite?: string;       // Website from listing
  normalizedOriginal?: string; // Normalized Apollo domain
  normalizedFound?: string;    // Normalized listing domain
  validationFlags: string[];   // Issues like "redirect_failed", "domain_parked"
}

// Use the shared enum instead
// DomainMatchType already defined above

// Healthcare-specific pattern matching
export interface HealthcareMatchingPatterns {
  medicalTitles: string[];                    // ["Dr.", "Doctor", "MD", "DO", "DDS", "DMD"]
  medicalSpecialties: Record<string, string>; // "Ortho" -> "Orthopedic", "Cardio" -> "Cardiology"
  businessEntitySuffixes: string[];          // ["Inc", "LLC", "PC", "PA", "Associates", "Group"]
  commonMedicalTerms: string[];               // ["Medical", "Dental", "Clinic", "Practice", "Center"]
  nameVariations: Record<string, string[]>;   // Common name variations in healthcare
  practiceTypes: string[];                   // ["Dental", "Medical", "Vision", "Chiropractic"]
}

// Phone number normalization patterns
export interface PhoneNormalizationConfig {
  removePatterns: RegExp[];    // Patterns to remove: spaces, dashes, parens
  validFormats: RegExp[];      // Valid US phone number formats
  tollFreePatterns: RegExp[];  // 800, 888, 877, etc.
  invalidPatterns: RegExp[];   // Obviously invalid numbers
  countryCode: string;         // "+1" for US
}

// Address normalization patterns
export interface AddressNormalizationConfig {
  streetAbbreviations: Record<string, string>; // "Street" -> "St", "Avenue" -> "Ave"
  unitVariations: Record<string, string[]>;     // "Suite" -> ["Ste", "#", "Unit"]
  directionalAbbreviations: Record<string, string>; // "North" -> "N", "Southeast" -> "SE"
  commonMisspellings: Record<string, string>;   // Common address misspellings
  zipCodeFormats: RegExp[];                     // Valid ZIP code patterns
}

// Confidence scoring configuration
export interface ConfidenceConfig {
  weights: {
    phoneMatch: number;        // 0.40 (40%)
    nameMatch: number;         // 0.25 (25%)
    addressMatch: number;      // 0.20 (20%)
    websiteMatch: number;      // 0.15 (15%)
  };
  thresholds: {
    high: number;              // 85-100: Auto-accept
    medium: number;            // 70-84: Accept with logging
    low: number;               // 50-69: Flag for manual review
    reject: number;            // <50: Mark as no match
  };
  penalties: {
    distancePerMile: number;   // Penalty per mile of distance
    missingData: number;       // Penalty for missing match data
    commonWordsOnly: number;   // Penalty for generic name matches
    multiplePhones: number;    // Penalty for phone number conflicts
  };
  bonuses: {
    multipleMatchSources: number; // Bonus for consistent matches across sources
    healthcareSpecificMatch: number; // Bonus for healthcare-specific patterns
    exactPhoneAndName: number;   // Bonus for exact phone and name match
    websiteConsistency: number;  // Bonus for consistent website data
    doctorNameMatch: number;     // Bonus for doctor name matches
    specialtyAlignment: number;  // Bonus for specialty matches
    medicalTitleMatch: number;   // Bonus for medical title matches
  };
}

// Geographic validation configuration
export interface GeographicConfig {
  maxDistanceMiles: number;      // Maximum allowed distance for address match
  zipCodeRadius: number;         // Miles within ZIP code for validation
  cityBoundaryTolerance: number; // Miles tolerance for city boundaries
  stateBoundaryRequired: boolean; // Must be in same state
  coordinatesPrecision: number;   // Decimal places for lat/lng comparison
}

// Fuzzy matching configuration
export interface FuzzyMatchingConfig {
  nameMatchThreshold: number;    // 0.8 = 80% similarity required
  addressMatchThreshold: number; // 0.75 = 75% similarity required
  enableSoundex: boolean;        // Enable soundex phonetic matching
  enableMetaphone: boolean;      // Enable metaphone phonetic matching
  enableLevenshtein: boolean;    // Enable edit distance matching
  abbreviationHandling: boolean; // Handle common abbreviations
  caseInsensitive: boolean;      // Ignore case differences
  removeStopWords: boolean;      // Remove common words for matching
}

// Processing context for detailed logging
export interface MatchingContext {
  leadId: number;
  platform: 'GOOGLE' | 'YELP';
  apolloData: {
    organizationName?: string;
    organizationPhone?: string;
    city?: string;
    organizationState?: string;
    organizationPostalCode?: string;
    email?: string;
  };
  listingData: {
    businessName?: string;
    phoneNumber?: string;
    address?: string;
    website?: string;
    categories?: string[];
  };
  // Additional data sources for enhanced matching
  leadData?: {
    domain?: string;
    websiteLocation?: any;
  };
  enrichmentData?: {
    platform: string;
    phoneNumber?: string;
    website?: string;
    address?: string;
  }[];
  googleResult?: {
    phoneNumber?: string;
    website?: string;
    address?: string;
  };
  yelpResult?: {
    phoneNumber?: string;
    website?: string;
    address?: string;
  };
  startTime: number;            // Processing start timestamp
}

// Match validation result for quality assurance
export interface MatchValidationResult {
  isValid: boolean;
  confidence: number;           // 0-100
  validationScore: number;      // Separate validation confidence
  issues: ValidationIssue[];
  recommendations: string[];
  requiresManualReview: boolean;
  autoApprove: boolean;
}

export interface ValidationIssue {
  severity: 'low' | 'medium' | 'high' | 'critical';
  type: 'phone' | 'name' | 'address' | 'website' | 'general';
  message: string;
  suggestion?: string;
  affectedScore: number;        // How much this issue affects confidence
}

// Batch processing configuration
export interface BatchMatchingConfig {
  batchSize: number;            // Number of leads to process at once
  concurrentRequests: number;   // Max concurrent API requests
  delayBetweenBatches: number;  // Milliseconds between batches
  retryFailedMatches: boolean;  // Retry failed matches
  maxRetries: number;           // Maximum retry attempts
  timeoutPerMatch: number;      // Milliseconds timeout per match
}

// Performance tracking
export interface MatchingPerformanceMetrics {
  totalProcessed: number;
  successfulMatches: number;
  failedMatches: number;
  averageProcessingTime: number;
  averageConfidenceScore: number;
  confidenceLevelDistribution: {
    high: number;
    medium: number;
    low: number;
    manual_review: number;
  };
  validationMetrics: {
    autoApproved: number;
    manualReviewRequired: number;
    rejected: number;
    falsePositiveRate: number;
    falseNegativeRate: number;
  };
  performanceByFactor: {
    phoneMatching: {
      successRate: number;
      averageScore: number;
      processingTime: number;
    };
    nameMatching: {
      successRate: number;
      averageScore: number;
      processingTime: number;
    };
    addressMatching: {
      successRate: number;
      averageScore: number;
      processingTime: number;
    };
    websiteMatching: {
      successRate: number;
      averageScore: number;
      processingTime: number;
    };
  };
}