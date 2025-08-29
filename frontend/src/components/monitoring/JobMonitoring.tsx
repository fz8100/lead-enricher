/**
 * Job Monitoring Component
 * Detailed job progress tracking and statistics for healthcare lead enrichment
 */

import { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Filter,
  Search,
  Download,
  Clock,
  CheckCircle2,
  XCircle,
  TrendingUp,
  BarChart3,
  Users,
  Target,
  Eye
} from 'lucide-react';
import { cn } from '@/utils';
import { format } from 'date-fns';
import type { JobData, JobDetails } from '@/types/job.types';
import { JobStatus } from '@/types/index';
import { ProgressBar, CircularProgress } from '@/components/ui/ProgressVisualization';

interface JobMonitoringProps {
  className?: string;
}

interface JobTableProps {
  jobs: JobData[];
  selectedJobs: Set<number>;
  onJobSelect: (jobId: number) => void;
  onJobAction: (jobId: number, action: 'pause' | 'resume' | 'cancel' | 'view' | 'export') => void;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  onSort: (field: string) => void;
}

interface JobDetailsPanelProps {
  job: JobData | null;
  onClose: () => void;
  className?: string;
}

interface JobFiltersProps {
  filters: JobFilters;
  onFiltersChange: (filters: JobFilters) => void;
  className?: string;
}

interface JobFilters {
  status: string;
  dateRange: 'today' | 'week' | 'month' | 'all';
  search: string;
  minConfidence: number;
  showFailedOnly: boolean;
}

interface JobStatsProps {
  jobs: JobData[];
  className?: string;
}

