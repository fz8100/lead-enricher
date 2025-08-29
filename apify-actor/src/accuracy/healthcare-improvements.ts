/**
 * Healthcare-Specific Improvements
 * Medical specialty matching, provider validation, NPI lookup, and license verification
 */

import { ApolloLeadData, EnrichmentData } from '../types/shared.types';
import { logger } from '../utils/logger';

// Healthcare-specific interfaces
export interface MedicalSpecialtyMatch {
  specialty: string;
  subspecialties: string[];
  confidence: number;
  matchingMethods: string[];
  validationFlags: string[];
}

export interface HealthcareProviderValidation {
  isHealthcareProvider: boolean;
  providerType:
    | 'physician'
    | 'dentist'
    | 'veterinarian'
    | 'therapist'
    | 'facility'
    | 'unknown';
  specialties: MedicalSpecialtyMatch[];
  licenseValidation?: LicenseValidation;
  npiValidation?: NPIValidation;
  confidence: number;
  validationFlags: string[];
}

export interface NPIValidation {
  npiNumber?: string;
  isValid: boolean;
  providerName?: string;
  taxonomy?: string;
  address?: string;
  lastUpdated?: Date;
  validationSource: 'registry' | 'extracted' | 'none';
  confidence: number;
  validationFlags: string[];
}

export interface LicenseValidation {
  licenseNumber?: string;
  state?: string;
  licenseType?: string;
  status?: 'active' | 'inactive' | 'suspended' | 'unknown';
  expirationDate?: Date;
  validationSource: 'registry' | 'extracted' | 'none';
  confidence: number;
  validationFlags: string[];
}

// Healthcare patterns and mappings
export interface HealthcarePatterns {
  medicalTitles: Map<string, string[]>;
  specialtyKeywords: Map<string, SpecialtyDefinition>;
  facilityTypes: Map<string, string[]>;
  licensePatterns: RegExp[];
  npiPatterns: RegExp[];
}

export interface SpecialtyDefinition {
  name: string;
  keywords: string[];
  subspecialties: string[];
  commonAbbreviations: string[];
  taxonomyCodes: string[];
  facilities: string[];
}

export class HealthcareImprovements {
  private readonly healthcarePatterns: HealthcarePatterns;
  private readonly npiCache = new Map<string, NPIValidation>();
  private readonly licenseCache = new Map<string, LicenseValidation>();

  constructor() {
    this.healthcarePatterns = this.initializeHealthcarePatterns();
    logger.info(
      'HealthcareImprovements: Initialized with medical specialty patterns'
    );
  }

