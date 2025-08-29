import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { UploadFormData } from '@/types';

const QUERY_KEYS = {
  jobs: ['jobs'] as const,
  job: (id: string) => ['jobs', id] as const,
  leads: (jobId: string) => ['jobs', jobId, 'leads'] as const,
};

export function useJobs() {
  return useQuery({
    queryKey: QUERY_KEYS.jobs,
    queryFn: async () => {
      const response = await api.jobs.getJobs();
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch jobs');
      }
      return response.data;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      // Refetch more frequently if there are active jobs
      const hasActiveJobs = data?.some((job) => 
        job.status === 'IN_PROGRESS' || job.status === 'PENDING'
      );
      return hasActiveJobs ? 2000 : false; // 2 seconds for active jobs, no refetch for completed
    },
  });
}

export function useJob(id: string) {
  return useQuery({
    queryKey: QUERY_KEYS.job(id),
    queryFn: async () => {
      const response = await api.jobs.getJobDetails(parseInt(id));
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch job');
      }
      return response.data;
    },
    enabled: !!id,
    refetchInterval: (query) => {
      const data = query.state.data;
      // Refetch if job is still processing
      return data?.status === 'IN_PROGRESS' || data?.status === 'PENDING' ? 2000 : false;
    },
  });
}

export function useJobLeads(jobId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.leads(jobId),
    queryFn: async () => {
      const response = await api.jobs.getJobDetails(parseInt(jobId));
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch leads');
      }
      return response.data?.leads || [];
    },
    enabled: !!jobId,
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: UploadFormData) => api.jobs.createJob(data.file),
    onSuccess: (response) => {
      if (response.success) {
        // Invalidate jobs list to refetch
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
        
        // Set the new job data in cache
        if (response.data && typeof response.data.id !== 'undefined') {
          queryClient.setQueryData(
            QUERY_KEYS.job(String(response.data.id)),
            response.data
          );
        }
      }
    },
  });
}

export function usePauseJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => api.jobs.pauseJob(parseInt(id)),
    onSuccess: (response, id) => {
      if (response.success) {
        // Update the job in cache
        queryClient.setQueryData(
          QUERY_KEYS.job(id),
          response.data
        );
        
        // Invalidate jobs list
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
      }
    },
  });
}

export function useResumeJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => api.jobs.resumeJob(parseInt(id)),
    onSuccess: (response, id) => {
      if (response.success) {
        // Update the job in cache
        queryClient.setQueryData(
          QUERY_KEYS.job(id),
          response.data
        );
        
        // Invalidate jobs list
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
      }
    },
  });
}

export function useCancelJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => api.jobs.deleteJob(parseInt(id)),
    onSuccess: (response, id) => {
      if (response.success) {
        // Update the job in cache
        queryClient.setQueryData(
          QUERY_KEYS.job(id),
          response.data
        );
        
        // Invalidate jobs list
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
      }
    },
  });
}

export function useDeleteJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => api.jobs.deleteJob(parseInt(id)),
    onSuccess: (_, id) => {
      // Remove job from cache
      queryClient.removeQueries({ queryKey: QUERY_KEYS.job(id) });
      queryClient.removeQueries({ queryKey: QUERY_KEYS.leads(id) });
      
      // Invalidate jobs list
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
    },
  });
}

export function useExportCsv() {
  return useMutation({
    mutationFn: async (jobId: string) => {
      const blob = await api.jobs.exportJob(parseInt(jobId));
      
      // Create download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `enriched-leads-${jobId}-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      return blob;
    },
  });
}

// Additional hooks referenced in other files
export function useJobDetails(jobId: string) {
  return useJob(jobId);
}

export function useJobProgress(jobId: string) {
  return useQuery({
    queryKey: [...QUERY_KEYS.job(jobId), 'progress'],
    queryFn: async () => {
      const response = await api.jobs.getJobProgress(parseInt(jobId));
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch job progress');
      }
      return response.data;
    },
    enabled: !!jobId,
    refetchInterval: 2000, // Refresh progress every 2 seconds
  });
}

export function useJobControl(jobId: string) {
  const pauseJob = usePauseJob();
  const resumeJob = useResumeJob();
  const deleteJob = useDeleteJob();

  return {
    pause: () => pauseJob.mutate(jobId),
    resume: () => resumeJob.mutate(jobId),
    delete: () => deleteJob.mutate(jobId),
    isPausing: pauseJob.isPending,
    isResuming: resumeJob.isPending,
    isDeleting: deleteJob.isPending,
  };
}

export function useJobExport(jobId: string) {
  const exportCsv = useExportCsv();

  return {
    export: () => exportCsv.mutate(jobId),
    isExporting: exportCsv.isPending,
  };
}