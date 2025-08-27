/**
 * Healthcare-specific patterns and constants for accurate medical practice matching
 * Handles doctor names, practice types, medical specialties, and business entities
 */

import { HealthcareMatchingPatterns } from '../types/matching.types';

// Medical titles and credentials
export const MEDICAL_TITLES = [
  'Dr.', 'Dr', 'Doctor', 'MD', 'DO', 'DDS', 'DMD', 'DPM', 'OD', 'PharmD',
  'DVM', 'DC', 'ND', 'PT', 'DPT', 'RN', 'NP', 'PA', 'CRNA', 'CNM'
];

// Medical specialties and their variations
export const MEDICAL_SPECIALTIES: Record<string, string[]> = {
  'Cardiology': ['Cardio', 'Heart', 'Cardiac', 'Cardiovascular'],
  'Orthopedic': ['Ortho', 'Orthopedics', 'Bone', 'Joint', 'Sports Medicine'],
  'Dermatology': ['Derm', 'Skin', 'Dermatologic'],
  'Ophthalmology': ['Eye', 'Vision', 'Ophthalmic', 'Optometry'],
  'Pediatrics': ['Pediatric', 'Children', 'Kids', 'Child'],
  'Obstetrics': ['OB', 'OBGYN', 'OB/GYN', 'Women\'s Health', 'Pregnancy'],
  'Gynecology': ['Gyn', 'OBGYN', 'OB/GYN', 'Women\'s Health'],
  'Neurology': ['Neuro', 'Brain', 'Neurologic'],
  'Psychiatry': ['Psych', 'Mental Health', 'Behavioral Health'],
  'Radiology': ['Imaging', 'X-Ray', 'MRI', 'CT'],
  'Anesthesiology': ['Anesthesia', 'Pain Management'],
  'Gastroenterology': ['Gastro', 'GI', 'Digestive'],
  'Urology': ['Urologic', 'Kidney', 'Bladder'],
  'Oncology': ['Cancer', 'Tumor', 'Oncologic'],
  'Endocrinology': ['Endocrine', 'Diabetes', 'Hormone'],
  'Rheumatology': ['Rheumatic', 'Arthritis', 'Autoimmune'],
  'Pulmonology': ['Lung', 'Respiratory', 'Pulmonary'],
  'Nephrology': ['Kidney', 'Renal', 'Dialysis'],
  'Hematology': ['Blood', 'Hematologic'],
  'Infectious Disease': ['ID', 'Infection', 'Infectious'],
  'Emergency Medicine': ['ER', 'Emergency', 'Urgent Care'],
  'Family Medicine': ['Family Practice', 'Primary Care', 'General Practice'],
  'Internal Medicine': ['Internal', 'Internist'],
  'Pathology': ['Path', 'Lab', 'Laboratory'],
  'Physical Medicine': ['PM&R', 'Rehabilitation', 'Rehab'],
  'Plastic Surgery': ['Plastic', 'Cosmetic', 'Reconstructive'],
  'General Surgery': ['Surgery', 'Surgical']
};

// Business entity suffixes common in healthcare
export const BUSINESS_ENTITY_SUFFIXES = [
  'Inc', 'Inc.', 'Incorporated',
  'LLC', 'L.L.C.', 'Limited Liability Company',
  'PC', 'P.C.', 'Professional Corporation',
  'PA', 'P.A.', 'Professional Association',
  'Associates', 'Assoc', 'Assoc.',
  'Group', 'Medical Group', 'Dental Group',
  'Practice', 'Medical Practice', 'Dental Practice',
  'Clinic', 'Medical Clinic', 'Dental Clinic',
  'Center', 'Medical Center', 'Health Center',
  'Institute', 'Medical Institute',
  'Foundation', 'Medical Foundation',
  'Partners', 'Partnership',
  'LLP', 'L.L.P.', 'Limited Liability Partnership',
  'PLLC', 'P.L.L.C.', 'Professional Limited Liability Company'
];

