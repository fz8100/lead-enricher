/**
 * Advanced Export Manager
 * Professional export interface with multiple formats and filters
 */

import { useState, useMemo, useEffect } from 'react';
import {
  Download,
  FileText,
  Filter,
  Eye,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Loader,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { cn } from '@/utils';
import { format } from 'date-fns';
import type { FrontendLead } from '@/types';

export type ExportFormat = 'csv' | 'excel' | 'json';
export type ColumnCategory = 'original' | 'google' | 'yelp' | 'validation' | 'custom';

interface ExportOptions {
  format: ExportFormat;
  columns: {
    original: boolean;
    google: boolean;
    yelp: boolean;
    validation: boolean;
    custom: string[];
  };
  filters: {
    confidenceRange: [number, number];
    dateRange: [Date | null, Date | null];
    industries: string[];
    statuses: string[];
    platforms: ('google' | 'yelp' | 'both')[];
  };
  includeHeaders: boolean;
  compressLargeFiles: boolean;
  preview: boolean;
}

interface ExportJob {
  id: string;
  name: string;
  format: ExportFormat;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  recordCount: number;
  fileSize?: string;
  downloadUrl?: string;
  createdAt: Date;
  completedAt?: Date;
  error?: string;
}

interface ExportManagerProps {
  jobId?: number;
  className?: string;
  onClose?: () => void;
}

interface ColumnSelectorProps {
  columns: ExportOptions['columns'];
  onColumnsChange: (columns: ExportOptions['columns']) => void;
}

interface FilterPanelProps {
  filters: ExportOptions['filters'];
  onFiltersChange: (filters: ExportOptions['filters']) => void;
  availableIndustries: string[];
  availableStatuses: string[];
}

interface PreviewTableProps {
  data: FrontendLead[];
  selectedColumns: string[];
  isLoading: boolean;
}

interface ExportHistoryProps {
  exports: ExportJob[];
  onDownload: (exportJob: ExportJob) => void;
  onDelete: (exportJob: ExportJob) => void;
}

// Column Selector Component
function ColumnSelector({ columns, onColumnsChange }: ColumnSelectorProps) {
  const [expandedCategories, setExpandedCategories] = useState<Set<ColumnCategory>>(
    new Set(['original'])
  );

  const columnDefinitions = {
    original: {
      label: 'Original Apollo Data',
      description: 'Original fields from Apollo.io CSV',
      columns: [
        'organization_name',
        'organization_phone',
        'name',
        'email',
        'title',
        'city',
        'organization_state',
        'industry',
        'estimated_num_employees'
      ]
    },
    google: {
      label: 'Google Places Data',
      description: 'Data enriched from Google Places API',
      columns: [
        'google_business_name',
        'google_rating',
        'google_review_count',
        'google_address',
        'google_phone',
        'google_website',
        'google_listing_url',
        'google_confidence_score'
      ]
    },
    yelp: {
      label: 'Yelp Data',
      description: 'Data enriched from Yelp API',
      columns: [
        'yelp_business_name',
        'yelp_rating',
        'yelp_review_count',
        'yelp_address',
        'yelp_phone',
        'yelp_website',
        'yelp_listing_url',
        'yelp_confidence_score'
      ]
    },
    validation: {
      label: 'Validation & Matching',
      description: 'Confidence scores and match validation data',
      columns: [
        'overall_confidence_score',
        'phone_match_score',
        'name_match_score',
        'address_match_score',
        'website_match_score',
        'requires_manual_review',
        'processing_status',
        'processed_at'
      ]
    },
    custom: {
      label: 'Custom Fields',
      description: 'User-defined custom columns',
      columns: []
    }
  };

  const toggleCategory = (category: ColumnCategory) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedCategories(newExpanded);
  };

  const toggleCategoryColumns = (category: ColumnCategory, enabled: boolean) => {
    onColumnsChange({
      ...columns,
      [category]: enabled
    });
  };

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Column Selection</h3>
        <p className="text-sm text-gray-600 mt-1">
          Choose which data columns to include in your export
        </p>
      </div>

      <div className="healthcare-card-body">
        <div className="space-y-4">
          {Object.entries(columnDefinitions).map(([key, def]) => {
            const category = key as ColumnCategory;
            const isExpanded = expandedCategories.has(category);
            const isEnabled = columns[category];

            return (
              <div key={category} className="border border-gray-200 rounded-lg">
                <div
                  className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
                  onClick={() => toggleCategory(category)}
                >
                  <div className="flex items-center gap-3">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCategoryColumns(category, !isEnabled);
                      }}
                      className={cn(
                        'w-5 h-5 rounded border-2 flex items-center justify-center',
                        isEnabled
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-gray-300 hover:border-blue-300'
                      )}
                    >
                      {isEnabled && <Check className="w-3 h-3" />}
                    </button>
                    <div>
                      <h4 className="font-medium text-gray-900">{def.label}</h4>
                      <p className="text-sm text-gray-500">{def.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">
                      {def.columns.length} columns
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-4">
                    <div className="grid grid-cols-2 gap-2 pl-8">
                      {def.columns.map((column) => (
                        <div key={column} className="text-sm text-gray-600 py-1">
                          • {column.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 pt-4 border-t border-gray-200">
          <div className="text-sm text-gray-600">
            <strong>Selected columns:</strong>{' '}
            {Object.entries(columns)
              .filter(([_, enabled]) => enabled)
              .map(([category, _]) => columnDefinitions[category as ColumnCategory]?.label)
              .join(', ') || 'None'}
          </div>
        </div>
      </div>
    </div>
  );
}

// Filter Panel Component
function FilterPanel({ 
  filters, 
  onFiltersChange, 
  availableIndustries, 
  availableStatuses: _availableStatuses 
}: FilterPanelProps) {
  // TODO: Implement status filtering UI
  // Available statuses logging removed for production
  
  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          Export Filters
        </h3>
        {/* TODO: Add status filter UI using availableStatuses */}
        <p className="text-sm text-gray-600 mt-1">
          Filter which records to include in the export
        </p>
      </div>

      <div className="healthcare-card-body">
        <div className="space-y-6">
          {/* Confidence Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Confidence Score Range
            </label>
            <div className="space-y-2">
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={filters.confidenceRange[0]}
                  onChange={(e) => onFiltersChange({
                    ...filters,
                    confidenceRange: [parseInt(e.target.value), filters.confidenceRange[1]]
                  })}
                  className="flex-1"
                />
                <span className="text-sm text-gray-600 w-12">
                  {filters.confidenceRange[0]}%
                </span>
              </div>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={filters.confidenceRange[1]}
                  onChange={(e) => onFiltersChange({
                    ...filters,
                    confidenceRange: [filters.confidenceRange[0], parseInt(e.target.value)]
                  })}
                  className="flex-1"
                />
                <span className="text-sm text-gray-600 w-12">
                  {filters.confidenceRange[1]}%
                </span>
              </div>
              <div className="text-xs text-gray-500">
                Range: {filters.confidenceRange[0]}% - {filters.confidenceRange[1]}%
              </div>
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Date Range
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={filters.dateRange[0]?.toISOString().split('T')[0] || ''}
                onChange={(e) => onFiltersChange({
                  ...filters,
                  dateRange: [e.target.value ? new Date(e.target.value) : null, filters.dateRange[1]]
                })}
                className="healthcare-input"
                placeholder="From date"
              />
              <input
                type="date"
                value={filters.dateRange[1]?.toISOString().split('T')[0] || ''}
                onChange={(e) => onFiltersChange({
                  ...filters,
                  dateRange: [filters.dateRange[0], e.target.value ? new Date(e.target.value) : null]
                })}
                className="healthcare-input"
                placeholder="To date"
              />
            </div>
          </div>

          {/* Industries */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Industries
            </label>
            <div className="max-h-32 overflow-y-auto space-y-2">
              {availableIndustries.map((industry) => (
                <label key={industry} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.industries.includes(industry)}
                    onChange={(e) => {
                      const newIndustries = e.target.checked
                        ? [...filters.industries, industry]
                        : filters.industries.filter(i => i !== industry);
                      onFiltersChange({ ...filters, industries: newIndustries });
                    }}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-600">{industry}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Platforms */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Platform Coverage
            </label>
            <div className="space-y-2">
              {[
                { value: 'google', label: 'Google Places Only' },
                { value: 'yelp', label: 'Yelp Only' },
                { value: 'both', label: 'Both Platforms' }
              ].map((platform) => (
                <label key={platform.value} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.platforms.includes(platform.value as 'google' | 'yelp' | 'both')}
                    onChange={(e) => {
                      const newPlatforms = e.target.checked
                        ? [...filters.platforms, platform.value as 'google' | 'yelp' | 'both']
                        : filters.platforms.filter(p => p !== platform.value);
                      onFiltersChange({ ...filters, platforms: newPlatforms });
                    }}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-600">{platform.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Preview Table Component
function PreviewTable({ data, selectedColumns, isLoading }: PreviewTableProps) {
  if (isLoading) {
    return (
      <div className="healthcare-card">
        <div className="healthcare-card-header">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Eye className="w-5 h-5" />
            Export Preview
          </h3>
        </div>
        <div className="healthcare-card-body">
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="loading-skeleton h-8" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Eye className="w-5 h-5" />
            Export Preview
          </h3>
          <div className="text-sm text-gray-500">
            {data.length} records
          </div>
        </div>
      </div>

      <div className="healthcare-card-body">
        <div className="overflow-x-auto">
          <table className="healthcare-table">
            <thead>
              <tr>
                {selectedColumns.slice(0, 6).map((column) => (
                  <th key={column} className="text-xs">
                    {column.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </th>
                ))}
                {selectedColumns.length > 6 && (
                  <th className="text-xs text-gray-400">
                    +{selectedColumns.length - 6} more...
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.slice(0, 5).map((row, index) => (
                <tr key={`preview-row-${index}`}>
                  {selectedColumns.slice(0, 6).map((column) => (
                    <td key={column} className="text-xs">
                      {String((row as FrontendLead)[column as keyof FrontendLead] ?? '').slice(0, 30)}
                      {String((row as FrontendLead)[column as keyof FrontendLead] ?? '').length > 30 ? '...' : ''}
                    </td>
                  ))}
                  {selectedColumns.length > 6 && (
                    <td className="text-xs text-gray-400">...</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {data.length > 5 && (
            <div className="mt-4 text-center text-sm text-gray-500">
              Showing 5 of {data.length} records
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Export History Component
function ExportHistory({ exports, onDownload, onDelete }: ExportHistoryProps) {
  const getStatusIcon = (status: ExportJob['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'processing':
        return <Loader className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'failed':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Export History</h3>
      </div>

      <div className="healthcare-card-body">
        {exports.length === 0 ? (
          <div className="text-center py-8">
            <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-gray-600">No exports yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {exports.map((exportJob) => (
              <div
                key={exportJob.id}
                className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  {getStatusIcon(exportJob.status)}
                  <div>
                    <p className="font-medium text-gray-900 text-sm">
                      {exportJob.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {format(exportJob.createdAt, 'MMM dd, yyyy HH:mm')} • {' '}
                      {exportJob.recordCount} records • {exportJob.format.toUpperCase()}
                      {exportJob.fileSize && ` • ${exportJob.fileSize}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {exportJob.status === 'processing' && (
                    <div className="text-xs text-blue-600">
                      {exportJob.progress}%
                    </div>
                  )}
                  
                  {exportJob.status === 'completed' && exportJob.downloadUrl && (
                    <button
                      onClick={() => onDownload(exportJob)}
                      className="text-blue-600 hover:text-blue-700 p-1"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    onClick={() => onDelete(exportJob)}
                    className="text-red-600 hover:text-red-700 p-1"
                    title="Delete"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Main Export Manager Component
export function ExportManager({ jobId, className, onClose }: ExportManagerProps) {
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'csv',
    columns: {
      original: true,
      google: true,
      yelp: true,
      validation: true,
      custom: []
    },
    filters: {
      confidenceRange: [0, 100],
      dateRange: [null, null],
      industries: [],
      statuses: [],
      platforms: ['google', 'yelp', 'both']
    },
    includeHeaders: true,
    compressLargeFiles: true,
    preview: true
  });

  const [previewData, setPreviewData] = useState<FrontendLead[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [exportHistory, setExportHistory] = useState<ExportJob[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  // Mock data for demo
  const availableIndustries = [
    'Medical Practice',
    'Hospital & Health Care',
    'Dental',
    'Mental Health Care',
    'Veterinary Services'
  ];

  const availableStatuses = [
    'Completed',
    'Pending Review',
    'Failed',
    'Processing'
  ];

  // Calculate selected columns for preview
  const selectedColumns = useMemo(() => {
    const columns: string[] = [];
    
    if (exportOptions.columns.original) {
      columns.push(
        'organization_name',
        'organization_phone',
        'name',
        'email',
        'city'
      );
    }
    
    if (exportOptions.columns.google) {
      columns.push(
        'google_rating',
        'google_review_count',
        'google_confidence_score'
      );
    }
    
    if (exportOptions.columns.yelp) {
      columns.push(
        'yelp_rating',
        'yelp_review_count',
        'yelp_confidence_score'
      );
    }
    
    if (exportOptions.columns.validation) {
      columns.push(
        'overall_confidence_score',
        'requires_manual_review',
        'processing_status'
      );
    }

    return columns;
  }, [exportOptions.columns]);

  // Load preview data when options change
  useEffect(() => {
    if (exportOptions.preview) {
      setIsLoadingPreview(true);
      
      // Mock preview data
      setTimeout(() => {
        const mockData = [
          {
            organization_name: 'Smith Medical Practice',
            organization_phone: '(555) 123-4567',
            name: 'Dr. John Smith',
            email: 'doctor@smithmedical.com',
            city: 'Los Angeles',
            google_rating: 4.2,
            google_review_count: 156,
            google_confidence_score: 85,
            yelp_rating: 4.0,
            yelp_review_count: 89,
            yelp_confidence_score: 78,
            overall_confidence_score: 81,
            requires_manual_review: false,
            processing_status: 'Completed'
          },
          // Add more mock data...
        ];
        
        setPreviewData(mockData);
        setIsLoadingPreview(false);
      }, 500);
    }
  }, [exportOptions, jobId]);

  const handleStartExport = async () => {
    setIsExporting(true);
    
    try {
      // Create export job
      const newExportJob: ExportJob = {
        id: Date.now().toString(),
        name: `Export_${format(new Date(), 'yyyy-MM-dd_HH-mm')}`,
        format: exportOptions.format,
        status: 'processing',
        progress: 0,
        recordCount: previewData.length,
        createdAt: new Date()
      };

      setExportHistory(prev => [newExportJob, ...prev]);

      // Simulate export progress
      for (let i = 0; i <= 100; i += 10) {
        await new Promise(resolve => setTimeout(resolve, 200));
        setExportHistory(prev => 
          prev.map(exp => 
            exp.id === newExportJob.id 
              ? { ...exp, progress: i }
              : exp
          )
        );
      }

      // Complete export
      setExportHistory(prev => 
        prev.map(exp => 
          exp.id === newExportJob.id 
            ? { 
                ...exp, 
                status: 'completed' as const,
                completedAt: new Date(),
                fileSize: '1.2 MB',
                downloadUrl: '#'
              }
            : exp
        )
      );

    } catch (error) {
      // Export failed - error handling to be implemented
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadExport = (exportJob: ExportJob) => {
    // Simulate download
    // Downloading export - implementation to be added
  };

  const handleDeleteExport = (exportJob: ExportJob) => {
    setExportHistory(prev => prev.filter(exp => exp.id !== exportJob.id));
  };

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Export Manager</h1>
          <p className="text-gray-600 mt-1">
            Export enriched data in multiple formats with advanced filtering
          </p>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-2"
            aria-label="Close export manager"
          >
            <X className="w-6 h-6" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Configuration */}
        <div className="space-y-6">
          {/* Format Selection */}
          <div className="healthcare-card">
            <div className="healthcare-card-header">
              <h3 className="text-lg font-semibold text-gray-900">Export Format</h3>
            </div>
            <div className="healthcare-card-body">
              <div className="space-y-3">
                {[
                  { value: 'csv', label: 'CSV', description: 'Comma-separated values' },
                  { value: 'excel', label: 'Excel', description: 'Microsoft Excel format' },
                  { value: 'json', label: 'JSON', description: 'JavaScript Object Notation' }
                ].map((format) => (
                  <label key={format.value} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      value={format.value}
                      checked={exportOptions.format === format.value}
                      onChange={(e) => setExportOptions({
                        ...exportOptions,
                        format: e.target.value as ExportFormat
                      })}
                      className="text-blue-600"
                    />
                    <div>
                      <p className="font-medium text-gray-900">{format.label}</p>
                      <p className="text-sm text-gray-500">{format.description}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200 space-y-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={exportOptions.includeHeaders}
                    onChange={(e) => setExportOptions({
                      ...exportOptions,
                      includeHeaders: e.target.checked
                    })}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">Include column headers</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={exportOptions.compressLargeFiles}
                    onChange={(e) => setExportOptions({
                      ...exportOptions,
                      compressLargeFiles: e.target.checked
                    })}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">Compress large files</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={exportOptions.preview}
                    onChange={(e) => setExportOptions({
                      ...exportOptions,
                      preview: e.target.checked
                    })}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">Show preview</span>
                </label>
              </div>
            </div>
          </div>

          {/* Export Actions */}
          <div className="healthcare-card">
            <div className="healthcare-card-body">
              <button
                onClick={handleStartExport}
                disabled={isExporting || previewData.length === 0}
                className="w-full btn-primary flex items-center justify-center gap-2 py-3"
              >
                {isExporting ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Start Export ({previewData.length} records)
                  </>
                )}
              </button>

              {previewData.length === 0 && (
                <p className="text-sm text-gray-500 text-center mt-2">
                  No data matches current filters
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Middle Column - Filters and Columns */}
        <div className="space-y-6">
          <FilterPanel
            filters={exportOptions.filters}
            onFiltersChange={(filters) => setExportOptions({
              ...exportOptions,
              filters
            })}
            availableIndustries={availableIndustries}
            availableStatuses={availableStatuses}
          />

          <ColumnSelector
            columns={exportOptions.columns}
            onColumnsChange={(columns) => setExportOptions({
              ...exportOptions,
              columns
            })}
          />
        </div>

        {/* Right Column - Preview and History */}
        <div className="space-y-6">
          {exportOptions.preview && (
            <PreviewTable
              data={previewData}
              selectedColumns={selectedColumns}
              isLoading={isLoadingPreview}
            />
          )}

          <ExportHistory
            exports={exportHistory}
            onDownload={handleDownloadExport}
            onDelete={handleDeleteExport}
          />
        </div>
      </div>
    </div>
  );
}

export default ExportManager;