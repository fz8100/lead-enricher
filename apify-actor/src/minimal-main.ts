/**
 * Minimal Production Apify Lead Enricher Actor
 * Standalone version for initial deployment and testing
 */

import { Actor } from 'apify';
import { Log } from '@apify/log';
const log = new Log();

// Simple interfaces for the minimal version
interface LeadData {
  organization_name?: string;
  name?: string;
  city?: string;
  state?: string;
  organization_state?: string;
  phone?: string;
  website?: string;
  [key: string]: string | number | boolean | undefined;
}

interface MinimalInput {
  leads: LeadData[];
  enableTesting?: boolean;
  outputFormat?: 'csv' | 'json';
}

interface EnrichmentResult {
  originalLead: LeadData;
  success: boolean;
  error?: string;
  testData?: Record<string, unknown>;
  processedAt: string;
  confidence: number;
}

/**
 * Simple mock enrichment for testing deployment
 */
function mockEnrichment(lead: LeadData): EnrichmentResult {
  const hasOrgName = Boolean(lead.organization_name);
  const hasLocation = Boolean(
    lead.city || lead.state || lead.organization_state
  );
  const hasContact = Boolean(lead.phone || lead.website);

  const confidence =
    (hasOrgName ? 0.4 : 0) + (hasLocation ? 0.3 : 0) + (hasContact ? 0.3 : 0);

  return {
    originalLead: lead,
    success: confidence > 0.3,
    confidence,
    testData: {
      mockRating: Math.round((Math.random() * 2 + 3) * 10) / 10, // 3.0 to 5.0
      mockReviews: Math.floor(Math.random() * 100) + 10,
      mockWebsite: lead.website || `https://mock-website-${Date.now()}.com`,
      dataQuality: hasOrgName && hasLocation ? 'high' : 'medium',
    },
    processedAt: new Date().toISOString(),
  };
}

/**
 * Convert results to CSV format
 */
function formatAsCSV(results: EnrichmentResult[]): string {
  const headers = [
    'original_organization_name',
    'original_city',
    'original_state',
    'original_phone',
    'original_website',
    'success',
    'confidence',
    'mock_rating',
    'mock_reviews',
    'mock_website',
    'data_quality',
    'processed_at',
  ];

  const csvLines = [headers.join(',')];

  for (const result of results) {
    const row = [
      result.originalLead.organization_name || '',
      result.originalLead.city || '',
      result.originalLead.state || result.originalLead.organization_state || '',
      result.originalLead.phone || '',
      result.originalLead.website || '',
      result.success.toString(),
      result.confidence.toFixed(2),
      result.testData?.mockRating || '',
      result.testData?.mockReviews || '',
      result.testData?.mockWebsite || '',
      result.testData?.dataQuality || '',
      result.processedAt,
    ];

    // Simple CSV escaping
    const escapedRow = row.map(field => {
      const str = String(field);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    });

    csvLines.push(escapedRow.join(','));
  }

  return csvLines.join('\n');
}

/**
 * Main actor entry point
 */
Actor.main(async (): Promise<void> => {
  // Use Apify logging instead of console
  log.setLevel(log.LEVELS.INFO);
  const startTime = Date.now();
  const runId = `run_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;

  try {
    log.info('🚀 Starting Minimal Lead Enricher Actor', {
      runId,
      version: '1.0.0-minimal',
      nodeVersion: process.version,
      timestamp: new Date().toISOString(),
    });

    // Get input
    const rawInput = await Actor.getInput();

    if (!rawInput || typeof rawInput !== 'object') {
      throw new Error('Invalid input: must be an object');
    }

    const input = rawInput as Partial<MinimalInput>;

    if (
      !input.leads ||
      !Array.isArray(input.leads) ||
      input.leads.length === 0
    ) {
      throw new Error('Input must contain a non-empty leads array');
    }

    const validatedInput: MinimalInput = {
      leads: input.leads,
      enableTesting: input.enableTesting ?? true,
      outputFormat: input.outputFormat ?? 'csv',
    };

    log.info('📋 Input validated successfully', {
      runId,
      leadsCount: validatedInput.leads.length,
      outputFormat: validatedInput.outputFormat,
      enableTesting: validatedInput.enableTesting,
    });

    // Process leads
    const results: EnrichmentResult[] = [];
    const batchSize = 10;

    for (let i = 0; i < validatedInput.leads.length; i += batchSize) {
      const batch = validatedInput.leads.slice(i, i + batchSize);
      const batchNumber = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(validatedInput.leads.length / batchSize);

      log.info(`🔄 Processing batch ${batchNumber}/${totalBatches}`, {
        runId,
        batchSize: batch.length,
        progress: Math.round(
          ((i + batch.length) / validatedInput.leads.length) * 100
        ),
      });

      // Process batch with mock enrichment
      const batchResults = batch.map(lead => mockEnrichment(lead));
      results.push(...batchResults);

      // Store batch results to dataset
      for (const result of batchResults) {
        await Actor.pushData(result);
      }

      // Small delay between batches to simulate real processing
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Generate and save export files
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:.]/g, '-');

    if (validatedInput.outputFormat === 'csv') {
      const csvContent = formatAsCSV(results);
      const csvFilename = `enriched-leads-${timestamp}-${runId.slice(-8)}.csv`;
      await Actor.setValue(csvFilename, csvContent, {
        contentType: 'text/csv',
      });

      log.info('✅ CSV export generated', {
        runId,
        filename: csvFilename,
        size: csvContent.length,
      });
    }

    // Always generate JSON export as well
    const jsonFilename = `enriched-leads-${timestamp}-${runId.slice(-8)}.json`;
    await Actor.setValue(jsonFilename, JSON.stringify(results, null, 2), {
      contentType: 'application/json',
    });

    log.info('✅ JSON export generated', {
      runId,
      filename: jsonFilename,
      size: JSON.stringify(results).length,
    });

    // Generate summary statistics
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.filter(r => !r.success).length;
    const avgConfidence =
      results.length > 0
        ? results.reduce((sum, r) => sum + r.confidence, 0) / results.length
        : 0;

    const summary = {
      runId,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
      input: {
        totalLeads: validatedInput.leads.length,
        outputFormat: validatedInput.outputFormat,
        enableTesting: validatedInput.enableTesting,
      },
      results: {
        totalProcessed: results.length,
        successful: successCount,
        failed: failureCount,
        successRate: Math.round((successCount / results.length) * 100),
        averageConfidence: Math.round(avgConfidence * 100) / 100,
      },
      exports: {
        csvGenerated: validatedInput.outputFormat === 'csv',
        jsonGenerated: true,
      },
    };

    await Actor.setValue('run-summary.json', summary);

    const duration = Date.now() - startTime;
    log.info('✅ Lead enrichment completed successfully', {
      ...summary.results,
      runId,
      duration: `${duration}ms`,
      avgTimePerLead: Math.round(duration / results.length),
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorDetails = {
      runId,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      duration,
      timestamp: new Date().toISOString(),
    };

    log.error('❌ Actor execution failed', errorDetails);

    try {
      await Actor.setValue('error-details.json', errorDetails);
    } catch (storeError) {
      log.error('Failed to store error details', { storeError });
    }

    throw error;
  } finally {
    const totalDuration = Date.now() - startTime;
    log.info('🏁 Actor execution finished', {
      runId,
      totalDuration: `${totalDuration}ms`,
    });
  }
});
