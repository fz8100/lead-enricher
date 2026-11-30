import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  Download,
  Pause,
  RefreshCw,
  Upload,
  ExternalLink
} from 'lucide-react';
import { format } from 'date-fns';
import Navigation from '@/components/layout/Navigation';
import { jobsApi, getApifyStatusColor, getApifyPhaseDisplay } from '@/lib/api';
import { useBatchProgress } from '@/hooks/useRealtimeUpdates';
import type { JobData } from '@/types/job.types';
import { cn } from '@/utils';

type JobStatus = 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'FAILED';

interface JobsPageState {
  jobs: JobData[];
  loading: boolean;
  error: string | null;
  refreshing: boolean;
}

export default function Jobs() {
  const [state, setState] = useState<JobsPageState>({
    jobs: [],
    loading: true,
    error: null,
    refreshing: false,
  });

  // Use real-time progress updates for all jobs
  const jobIds = state.jobs.map(job => job.id);
  const progressMap = useBatchProgress(jobIds);

  const fetchJobs = async (showRefreshing = false) => {
    try {
      if (showRefreshing) {
        setState(prev => ({ ...prev, refreshing: true }));
      } else {
        setState(prev => ({ ...prev, loading: true }));
      }

      const response = await jobsApi.getJobs();
      setState(prev => ({
        ...prev,
        jobs: response.jobs ?? [],
        loading: false,
        refreshing: false,
        error: null,
      }));
    } catch (error) {
      setState(prev => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'Failed to fetch jobs',
      }));
    }
  };

  useEffect(() => {
    void fetchJobs();
  }, []);

  const handleRefresh = () => {
    void fetchJobs(true);
  };

  const getStatusIcon = (status: JobStatus) => {
    switch (status) {
      case 'PENDING':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'IN_PROGRESS':
        return <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'PAUSED':
        return <Pause className="h-4 w-4 text-orange-500" />;
      case 'COMPLETED':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'FAILED':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <FileText className="h-4 w-4 text-gray-500" />;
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

  const exportJob = async (jobId: number) => {
    try {
      const blob = await jobsApi.exportJob(jobId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `enriched-leads-${jobId}-${Date.now()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      // Export failed - error handling to be implemented
    }
  };

  if (state.loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-gray-400" />
            <p className="mt-2 text-gray-600">Loading jobs...</p>
          </div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <AlertCircle className="h-8 w-8 mx-auto text-red-500" />
            <p className="mt-2 text-red-600">{state.error}</p>
            <button
              onClick={() => void fetchJobs()}
              className="mt-4 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Jobs</h1>
            <p className="mt-2 text-gray-600">
              Monitor and manage your lead enrichment jobs
            </p>
          </div>
          <button
            onClick={handleRefresh}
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

        {/* Jobs List */}
        {state.jobs.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow-sm">
            <FileText className="h-12 w-12 mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No jobs found</h3>
            <p className="text-gray-600 mb-4">Start by uploading a CSV file to create your first job.</p>
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
            >
              <Upload className="h-4 w-4" />
              Upload CSV
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {state.jobs.map((job) => (
              <div key={job.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(job.status as JobStatus)}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        {job.filename}
                      </h3>
                      <p className="text-sm text-gray-500">
                        Job #{job.id} • Created {format(new Date(job.createdAt), 'MMM d, yyyy h:mm a')}
                        {job.apifyRunId && (
                          <>
                            {' • '}
                            <a 
                              href={`https://console.apify.com/actors/runs/${job.apifyRunId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800"
                            >
                              Apify Run
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <span className={cn('px-3 py-1 rounded-full text-xs font-medium', getStatusColor(job.status as JobStatus))}>
                      {job.status}
                    </span>
                    {job.apifyStatus && (
                      <span className={cn('px-3 py-1 rounded-full text-xs font-medium', getApifyStatusColor(job.apifyStatus))}>
                        Apify: {job.apifyStatus}
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Progress</span>
                    <span className="text-sm text-gray-600">
                      {job.processedRecords} / {job.totalRecords} ({calculateProgress(job)}%)
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={cn(
                        'h-2 rounded-full transition-all duration-300',
                        job.status === 'COMPLETED' ? 'bg-green-500' :
                        job.status === 'FAILED' ? 'bg-red-500' :
                        'bg-blue-500'
                      )}
                      style={{ width: `${calculateProgress(job)}%` }}
                    />
                  </div>
                  
                  {/* Apify Progress */}
                  {job.apifyProgress && progressMap[job.id]?.apifyPhase && (
                    <div className="mt-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-blue-700">
                          {getApifyPhaseDisplay(progressMap[job.id]?.apifyPhase ?? '')}
                        </span>
                        {job.apifyProgress.processedRecords && job.apifyProgress.totalRecords && (
                          <span className="text-xs text-blue-600">
                            {job.apifyProgress.processedRecords} / {job.apifyProgress.totalRecords}
                          </span>
                        )}
                      </div>
                      {job.apifyProgress.processedRecords && job.apifyProgress.totalRecords && (
                        <div className="w-full bg-blue-100 rounded-full h-1">
                          <div
                            className="bg-blue-500 h-1 rounded-full transition-all duration-300"
                            style={{ 
                              width: `${Math.round((job.apifyProgress.processedRecords / job.apifyProgress.totalRecords) * 100)}%` 
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <p className="text-2xl font-bold text-green-600">{job.successfulMatches}</p>
                    <p className="text-xs text-gray-600">Successful Matches</p>
                  </div>
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <p className="text-2xl font-bold text-red-600">{job.failedMatches}</p>
                    <p className="text-xs text-gray-600">Failed Matches</p>
                  </div>
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <p className="text-2xl font-bold text-blue-600">{calculateSuccessRate(job)}%</p>
                    <p className="text-xs text-gray-600">Success Rate</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to={`/jobs/${job.id}`}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-gray-900 border border-gray-300 rounded-md hover:border-gray-400"
                  >
                    <Eye className="h-4 w-4" />
                    View Details
                  </Link>
                  
                  {job.status === 'COMPLETED' && (
                    <button
                      onClick={() => void exportJob(job.id)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-green-600 hover:bg-green-700 rounded-md"
                    >
                      <Download className="h-4 w-4" />
                      Export CSV
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}