// Common medical terms for context matching
export const COMMON_MEDICAL_TERMS = [
  'Medical', 'Dental', 'Health', 'Healthcare', 'Clinic', 'Practice',
  'Center', 'Institute', 'Hospital', 'Surgical', 'Surgery',
  'Wellness', 'Care', 'Treatment', 'Therapy', 'Rehabilitation',
  'Diagnostic', 'Imaging', 'Laboratory', 'Pharmacy', 'Urgent',
  'Emergency', 'Family', 'Primary', 'Specialty', 'Comprehensive',
  'Advanced', 'Modern', 'Progressive', 'Excellence', 'Premier',
  'Regional', 'Community', 'Integrated', 'Complete', 'Total'
];

// Practice types for categorization
export const PRACTICE_TYPES = [
  'Dental', 'Medical', 'Vision', 'Eye Care', 'Chiropractic',
  'Physical Therapy', 'Mental Health', 'Veterinary', 'Pharmacy',
  'Urgent Care', 'Walk-in Clinic', 'Specialty Clinic',
  'Surgery Center', 'Imaging Center', 'Laboratory',
  'Rehabilitation', 'Pain Management', 'Weight Loss',
  'Cosmetic', 'Aesthetic', 'Anti-Aging', 'Wellness',
  'Integrative Medicine', 'Alternative Medicine'
];

// Common name variations in healthcare businesses
export const NAME_VARIATIONS: Record<string, string[]> = {
  'Alexander': ['Alex', 'Alec', 'AlecXander'],
  'Michael': ['Mike', 'Mick', 'Mickey'],
  'Robert': ['Rob', 'Bob', 'Bobby'],
  'William': ['Will', 'Bill', 'Billy'],
  'James': ['Jim', 'Jimmy', 'Jamie'],
  'John': ['Jon', 'Johnny'],
  'David': ['Dave', 'Davey'],
  'Richard': ['Rick', 'Dick', 'Rich'],
  'Thomas': ['Tom', 'Tommy'],
  'Christopher': ['Chris', 'Christie'],
  'Matthew': ['Matt', 'Matty'],
  'Anthony': ['Tony', 'Ant'],
  'Joseph': ['Joe', 'Joey'],
  'Daniel': ['Dan', 'Danny'],
  'Charles': ['Chuck', 'Charlie'],
  'Mark': ['Marc'],
  'Donald': ['Don', 'Donny'],
  'Steven': ['Steve', 'Stevie'],
  'Paul': ['Paulie'],
  'Andrew': ['Andy', 'Drew'],
  'Joshua': ['Josh'],
  'Kenneth': ['Ken', 'Kenny'],
  'Kevin': ['Kev'],
  'Brian': ['Bryan'],
  'Edward': ['Ed', 'Eddie', 'Ted'],
  'Ronald': ['Ron', 'Ronny'],
  'Timothy': ['Tim', 'Timmy'],
  'Jason': ['Jay'],
  'Jeffrey': ['Jeff', 'Jeffery'],
  'Ryan': ['Ry'],
  'Jacob': ['Jake', 'Jack'],
  'Gary': ['Garry'],
  'Nicholas': ['Nick', 'Nicky'],
  'Eric': ['Erik'],
  'Jonathan': ['Jon', 'Johnny'],
  'Stephen': ['Steve', 'Stevie'],
  'Larry': ['Lawrence'],
  'Justin': ['Just'],
  'Scott': ['Scotty'],
  'Brandon': ['Brand'],
  'Benjamin': ['Ben', 'Benny'],
  'Samuel': ['Sam', 'Sammy'],
  'Frank': ['Franky'],
  'Dennis': ['Den', 'Denny'],
  'Jerry': ['Gerald'],
  'Tyler': ['Ty'],
  'Aaron': ['Aron'],
  'Jose': ['Joseph'],
  'Henry': ['Hank', 'Harry'],
  'Adam': ['Ad'],
  'Douglas': ['Doug'],
  'Nathan': ['Nate', 'Nat'],
  'Peter': ['Pete'],
  'Zachary': ['Zach', 'Zack'],
  'Kyle': ['Ky'],
  'Walter': ['Walt'],
  'Harold': ['Harry', 'Hal']
};

