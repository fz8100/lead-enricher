/**
 * CSV Parser Utility
 * Handles Apollo.io CSV parsing and validation
 */

import Papa from 'papaparse';
import { ApolloLeadData } from '../types';
import { logger } from './logger';

// Expected Apollo CSV column headers (case-insensitive)
const APOLLO_COLUMNS = [
  'industry',
  'first_name',
  'last_name', 
  'name',
  'organization_phone',
  'personal_email',
  'email',
  'estimated_num_employees',
  'title',
  'city',
  'organization_name',
  'organization_market_cap',
  'organization_annual_revenue',
  'organization_country',
  'organization_postal_code',
  'organization_state',
  'seniority',
];

export interface CSVParseResult {
  success: boolean;
  data: ApolloLeadData[];
  errors: string[];
  warnings: string[];
  totalRows: number;
  validRows: number;
}

export interface CSVValidationResult {
  isValid: boolean;
  missingColumns: string[];
  extraColumns: string[];
  totalColumns: number;
  sampleData: Record<string, unknown>;
}

export class CSVParser {
  // Parse Apollo CSV data
  public static async parseApolloCSV(csvContent: string): Promise<CSVParseResult> {
    const result: CSVParseResult = {
      success: false,
      data: [],
      errors: [],
      warnings: [],
      totalRows: 0,
      validRows: 0,
    };

    try {
      // Parse CSV with PapaParse
      const parseResult = Papa.parse(csvContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header: string) => {
          // Normalize header names (lowercase, trim)
          return header.toLowerCase().trim();
        },
        transform: (value: string) => {
          // Clean up cell values
          return value?.trim() || undefined;
        },
      });

      result.totalRows = parseResult.data.length;

      // Check for parsing errors
      if (parseResult.errors.length > 0) {
        result.errors.push(...parseResult.errors.map(err => err.message));
      }

      // Validate CSV structure
      if (parseResult.data.length > 0) {
        const validation = this.validateCSVStructure(parseResult.data[0] as Record<string, unknown>);
        
        if (!validation.isValid) {
          if (validation.missingColumns.length > 0) {
            result.errors.push(`Missing required columns: ${validation.missingColumns.join(', ')}`);
          }
          if (validation.extraColumns.length > 0) {
            result.warnings.push(`Extra columns found: ${validation.extraColumns.join(', ')}`);
          }
        }
      }

      // Process and validate each row
      const validatedData: ApolloLeadData[] = [];

      for (const [index, row] of parseResult.data.entries()) {
        try {
          const leadData = this.validateAndTransformRow(row as Record<string, unknown>, index + 1);
          if (leadData) {
            validatedData.push(leadData);
            result.validRows++;
          }
        } catch (error) {
          result.errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      result.data = validatedData;
      result.success = result.errors.length === 0 && result.validRows > 0;

      logger.info('CSV parsing completed', {
        totalRows: result.totalRows,
        validRows: result.validRows,
        errorCount: result.errors.length,
        warningCount: result.warnings.length,
      });

      return result;

    } catch (error) {
      result.errors.push(`CSV parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      logger.error('CSV parsing error', error);
      return result;
    }
  }

  // Validate CSV structure against Apollo format
  public static validateCSVStructure(sampleRow: Record<string, unknown>): CSVValidationResult {
    const foundColumns = Object.keys(sampleRow).map(col => col.toLowerCase().trim());
    const requiredColumns = ['organization_name', 'email', 'organization_phone', 'city', 'organization_state'];
    
    const missingColumns = requiredColumns.filter(col => !foundColumns.includes(col));
    const extraColumns = foundColumns.filter(col => !APOLLO_COLUMNS.includes(col));

    return {
      isValid: missingColumns.length === 0,
      missingColumns,
      extraColumns,
      totalColumns: foundColumns.length,
      sampleData: sampleRow,
    };
  }

  // Validate and transform individual row
  private static validateAndTransformRow(row: Record<string, unknown>, rowNumber: number): ApolloLeadData | null {
    // Skip completely empty rows
    const hasData = Object.values(row).some(value => value !== undefined && value !== null && value !== '');
    if (!hasData) {
      return null;
    }

    // Validate required fields
    const organizationName = this.getStringValue(row.organization_name);
    const email = this.getStringValue(row.email);
    const organizationPhone = this.getStringValue(row.organization_phone);

    if (!organizationName && !email && !organizationPhone) {
      throw new Error('Missing essential business identifiers (organization_name, email, or organization_phone)');
    }

    // Transform and clean data
    const leadData: ApolloLeadData = {
      industry: this.getStringValue(row.industry),
      first_name: this.getStringValue(row.first_name),
      last_name: this.getStringValue(row.last_name),
      name: this.getStringValue(row.name),
      organization_phone: this.cleanPhoneNumber(organizationPhone),
      personal_email: this.getStringValue(row.personal_email),
      email: this.cleanEmail(email),
      estimated_num_employees: this.getNumberValue(row.estimated_num_employees),
      title: this.getStringValue(row.title),
      city: this.getStringValue(row.city),
      organization_name: organizationName,
      organization_market_cap: this.getNumberValue(row.organization_market_cap),
      organization_annual_revenue: this.getNumberValue(row.organization_annual_revenue),
      organization_country: this.getStringValue(row.organization_country) || 'United States',
      organization_postal_code: this.getStringValue(row.organization_postal_code),
      organization_state: this.getStringValue(row.organization_state),
      seniority: this.getStringValue(row.seniority),
    };

    return leadData;
  }

  // Utility functions for data transformation
  private static getStringValue(value: unknown): string | undefined {
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
    return undefined;
  }

  private static getNumberValue(value: unknown): number | undefined {
    if (typeof value === 'number' && !isNaN(value)) {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = parseFloat(value.replace(/[,$]/g, ''));
      return !isNaN(parsed) ? parsed : undefined;
    }
    return undefined;
  }

  private static cleanPhoneNumber(phone: string | undefined): string | undefined {
    if (!phone) return undefined;
    
    // Remove all non-digit characters except + at the start
    const cleaned = phone.replace(/[^\d+]/g, '');
    
    // Validate US phone numbers
    if (cleaned.match(/^\+?1?[0-9]{10}$/)) {
      return cleaned;
    }
    
    return phone; // Return original if doesn't match expected format
  }

  private static cleanEmail(email: string | undefined): string | undefined {
    if (!email) return undefined;
    
    const cleaned = email.toLowerCase().trim();
    
    // Basic email validation
    if (cleaned.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      return cleaned;
    }
    
    return email; // Return original if invalid
  }
}