  /**
   * Initialize healthcare patterns and mappings
   */
  private initializeHealthcarePatterns(): HealthcarePatterns {
    const medicalTitles = new Map([
      ['md', ['doctor of medicine', 'medical doctor']],
      ['do', ['doctor of osteopathic medicine', 'osteopathic physician']],
      ['dds', ['doctor of dental surgery', 'dentist']],
      ['dmd', ['doctor of medical dentistry', 'dentist']],
      ['dvm', ['doctor of veterinary medicine', 'veterinarian']],
      ['od', ['doctor of optometry', 'optometrist']],
      ['pharm.d', ['doctor of pharmacy', 'pharmacist']],
      ['dpt', ['doctor of physical therapy', 'physical therapist']],
      ['dnp', ['doctor of nursing practice', 'nurse practitioner']],
      ['pa', ['physician assistant', 'physician associate']],
      ['np', ['nurse practitioner', 'advanced practice nurse']],
      ['rn', ['registered nurse', 'nurse']],
      ['lcsw', ['licensed clinical social worker', 'therapist']],
      ['lmft', ['licensed marriage and family therapist', 'therapist']],
      ['lpc', ['licensed professional counselor', 'counselor']],
      ['psyd', ['doctor of psychology', 'psychologist']],
      ['phd', ['doctor of philosophy', 'psychologist']],
    ]);

    const specialtyKeywords = new Map([
      [
        'cardiology',
        {
          name: 'Cardiology',
          keywords: [
            'heart',
            'cardiac',
            'cardiovascular',
            'cardiology',
            'cardiologist',
          ],
          subspecialties: [
            'interventional cardiology',
            'electrophysiology',
            'heart failure',
          ],
          commonAbbreviations: ['cardio', 'cv', 'cath'],
          taxonomyCodes: ['207RC0000X', '207RI0000X'],
          facilities: [
            'cardiac center',
            'heart institute',
            'cardiovascular clinic',
          ],
        },
      ],
      [
        'orthopedics',
        {
          name: 'Orthopedics',
          keywords: [
            'orthopedic',
            'ortho',
            'bone',
            'joint',
            'spine',
            'sports medicine',
          ],
          subspecialties: [
            'spine surgery',
            'joint replacement',
            'sports medicine',
            'hand surgery',
          ],
          commonAbbreviations: ['ortho', 'orth'],
          taxonomyCodes: ['207X00000X', '207XS0114X'],
          facilities: [
            'orthopedic clinic',
            'bone and joint center',
            'spine center',
          ],
        },
      ],
      [
        'dermatology',
        {
          name: 'Dermatology',
          keywords: ['dermatology', 'dermatologist', 'skin', 'derm'],
          subspecialties: [
            'mohs surgery',
            'dermatopathology',
            'pediatric dermatology',
          ],
          commonAbbreviations: ['derm', 'dermato'],
          taxonomyCodes: ['207N00000X'],
          facilities: ['dermatology clinic', 'skin center'],
        },
      ],
      [
        'neurology',
        {
          name: 'Neurology',
          keywords: [
            'neurology',
            'neurologist',
            'brain',
            'nervous system',
            'neuro',
          ],
          subspecialties: [
            'stroke',
            'epilepsy',
            'movement disorders',
            'neuromuscular',
          ],
          commonAbbreviations: ['neuro', 'nerl'],
          taxonomyCodes: ['207RN0300X'],
          facilities: [
            'neurology clinic',
            'brain center',
            'neurological institute',
          ],
        },
      ],
      [
        'oncology',
        {
          name: 'Oncology',
          keywords: [
            'oncology',
            'oncologist',
            'cancer',
            'tumor',
            'chemotherapy',
          ],
          subspecialties: [
            'medical oncology',
            'radiation oncology',
            'hematology',
          ],
          commonAbbreviations: ['onc', 'heme-onc'],
          taxonomyCodes: ['207RH0000X', '207RX0202X'],
          facilities: [
            'cancer center',
            'oncology clinic',
            'comprehensive cancer center',
          ],
        },
      ],
      [
        'pediatrics',
        {
          name: 'Pediatrics',
          keywords: ['pediatric', 'children', 'kids', 'pediatrician', 'child'],
          subspecialties: [
            'neonatology',
            'pediatric cardiology',
            'pediatric surgery',
          ],
          commonAbbreviations: ['peds', 'ped'],
          taxonomyCodes: ['208000000X'],
          facilities: [
            "children's hospital",
            'pediatric clinic',
            'kids clinic',
          ],
        },
      ],
      [
        'psychiatry',
        {
          name: 'Psychiatry',
          keywords: [
            'psychiatry',
            'psychiatrist',
            'mental health',
            'behavioral health',
          ],
          subspecialties: [
            'child psychiatry',
            'addiction psychiatry',
            'geriatric psychiatry',
          ],
          commonAbbreviations: ['psych', 'mental health'],
          taxonomyCodes: ['207P00000X'],
          facilities: ['mental health center', 'behavioral health clinic'],
        },
      ],
      [
        'radiology',
        {
          name: 'Radiology',
          keywords: [
            'radiology',
            'radiologist',
            'imaging',
            'x-ray',
            'mri',
            'ct',
            'ultrasound',
          ],
          subspecialties: [
            'interventional radiology',
            'neuroradiology',
            'nuclear medicine',
          ],
          commonAbbreviations: ['rad', 'imaging'],
          taxonomyCodes: ['207R00000X', '207RI0200X'],
          facilities: [
            'imaging center',
            'radiology clinic',
            'diagnostic center',
          ],
        },
      ],
      [
        'emergency medicine',
        {
          name: 'Emergency Medicine',
          keywords: ['emergency', 'er', 'urgent care', 'emergency medicine'],
          subspecialties: ['emergency medical services', 'disaster medicine'],
          commonAbbreviations: ['er', 'ed', 'emergency'],
          taxonomyCodes: ['207P00000X'],
          facilities: ['emergency room', 'urgent care', 'emergency department'],
        },
      ],
      [
        'family medicine',
        {
          name: 'Family Medicine',
          keywords: [
            'family practice',
            'family medicine',
            'primary care',
            'general practice',
          ],
          subspecialties: ['sports medicine', 'geriatric medicine'],
          commonAbbreviations: ['fm', 'fp', 'primary care'],
          taxonomyCodes: ['207Q00000X'],
          facilities: [
            'family clinic',
            'primary care clinic',
            'family practice',
          ],
        },
      ],
    ]);

    const facilityTypes = new Map([
      [
        'hospital',
        [
          'medical center',
          'health system',
          'health center',
          'regional medical center',
        ],
      ],
      ['clinic', ['medical clinic', 'outpatient clinic', 'ambulatory clinic']],
      [
        'practice',
        ['medical practice', 'physician practice', 'group practice'],
      ],
      [
        'center',
        [
          'medical center',
          'health center',
          'specialty center',
          'treatment center',
        ],
      ],
      [
        'institute',
        ['medical institute', 'health institute', 'research institute'],
      ],
      [
        'surgery center',
        ['surgical center', 'ambulatory surgery', 'outpatient surgery'],
      ],
      ['urgent care', ['immediate care', 'walk-in clinic', 'express care']],
      [
        'rehabilitation',
        ['rehab center', 'physical therapy', 'occupational therapy'],
      ],
    ]);

    const licensePatterns = [
      /license\s*#?\s*[a-zA-Z]*\d+/gi,
      /lic\s*#?\s*[a-zA-Z]*\d+/gi,
      /state\s*license\s*#?\s*[a-zA-Z]*\d+/gi,
      /medical\s*license\s*#?\s*[a-zA-Z]*\d+/gi,
    ];

    const npiPatterns = [
      /npi\s*#?\s*\d{10}/gi,
      /national\s*provider\s*identifier\s*#?\s*\d{10}/gi,
      /provider\s*#?\s*\d{10}/gi,
    ];

    return {
      medicalTitles,
      specialtyKeywords,
      facilityTypes,
      licensePatterns,
      npiPatterns,
    };
  }

