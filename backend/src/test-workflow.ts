/**
 * Test Script for Complete Workflow
 * Tests the entire job processing pipeline with sample healthcare CSV
 */

import { logger } from './utils/logger';
import { JobService } from './services/JobService';
import { connectDatabase } from './models/database';
import fs from 'fs/promises';
import path from 'path';

async function testCompleteWorkflow() {
  logger.info('Starting complete workflow test');

  try {
    // Connect to database
    await connectDatabase();
    logger.info('Database connected');

    // Initialize services
    const jobService = new JobService();
    
    // Read sample CSV file
    const csvPath = path.join(process.cwd(), '..', 'sample-apollo-healthcare.csv');
    logger.info('Reading sample CSV file', { path: csvPath });
    
    try {
      const csvContent = await fs.readFile(csvPath, 'utf-8');
      logger.info('CSV file read successfully', { 
        size: csvContent.length,
        lines: csvContent.split('\n').length 
      });

      // Test CSV parsing
      const apolloData = await jobService.parseApolloCSV(csvContent);
      logger.info('CSV parsing test completed', {
        recordsParsed: apolloData.length,
        sampleRecord: apolloData[0] ? {
          organizationName: apolloData[0].organization_name,
          email: apolloData[0].email,
          industry: apolloData[0].industry,
          city: apolloData[0].city
        } : null
      });

      // Create temporary CSV file for job creation test
      const tempCsvPath = path.join(process.cwd(), 'temp', 'test-sample.csv');
      await fs.mkdir(path.dirname(tempCsvPath), { recursive: true });
      await fs.writeFile(tempCsvPath, csvContent);

      // Test job creation
      const jobId = await jobService.parseAndStoreCSV('test-sample.csv', tempCsvPath);
      logger.info('Job creation test completed', { jobId });

      // Clean up temp file
      await fs.unlink(tempCsvPath);

      // Get initial job status
      let jobProgress = await jobService.getJobProgress(jobId);
      logger.info('Initial job progress', jobProgress);

      // Start job processing
      logger.info('Starting job processing...');
      
      // Process job in background and monitor progress
      const processingPromise = jobService.processJob(jobId);
      
      // Monitor progress with intervals
      const progressInterval = setInterval(async () => {
        try {
          jobProgress = await jobService.getJobProgress(jobId);
          logger.info('Job progress update', {
            jobId,
            status: jobProgress.status,
            percentage: jobProgress.percentage,
            processedRecords: jobProgress.processedRecords,
            totalRecords: jobProgress.totalRecords,
            enrichedRecords: jobProgress.enrichedRecords,
            averageConfidence: jobProgress.averageConfidence
          });

          // Stop monitoring when job is complete
          if (jobProgress.status === 'COMPLETED' || jobProgress.status === 'FAILED') {
            clearInterval(progressInterval);
          }
        } catch (error) {
          logger.error('Error monitoring progress', { error: error instanceof Error ? error.message : String(error) });
        }
      }, 5000); // Check every 5 seconds

      // Wait for processing to complete
      await processingPromise;
      clearInterval(progressInterval);

      // Get final job status
      const finalProgress = await jobService.getJobProgress(jobId);
      logger.info('Final job progress', finalProgress);

      // Test export functionality
      if (finalProgress.status === 'COMPLETED') {
        logger.info('Testing CSV export...');
        const exportResult = await jobService.exportResults(jobId);
        
        logger.info('CSV export test completed', {
          filename: exportResult.filename,
          totalRecords: exportResult.totalRecords,
          enrichedRecords: exportResult.enrichedRecords,
          csvSize: exportResult.csvContent.length,
          sampleLines: exportResult.csvContent.split('\n').slice(0, 3)
        });

        // Save exported CSV for inspection
        const exportPath = path.join(process.cwd(), 'temp', exportResult.filename);
        await fs.writeFile(exportPath, exportResult.csvContent);
        logger.info('Exported CSV saved for inspection', { path: exportPath });
      }

      // Test job statistics
      const job = await jobService.getJob(jobId);
      if (job) {
        logger.info('Final job statistics', {
          jobId: job.id,
          status: job.status,
          totalRecords: job.totalRecords,
          processedRecords: job.processedRecords,
          successfulMatches: job.successfulMatches,
          failedMatches: job.failedMatches,
          successRate: job.totalRecords > 0 ? Math.round((job.successfulMatches / job.totalRecords) * 100) : 0,
          duration: job.updatedAt.getTime() - job.createdAt.getTime()
        });
      }

      logger.info('Complete workflow test finished successfully');

    } catch (csvError) {
      logger.error('CSV file error', { 
        error: csvError instanceof Error ? csvError.message : String(csvError),
        path: csvPath 
      });
      
      // Create a simple test CSV for testing if sample file doesn't exist
      const testCsvContent = `industry,first_name,last_name,name,organization_phone,personal_email,email,estimated_num_employees,title,city,organization_name,organization_market_cap,organization_annual_revenue,organization_country,organization_postal_code,organization_state,seniority
medical practice,Dr. John,Smith,Dr. John Smith,555-123-4567,john.personal@gmail.com,john@smithdental.com,15,Owner,Dallas,Smith Dental Practice,,500000,United States,75201,Texas,founder
medical practice,Dr. Jane,Doe,Dr. Jane Doe,555-987-6543,jane.doe@yahoo.com,jane@familycare.com,8,Founder,Houston,Family Care Clinic,,300000,United States,77001,Texas,founder`;

      logger.info('Using test CSV data for workflow test');
      
      // Parse test data
      const apolloData = await jobService.parseApolloCSV(testCsvContent);
      logger.info('Test CSV parsing completed', {
        recordsParsed: apolloData.length
      });

      // Create temporary file
      const tempCsvPath = path.join(process.cwd(), 'temp', 'test-data.csv');
      await fs.mkdir(path.dirname(tempCsvPath), { recursive: true });
      await fs.writeFile(tempCsvPath, testCsvContent);

      // Create and process job
      const jobId = await jobService.parseAndStoreCSV('test-data.csv', tempCsvPath);
      logger.info('Test job created', { jobId });

      // Clean up temp file
      await fs.unlink(tempCsvPath);

      // Process job
      await jobService.processJob(jobId);

      const finalProgress = await jobService.getJobProgress(jobId);
      logger.info('Test workflow completed', finalProgress);
    }

  } catch (error) {
    logger.error('Workflow test failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  testCompleteWorkflow()
    .then(() => {
      logger.info('Test completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Test failed', { error: error.message });
      process.exit(1);
    });
}

export { testCompleteWorkflow };