// Word replacements for normalization
export const WORD_REPLACEMENTS: Record<string, string> = {
  // Ampersand variations
  'and': '&',
  '&': 'and',
  'AND': '&',
  
  // Common misspellings
  'Centre': 'Center',
  'Speciality': 'Specialty',
  'Paediatric': 'Pediatric',
  'Orthopaedic': 'Orthopedic',
  
  // Abbreviation expansions
  'Prof': 'Professional',
  'Assoc': 'Associates',
  'Grp': 'Group',
  'Ctr': 'Center',
  'Svc': 'Service',
  'Svcs': 'Services',
  'Mgmt': 'Management',
  'Corp': 'Corporation',
  'Co': 'Company',
  'Ltd': 'Limited',
  
  // Medical term variations
  'Rehab': 'Rehabilitation',
  'Psych': 'Psychology',
  'Neuro': 'Neurology',
  'Cardio': 'Cardiology',
  'Ortho': 'Orthopedic',
  'Derm': 'Dermatology',
  'Peds': 'Pediatrics',
  'OB': 'Obstetrics',
  'GYN': 'Gynecology',
  'ENT': 'Ear Nose Throat',
  'GI': 'Gastroenterology',
  'ER': 'Emergency Room',
  'ICU': 'Intensive Care',
  'OR': 'Operating Room',
  'Surg': 'Surgery',
  'Med': 'Medical'
};

// Stop words to ignore during matching
export const STOP_WORDS = [
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'up', 'about', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'between', 'among', 'under', 'over'
];

// Common healthcare business name patterns
export const HEALTHCARE_NAME_PATTERNS = [
  // Doctor name patterns
  /^Dr\.?\s+([A-Z][a-z]+\s*)+,?\s*(MD|DO|DDS|DMD|DPM|OD)?$/i,
  /^([A-Z][a-z]+\s*)+,?\s*(MD|DO|DDS|DMD|DPM|OD|Dr\.?)$/i,
  
  // Practice name patterns
  /^(.+\s+)?(Medical|Dental|Vision|Eye)\s+(Practice|Clinic|Center|Group|Associates)$/i,
  /^(.+\s+)?(Family|Primary|Urgent|Emergency)\s+(Care|Medicine|Clinic)$/i,
  /^(.+\s+)?(Specialty|Surgical|Pain)\s+(Center|Clinic|Institute)$/i,
  
  // Geographic + specialty patterns
  /^(North|South|East|West|Central|Metro|Greater)\s+(.+\s+)?(Medical|Dental|Health)\s+(Center|Clinic|Group)$/i,
  /^(.+\s+)(Regional|Community|County)\s+(Medical|Health)\s+(Center|System)$/i,
  
  // Specialty practice patterns
  /^(.+\s+)?(Cardiology|Orthopedic|Dermatology|Pediatric|OB\/GYN)\s+(Associates|Group|Specialists|Center)$/i,
  /^(.+\s+)?(Heart|Spine|Joint|Skin|Women's|Children's)\s+(Care|Center|Clinic|Specialists)$/i
];

/**
 * Creates a comprehensive healthcare matching patterns object
 */
export function createHealthcarePatterns(): HealthcareMatchingPatterns {
  return {
    medicalTitles: MEDICAL_TITLES,
    medicalSpecialties: Object.keys(MEDICAL_SPECIALTIES).reduce((acc, specialty) => {
      MEDICAL_SPECIALTIES[specialty].forEach(variation => {
        acc[variation.toLowerCase()] = specialty;
      });
      acc[specialty.toLowerCase()] = specialty;
      return acc;
    }, {} as Record<string, string>),
    businessEntitySuffixes: BUSINESS_ENTITY_SUFFIXES,
    commonMedicalTerms: COMMON_MEDICAL_TERMS,
    nameVariations: NAME_VARIATIONS,
    practiceTypes: PRACTICE_TYPES
  };
}

/**
 * Normalizes a healthcare business name for matching
 */