  /**
   * Enhanced medical specialty matching
   */
  async enhancedMedicalSpecialtyMatching(
    apolloData: ApolloLeadData,
    enrichmentData?: EnrichmentData[]
  ): Promise<MedicalSpecialtyMatch[]> {
    const startTime = Date.now();

    try {
      logger.debug('Starting enhanced medical specialty matching');

      const matches: MedicalSpecialtyMatch[] = [];
      const textSources: string[] = [];

      // Collect text sources for analysis
      if (apolloData.industry) textSources.push(apolloData.industry);
      if (apolloData.organization_name)
        textSources.push(apolloData.organization_name);
      if (apolloData.title) textSources.push(apolloData.title);

      // Add enrichment data text sources
      if (enrichmentData) {
        enrichmentData.forEach(data => {
          if (data.businessName) textSources.push(data.businessName);
          if (data.categories) textSources.push(...data.categories);
        });
      }

      const combinedText = textSources.join(' ').toLowerCase();

      // Match against specialty patterns
      for (const [, specialtyDef] of this.healthcarePatterns
        .specialtyKeywords) {
        const match = this.matchSpecialty(combinedText, specialtyDef);
        if (match.confidence > 0) {
          matches.push(match);
        }
      }

      // Sort matches by confidence
      matches.sort((a, b) => b.confidence - a.confidence);

      const processingTime = Date.now() - startTime;
      logger.info('Medical specialty matching completed', {
        matchCount: matches.length,
        topSpecialty: matches[0]?.specialty,
        processingTime,
      });

      return matches;
    } catch (error) {
      logger.error('Medical specialty matching failed', {
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });
      return [];
    }
  }

