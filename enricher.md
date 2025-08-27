# Lead Enricher - Ultra-Accurate Production Specification

## Table of Contents
1. [Project Overview](#project-overview)
2. [Architecture & Tech Stack](#architecture--tech-stack)
3. [Ultra-High Accuracy Matching System](#ultra-high-accuracy-matching-system)
4. [Advanced Anti-Detection System](#advanced-anti-detection-system)
5. [Database Schema](#database-schema)
6. [API Specifications](#api-specifications)
7. [Frontend Requirements](#frontend-requirements)
8. [Performance & Quality Requirements](#performance--quality-requirements)
9. [Implementation Phases](#implementation-phases)
10. [Testing Strategy](#testing-strategy)

## Project Overview

### Mission Statement
Create the most accurate lead enrichment system possible, achieving 90%+ accuracy in matching leads from Apollo.io with their corresponding Google Places and Yelp listings to extract ratings and review counts.

### Core Features
- CSV file upload with immediate scraping start (no manual intervention)
- Intelligent domain extraction from business emails (excluding free emails)
- Advanced location extraction from business websites as primary source
- **Google Places Scraper**: Search and extract ratings/reviews from Google Business listings
- **Yelp Scraper**: Search and extract ratings/reviews from Yelp business listings
- Ultra-precise business listing matching using multi-factor verification
- Healthcare industry-specific matching optimizations (medical practices, hospitals, dental offices)
- Real-time progress tracking with pause/resume capabilities
- Comprehensive anti-blocking protection (user agents, delays, session management)
- Intelligent fallback strategies and error recovery
- Production-grade logging and monitoring

### Simple Workflow
1. **Upload CSV** → Application parses and validates data
2. **Immediate Processing** → Scraping begins automatically (no VPN checks)
3. **Real-time Progress** → User sees live updates and results
4. **Export Results** → Download enriched CSV with ratings/reviews

## Web Scraping Architecture

### Google Places Scraper
```typescript
interface GooglePlacesScraper {
  searchEndpoint: string;              // Google Places search
  searchQuery: string;                 // "Dr. John Smith dentist Dallas TX"
  extractData: {
    businessName: string;
    rating: number;                    // 4.5 stars
    reviewCount: number;               // 125 reviews
    address: string;
    phoneNumber: string;
    website: string;
    categories: string[];
  };
  antiDetection: {
    userAgentRotation: boolean;
    randomDelays: boolean;             // 2-8 seconds between requests
    sessionManagement: boolean;
  };
}
```

### Yelp Scraper
```typescript
interface YelpScraper {
  searchEndpoint: string;              // Yelp business search
  searchQuery: string;                 // "Setya Dental Mission Viejo CA"
  extractData: {
    businessName: string;
    rating: number;                    // 4.8 stars
    reviewCount: number;               // 89 reviews  
    address: string;
    phoneNumber: string;
    website: string;
    categories: string[];
    priceRange?: string;               // $, $$, $$$
  };
  antiDetection: {
    userAgentRotation: boolean;
    randomDelays: boolean;
    sessionManagement: boolean;
  };
}
```

### Scraping Process Flow
1. **Parse Apollo CSV** → Extract business details (name, phone, location)
2. **Website Location Scraping** → Get precise address from business website  
3. **Google Places Search** → Search using business name + location
4. **Yelp Search** → Search using business name + location
5. **Match Validation** → Use multi-factor confidence scoring
6. **Data Extraction** → Extract ratings and review counts
7. **Store Results** → Save to database with confidence scores

### Input Data Structure (Apollo.io CSV Format)
```typescript
interface ApolloLeadData {
  industry: string;                    // "medical practice", "hospital & health care"
  first_name: string;                  // Contact's first name
  last_name: string;                   // Contact's last name
  name: string;                        // Full contact name
  organization_phone: string;          // Business phone number (crucial for matching)
  personal_email: string;              // Personal email (usually @gmail, @yahoo)
  email: string;                       // Business email (primary source for domain)
  estimated_num_employees: number;     // Business size indicator
  title: string;                       // "Owner", "Founder", "CEO", "Practice Manager"
  city: string;                        // Business city
  organization_name: string;           // Primary business name for matching
  organization_market_cap: number;     // Market cap if available
  organization_annual_revenue: number; // Revenue data
  organization_country: string;        // "United States"
  organization_postal_code: string;    // ZIP code for geographic validation
  organization_state: string;          // State for location matching
  seniority: string;                   // "founder", "owner", "manager", "director"
}
```

### Target Accuracy Goals
- **Primary Accuracy**: 90%+ correct matches
- **Coverage Rate**: 95%+ successful data enrichment
- **False Positive Rate**: <5%
- **Processing Speed**: 100-500 leads per hour (depending on complexity)

## Architecture & Tech Stack

### Backend
- **Runtime**: Node.js 18+ with TypeScript 5.0+
- **Framework**: Express.js with proper middleware
- **Database**: SQLite with Prisma ORM
- **Validation**: Zod for runtime type checking
- **HTTP Client**: Axios with retry capabilities
- **Queue System**: Bull Queue with Redis (optional for scaling)
- **Logging**: Winston with structured logging

### Frontend
- **Framework**: React 18+ with TypeScript
- **Build Tool**: Vite for fast development
- **State Management**: Zustand or React Query
- **UI Components**: Headless UI or Radix UI
- **Styling**: Tailwind CSS
- **File Upload**: React Dropzone

### Development Tools
- **Linting**: ESLint with TypeScript rules
- **Formatting**: Prettier
- **Testing**: Jest + React Testing Library
- **Type Checking**: TypeScript strict mode
- **Git Hooks**: Husky for pre-commit validation

## Ultra-High Accuracy Matching System

### Multi-Factor Matching Strategy

#### 1. Phone Number Cross-Referencing (Confidence Weight: 40%)
```typescript
interface PhoneMatchStrategy {
  useOrganizationPhone: boolean;        // Primary source: organization_phone from CSV
  extractPhoneFromWebsite: boolean;     // Secondary source: website scraping
  normalizePhoneFormat: boolean;        // +1-555-123-4567 → 5551234567
  validateUSPhoneNumbers: boolean;
  crossReferenceWithListings: boolean;
  handleTollFreeNumbers: boolean;       // Many medical practices use 800 numbers
}
```

**Implementation Details:**
- Primary source: `organization_phone` from Apollo CSV data
- Secondary source: Extract phone numbers from business websites using regex patterns
- Normalize all phone formats to digits-only for comparison (handle +1, parentheses, hyphens)
- Priority matching: exact phone match = 40% confidence boost
- Handle toll-free numbers common in healthcare (800, 888, 877, etc.)
- Validate phone numbers are US-based and currently active

#### 2. Business Category Validation (Confidence Weight: 15%)
```typescript
interface CategoryValidation {
  apolloIndustry: string;              // From CSV: "medical practice", "hospital & health care"
  contactTitle: string;                // From CSV: "Owner", "Founder", "CEO", "Practice Manager"
  googlePlacesCategories: string[];    // Categories from Google Places
  yelpCategories: string[];            // Categories from Yelp
  healthcareCategoryMappings: HealthcareMapping[];
}

interface HealthcareMapping {
  apolloIndustry: string;
  validGoogleCategories: string[];
  validYelpCategories: string[];
  businessNamePatterns: string[];      // "DDS", "MD", "Dental", "Medical", "Clinic"
}
```

**Implementation Details:**
- Use `industry` field from Apollo CSV as primary category source
- Cross-reference with contact `title` (Owner, Founder indicates decision-maker role)
- Healthcare-specific category mappings:
  - "medical practice" → Google: "Medical Clinic", "Doctor", "Physician"
  - "hospital & health care" → Google: "Hospital", "Medical Center", "Clinic"
  - Dental practices → Google: "Dentist", "Dental Clinic"
- Validate business name contains healthcare indicators (MD, DDS, Clinic, Medical, etc.)

#### 3. Website URL Verification (Confidence Weight: 15%)
```typescript
interface WebsiteVerification {
  originalDomain: string;
  listingWebsiteUrl: string;
  domainMatch: 'exact' | 'subdomain' | 'none';
  redirectValidation: boolean;
}
```

**Implementation Details:**
- Extract website URLs from Google Places and Yelp listings
- Compare with original domain from email
- Handle redirects and subdomain variations
- Validate SSL certificates and active status

#### 4. Business Hours Matching (Confidence Weight: 10%)
```typescript
interface HoursMatching {
  websiteHours: BusinessHours;
  listingHours: BusinessHours;
  hoursConfidence: number;
}
```

### Advanced Fuzzy Matching

#### Name Variation Handling
```typescript
interface NameNormalization {
  healthcarePrefixes: string[];           // ["Dr.", "Doctor", "The"]
  healthcareSuffixes: string[];           // ["MD", "DDS", "DMD", "DO", "DPM", "Inc", "LLC", "PC", "PA"]
  medicalSpecialtyAbbreviations: Record<string, string>;
  businessEntityAbbreviations: Record<string, string>; // "& Associates" ↔ "and Associates"
  fuzzyMatchThreshold: number;            // 0.8 for 80% similarity
  handlePersonalNames: boolean;           // Match "Dr. Ajay B. Setya" with "Ajay Setya DDS"
}
```

**Healthcare-Specific Patterns to Handle:**
- "DR. AJAY B. SETYA, DDS" ↔ "Ajay Setya Dental" ↔ "Dr. Ajay Setya"
- "Southern Pain and Spine Specialists" ↔ "Southern Pain & Spine"
- "Practice Exchange" ↔ "Practice Exchange LLC"
- "AlecXander Medical Spa" ↔ "Alexander Medical Spa"
- "Dental Office Compliance" ↔ "Dental Office Compliance LLC"
- "VASCULAR & ENDOVASCULAR INSTITUTE OF MICHIGAN" ↔ "Vascular Institute Michigan"

#### Address Normalization
```typescript
interface AddressNormalization {
  streetAbbreviations: Record<string, string>;
  unitVariations: string[]; // ["Suite", "Ste", "Unit", "Apt"]
  directionAliases: Record<string, string>; // ["N" → "North"]
  zipCodeValidation: boolean;
}
```

### Geographic Intelligence

#### Distance-Based Validation
```typescript
interface GeographicValidation {
  maxDistanceMiles: number; // 5 miles default
  useHaversineFormula: boolean;
  zipCodeBoundaryCheck: boolean;
  stateValidation: boolean;
}
```

#### Multiple Location Detection
```typescript
interface LocationDetection {
  detectChainBusinesses: boolean;
  franchisePatterns: string[];
  locationDisambiguation: boolean;
  primaryLocationIdentification: boolean;
}
```

### Confidence Scoring System

```typescript
interface ConfidenceScore {
  phoneMatch: number;        // 40% weight - 0-40 points
  nameMatch: number;         // 25% weight - 0-25 points  
  addressMatch: number;      // 20% weight - 0-20 points
  websiteMatch: number;      // 15% weight - 0-15 points
  totalScore: number;        // 0-100
  confidenceLevel: 'high' | 'medium' | 'low' | 'manual_review';
}
```

**Confidence Thresholds:**
- **High Confidence**: 85-100 (Auto-accept)
- **Medium Confidence**: 70-84 (Auto-accept with logging)
- **Low Confidence**: 50-69 (Flag for manual review)
- **Manual Review**: <50 (Require human verification)

## Advanced Anti-Detection System

### Human-Like Search Patterns
```typescript
interface SearchBehavior {
  queryVariations: string[];
  searchDelayRange: [number, number]; // [2000, 8000] ms
  scrollSimulation: boolean;
  randomClickPatterns: boolean;
  sessionDuration: number;
}
```

**Implementation Strategies:**
- Vary search queries: "Dr. Smith dentist NYC" vs "Smith dental New York"
- Random delays between requests (2-8 seconds)
- Simulate human scrolling and interaction patterns
- Maintain realistic session durations

### Advanced Session Management
```typescript
interface SessionManagement {
  userAgentRotation: string[];
  browserFingerprinting: boolean;
  cookieJarPersistence: boolean;
  sessionTimeouts: number;
  headerRandomization: boolean;
}
```

**User Agent Pool:**
- Latest Chrome versions across different OS
- Firefox variations
- Safari for macOS/iOS
- Regular updates to maintain freshness

### Session Management & Request Optimization
```typescript
interface SessionManagement {
  cookieJarPersistence: boolean;       // Maintain realistic browser sessions
  sessionTimeouts: number;             // Realistic session durations
  headerRandomization: boolean;        // Vary request headers naturally
  referrerChain: boolean;              // Maintain proper referrer chains
  browserFingerprintConsistency: boolean; // Consistent browser fingerprint per session
}
```

**Implementation Details:**
- Maintain realistic browsing sessions with proper cookie handling
- Simulate natural user behavior patterns
- External VPN (NordVPN) handles IP rotation automatically
- Focus on application-level anti-detection measures

### Rate Limiting Intelligence
```typescript
interface RateLimiting {
  dynamicRateAdjustment: boolean;
  requestsPerMinute: number;
  burstLimits: number;
  exponentialBackoff: boolean;
  circuitBreaker: boolean;
}
```

## Database Schema

### Core Tables
```sql
-- Jobs table for tracking scraping jobs
CREATE TABLE jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    status TEXT CHECK(status IN ('pending', 'in_progress', 'paused', 'completed', 'failed')),
    total_records INTEGER,
    processed_records INTEGER DEFAULT 0,
    successful_matches INTEGER DEFAULT 0,
    failed_matches INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Lead records from Apollo CSV
CREATE TABLE leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER REFERENCES jobs(id),
    
    -- Apollo CSV Fields
    industry TEXT,                          -- "medical practice", "hospital & health care"
    first_name TEXT,
    last_name TEXT,
    name TEXT,                              -- Full contact name
    organization_phone TEXT,                -- Primary phone for matching
    personal_email TEXT,                    -- Usually @gmail, @yahoo (ignored for domain)
    email TEXT,                             -- Business email for domain extraction
    estimated_num_employees INTEGER,
    title TEXT,                             -- "Owner", "Founder", "CEO", "Practice Manager"
    city TEXT,
    organization_name TEXT,                 -- Primary business name for matching
    organization_market_cap INTEGER,
    organization_annual_revenue INTEGER,
    organization_country TEXT,              -- "United States"
    organization_postal_code TEXT,          -- ZIP code
    organization_state TEXT,                -- State
    seniority TEXT,                         -- "founder", "owner", "manager"
    
    -- Derived Fields
    domain TEXT,                            -- Extracted from business email
    website_location JSON,                  -- Location scraped from website
    original_data JSON,                     -- Complete CSV row backup
    
    -- Processing Status
    status TEXT CHECK(status IN ('pending', 'processing', 'completed', 'failed')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Enrichment results
CREATE TABLE enrichments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER REFERENCES leads(id),
    platform TEXT CHECK(platform IN ('google', 'yelp')),
    listing_url TEXT,
    business_name_found TEXT,
    rating REAL,
    review_count INTEGER,
    confidence_score REAL,
    match_factors JSON, -- Details about how match was made
    scraped_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Match validation data
CREATE TABLE match_validations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER REFERENCES leads(id),
    phone_match_score REAL,
    name_match_score REAL,
    address_match_score REAL,
    website_match_score REAL,
    total_confidence REAL,
    validation_details JSON,
    requires_manual_review BOOLEAN DEFAULT FALSE
);
```

### TypeScript Interfaces
```typescript
interface Job {
  id: number;
  filename: string;
  status: 'pending' | 'in_progress' | 'paused' | 'completed' | 'failed';
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  createdAt: Date;
  updatedAt: Date;
}

interface Lead {
  id: number;
  jobId: number;
  
  // Apollo CSV Data (exact structure)
  industry: string;                    // "medical practice", "hospital & health care"
  first_name: string;
  last_name: string;
  name: string;                        // Full contact name
  organization_phone: string;          // Primary phone for matching
  personal_email: string;              // Usually @gmail, @yahoo (ignored)
  email: string;                       // Business email for domain extraction
  estimated_num_employees: number;
  title: string;                       // "Owner", "Founder", "CEO", "Practice Manager"
  city: string;
  organization_name: string;           // Primary business name for matching
  organization_market_cap?: number;
  organization_annual_revenue?: number;
  organization_country: string;        // "United States"
  organization_postal_code?: string;   // ZIP code
  organization_state: string;          // State
  seniority: string;                   // "founder", "owner", "manager"
  
  // Derived fields
  domain: string;                      // Extracted from business email
  websiteLocation?: LocationData;      // Scraped from website
  originalData: ApolloLeadData;        // Complete CSV row backup
  
  // Processing status
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
}

interface Enrichment {
  id: number;
  leadId: number;
  platform: 'google' | 'yelp';
  listingUrl?: string;
  businessNameFound?: string;
  rating?: number;
  reviewCount?: number;
  confidenceScore: number;
  matchFactors: MatchFactors;
  scrapedAt: Date;
}
```

## API Specifications

### REST API Endpoints
```typescript
// Job Management (Simplified)
POST   /api/jobs                    // Upload CSV → Creates job & starts immediately
GET    /api/jobs                    // List all jobs with status
GET    /api/jobs/:id                // Get job details and current progress
POST   /api/jobs/:id/pause          // Pause running job
POST   /api/jobs/:id/resume         // Resume paused job
DELETE /api/jobs/:id                // Delete job and cleanup
GET    /api/jobs/:id/export         // Export enriched results as CSV

// Real-time Progress
GET    /api/jobs/:id/progress       // Get current progress stats
GET    /api/jobs/:id/logs           // Get processing logs and errors
GET    /api/jobs/:id/stats          // Get accuracy and performance metrics

// Configuration (Minimal)
GET    /api/config                  // Get scraping settings (delays, thresholds)
POST   /api/config                  // Update scraping configuration
```

**Simplified Flow:**
- `POST /api/jobs` with CSV file → Job created and processing starts immediately
- No separate "start" endpoint needed - processing begins upon upload
- User can pause/resume if needed, but default is continuous processing

### WebSocket Events
```typescript
// Real-time progress updates
interface ProgressUpdate {
  jobId: number;
  processedRecords: number;
  totalRecords: number;
  currentLead?: string;
  successfulMatches: number;
  failedMatches: number;
  averageConfidence: number;
}

// Error notifications
interface ErrorNotification {
  jobId: number;
  leadId: number;
  errorType: 'scraping_blocked' | 'no_match_found' | 'validation_failed';
  message: string;
  timestamp: Date;
}
```

## Frontend Requirements

### Core Components
```typescript
// Main Upload Interface
interface UploadComponent {
  dragDropZone: boolean;
  csvValidation: boolean;
  columnMapping: boolean;
  previewData: boolean;
}

// Job Dashboard
interface JobDashboard {
  realTimeProgress: boolean;
  pauseResumeControls: boolean;
  accuracyMetrics: boolean;
  errorLogging: boolean;
  exportOptions: boolean;
}

// Results Interface
interface ResultsComponent {
  dataGrid: boolean;
  confidenceIndicators: boolean;
  manualReviewQueue: boolean;
  bulkActions: boolean;
  searchFiltering: boolean;
}
```

### User Experience Features
- **Real-time Progress**: WebSocket-based progress updates
- **Error Handling**: User-friendly error messages with retry options
- **Data Validation**: CSV format validation before processing
- **Export Options**: Original data + enriched columns
- **Manual Review**: Interface for reviewing uncertain matches

## Performance & Quality Requirements

### Performance Targets
- **Processing Speed**: 100-500 leads per hour
- **Memory Usage**: <2GB for 10,000 lead processing
- **CPU Usage**: <80% average during processing
- **Database Size**: Efficient storage with proper indexing
- **Response Time**: API responses <200ms average

### Quality Assurance
```typescript
interface QualityMetrics {
  accuracyRate: number;        // % of correct matches
  coverageRate: number;        // % of leads successfully processed
  falsePositiveRate: number;   // % of incorrect matches
  averageConfidence: number;   // Average confidence score
  manualReviewRate: number;    // % requiring manual review
}
```

### Error Recovery
- **Retry Logic**: Exponential backoff for failed requests
- **Circuit Breaker**: Stop processing if error rate exceeds threshold
- **Fallback Strategies**: Alternative search methods when primary fails
- **Data Integrity**: Ensure no data loss during failures
- **Resume Capability**: Continue from last successful point

## Implementation Phases

### Phase 1: Foundation & Core Setup (Week 1-2)
1. Project setup with TypeScript configurations
2. Database schema implementation with Prisma (Apollo CSV structure)
3. Express server with immediate processing API
4. React frontend with drag-drop upload
5. CSV parsing and validation with Apollo structure

### Phase 2: Core Scraping Engine (Week 3-4)
1. Website location extraction module
2. Google Places scraping with healthcare optimization
3. Yelp scraping with medical business focus
4. Immediate processing workflow (upload → start)
5. Real-time progress tracking via WebSocket

### Phase 3: Ultra-High Accuracy Matching (Week 5-6)
1. Multi-factor matching system (phone, name, address, website)
2. Healthcare-specific confidence scoring
3. Advanced fuzzy matching for medical names
4. Geographic validation with ZIP code boundaries
5. Manual review interface for uncertain matches

### Phase 4: Anti-Detection & Optimization (Week 7-8)
1. User agent rotation and browser fingerprinting
2. Rate limiting with intelligent delays
3. Session management and cookie persistence
4. Request timing randomization
5. Error recovery and retry mechanisms

### Phase 5: Production Polish (Week 9-10)
1. Comprehensive testing with real healthcare data
2. Performance optimization for large CSV files
3. Export functionality with enriched data
4. Error logging and monitoring dashboard
5. Documentation and deployment setup

## Testing Strategy

### Unit Testing
- All utility functions (name matching, address normalization)
- Database operations with test data
- API endpoint validation
- Component rendering and interaction

### Integration Testing
- End-to-end CSV processing
- Scraping pipeline with mock services
- Database transaction integrity
- Frontend-backend communication

### Accuracy Testing
- Curated test dataset with known correct matches
- Benchmark against manual verification results
- A/B testing of different matching strategies
- Performance regression testing

### Load Testing
- Process 1000+ leads simultaneously
- Memory usage monitoring
- Database performance under load
- API response time validation

## Security & Compliance

### Data Protection
- No storage of sensitive personal information
- Secure handling of business data
- Proper data cleanup after processing
- GDPR-compliant data handling

### Anti-Detection Ethics
- Respect robots.txt when reasonable
- Implement reasonable rate limits
- Avoid overwhelming target servers
- Use publicly available data only

### Code Security
- Input validation and sanitization
- SQL injection prevention
- XSS protection in frontend
- Secure API authentication

## Monitoring & Logging

### Application Monitoring
```typescript
interface MonitoringMetrics {
  processingRate: number;
  errorRate: number;
  averageResponseTime: number;
  memoryUsage: number;
  cpuUsage: number;
  blockingRate: number; // Rate of being blocked by sites
}
```

### Logging Strategy
- **Error Logs**: All failures with context
- **Performance Logs**: Timing and resource usage
- **Accuracy Logs**: Match quality metrics
- **Security Logs**: Unusual patterns or blocks

This specification provides a comprehensive blueprint for building an ultra-accurate, production-ready lead enrichment system that prioritizes data quality while maintaining ethical scraping practices.