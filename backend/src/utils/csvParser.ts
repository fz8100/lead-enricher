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
  // Parse Apollo CSV data with enhanced error handling and validation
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
      // Validate CSV content before parsing
      if (!csvContent || csvContent.trim().length === 0) {
        result.errors.push('CSV content is empty or invalid');
        return result;
      }

      // Check for minimum content requirements
      if (csvContent.length < 100) {
        result.warnings.push('CSV content appears very short, please verify file integrity');
      }

      // Parse CSV with PapaParse with enhanced configuration
      const parseResult = Papa.parse<Record<string, unknown>>(csvContent, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false, // Keep all as strings for better control
        transformHeader: (header: string) => {
          // Normalize header names (lowercase, trim, handle special chars)
          return header.toLowerCase().trim().replace(/[^\w_]/g, '_');
        },
        transform: (value: string) => {
          // Clean up cell values with better handling
          if (!value || typeof value !== 'string') return undefined;
          
          const cleaned = value.trim();
          
          // Handle common CSV artifacts
          if (cleaned === 'NULL' || cleaned === 'null' || cleaned === 'N/A' || cleaned === '') {
            return undefined;
          }
          
          return cleaned;
        }
      });

      result.totalRows = parseResult.data.length;
      
      logger.debug('CSV parsing completed', {
        totalRows: parseResult.data.length,
        errors: parseResult.errors.length,
        fields: parseResult.meta.fields?.length || 0
      });

      // Enhanced error handling
      if (parseResult.errors && parseResult.errors.length > 0) {
        const criticalErrors = parseResult.errors.filter((err: Papa.ParseError) => 
          err.type === 'Quotes' || err.type === 'FieldMismatch'
        );
        
        if (criticalErrors.length > 0) {
          result.errors.push(...criticalErrors.map((err: Papa.ParseError) => 
            `Row ${(err.row || 0) + 1}: ${err.message} (${err.type})`
          ));
        } else {
          // Non-critical errors become warnings
          result.warnings.push(...parseResult.errors.map((err: Papa.ParseError) => 
            `Row ${(err.row || 0) + 1}: ${err.message}`
          ));
        }
      }

      // Check if we have any data after parsing
      if (!parseResult.data || parseResult.data.length === 0) {
        result.errors.push('No data rows found in CSV file');
        return result;
      }

      // Check for parsing errors
      if (parseResult.errors && parseResult.errors.length > 0) {
        result.errors.push(...parseResult.errors.map((err: Papa.ParseError) => err.message));
      }

      // Validate CSV structure
      if (parseResult.data.length > 0) {
        const validation = this.validateCSVStructure(parseResult.data[0]);
        
        if (!validation.isValid) {
          if (validation.missingColumns.length > 0) {
            result.errors.push(`Missing required columns: ${validation.missingColumns.join(', ')}`);
          }
          if (validation.extraColumns.length > 0) {
            result.warnings.push(`Extra columns found: ${validation.extraColumns.join(', ')}`);
          }
        }
      }

      // Process and validate each row with detailed error tracking
      const validatedData: ApolloLeadData[] = [];
      const processedRows = new Set<string>(); // Track duplicates
      let skippedDuplicates = 0;
      let processedCount = 0;

      for (const [index, row] of parseResult.data.entries()) {
        processedCount++;
        
        // Progress logging for large files
        if (processedCount % 100 === 0) {
          logger.debug(`Processing row ${processedCount} of ${parseResult.data.length}`);
        }

        try {
          const rowData = row as Record<string, unknown>;
          
          // Check for duplicate rows (based on key fields)
          const rowKey = this.generateRowKey(rowData);
          if (rowKey && processedRows.has(rowKey)) {
            skippedDuplicates++;
            result.warnings.push(`Row ${index + 1}: Duplicate row detected, skipped`);
            continue;
          }
          
          const leadData = this.validateAndTransformRow(rowData, index + 1);
          if (leadData) {
            validatedData.push(leadData);
            result.validRows++;
            
            if (rowKey) {
              processedRows.add(rowKey);
            }
          } else {
            result.warnings.push(`Row ${index + 1}: Row contains no valid data, skipped`);
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown validation error';
          result.errors.push(`Row ${index + 1}: ${errorMessage}`);
          
          logger.debug('Row validation error', {
            rowIndex: index + 1,
            error: errorMessage,
            rowData: JSON.stringify(row).substring(0, 200)
          });
        }
      }

      if (skippedDuplicates > 0) {
        result.warnings.push(`Skipped ${skippedDuplicates} duplicate rows`);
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
  private static validateAndTransformRow(row: Record<string, unknown>, _rowNumber: number): ApolloLeadData | null {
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
    
    // Basic email validation with enhanced pattern
    if (cleaned.match(/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/)) {
      return cleaned;
    }
    
    return email; // Return original if invalid
  }

  /**
   * Generate a unique key for duplicate detection
   */
  private static generateRowKey(row: Record<string, unknown>): string | null {
    // Use combination of organization name, email, and phone for uniqueness
    const orgName = this.getStringValue(row.organization_name);
    const email = this.getStringValue(row.email);
    const phone = this.getStringValue(row.organization_phone);
    
    if (!orgName && !email && !phone) {
      return null; // Can't generate meaningful key
    }
    
    // Create normalized key
    const keyParts = [
      orgName?.toLowerCase().trim(),
      email?.toLowerCase().trim(),
      phone?.replace(/\D/g, '') // Remove non-digits from phone
    ].filter(Boolean);
    
    return keyParts.join('|');
  }

  /**
   * Streaming CSV parser for large files
   */
  public static async parseApolloCSVStream(
    csvContent: string, 
    onProgress?: (processed: number, total?: number) => void,
    onValidRow?: (leadData: ApolloLeadData, rowIndex: number) => void
  ): Promise<CSVParseResult> {
    return new Promise((resolve, reject) => {
      const result: CSVParseResult = {
        success: false,
        data: [],
        errors: [],
        warnings: [],
        totalRows: 0,
        validRows: 0,
      };

      let processedRows = 0;
      const processedRowKeys = new Set<string>();
      let skippedDuplicates = 0;

      Papa.parse<Record<string, unknown>>(csvContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header: string) => {
          return header.toLowerCase().trim().replace(/[^\w_]/g, '_');
        },
        transform: (value: string) => {
          if (!value || typeof value !== 'string') return undefined;
          const cleaned = value.trim();
          return cleaned === 'NULL' || cleaned === 'null' || cleaned === 'N/A' || cleaned === '' ? undefined : cleaned;
        },
        step: (stepResult: Papa.ParseStepResult<Record<string, unknown>>, _parser: Papa.Parser) => {
          processedRows++;
          
          if (onProgress) {
            onProgress(processedRows);
          }

          try {
            const rowData = stepResult.data as Record<string, unknown>;
            
            // Check for duplicates
            const rowKey = this.generateRowKey(rowData);
            if (rowKey && processedRowKeys.has(rowKey)) {
              skippedDuplicates++;
              result.warnings.push(`Row ${processedRows}: Duplicate row detected, skipped`);
              return;
            }

            const leadData = this.validateAndTransformRow(rowData, processedRows);
            if (leadData) {
              result.data.push(leadData);
              result.validRows++;
              
              if (rowKey) {
                processedRowKeys.add(rowKey);
              }

              if (onValidRow) {
                onValidRow(leadData, processedRows);
              }
            }

          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown validation error';
            result.errors.push(`Row ${processedRows}: ${errorMessage}`);
          }
        },
        complete: () => {
          result.totalRows = processedRows;
          result.success = result.errors.length === 0 && result.validRows > 0;
          
          if (skippedDuplicates > 0) {
            result.warnings.push(`Skipped ${skippedDuplicates} duplicate rows`);
          }

          logger.info('Streaming CSV parsing completed', {
            totalRows: result.totalRows,
            validRows: result.validRows,
            errorCount: result.errors.length,
            warningCount: result.warnings.length,
            skippedDuplicates
          });

          resolve(result);
        },
        error: (error: Error) => {
          logger.error('Streaming CSV parsing failed', error);
          reject(error);
        }
      });
    });
  }

  /**
   * Validate CSV file size and format before processing
   */
  public static validateCSVFile(content: string): {
    isValid: boolean;
    fileSize: number;
    estimatedRows: number;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    const fileSize = new Blob([content]).size;
    
    // Estimate row count
    const lineCount = content.split('\n').length;
    const estimatedRows = Math.max(0, lineCount - 1); // Subtract header row

    // File size validation
    if (fileSize > 50 * 1024 * 1024) { // 50MB
      issues.push('File size exceeds recommended limit of 50MB');
      recommendations.push('Consider splitting the file into smaller chunks');
    }

    // Row count validation
    if (estimatedRows > 50000) {
      recommendations.push('Large file detected - consider using streaming parser for better performance');
    }

    // Content validation
    if (!content.includes(',') && !content.includes('\t')) {
      issues.push('File does not appear to be a valid CSV (no delimiters found)');
    }

    // Check for common CSV issues
    const quoteCount = (content.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) {
      issues.push('Unmatched quotes detected - this may cause parsing errors');
    }

    // Check for required headers
    const firstLine = content.split('\n')[0]?.toLowerCase() || '';
    const requiredHeaders = ['organization_name', 'email'];
    const missingHeaders = requiredHeaders.filter(header => 
      !firstLine.includes(header.replace('_', ' ')) && !firstLine.includes(header)
    );

    if (missingHeaders.length > 0) {
      issues.push(`Missing recommended headers: ${missingHeaders.join(', ')}`);
      recommendations.push('Ensure your CSV includes organization_name and email columns');
    }

    return {
      isValid: issues.length === 0,
      fileSize,
      estimatedRows,
      issues,
      recommendations
    };
  }
}