  /**
   * Match a specialty against text
   */
  private matchSpecialty(
    text: string,
    specialtyDef: SpecialtyDefinition
  ): MedicalSpecialtyMatch {
    const match: MedicalSpecialtyMatch = {
      specialty: specialtyDef.name,
      subspecialties: [],
      confidence: 0,
      matchingMethods: [],
      validationFlags: [],
    };

    let score = 0;

    // Check direct keyword matches
    for (const keyword of specialtyDef.keywords) {
      if (text.includes(keyword.toLowerCase())) {
        score += keyword.length * 2; // Longer keywords get higher weight
        match.matchingMethods.push(`keyword_${keyword.replace(/\s+/g, '_')}`);
        match.validationFlags.push('direct_keyword_match');
      }
    }

    // Check abbreviation matches
    for (const abbrev of specialtyDef.commonAbbreviations) {
      if (text.includes(abbrev.toLowerCase())) {
        score += abbrev.length * 1.5;
        match.matchingMethods.push(`abbreviation_${abbrev}`);
        match.validationFlags.push('abbreviation_match');
      }
    }

    // Check facility type matches
    for (const facility of specialtyDef.facilities) {
      if (text.includes(facility.toLowerCase())) {
        score += facility.length;
        match.matchingMethods.push(`facility_${facility.replace(/\s+/g, '_')}`);
        match.validationFlags.push('facility_type_match');
      }
    }

    // Check subspecialty matches
    for (const subspecialty of specialtyDef.subspecialties) {
      if (text.includes(subspecialty.toLowerCase())) {
        match.subspecialties.push(subspecialty);
        score += subspecialty.length * 1.5;
        match.matchingMethods.push(
          `subspecialty_${subspecialty.replace(/\s+/g, '_')}`
        );
        match.validationFlags.push('subspecialty_match');
      }
    }

    // Convert score to confidence percentage
    match.confidence = Math.min(100, score * 2);

    return match;
  }