export function normalizeHealthcareName(name: string): string {
  if (!name) return '';
  
  let normalized = name.trim();
  
  // Remove extra whitespace
  normalized = normalized.replace(/\s+/g, ' ');
  
  // Apply word replacements
  Object.entries(WORD_REPLACEMENTS).forEach(([from, to]) => {
    const regex = new RegExp(`\\b${from}\\b`, 'gi');
    normalized = normalized.replace(regex, to);
  });
  
  // Normalize medical titles
  MEDICAL_TITLES.forEach(title => {
    const regex = new RegExp(`\\b${title.replace('.', '\\.')}\\b`, 'gi');
    normalized = normalized.replace(regex, 'Dr.');
  });
  
  // Remove business entity suffixes for core name comparison
  const suffixPattern = BUSINESS_ENTITY_SUFFIXES
    .map(suffix => suffix.replace('.', '\\.'))
    .join('|');
  const suffixRegex = new RegExp(`\\b(${suffixPattern})\\b\\.?$`, 'gi');
  normalized = normalized.replace(suffixRegex, '').trim();
  
  // Normalize punctuation
  normalized = normalized.replace(/[.,;:!?]/g, '');
  normalized = normalized.replace(/'/g, '');
  normalized = normalized.replace(/"/g, '');
  
  return normalized;
}

/**
 * Extracts doctor name from a business name
 */
export function extractDoctorName(businessName: string): string | null {
  if (!businessName) return null;
  
  const patterns = [
    // "Dr. John Smith" or "John Smith, MD"
    /(?:Dr\.?\s+)?([A-Z][a-z]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-z]+)(?:,?\s*(?:MD|DO|DDS|DMD|DPM|OD))?/i,
    // "John Smith DDS" or "Smith Dental"
    /([A-Z][a-z]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-z]+)(?:\s+(?:MD|DO|DDS|DMD|DPM|OD|Dental|Medical))?/i
  ];
  
  for (const pattern of patterns) {
    const match = businessName.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }
  
  return null;
}

/**
 * Determines if a business name follows healthcare patterns
 */
export function isHealthcareBusiness(businessName: string): boolean {
  if (!businessName) return false;
  
  const name = businessName.toLowerCase();
  
  // Check for medical titles
  if (MEDICAL_TITLES.some(title => name.includes(title.toLowerCase()))) {
    return true;
  }
  
  // Check for common medical terms
  if (COMMON_MEDICAL_TERMS.some(term => name.includes(term.toLowerCase()))) {
    return true;
  }
  
  // Check for medical specialties
  if (Object.values(MEDICAL_SPECIALTIES).flat().some(specialty => 
    name.includes(specialty.toLowerCase()))) {
    return true;
  }
  
  // Check for practice types
  if (PRACTICE_TYPES.some(type => name.includes(type.toLowerCase()))) {
    return true;
  }
  
  return false;
}

/**
 * Generates name variations for a healthcare business
 */
export function generateNameVariations(businessName: string): string[] {
  if (!businessName) return [];
  
  const variations = new Set<string>([businessName]);
  
  // Add normalized version
  variations.add(normalizeHealthcareName(businessName));
  
  // Add version without business suffixes
  const withoutSuffixes = businessName.replace(
    new RegExp(`\\b(${BUSINESS_ENTITY_SUFFIXES.join('|').replace(/\./g, '\\.')})\\b\\.?$`, 'gi'),
    ''
  ).trim();
  if (withoutSuffixes !== businessName) {
    variations.add(withoutSuffixes);
  }
  
  // Add version with common name variations
  const nameWithVariations = businessName;
  Object.entries(NAME_VARIATIONS).forEach(([fullName, nicknames]) => {
    nicknames.forEach(nickname => {
      if (nameWithVariations.includes(nickname)) {
        variations.add(nameWithVariations.replace(nickname, fullName));
      }
      if (nameWithVariations.includes(fullName)) {
        variations.add(nameWithVariations.replace(fullName, nickname));
      }
    });
  });
  
  // Add version with expanded abbreviations
  let expandedName = businessName;
  Object.entries(WORD_REPLACEMENTS).forEach(([abbrev, full]) => {
    const regex = new RegExp(`\\b${abbrev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    expandedName = expandedName.replace(regex, full);
  });
  if (expandedName !== businessName) {
    variations.add(expandedName);
  }
  
  // Remove empty variations and trim
  return Array.from(variations)
    .map(v => v.trim())
    .filter(v => v.length > 0);
}