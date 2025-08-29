import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, RefreshCw, Clock, CheckCircle2, AlertCircle, ExternalLink, Pause } from 'lucide-react';
import { format } from 'date-fns';
import Navigation from '@/components/layout/Navigation';
import { jobsApi, getApifyStatusColor, getApifyPhaseDisplay } from '@/lib/api';
import { useJobProgress, useApifyProgress } from '@/hooks/useRealtimeUpdates';
import type { JobData, ApifyRunInfo } from '@/types/job.types';
import { cn } from '@/utils';

type JobStatus = 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'FAILED';

interface JobDetailsState {
  job: any | null;
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  apifyRunInfo: ApifyRunInfo | null;
}

// ========================================
// JOB DETAILS PAGE COMPONENT  
// ========================================
export default function JobDetails(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const jobId = parseInt(id || '0', 10);
  
  const [state, setState] = useState<JobDetailsState>({
    job: null,
    loading: true,
    error: null,
    refreshing: false,
    apifyRunInfo: null,
  });

  // Use real-time hooks for progress updates
  const { apifyProgress } = useJobProgress(jobId);
  const { apifyStatus } = useApifyProgress(state.job?.apifyRunId);

  const fetchJob = async (showRefreshing = false) => {
    try {
      if (showRefreshing) {
        setState(prev => ({ ...prev, refreshing: true }));
      } else {
        setState(prev => ({ ...prev, loading: true }));
      }

      const job = await jobsApi.getJobDetails(jobId);
      
      // If job has Apify run ID, fetch run info
      let apifyRunInfo = null;
      if (job.data?.apifyRunId) {
        try {
          const runResponse = await jobsApi.getApifyRunStatus(job.data.apifyRunId);
          apifyRunInfo = runResponse.data;
        } catch (apifyError) {
          // Failed to fetch Apify run info - error handling to be implemented
        }
      }
      
      setState(prev => ({
        ...prev,
        job: job.data ?? null,
        apifyRunInfo: apifyRunInfo ?? null,
        loading: false,
        refreshing: false,
        error: null,
      }));
    } catch (error) {
      setState(prev => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'Failed to fetch job',
      }));
    }
  };

  useEffect(() => {
    if (jobId > 0) {
      fetchJob();
    } else {
      setState(prev => ({ ...prev, loading: false, error: 'Invalid job ID' }));
    }
  }, [jobId]);

  // Auto refresh for in-progress jobs
  useEffect(() => {
    if (state.job?.status === 'IN_PROGRESS') {
      const interval = setInterval(() => {
        fetchJob(true);
      }, 5000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [state.job?.status]);

  const handleExport = async () => {
    if (!state.job) return;
    
    try {
      const blob = await jobsApi.exportJob(state.job.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `enriched-leads-${state.job.id}-${Date.now()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      // Export failed - error handling to be implemented
    }
  };

  const getStatusIcon = (status: JobStatus) => {
    switch (status) {
      case 'PENDING':
        return <Clock className="h-5 w-5 text-yellow-500" />;
      case 'IN_PROGRESS':
        return <RefreshCw className="h-5 w-5 text-blue-500 animate-spin" />;
      case 'PAUSED':
        return <Pause className="h-5 w-5 text-orange-500" />;
      case 'COMPLETED':
        return <CheckCircle2 className="h-5 w-5 text-green-500" />;
      case 'FAILED':
        return <AlertCircle className="h-5 w-5 text-red-500" />;
      default:
        return <Clock className="h-5 w-5 text-gray-500" />;
    }
  };

  const getStatusColor = (status: JobStatus) => {
    switch (status) {
      case 'PENDING':
        return 'text-yellow-700 bg-yellow-100';
      case 'IN_PROGRESS':
        return 'text-blue-700 bg-blue-100';
      case 'PAUSED':
        return 'text-orange-700 bg-orange-100';
      case 'COMPLETED':
        return 'text-green-700 bg-green-100';
      case 'FAILED':
        return 'text-red-700 bg-red-100';
      default:
        return 'text-gray-700 bg-gray-100';
    }
  };

  const calculateProgress = (job: JobData) => {
    if (job.totalRecords === 0) return 0;
    return Math.round((job.processedRecords / job.totalRecords) * 100);
  };

  const calculateSuccessRate = (job: JobData) => {
    if (job.processedRecords === 0) return 0;
    return Math.round((job.successfulMatches / job.processedRecords) * 100);
  };

  if (state.loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-gray-400" />
            <p className="mt-2 text-gray-600">Loading job details...</p>
          </div>
        </div>
      </div>
    );
  }

  if (state.error || !state.job) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <AlertCircle className="h-8 w-8 mx-auto text-red-500" />
            <p className="mt-2 text-red-600">{state.error ?? 'Job not found'}</p>
            <Link
              to="/jobs"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Jobs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const job = state.job;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link
              to="/jobs"
              className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Job Details</h1>
              <p className="text-gray-600">Monitor and manage your enrichment job</p>
            </div>
          </div>
          
          <button
            onClick={() => fetchJob(true)}
            disabled={state.refreshing}
            className={cn(
              'flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-50',
              state.refreshing && 'cursor-not-allowed'
            )}
          >
            <RefreshCw className={cn('h-4 w-4', state.refreshing && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {/* Job Overview */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {getStatusIcon(job.status as JobStatus)}
              <div>
                <h2 className="text-xl font-semibold text-gray-900">{job.filename}</h2>
                <p className="text-gray-600">
                  Job #{job.id} • Created {format(new Date(job.createdAt), 'MMM d, yyyy h:mm a')}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <span className={cn('px-3 py-1 rounded-full text-xs font-medium', getStatusColor(job.status as JobStatus))}>
                {job.status}
              </span>
              {job.status === 'COMPLETED' && (
                <button
                  onClick={handleExport}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Processing Progress</span>
              <span className="text-sm text-gray-600">
                {job.processedRecords} / {job.totalRecords} ({calculateProgress(job)}%)
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className={cn(
                  'h-3 rounded-full transition-all duration-300',
                  job.status === 'COMPLETED' ? 'bg-green-500' :
                  job.status === 'FAILED' ? 'bg-red-500' :
                  job.status === 'IN_PROGRESS' ? 'bg-blue-500' :
                  'bg-gray-400'
                )}
                style={{ width: `${calculateProgress(job)}%` }}
              />
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <p className="text-2xl font-bold text-gray-900">{job.totalRecords}</p>
              <p className="text-xs text-gray-600">Total Records</p>
            </div>
            <div className="text-center p-4 bg-green-50 rounded-lg">
              <p className="text-2xl font-bold text-green-600">{job.successfulMatches}</p>
              <p className="text-xs text-gray-600">Successful Matches</p>
            </div>
            <div className="text-center p-4 bg-red-50 rounded-lg">
              <p className="text-2xl font-bold text-red-600">{job.failedMatches}</p>
              <p className="text-xs text-gray-600">Failed Matches</p>
            </div>
            <div className="text-center p-4 bg-blue-50 rounded-lg">
              <p className="text-2xl font-bold text-blue-600">{calculateSuccessRate(job)}%</p>
              <p className="text-xs text-gray-600">Success Rate</p>
            </div>
          </div>
        </div>

        {/* Apify Run Status */}
        {state.job.apifyRunId && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Apify Actor Status</h3>
              <div className="flex items-center gap-2">
                <span className={cn('px-3 py-1 rounded-full text-xs font-medium', 
                  getApifyStatusColor(apifyStatus ?? state.apifyRunInfo?.status ?? 'READY')
                )}>
                  {apifyStatus ?? state.apifyRunInfo?.status ?? 'READY'}
                </span>
                {state.job.apifyRunId && (
                  <a 
                    href={`https://console.apify.com/actors/runs/${state.job.apifyRunId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                    View in Apify Console
                  </a>
                )}
              </div>
            </div>
            
            {apifyProgress && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">
                      {getApifyPhaseDisplay(apifyProgress.phase)}
                    </span>
                    {apifyProgress.processedRecords && apifyProgress.totalRecords && (
                      <span className="text-sm text-gray-600">
                        {apifyProgress.processedRecords} / {apifyProgress.totalRecords}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600">{apifyProgress.message}</p>
                  
                  {apifyProgress.processedRecords && apifyProgress.totalRecords && (
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                        style={{ 
                          width: `${Math.round((apifyProgress.processedRecords / apifyProgress.totalRecords) * 100)}%` 
                        }}
                      />
                    </div>
                  )}
                </div>
                
                {apifyProgress.estimatedTimeRemaining && (
                  <div className="text-sm text-gray-600">
                    Estimated time remaining: {Math.round(apifyProgress.estimatedTimeRemaining / 60)} minutes
                  </div>
                )}
              </div>
            )}
            
            {state.apifyRunInfo?.stats && (
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                {state.apifyRunInfo.stats.durationMillis && (
                  <div>
                    <span className="text-gray-600">Duration:</span>
                    <div className="font-medium">
                      {Math.round(state.apifyRunInfo.stats.durationMillis / 1000)}s
                    </div>
                  </div>
                )}
                {state.apifyRunInfo.stats.memMaxBytes && (
                  <div>
                    <span className="text-gray-600">Memory Peak:</span>
                    <div className="font-medium">
                      {Math.round(state.apifyRunInfo.stats.memMaxBytes / 1024 / 1024)}MB
                    </div>
                  </div>
                )}
                {state.apifyRunInfo.usageTotalUsd && (
                  <div>
                    <span className="text-gray-600">Cost:</span>
                    <div className="font-medium">
                      ${state.apifyRunInfo.usageTotalUsd.toFixed(4)}
                    </div>
                  </div>
                )}
                {state.apifyRunInfo.stats.cpuAvgUsage && (
                  <div>
                    <span className="text-gray-600">Avg CPU:</span>
                    <div className="font-medium">
                      {state.apifyRunInfo.stats.cpuAvgUsage.toFixed(1)}%
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Processing Status */}
        {job.status === 'IN_PROGRESS' && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-blue-600 animate-spin" />
              <div>
                <h3 className="text-sm font-medium text-blue-900">Processing in progress...</h3>
                <p className="text-xs text-blue-700">
                  {state.job.apifyRunId ? 
                    'Your job is being processed by Apify actors. Real-time updates will appear above.' :
                    'This page will automatically refresh every 5 seconds to show the latest progress.'
                  }
                </p>
              </div>
            </div>
          </div>
        )}

        {job.status === 'COMPLETED' && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <div>
                <h3 className="text-sm font-medium text-green-900">Job completed successfully!</h3>
                <p className="text-xs text-green-700">
                  Your enriched CSV file has been generated and is available for export. 
                  You can also find it in the backend/exports folder.
                </p>
              </div>
            </div>
          </div>
        )}

        {job.status === 'FAILED' && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <div>
                <h3 className="text-sm font-medium text-red-900">Job failed</h3>
                <p className="text-xs text-red-700">
                  There was an error processing this job. Check the logs for more details.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Timeline */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Job Timeline</h3>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <div>
                <p className="text-sm font-medium text-gray-900">Job Created</p>
                <p className="text-xs text-gray-500">{format(new Date(job.createdAt), 'MMM d, yyyy h:mm:ss a')}</p>
              </div>
            </div>
            {job.updatedAt !== job.createdAt && (
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-2 h-2 rounded-full',
                  job.status === 'COMPLETED' ? 'bg-green-500' :
                  job.status === 'FAILED' ? 'bg-red-500' :
                  'bg-yellow-500'
                )}></div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Last Updated</p>
                  <p className="text-xs text-gray-500">{format(new Date(job.updatedAt), 'MMM d, yyyy h:mm:ss a')}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