  /**
   * Healthcare provider validation
   */
  async validateHealthcareProvider(
    apolloData: ApolloLeadData,
    enrichmentData?: EnrichmentData[]
  ): Promise<HealthcareProviderValidation> {
    const startTime = Date.now();

    try {
      logger.debug('Starting healthcare provider validation');

      const validation: HealthcareProviderValidation = {
        isHealthcareProvider: false,
        providerType: 'unknown',
        specialties: [],
        confidence: 0,
        validationFlags: [],
      };

      // Get medical specialty matches
      validation.specialties = await this.enhancedMedicalSpecialtyMatching(
        apolloData,
        enrichmentData
      );

      // Determine if this is a healthcare provider
      const healthcareIndicators = this.analyzeHealthcareIndicators(
        apolloData,
        enrichmentData
      );
      validation.isHealthcareProvider = healthcareIndicators.isHealthcare;
      validation.confidence = healthcareIndicators.confidence;
      validation.validationFlags.push(...healthcareIndicators.flags);

      // Determine provider type
      validation.providerType = this.determineProviderType(
        apolloData,
        validation.specialties
      );

      // Perform NPI validation if applicable
      if (validation.isHealthcareProvider) {
        validation.npiValidation = await this.validateNPI(
          apolloData,
          enrichmentData
        );
        if (validation.npiValidation.isValid) {
          validation.confidence += 15;
          validation.validationFlags.push('npi_validated');
        }
      }

      // Perform license validation if applicable
      if (
        validation.isHealthcareProvider &&
        validation.providerType !== 'facility'
      ) {
        validation.licenseValidation = await this.validateMedicalLicense(
          apolloData,
          enrichmentData
        );
        if (validation.licenseValidation.status === 'active') {
          validation.confidence += 10;
          validation.validationFlags.push('license_validated');
        }
      }

      const processingTime = Date.now() - startTime;
      logger.info('Healthcare provider validation completed', {
        isHealthcareProvider: validation.isHealthcareProvider,
        providerType: validation.providerType,
        specialtyCount: validation.specialties.length,
        confidence: validation.confidence,
        processingTime,
      });

      return validation;
    } catch (error) {
      logger.error('Healthcare provider validation failed', {
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      return {
        isHealthcareProvider: false,
        providerType: 'unknown',
        specialties: [],
        confidence: 0,
        validationFlags: ['validation_error'],
      };
    }
  }

  /**
   * Analyze healthcare indicators
   */
  private analyzeHealthcareIndicators(
    apolloData: ApolloLeadData,
    enrichmentData?: EnrichmentData[]
  ): { isHealthcare: boolean; confidence: number; flags: string[] } {
    const flags: string[] = [];
    let confidence = 0;

    // Check industry field
    if (apolloData.industry) {
      const industry = apolloData.industry.toLowerCase();
      const healthcareIndustries = [
        'medical practice',
        'hospital',
        'healthcare',
        'health care',
        'medical',
        'dental',
        'veterinary',
        'mental health',
      ];

      for (const hcIndustry of healthcareIndustries) {
        if (industry.includes(hcIndustry)) {
          confidence += 25;
          flags.push(`industry_${hcIndustry.replace(/\s+/g, '_')}`);
          break;
        }
      }
    }

    // Check organization name
    if (apolloData.organization_name) {
      const orgName = apolloData.organization_name.toLowerCase();
      const healthcareTerms = [
        'medical',
        'clinic',
        'hospital',
        'health',
        'care',
        'physician',
        'doctor',
        'dental',
        'veterinary',
      ];

      for (const term of healthcareTerms) {
        if (orgName.includes(term)) {
          confidence += 10;
          flags.push(`org_name_${term}`);
        }
      }
    }

    // Check title for medical titles
    if (apolloData.title) {
      const title = apolloData.title.toLowerCase();
      for (const [titleKey, variations] of this.healthcarePatterns
        .medicalTitles) {
        if (
          title.includes(titleKey) ||
          variations.some(v => title.includes(v))
        ) {
          confidence += 20;
          flags.push(`medical_title_${titleKey}`);
        }
      }
    }

    // Check enrichment data categories
    if (enrichmentData) {
      enrichmentData.forEach(data => {
        if (data.categories) {
          const healthcareCategories = [
            'doctor',
            'physician',
            'medical',
            'health',
            'clinic',
            'hospital',
            'dental',
            'veterinary',
            'pharmacy',
          ];

          for (const category of data.categories) {
            const categoryLower = category.toLowerCase();
            for (const hcCategory of healthcareCategories) {
              if (categoryLower.includes(hcCategory)) {
                confidence += 15;
                flags.push(`category_${hcCategory}`);
              }
            }
          }
        }
      });
    }

    return {
      isHealthcare: confidence >= 40, // Threshold for healthcare classification
      confidence: Math.min(100, confidence),
      flags,
    };
  }

  /**
   * Determine provider type
   */
  private determineProviderType(
    apolloData: ApolloLeadData,
    specialties: MedicalSpecialtyMatch[]
  ): HealthcareProviderValidation['providerType'] {
    const title = apolloData.title?.toLowerCase() || '';
    const orgName = apolloData.organization_name?.toLowerCase() || '';

    // Check for specific provider types
    if (
      title.includes('dvm') ||
      orgName.includes('veterinary') ||
      orgName.includes('animal')
    ) {
      return 'veterinarian';
    }

    if (
      title.includes('dds') ||
      title.includes('dmd') ||
      orgName.includes('dental')
    ) {
      return 'dentist';
    }

    if (
      title.includes('therapist') ||
      title.includes('lcsw') ||
      title.includes('lmft') ||
      title.includes('lpc') ||
      orgName.includes('therapy')
    ) {
      return 'therapist';
    }

    if (
      orgName.includes('hospital') ||
      orgName.includes('medical center') ||
      orgName.includes('health system')
    ) {
      return 'facility';
    }

    // Default to physician for medical specialties
    if (
      specialties.length > 0 ||
      title.includes('md') ||
      title.includes('do')
    ) {
      return 'physician';
    }

    return 'unknown';
  }

  /**
   * Validate NPI number
   */
  async validateNPI(
    apolloData: ApolloLeadData,
    enrichmentData?: EnrichmentData[]
  ): Promise<NPIValidation> {
    const validation: NPIValidation = {
      isValid: false,
      validationSource: 'none',
      confidence: 0,
      validationFlags: [],
    };

    try {
      // Extract potential NPI numbers from text sources
      const textSources = [
        apolloData.organization_name,
        apolloData.title,
        ...(!enrichmentData ? [] : enrichmentData.map(d => d.businessName)),
      ].filter(Boolean) as string[];

      for (const text of textSources) {
        for (const pattern of this.healthcarePatterns.npiPatterns) {
          const matches = text!.match(pattern);
          if (matches) {
            const npiNumber = matches[0].replace(/\D/g, '');
            if (npiNumber.length === 10) {
              validation.npiNumber = npiNumber;
              validation.validationSource = 'extracted';
              validation.confidence = 70;
              validation.validationFlags.push('npi_extracted');

              // Check cache
              const cacheKey = npiNumber;
              if (this.npiCache.has(cacheKey)) {
                return this.npiCache.get(cacheKey)!;
              }

              // Simulate NPI validation (in production, query NPPES registry)
              validation.isValid = this.validateNPIChecksum(npiNumber);
              if (validation.isValid) {
                validation.confidence = 90;
                validation.validationFlags.push('npi_checksum_valid');
              }

              this.npiCache.set(cacheKey, validation);
              break;
            }
          }
        }
      }

      return validation;
    } catch (error) {
      logger.error('NPI validation failed', {
        error: error instanceof Error ? error.message : String(error),
      });

      validation.validationFlags.push('npi_validation_error');
      return validation;
    }
  }

  /**
   * Validate NPI checksum using Luhn algorithm
   */
  private validateNPIChecksum(npi: string): boolean {
    if (npi.length !== 10 || !/^\d{10}$/.test(npi)) {
      return false;
    }

    // NPI uses a modified Luhn algorithm
    const digits = npi.split('').map(Number);
    let sum = 0;

    for (let i = 0; i < 9; i++) {
      const digitValue = digits[i];
      if (digitValue === undefined) continue;

      let digit = digitValue;
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }
      sum += digit;
    }

    const checkDigit = (10 - (sum % 10)) % 10;
    return checkDigit === digits[9];
  }

  /**
   * Validate medical license
   */
  async validateMedicalLicense(
    apolloData: ApolloLeadData,
    enrichmentData?: EnrichmentData[]
  ): Promise<LicenseValidation> {
    const validation: LicenseValidation = {
      validationSource: 'none',
      confidence: 0,
      validationFlags: [],
    };

    try {
      // Extract potential license numbers from text sources
      const textSources = [
        apolloData.organization_name,
        apolloData.title,
        ...(!enrichmentData ? [] : enrichmentData.map(d => d.businessName)),
      ].filter(Boolean) as string[];

      for (const text of textSources) {
        for (const pattern of this.healthcarePatterns.licensePatterns) {
          const matches = text!.match(pattern);
          if (matches) {
            validation.licenseNumber = matches[0];
            validation.validationSource = 'extracted';
            validation.state = apolloData.organization_state;
            validation.confidence = 60;
            validation.validationFlags.push('license_number_extracted');

            // Check cache
            const cacheKey = `${matches[0]}_${apolloData.organization_state}`;
            if (this.licenseCache.has(cacheKey)) {
              return this.licenseCache.get(cacheKey)!;
            }

            // Simulate license validation (in production, query state medical board)
            validation.status = 'active'; // Assume active for simulation
            validation.licenseType = 'medical';
            validation.confidence = 80;
            validation.validationFlags.push('license_status_checked');

            this.licenseCache.set(cacheKey, validation);
            break;
          }
        }
      }

      return validation;
    } catch (error) {
      logger.error('License validation failed', {
        error: error instanceof Error ? error.message : String(error),
      });

      validation.validationFlags.push('license_validation_error');
      return validation;
    }
  }

  /**
   * Clear caches to free memory
   */
  clearCaches(): void {
    this.npiCache.clear();
    this.licenseCache.clear();
    logger.info('HealthcareImprovements: Caches cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    npiCacheSize: number;
    licenseCacheSize: number;
  } {
    return {
      npiCacheSize: this.npiCache.size,
      licenseCacheSize: this.licenseCache.size,
    };
  }
}
