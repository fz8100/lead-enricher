/**
 * Export Formatter
 * Handles CSV, JSON, and Excel export formatting for enrichment results
 */

import Papa from 'papaparse';
import {
  ActorOutput,
  ExportConfiguration,
  FormattingOptions,
  ExportResult,
  ExportStatistics,
} from '../types/actor.types';
import { logger } from '../utils/logger';

export class ExportFormatter {
  private defaultFormattingOptions: FormattingOptions = {
    delimiter: ',',
    quoteStrings: true,
    escapeFormulaInjection: true,
    includeHeaders: true,
    dateFormat: 'iso',
    numberFormat: 'decimal',
    booleanFormat: 'true_false',
  };

  private columnOrder: string[] = [
    // Original Apollo fields
    'organization_name',
    'industry',
    'first_name',
    'last_name',
    'name',
    'title',
    'email',
    'personal_email',
    'organization_phone',
    'city',
    'organization_state',
    'organization_country',
    'organization_postal_code',
    'estimated_num_employees',
    'organization_annual_revenue',
    'organization_market_cap',
    'seniority',

    // Google Places enrichment
    'google_found',
    'google_business_name',
    'google_rating',
    'google_review_count',
    'google_address',
    'google_phone',
    'google_website',
    'google_categories',
    'google_confidence_score',
    'google_listing_url',

    // Yelp enrichment
    'yelp_found',
    'yelp_business_name',
    'yelp_rating',
    'yelp_review_count',
    'yelp_address',
    'yelp_phone',
    'yelp_website',
    'yelp_categories',
    'yelp_confidence_score',
    'yelp_listing_url',

    // Matching metadata
    'overall_confidence_score',
    'match_strategy',
    'requires_manual_review',
    'name_match_score',
    'location_match_score',
    'phone_match_score',
    'website_match_score',
    'category_match_score',

    // Processing metadata
    'processing_status',
    'processing_duration_ms',
    'proxy_cost_usd',
    'processed_at',
  ];

