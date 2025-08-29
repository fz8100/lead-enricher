/**
 * File Generator
 * Handles file creation, storage, and download URL generation for exports
 */

import { Actor } from 'apify';
import * as crypto from 'crypto';
import { logger } from '../utils/logger';
import {
  FileGenerationOptions,
  FileResult,
  FileMetadata,
} from '../types/actor.types';

export class FileGenerator {
  private keyValueStore: Awaited<
    ReturnType<typeof Actor.openKeyValueStore>
  > | null = null;
  private defaultOptions: FileGenerationOptions = {
    compression: 'none',
    encoding: 'utf8',
    contentType: 'application/octet-stream',
    expirationHours: 24,
    publicAccess: false,
  };

  /**
   * Initialize file generator
   */
  public async initialize(): Promise<void> {
    try {
      this.keyValueStore = await Actor.openKeyValueStore();
      logger.info('File generator initialized', {
        keyValueStoreId: this.keyValueStore?.id || 'default',
      });
    } catch (error) {
      logger.error('Failed to initialize file generator', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error('File generator initialization failed');
    }
  }

  /**
   * Generate file with content and return download information
   */
  public async generateFile(
    content: string,
    fileName: string,
    format: string,
    options: Partial<FileGenerationOptions> = {}
  ): Promise<FileResult> {
    const startTime = Date.now();
    const finalOptions = { ...this.defaultOptions, ...options };
    const fileId = this.generateFileId(fileName);

    try {
      logger.info('Generating file', {
        fileName,
        format,
        size: Buffer.byteLength(content, 'utf8'),
        fileId,
      });

      // Determine content type
      const contentType = this.getContentType(format, finalOptions.contentType);

      // Process content (compression, encoding)
      const processedContent = await this.processContent(content, finalOptions);

      // Calculate checksum
      const checksum = this.calculateChecksum(processedContent);

      // Create file metadata
      const metadata = this.createFileMetadata(
        fileName,
        processedContent,
        contentType,
        finalOptions,
        checksum
      );

      // Store file content
      await this.storeFileContent(fileId, processedContent, contentType);

      // Store file metadata
      await this.storeFileMetadata(fileId, metadata);

      // Generate download URL
      const downloadUrl = await this.generateDownloadUrl(fileId, fileName);

      const result: FileResult = {
        fileId,
        fileName,
        downloadUrl,
        size: Buffer.byteLength(processedContent),
        contentType,
        expiresAt: metadata.expiresAt,
        checksum,
      };

      logger.info('File generated successfully', {
        ...result,
        processingTime: Date.now() - startTime,
      });

      return result;
    } catch (error) {
      logger.error('File generation failed', {
        fileName,
        format,
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
        processingTime: Date.now() - startTime,
      });
      throw error;
    }
  }

  /**
   * Generate multiple files from different formats
   */
  public async generateMultipleFiles(
    formats: Array<{
      content: string;
      fileName: string;
      format: string;
      options?: Partial<FileGenerationOptions>;
    }>
  ): Promise<FileResult[]> {
    const results: FileResult[] = [];
    const errors: Array<{ fileName: string; error: string }> = [];

    logger.info('Generating multiple files', {
      fileCount: formats.length,
      formats: formats.map(f => f.format),
    });

    // Process files in parallel for better performance
    const promises = formats.map(async fileSpec => {
      try {
        const result = await this.generateFile(
          fileSpec.content,
          fileSpec.fileName,
          fileSpec.format,
          fileSpec.options
        );
        results.push(result);
      } catch (error) {
        errors.push({
          fileName: fileSpec.fileName,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    });

    await Promise.allSettled(promises);

    if (errors.length > 0) {
      logger.warn('Some files failed to generate', { errors });
    }

    logger.info('Multiple file generation completed', {
      successCount: results.length,
      failureCount: errors.length,
      totalFiles: formats.length,
    });

    return results;
  }

  /**
   * Get file by ID
   */
  public async getFile(fileId: string): Promise<{
    content: Buffer;
    metadata: FileMetadata;
  } | null> {
    try {
      // Get file content
      const content = await this.keyValueStore.getValue(fileId);
      if (!content) {
        return null;
      }

      // Get file metadata
      const rawMetadata = await this.keyValueStore.getValue(`${fileId}_metadata`);
      if (!rawMetadata) {
        logger.warn('File content exists but metadata missing', { fileId });
        return null;
      }

      const metadata = rawMetadata as FileMetadata;

      // Check expiration
      if (new Date(metadata.expiresAt) < new Date()) {
        logger.info('File expired, cleaning up', { fileId });
        await this.deleteFile(fileId);
        return null;
      }

      // Update access stats
      await this.updateAccessStats(fileId, metadata);

      return {
        content: Buffer.isBuffer(content) ? content : Buffer.from(content as string),
        metadata,
      };
    } catch (error) {
      logger.error('Failed to get file', {
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return null;
    }
  }

  /**
   * Delete file and its metadata
   */
  public async deleteFile(fileId: string): Promise<void> {
    try {
      await Promise.all([
        this.keyValueStore.setValue(fileId, null),
        this.keyValueStore.setValue(`${fileId}_metadata`, null),
      ]);

      logger.debug('File deleted', { fileId });
    } catch (error) {
      logger.error('Failed to delete file', {
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  /**
   * Clean up expired files
   */
  public async cleanupExpiredFiles(): Promise<number> {
    let cleanedCount = 0;

    try {
      // This is a simplified implementation
      // In practice, you'd iterate through all stored files
      logger.info('Starting expired file cleanup');

      // Note: Apify Key-Value Store doesn't have a list keys method
      // This would need to be implemented with a separate tracking mechanism

      logger.info('Expired file cleanup completed', { cleanedCount });
    } catch (error) {
      logger.error('Expired file cleanup failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return cleanedCount;
  }

  /**
   * Get file statistics
   */
  public async getFileStats(fileId: string): Promise<{
    exists: boolean;
    size: number;
    downloadCount: number;
    lastAccessed?: string;
    expiresAt: string;
  } | null> {
    try {
      const rawMetadata = await this.keyValueStore.getValue(`${fileId}_metadata`);
      if (!rawMetadata) {
        return null;
      }

      const metadata = rawMetadata as FileMetadata;

      return {
        exists: true,
        size: metadata.size,
        downloadCount: metadata.downloadCount,
        lastAccessed: metadata.lastAccessed,
        expiresAt: metadata.expiresAt,
      };
    } catch (error) {
      logger.error('Failed to get file stats', {
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return null;
    }
  }

  /**
   * Generate unique file ID
   */
  private generateFileId(fileName: string): string {
    const timestamp = Date.now();
    const random = crypto.randomBytes(8).toString('hex');
    const hash = crypto
      .createHash('md5')
      .update(fileName + timestamp)
      .digest('hex')
      .substring(0, 8);
    return `file_${timestamp}_${hash}_${random}`;
  }

  /**
   * Determine content type based on format
   */
  private getContentType(format: string, override?: string): string {
    if (override) return override;

    const contentTypes: Record<string, string> = {
      csv: 'text/csv',
      json: 'application/json',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      excel: 'application/vnd.ms-excel',
      txt: 'text/plain',
      xml: 'application/xml',
      html: 'text/html',
    };

    return contentTypes[format.toLowerCase()] || 'application/octet-stream';
  }

  /**
   * Process content (compression, encoding)
   */
  private async processContent(
    content: string,
    options: FileGenerationOptions
  ): Promise<Buffer | string> {
    let processedContent: Buffer | string = content;

    // Apply compression if specified
    if (options.compression === 'gzip') {
      const zlib = await import('zlib');
      processedContent = zlib.gzipSync(Buffer.from(content, 'utf8'));
    }

    // Apply encoding if specified
    if (options.encoding === 'base64' && typeof processedContent === 'string') {
      processedContent = Buffer.from(processedContent, 'utf8').toString(
        'base64'
      );
    }

    return processedContent;
  }

  /**
   * Calculate content checksum
   */
  private calculateChecksum(content: Buffer | string): string {
    const buffer = Buffer.isBuffer(content)
      ? content
      : Buffer.from(content, 'utf8');
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Create file metadata object
   */
  private createFileMetadata(
    fileName: string,
    content: Buffer | string,
    contentType: string,
    options: FileGenerationOptions,
    checksum: string
  ): FileMetadata {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (options.expirationHours || 24) * 60 * 60 * 1000
    );

    return {
      originalName: fileName,
      size: Buffer.isBuffer(content)
        ? content.length
        : Buffer.byteLength(content, 'utf8'),
      contentType,
      encoding: options.encoding || 'utf8',
      compression: options.compression || 'none',
      checksum,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      downloadCount: 0,
    };
  }

  /**
   * Store file content in key-value store
   */
  private async storeFileContent(
    fileId: string,
    content: Buffer | string,
    contentType: string
  ): Promise<void> {
    try {
      await this.keyValueStore.setValue(fileId, content, {
        contentType,
      });
    } catch (error) {
      logger.error('Failed to store file content', {
        fileId,
        contentType,
        size: Buffer.isBuffer(content)
          ? content.length
          : Buffer.byteLength(content, 'utf8'),
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Store file metadata
   */
  private async storeFileMetadata(
    fileId: string,
    metadata: FileMetadata
  ): Promise<void> {
    try {
      await this.keyValueStore.setValue(`${fileId}_metadata`, metadata, {
        contentType: 'application/json',
      });
    } catch (error) {
      logger.error('Failed to store file metadata', {
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Generate download URL
   */
  private async generateDownloadUrl(
    fileId: string,
    fileName: string
  ): Promise<string> {
    try {
      // Generate public URL using Apify's key-value store URL format
      const storeId = this.keyValueStore?.id || 'default';

      // Format: https://api.apify.com/v2/key-value-stores/{storeId}/records/{key}
      const baseUrl = 'https://api.apify.com/v2/key-value-stores';
      const downloadUrl = `${baseUrl}/${storeId}/records/${fileId}?attachment=1&filename=${encodeURIComponent(fileName)}`;

      return downloadUrl;
    } catch (error) {
      logger.error('Failed to generate download URL', {
        fileId,
        fileName,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Update file access statistics
   */
  private async updateAccessStats(
    fileId: string,
    metadata: FileMetadata
  ): Promise<void> {
    try {
      const updatedMetadata = {
        ...metadata,
        downloadCount: metadata.downloadCount + 1,
        lastAccessed: new Date().toISOString(),
      };

      await this.keyValueStore.setValue(`${fileId}_metadata`, updatedMetadata, {
        contentType: 'application/json',
      });
    } catch (error) {
      logger.warn('Failed to update access stats', {
        fileId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      // Don't throw - access stats are non-critical
    }
  }

  /**
   * Validate file content before storage
   */
  private validateFileContent(content: string, format: string): boolean {
    try {
      switch (format.toLowerCase()) {
        case 'json':
          JSON.parse(content);
          break;
        case 'csv':
          // Basic CSV validation - check for consistent column count
          const lines = content.split('\n').filter(line => line.trim());
          if (lines.length > 1) {
            const headerLine = lines[0];
            if (headerLine) {
              const headerCols = headerLine.split(',').length;
              for (let i = 1; i < Math.min(10, lines.length); i++) {
                const currentLine = lines[i];
                if (currentLine) {
                  const cols = currentLine.split(',').length;
                  if (cols !== headerCols) {
                    logger.warn(
                      'CSV validation warning: inconsistent column count',
                      {
                        headerCols,
                        rowCols: cols,
                        row: i,
                      }
                    );
                  }
                }
              }
            }
          }
          break;
        // Add more format validations as needed
      }
      return true;
    } catch (error) {
      logger.error('File content validation failed', {
        format,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    }
  }

  /**
   * Get storage usage statistics
   */
  public async getStorageStats(): Promise<{
    totalFiles: number;
    totalSize: number;
    oldestFile?: string;
    newestFile?: string;
  }> {
    // This would need a separate tracking mechanism in practice
    // since Apify KV store doesn't provide list/stats functionality
    return {
      totalFiles: 0,
      totalSize: 0,
    };
  }
}
