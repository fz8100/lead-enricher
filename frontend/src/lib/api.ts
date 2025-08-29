/**
 * API utility functions for Lead Enricher
 */

import type { ApiResponse, JobCreateResponse, JobData, JobDetails, ProgressUpdate, AppConfig, ApifyRunInfo, ApifyLogEntry } from '../types/job.types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3010') + '/api';

class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiRequest<T>(
  endpoint: string, 
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  try {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new ApiError(response.status, data.error || 'Request failed', data);
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    
    // Network or parsing error
    throw new ApiError(0, 'Network error or server unavailable');
  }
}

// Job API functions
export const jobsApi = {
  // Create new job by uploading CSV
  async createJob(file: File): Promise<JobCreateResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/jobs`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new ApiError(response.status, data.error || 'Upload failed', data);
    }

    return data;
  },

  // Get all jobs
  async getJobs(params?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<ApiResponse<JobData[]>> {
    const queryParams = new URLSearchParams();
    if (params?.status) queryParams.append('status', params.status);
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.offset) queryParams.append('offset', params.offset.toString());

    const endpoint = `/jobs${queryParams.toString() ? `?${queryParams}` : ''}`;
    return apiRequest<JobData[]>(endpoint);
  },

  // Get job details
  async getJobDetails(jobId: number): Promise<ApiResponse<JobDetails>> {
    return apiRequest<JobDetails>(`/jobs/${jobId}`);
  },

  // Get job progress
  async getJobProgress(jobId: number): Promise<ApiResponse<ProgressUpdate>> {
    return apiRequest<ProgressUpdate>(`/jobs/${jobId}/progress`);
  },

  // Get Apify run status
  async getApifyRunStatus(runId: string): Promise<ApiResponse<ApifyRunInfo>> {
    return apiRequest<ApifyRunInfo>(`/apify/runs/${runId}/status`);
  },

  // Get Apify run logs
  async getApifyRunLogs(runId: string): Promise<ApiResponse<ApifyLogEntry[]>> {
    return apiRequest<ApifyLogEntry[]>(`/apify/runs/${runId}/logs`);
  },

  // Get Apify dataset results
  async getApifyDataset(datasetId: string): Promise<ApiResponse<any[]>> {
    return apiRequest<any[]>(`/apify/datasets/${datasetId}/items`);
  },

  // Abort Apify run
  async abortApifyRun(runId: string): Promise<ApiResponse> {
    return apiRequest(`/apify/runs/${runId}/abort`, { method: 'POST' });
  },

  // Pause job
  async pauseJob(jobId: number): Promise<ApiResponse> {
    return apiRequest(`/jobs/${jobId}/pause`, { method: 'POST' });
  },

  // Resume job
  async resumeJob(jobId: number): Promise<ApiResponse> {
    return apiRequest(`/jobs/${jobId}/resume`, { method: 'POST' });
  },

  // Delete job
  async deleteJob(jobId: number): Promise<ApiResponse> {
    return apiRequest(`/jobs/${jobId}`, { method: 'DELETE' });
  },

  // Export job results
  async exportJob(jobId: number): Promise<Blob> {
    const response = await fetch(`${API_BASE_URL}/jobs/${jobId}/export`);
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new ApiError(response.status, errorData.error || 'Export failed');
    }

    return response.blob();
  },
};

// Configuration API
export const configApi = {
  // Get app configuration
  async getConfig(): Promise<ApiResponse<AppConfig>> {
    return apiRequest<AppConfig>('/config');
  },
};

// Health check
export const healthApi = {
  async checkHealth(): Promise<ApiResponse> {
    return apiRequest('/health');
  },
};

// CSV API functions
export const csvApi = {
  async validate(file: File): Promise<ApiResponse<any>> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/csv/validate`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new ApiError(response.status, data.error || 'Validation failed', data);
    }

    return data;
  },
};

// Helper functions
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const formatDuration = (minutes: number): string => {
  if (minutes < 1) return 'Less than 1 minute';
  if (minutes < 60) return `${Math.round(minutes)} minutes`;
  
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  
  if (hours === 1) {
    return remainingMinutes > 0 ? `1 hour ${remainingMinutes} minutes` : '1 hour';
  }
  
  return remainingMinutes > 0 
    ? `${hours} hours ${remainingMinutes} minutes` 
    : `${hours} hours`;
};

export const getStatusColor = (status: string): string => {
  switch (status) {
    case 'PENDING':
      return 'text-yellow-600 bg-yellow-100';
    case 'IN_PROGRESS':
      return 'text-blue-600 bg-blue-100';
    case 'PAUSED':
      return 'text-orange-600 bg-orange-100';
    case 'COMPLETED':
      return 'text-green-600 bg-green-100';
    case 'FAILED':
      return 'text-red-600 bg-red-100';
    default:
      return 'text-gray-600 bg-gray-100';
  }
};

export const getApifyStatusColor = (status: string): string => {
  switch (status) {
    case 'READY':
      return 'text-gray-600 bg-gray-100';
    case 'RUNNING':
      return 'text-blue-600 bg-blue-100';
    case 'SUCCEEDED':
      return 'text-green-600 bg-green-100';
    case 'FAILED':
      return 'text-red-600 bg-red-100';
    case 'TIMED-OUT':
      return 'text-orange-600 bg-orange-100';
    case 'ABORTED':
      return 'text-gray-600 bg-gray-200';
    default:
      return 'text-gray-600 bg-gray-100';
  }
};

export const getApifyPhaseDisplay = (phase: string): string => {
  switch (phase) {
    case 'INITIALIZING':
      return 'Initializing Apify Actor';
    case 'UPLOADING':
      return 'Uploading CSV Data';
    case 'SCRAPING':
      return 'Scraping Business Data';
    case 'PROCESSING':
      return 'Processing Results';
    case 'COMPLETED':
      return 'Processing Complete';
    default:
      return phase;
  }
};

// Apify API functions
export const apifyApi = {
  // Get run status
  async getRunStatus(runId: string): Promise<ApifyRunInfo> {
    const response = await jobsApi.getApifyRunStatus(runId);
    return response.data!;
  },

  // Get run logs
  async getRunLogs(runId: string): Promise<ApifyLogEntry[]> {
    const response = await jobsApi.getApifyRunLogs(runId);
    return response.data || [];
  },

  // Get dataset results
  async getDatasetResults(datasetId: string): Promise<any[]> {
    const response = await jobsApi.getApifyDataset(datasetId);
    return response.data || [];
  },

  // Abort run
  async abortRun(runId: string): Promise<void> {
    await jobsApi.abortApifyRun(runId);
  },
};

// Combined API object for easier access
export const api = {
  jobs: jobsApi,
  config: configApi,
  health: healthApi,
  apify: apifyApi,
  csv: csvApi,
};

export { ApiError };