  /**
   * Export data to CSV format
   */
  public async exportToCSV(
    data: ActorOutput[],
    config: ExportConfiguration = {
      includeOriginalData: true,
      includeEnrichmentData: true,
      includeMetadata: true,
      format: 'csv',
    },
    options: Partial<FormattingOptions> = {}
  ): Promise<ExportResult> {
    const startTime = Date.now();
    const formattingOptions = { ...this.defaultFormattingOptions, ...options };

    try {
      logger.info('Starting CSV export', {
        recordCount: data.length,
        config,
        formattingOptions,
      });

      if (data.length === 0) {
        return this.createEmptyExportResult('csv');
      }

      // Transform data for CSV export
      const transformedData = this.transformDataForExport(
        data,
        config,
        formattingOptions
      );

      // Generate CSV content
      const csvContent = Papa.unparse(transformedData, {
        header: formattingOptions.includeHeaders,
        delimiter: formattingOptions.delimiter,
        skipEmptyLines: false,
        quotes: formattingOptions.quoteStrings,
      });

      const result: ExportResult = {
        content: csvContent,
        format: 'csv',
        size: Buffer.byteLength(csvContent, 'utf8'),
        recordCount: data.length,
        columnCount:
          transformedData.length > 0
            ? Object.keys(transformedData[0] ?? {}).length
            : 0,
        exportedAt: new Date().toISOString(),
      };

      logger.info('CSV export completed', {
        ...result,
        processingTime: Date.now() - startTime,
      });

      return result;
    } catch (error) {
      logger.error('CSV export failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        recordCount: data.length,
        processingTime: Date.now() - startTime,
      });
      throw new Error(
        `CSV export failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Export data to JSON format
   */
  public async exportToJSON(
    data: ActorOutput[],
    config: ExportConfiguration = {
      includeOriginalData: true,
      includeEnrichmentData: true,
      includeMetadata: true,
      format: 'json',
    },
    options: Partial<FormattingOptions> = {}
  ): Promise<ExportResult> {
    const startTime = Date.now();

    try {
      logger.info('Starting JSON export', {
        recordCount: data.length,
        config,
      });

      if (data.length === 0) {
        return this.createEmptyExportResult('json');
      }

      // Transform data for JSON export
      const transformedData = this.transformDataForExport(
        data,
        config,
        options
      );

      const jsonContent = JSON.stringify(transformedData, null, 2);

      const result: ExportResult = {
        content: jsonContent,
        format: 'json',
        size: Buffer.byteLength(jsonContent, 'utf8'),
        recordCount: data.length,
        columnCount:
          transformedData.length > 0
            ? Object.keys(transformedData[0] ?? {}).length
            : 0,
        exportedAt: new Date().toISOString(),
      };

      logger.info('JSON export completed', {
        ...result,
        processingTime: Date.now() - startTime,
      });

      return result;
    } catch (error) {
      logger.error('JSON export failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        recordCount: data.length,
        processingTime: Date.now() - startTime,
      });
      throw new Error(
        `JSON export failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Export data to Excel-compatible CSV format
   */
  public async exportToExcel(
    data: ActorOutput[],
    config: ExportConfiguration = {
      includeOriginalData: true,
      includeEnrichmentData: true,
      includeMetadata: true,
      format: 'xlsx',
    },
    options: Partial<FormattingOptions> = {}
  ): Promise<ExportResult> {
    // Excel-specific formatting options
    const excelOptions: FormattingOptions = {
      ...this.defaultFormattingOptions,
      ...options,
      delimiter: ',',
      quoteStrings: true,
      escapeFormulaInjection: true,
      dateFormat: 'iso',
    };

    try {
      logger.info('Starting Excel-compatible export', {
        recordCount: data.length,
        config,
      });

      // Use CSV export with Excel-specific formatting
      const result = await this.exportToCSV(data, config, excelOptions);

      // Add BOM for proper UTF-8 handling in Excel
      const bomContent = '\uFEFF' + result.content;

      return {
        ...result,
        content: bomContent,
        format: 'xlsx',
        size: Buffer.byteLength(bomContent, 'utf8'),
      };
    } catch (error) {
      logger.error('Excel export failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        recordCount: data.length,
      });
      throw new Error(
        `Excel export failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Export data based on configuration format
   */
  public async exportData(
    data: ActorOutput[],
    config: ExportConfiguration,
    options: Partial<FormattingOptions> = {}
  ): Promise<ExportResult> {
    switch (config.format.toLowerCase()) {
      case 'csv':
        return this.exportToCSV(data, config, options);
      case 'json':
        return this.exportToJSON(data, config, options);
      case 'xlsx':
      case 'excel':
        return this.exportToExcel(data, config, options);
      default:
        throw new Error(`Unsupported export format: ${config.format}`);
    }
  }

  /**
   * Calculate export statistics
   */
  public calculateStatistics(data: ActorOutput[]): ExportStatistics {
    if (data.length === 0) {
      return {
        totalRecords: 0,
        enrichedRecords: 0,
        googleMatches: 0,
        yelpMatches: 0,
        multiPlatformMatches: 0,
        highConfidenceRecords: 0,
        mediumConfidenceRecords: 0,
        lowConfidenceRecords: 0,
        averageConfidence: 0,
        processingTime: 0,
      };
    }

    const stats = {
      totalRecords: data.length,
      enrichedRecords: 0,
      googleMatches: 0,
      yelpMatches: 0,
      multiPlatformMatches: 0,
      highConfidenceRecords: 0,
      mediumConfidenceRecords: 0,
      lowConfidenceRecords: 0,
      averageConfidence: 0,
      processingTime: data.reduce(
        (sum, record) => sum + (record.processing_duration_ms || 0),
        0
      ),
    };

    let totalConfidence = 0;
    let recordsWithConfidence = 0;

    for (const record of data) {
      // Count enriched records
      if (record.google_found || record.yelp_found) {
        stats.enrichedRecords++;
      }

      // Platform matches
      if (record.google_found) stats.googleMatches++;
      if (record.yelp_found) stats.yelpMatches++;
      if (record.google_found && record.yelp_found)
        stats.multiPlatformMatches++;

      // Confidence levels
      const confidence = record.overall_confidence_score;
      if (typeof confidence === 'number') {
        totalConfidence += confidence;
        recordsWithConfidence++;

        if (confidence >= 85) {
          stats.highConfidenceRecords++;
        } else if (confidence >= 70) {
          stats.mediumConfidenceRecords++;
        } else if (confidence >= 50) {
          stats.lowConfidenceRecords++;
        }
      }
    }

    // Calculate average confidence
    stats.averageConfidence =
      recordsWithConfidence > 0
        ? Math.round(totalConfidence / recordsWithConfidence)
        : 0;

    return stats;
  }

  /**
   * Transform data for export based on configuration
   */
  private transformDataForExport(
    data: ActorOutput[],
    config: ExportConfiguration,
    options: FormattingOptions
  ): Record<string, string | number | boolean>[] {
    return data.map(record => {
      const transformedRecord: Record<string, string | number | boolean> = {};

      // Determine which columns to include
      const columnsToInclude = this.getColumnsToInclude(config, record);

      // Add columns in predefined order
      for (const column of this.columnOrder) {
        if (columnsToInclude.includes(column)) {
          const value = record[column as keyof ActorOutput];
          const formattedValue = this.formatValue(value, column, options);
          if (formattedValue !== '') {
            transformedRecord[column] = formattedValue;
          }
        }
      }

      // Add any remaining columns not in predefined order
      for (const [key, value] of Object.entries(record)) {
        if (!this.columnOrder.includes(key) && columnsToInclude.includes(key)) {
          const formattedValue = this.formatValue(value, key, options);
          if (formattedValue !== '') {
            transformedRecord[key] = formattedValue;
          }
        }
      }

      return transformedRecord;
    });
  }

  /**
   * Determine which columns to include based on configuration
   */
  private getColumnsToInclude(
    config: ExportConfiguration,
    sampleRecord: ActorOutput
  ): string[] {
    const columns: string[] = [];

    if (config.includeOriginalData) {
      columns.push(
        'organization_name',
        'industry',
        'first_name',
        'last_name',
        'name',
        'title',
        'email',
        'personal_email',
        'organization_phone',
        'city',
        'organization_state',
        'organization_country',
        'organization_postal_code',
        'estimated_num_employees',
        'organization_annual_revenue',
        'organization_market_cap',
        'seniority'
      );
    }

    if (config.includeEnrichmentData) {
      columns.push(
        'google_found',
        'google_business_name',
        'google_rating',
        'google_review_count',
        'google_address',
        'google_phone',
        'google_website',
        'google_categories',
        'google_confidence_score',
        'google_listing_url',
        'yelp_found',
        'yelp_business_name',
        'yelp_rating',
        'yelp_review_count',
        'yelp_address',
        'yelp_phone',
        'yelp_website',
        'yelp_categories',
        'yelp_confidence_score',
        'yelp_listing_url'
      );
    }

    if (config.includeMetadata) {
      columns.push(
        'overall_confidence_score',
        'match_strategy',
        'requires_manual_review',
        'name_match_score',
        'location_match_score',
        'phone_match_score',
        'website_match_score',
        'category_match_score',
        'processing_status',
        'processing_duration_ms',
        'proxy_cost_usd',
        'processed_at'
      );
    }

    // Add any additional columns present in the data
    for (const key of Object.keys(sampleRecord)) {
      if (!columns.includes(key)) {
        columns.push(key);
      }
    }

    return columns;
  }

  /**
   * Format individual values for export
   */
  private formatValue(
    value: unknown,
    columnName: string,
    options: FormattingOptions
  ): string {
    if (value === null || value === undefined) {
      return '';
    }

    // Handle boolean values
    if (typeof value === 'boolean') {
      switch (options.booleanFormat) {
        case 'yes_no':
          return value ? 'Yes' : 'No';
        case '1_0':
          return value ? '1' : '0';
        default:
          return value ? 'TRUE' : 'FALSE';
      }
    }

    // Handle number values
    if (typeof value === 'number') {
      if (options.numberFormat === 'integer') {
        return Math.round(value).toString();
      }
      return value.toString();
    }

    // Handle date values
    if (columnName.includes('_at') || columnName.includes('date')) {
      if (typeof value === 'string') {
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          switch (options.dateFormat) {
            case 'us':
              return date.toLocaleDateString('en-US');
            case 'eu':
              return date.toLocaleDateString('en-GB');
            default:
              return date.toISOString();
          }
        }
      }
    }

    // Handle string values
    let stringValue = String(value);

    // Escape potential formula injection
    if (options.escapeFormulaInjection) {
      if (
        stringValue.startsWith('=') ||
        stringValue.startsWith('+') ||
        stringValue.startsWith('-') ||
        stringValue.startsWith('@')
      ) {
        stringValue = "'" + stringValue;
      }
    }

    // Handle newlines and quotes
    stringValue = stringValue.replace(/\r?\n/g, ' ').trim();

    return stringValue;
  }

  /**
   * Create empty export result
   */
  private createEmptyExportResult(format: string): ExportResult {
    const content = format === 'json' ? '[]' : '';

    return {
      content,
      format,
      size: Buffer.byteLength(content, 'utf8'),
      recordCount: 0,
      columnCount: 0,
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Get column order for specific export format
   */
  public getColumnOrder(): string[] {
    return [...this.columnOrder];
  }

  /**
   * Set custom column order
   */
  public setColumnOrder(columns: string[]): void {
    this.columnOrder = [...columns];
  }

  /**
   * Validate export configuration
   */
  public validateConfiguration(config: ExportConfiguration): boolean {
    const supportedFormats = ['csv', 'json', 'xlsx', 'excel'];

    if (!supportedFormats.includes(config.format.toLowerCase())) {
      throw new Error(
        `Unsupported format: ${config.format}. Supported formats: ${supportedFormats.join(', ')}`
      );
    }

    return true;
  }
}