// Job Statistics Component
function JobStats({ jobs, className }: JobStatsProps) {
  const stats = useMemo(() => {
    const totalJobs = jobs.length;
    const activeJobs = jobs.filter(job => 
      typeof job.status === 'string' && job.status === 'IN_PROGRESS'
    ).length;
    const completedJobs = jobs.filter(job => 
      typeof job.status === 'string' && job.status === 'COMPLETED'
    ).length;
    const failedJobs = jobs.filter(job => 
      typeof job.status === 'string' && job.status === 'FAILED'
    ).length;
    
    const totalRecords = jobs.reduce((sum, job) => 
      sum + (typeof job.totalRecords === 'number' ? job.totalRecords : 0), 0
    );
    const processedRecords = jobs.reduce((sum, job) => 
      sum + (typeof job.processedRecords === 'number' ? job.processedRecords : 0), 0
    );
    const successfulMatches = jobs.reduce((sum, job) => 
      sum + (typeof job.successfulMatches === 'number' ? job.successfulMatches : 0), 0
    );
    
    const successRate = processedRecords > 0 ? (successfulMatches / processedRecords) * 100 : 0;
    const completionRate = totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0;
    
    return {
      totalJobs,
      activeJobs,
      completedJobs,
      failedJobs,
      totalRecords,
      processedRecords,
      successfulMatches,
      successRate,
      completionRate
    };
  }, [jobs]);

  const statCards = [
    {
      label: 'Total Jobs',
      value: stats.totalJobs,
      icon: BarChart3,
      color: 'text-blue-600 bg-blue-50',
      change: null
    },
    {
      label: 'Active Jobs',
      value: stats.activeJobs,
      icon: Play,
      color: 'text-green-600 bg-green-50',
      change: null
    },
    {
      label: 'Success Rate',
      value: `${Math.round(stats.successRate)}%`,
      icon: Target,
      color: 'text-purple-600 bg-purple-50',
      change: { value: 2.3, isPositive: true }
    },
    {
      label: 'Records Processed',
      value: stats.processedRecords.toLocaleString(),
      icon: Users,
      color: 'text-orange-600 bg-orange-50',
      change: null
    }
  ];

  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6', className)}>
      {statCards.map((stat) => (
        <div key={stat.label} className="healthcare-card healthcare-card-body">
          <div className="flex items-center gap-4">
            <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', stat.color)}>
              <stat.icon className="w-6 h-6" />
            </div>
            
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-600 font-medium">{stat.label}</p>
                {stat.change && (
                  <div className={cn(
                    'flex items-center text-xs font-medium',
                    stat.change.isPositive ? 'text-green-600' : 'text-red-600'
                  )}>
                    <TrendingUp className={cn(
                      'w-3 h-3 mr-1',
                      !stat.change.isPositive && 'rotate-180'
                    )} />
                    {stat.change.value}%
                  </div>
                )}
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-1">{stat.value}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Job Filters Component
function JobFilters({ filters, onFiltersChange, className }: JobFiltersProps) {
  return (
    <div className={cn('healthcare-card', className)}>
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          Filter Jobs
        </h3>
      </div>
      
      <div className="healthcare-card-body">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
                className="healthcare-input pl-10"
                placeholder="Job name or ID..."
              />
            </div>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              value={filters.status}
              onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
              className="healthcare-input"
            >
              <option value="all">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PAUSED">Paused</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date Range
            </label>
            <select
              value={filters.dateRange}
              onChange={(e) => onFiltersChange({ 
                ...filters, 
                dateRange: e.target.value as JobFilters['dateRange']
              })}
              className="healthcare-input"
            >
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
            </select>
          </div>

          {/* Confidence Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Min Confidence
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={filters.minConfidence}
              onChange={(e) => onFiltersChange({ 
                ...filters, 
                minConfidence: parseInt(e.target.value) 
              })}
              className="w-full"
            />
            <div className="text-xs text-gray-500 text-center mt-1">
              {filters.minConfidence}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 mt-4 pt-4 border-t border-gray-200">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.showFailedOnly}
              onChange={(e) => onFiltersChange({ 
                ...filters, 
                showFailedOnly: e.target.checked 
              })}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">Show failed jobs only</span>
          </label>
        </div>
      </div>
    </div>
  );
}

// Job Table Component
function JobTable({ 
  jobs, 
  selectedJobs, 
  onJobSelect, 
  onJobAction, 
  sortBy, 
  sortOrder, 
  onSort 
}: JobTableProps) {
  const getStatusIcon = (status: JobData['status']) => {
    switch (status) {
      case 'COMPLETED':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'FAILED':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'IN_PROGRESS':
        return <Play className="w-4 h-4 text-blue-500" />;
      case 'PAUSED':
        return <Pause className="w-4 h-4 text-yellow-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: JobData['status']) => {
    switch (status) {
      case 'COMPLETED':
        return 'status-indicator bg-green-100 text-green-800';
      case 'FAILED':
        return 'status-indicator bg-red-100 text-red-800';
      case 'IN_PROGRESS':
        return 'status-indicator bg-blue-100 text-blue-800';
      case 'PAUSED':
        return 'status-indicator bg-yellow-100 text-yellow-800';
      default:
        return 'status-indicator bg-gray-100 text-gray-800';
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      onSort(field); // This will toggle the order
    } else {
      onSort(field);
    }
  };

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Job History</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="healthcare-table">
          <thead>
            <tr>
              <th className="w-12">
                <input
                  type="checkbox"
                  onChange={(e) => {
                    if (e.target.checked) {
                      jobs.forEach(job => onJobSelect(job.id));
                    } else {
                      selectedJobs.forEach(id => onJobSelect(id));
                    }
                  }}
                  className="rounded border-gray-300"
                />
              </th>
              <th>
                <button
                  onClick={() => handleSort('filename')}
                  className="flex items-center gap-1 font-semibold"
                >
                  Job Name
                  {sortBy === 'filename' && (
                    <span>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                  )}
                </button>
              </th>
              <th>
                <button
                  onClick={() => handleSort('status')}
                  className="flex items-center gap-1 font-semibold"
                >
                  Status
                  {sortBy === 'status' && (
                    <span>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                  )}
                </button>
              </th>
              <th>Progress</th>
              <th>
                <button
                  onClick={() => handleSort('totalRecords')}
                  className="flex items-center gap-1 font-semibold"
                >
                  Records
                  {sortBy === 'totalRecords' && (
                    <span>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                  )}
                </button>
              </th>
              <th>Success Rate</th>
              <th>
                <button
                  onClick={() => handleSort('createdAt')}
                  className="flex items-center gap-1 font-semibold"
                >
                  Created
                  {sortBy === 'createdAt' && (
                    <span>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                  )}
                </button>
              </th>
              <th className="w-20">Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const processedRecords = typeof job.processedRecords === 'number' ? job.processedRecords : 0;
              const successfulMatches = typeof job.successfulMatches === 'number' ? job.successfulMatches : 0;
              const totalRecords = typeof job.totalRecords === 'number' ? job.totalRecords : 0;
              const status = typeof job.status === 'string' ? job.status as JobStatus : JobStatus.PENDING;
              const filename = typeof job.filename === 'string' ? job.filename : 'Unknown';
              
              const successRate = processedRecords > 0 
                ? (successfulMatches / processedRecords) * 100 
                : 0;

              return (
                <tr 
                  key={job.id}
                  className={cn(
                    selectedJobs.has(job.id) && 'bg-blue-50'
                  )}
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedJobs.has(job.id)}
                      onChange={() => onJobSelect(job.id)}
                      className="rounded border-gray-300"
                    />
                  </td>
                  
                  <td>
                    <div className="flex items-center gap-3">
                      {getStatusIcon(status)}
                      <div>
                        <p className="font-medium text-gray-900">{filename}</p>
                        <p className="text-sm text-gray-500">#{job.id}</p>
                      </div>
                    </div>
                  </td>
                  
                  <td>
                    <span className={getStatusColor(status)}>
                      {status.replace('_', ' ').toLowerCase()}
                    </span>
                  </td>
                  
                  <td>
                    <div className="w-32">
                      <ProgressBar
                        value={processedRecords}
                        max={totalRecords}
                        size="sm"
                        showLabel={false}
                        variant={
                          status === 'COMPLETED' ? 'success' :
                          status === 'FAILED' ? 'error' :
                          status === 'IN_PROGRESS' ? 'primary' : 'primary'
                        }
                      />
                      <div className="text-xs text-gray-500 mt-1">
                        {processedRecords} / {totalRecords}
                      </div>
                    </div>
                  </td>
                  
                  <td>
                    <div className="text-center">
                      <p className="font-medium text-gray-900">
                        {totalRecords.toLocaleString()}
                      </p>
                      <p className="text-xs text-gray-500">records</p>
                    </div>
                  </td>
                  
                  <td>
                    <div className="text-center">
                      <p className={cn(
                        'font-medium',
                        successRate >= 80 ? 'text-green-600' :
                        successRate >= 60 ? 'text-yellow-600' : 'text-red-600'
                      )}>
                        {Math.round(successRate)}%
                      </p>
                      <p className="text-xs text-gray-500">
                        {successfulMatches}/{processedRecords}
                      </p>
                    </div>
                  </td>
                  
                  <td>
                    <div className="text-sm text-gray-600">
                      {format(new Date(job.createdAt), 'MMM dd')}
                    </div>
                    <div className="text-xs text-gray-500">
                      {format(new Date(job.createdAt), 'HH:mm')}
                    </div>
                  </td>
                  
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onJobAction(job.id, 'view')}
                        className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                        title="View details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      
                      {status === 'COMPLETED' && (
                        <button
                          onClick={() => onJobAction(job.id, 'export')}
                          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                          title="Export results"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                      
                      {status === 'IN_PROGRESS' && (
                        <button
                          onClick={() => onJobAction(job.id, 'pause')}
                          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                          title="Pause job"
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                      )}
                      
                      {status === 'PAUSED' && (
                        <button
                          onClick={() => onJobAction(job.id, 'resume')}
                          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                          title="Resume job"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {jobs.length === 0 && (
        <div className="healthcare-card-body text-center py-12">
          <BarChart3 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No Jobs Found</h3>
          <p className="text-gray-600">No jobs match your current filters.</p>
        </div>
      )}
    </div>
  );
}

// Job Details Panel Component
function JobDetailsPanel({ job, onClose, className }: JobDetailsPanelProps) {
  if (!job) return null;

  // Safe access to job properties
  const safeJob = {
    id: job.id ?? 0,
    filename: typeof job.filename === 'string' ? job.filename : 'Unknown',
    status: typeof job.status === 'string' ? job.status : 'UNKNOWN',
    createdAt: job.createdAt,
    processedRecords: typeof job.processedRecords === 'number' ? job.processedRecords : 0,
    totalRecords: typeof job.totalRecords === 'number' ? job.totalRecords : 0,
    successfulMatches: typeof job.successfulMatches === 'number' ? job.successfulMatches : 0,
    failedMatches: typeof job.failedMatches === 'number' ? job.failedMatches : 0,
    leads: job.leads,
    progress: (job as any).progress
  };

  return (
    <div className={cn('healthcare-card', className)}>
      <div className="healthcare-card-header">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Job Details</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            ×
          </button>
        </div>
      </div>

      <div className="healthcare-card-body space-y-6">
        {/* Basic Info */}
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Basic Information</h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Job ID:</span>
              <p className="font-medium text-gray-900">#{safeJob.id}</p>
            </div>
            <div>
              <span className="text-gray-500">Filename:</span>
              <p className="font-medium text-gray-900">{safeJob.filename}</p>
            </div>
            <div>
              <span className="text-gray-500">Status:</span>
              <p className="font-medium text-gray-900">{safeJob.status}</p>
            </div>
            <div>
              <span className="text-gray-500">Created:</span>
              <p className="font-medium text-gray-900">
                {format(new Date(safeJob.createdAt), 'MMM dd, yyyy HH:mm')}
              </p>
            </div>
          </div>
        </div>

        {/* Progress Overview */}
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Progress Overview</h4>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <CircularProgress
                value={safeJob.processedRecords}
                max={safeJob.totalRecords}
                size={120}
                variant="primary"
                label="Overall"
              />
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Total Records</span>
                <span className="font-medium">{safeJob.totalRecords.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Processed</span>
                <span className="font-medium">{safeJob.processedRecords.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Successful</span>
                <span className="font-medium text-green-600">{safeJob.successfulMatches.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Failed</span>
                <span className="font-medium text-red-600">{safeJob.failedMatches.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Performance Metrics */}
        {(job as any).progress && (
          <div>
            <h4 className="text-sm font-semibold text-gray-900 mb-3">Performance Metrics</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <div className="text-lg font-bold text-blue-600">
                  {(job as any).progress.processingRate}/min
                </div>
                <div className="text-xs text-blue-700">Processing Rate</div>
              </div>
              <div className="text-center p-3 bg-purple-50 rounded-lg">
                <div className="text-lg font-bold text-purple-600">
                  {Math.round((job as any).progress.averageConfidence)}%
                </div>
                <div className="text-xs text-purple-700">Avg Confidence</div>
              </div>
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <div className="text-lg font-bold text-green-600">
                  {Math.round((job as any).progress.successRate)}%
                </div>
                <div className="text-xs text-green-700">Success Rate</div>
              </div>
              <div className="text-center p-3 bg-orange-50 rounded-lg">
                <div className="text-lg font-bold text-orange-600">
                  {Math.round((job as any).progress.estimatedTimeRemaining)}m
                </div>
                <div className="text-xs text-orange-700">ETA</div>
              </div>
            </div>
          </div>
        )}

        {/* Recent Leads */}
        {job.leads && job.leads.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-gray-900 mb-3">Recent Leads</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {job.leads.slice(0, 10).map((lead: any) => (
                <div
                  key={lead.id}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {lead.organizationName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {lead.city}, {lead.state}
                    </p>
                  </div>
                  <div className="text-right">
                    {lead.confidenceScore && (
                      <div className={cn(
                        'text-xs font-medium px-2 py-1 rounded',
                        lead.confidenceScore >= 80 ? 'bg-green-100 text-green-800' :
                        lead.confidenceScore >= 60 ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      )}>
                        {lead.confidenceScore}%
                      </div>
                    )}
                    <p className="text-xs text-gray-500 mt-1">
                      {lead.platforms?.join(', ') || 'N/A'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Main Job Monitoring Component
export function JobMonitoring({ className }: JobMonitoringProps) {
  const [jobs, setJobs] = useState<JobData[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobData | null>(null);
  const [selectedJobs, setSelectedJobs] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  const [filters, setFilters] = useState<JobFilters>({
    status: 'all',
    dateRange: 'week',
    search: '',
    minConfidence: 0,
    showFailedOnly: false
  });

  // Load jobs data
  useEffect(() => {
    const loadJobs = async () => {
      setIsLoading(true);
      try {
        // Mock data - replace with actual API call
        const mockJobs: JobData[] = [
          {
            id: 1,
            filename: 'healthcare_leads_batch_1.csv',
            status: 'COMPLETED' as any,
            totalRecords: 1250,
            processedRecords: 1250,
            successfulMatches: 1089,
            failedMatches: 161,
            createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
            updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
          },
          {
            id: 2,
            filename: 'medical_practices_california.csv',
            status: 'IN_PROGRESS' as any,
            totalRecords: 850,
            processedRecords: 623,
            successfulMatches: 567,
            failedMatches: 56,
            createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
            updatedAt: new Date().toISOString()
          }
        ];
        
        setJobs(mockJobs);
      } catch (error) {
        // Failed to load jobs - error handling to be implemented
      } finally {
        setIsLoading(false);
      }
    };

    loadJobs();
  }, [filters]);

  // Filter and sort jobs
  const filteredJobs = useMemo(() => {
    let filtered = jobs.filter(job => {
      if (filters.status !== 'all' && (typeof job.status !== 'string' || job.status !== filters.status)) return false;
      if (filters.showFailedOnly && (typeof job.status !== 'string' || job.status !== 'FAILED')) return false;
      if (filters.search && (typeof job.filename !== 'string' || !job.filename.toLowerCase().includes(filters.search.toLowerCase()))) return false;
      
      return true;
    });

    // Sort jobs
    filtered.sort((a, b) => {
      let aValue: string | number | Date = a[sortBy as keyof JobData] as string | number | Date;
      let bValue: string | number | Date = b[sortBy as keyof JobData] as string | number | Date;
      
      if (sortBy === 'createdAt') {
        aValue = new Date(aValue).getTime();
        bValue = new Date(bValue).getTime();
      }
      
      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    return filtered;
  }, [jobs, filters, sortBy, sortOrder]);

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleJobSelect = (jobId: number) => {
    setSelectedJobs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(jobId)) {
        newSet.delete(jobId);
      } else {
        newSet.add(jobId);
      }
      return newSet;
    });
  };

  const handleJobAction = async (jobId: number, action: string) => {
    // Performing job action - implementation to be added
    
    if (action === 'view') {
      // Load job details
      const jobDetails: JobDetails = {
        ...jobs.find(j => j.id === jobId)!,
        progress: {
          overallProgress: 73,
          processingRate: 45,
          averageConfidence: 82,
          estimatedTimeRemaining: 12,
          successRate: 87,
          errorRate: 3
        },
        leads: [
          {
            id: 1,
            organizationName: 'Smith Medical Practice',
            organizationPhone: '(555) 123-4567',
            city: 'Los Angeles',
            state: 'CA',
            status: 'COMPLETED' as any,
            confidenceScore: 85,
            platforms: ['Google', 'Yelp'],
            requiresReview: false
          }
        ]
      };
      setSelectedJob(jobDetails as unknown as JobData);
    }
  };

  if (isLoading) {
    return (
      <div className={cn('space-y-6', className)}>
        <div className="healthcare-card healthcare-card-body">
          <div className="loading-skeleton h-8 w-64 mb-4" />
          <div className="loading-skeleton h-4 w-96" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-8', className)}>
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Job Monitoring</h1>
        <p className="text-gray-600">
          Monitor and manage healthcare lead enrichment jobs
        </p>
      </div>

      {/* Statistics */}
      <JobStats jobs={jobs} />

      {/* Filters */}
      <JobFilters
        filters={filters}
        onFiltersChange={setFilters}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Job Table */}
        <div className="lg:col-span-2">
          <JobTable
            jobs={filteredJobs}
            selectedJobs={selectedJobs}
            onJobSelect={handleJobSelect}
            onJobAction={handleJobAction}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
          />
        </div>

        {/* Job Details Panel */}
        <div>
          <JobDetailsPanel
            job={selectedJob}
            onClose={() => setSelectedJob(null)}
          />
        </div>
      </div>
    </div>
  );
}

export default JobMonitoring;