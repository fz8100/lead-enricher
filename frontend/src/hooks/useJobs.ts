import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ProcessingJob, UploadFormData } from '@/types';

const QUERY_KEYS = {
  jobs: ['jobs'] as const,
  job: (id: string) => ['jobs', id] as const,
  leads: (jobId: string) => ['jobs', jobId, 'leads'] as const,
};

export function useJobs() {
  return useQuery({
    queryKey: QUERY_KEYS.jobs,
    queryFn: async () => {
      const response = await api.jobs.getAll();
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch jobs');
      }
      return response.data;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      // Refetch more frequently if there are active jobs
      const hasActiveJobs = data?.some((job: ProcessingJob) => 
        job.status === 'running' || job.status === 'pending'
      );
      return hasActiveJobs ? 2000 : false; // 2 seconds for active jobs, no refetch for completed
    },
  });
}

export function useJob(id: string) {
  return useQuery({
    queryKey: QUERY_KEYS.job(id),
    queryFn: async () => {
      const response = await api.jobs.getById(id);
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch job');
      }
      return response.data;
    },
    enabled: !!id,
    refetchInterval: (query) => {
      const data = query.state.data;
      // Refetch if job is still processing
      return data?.status === 'running' || data?.status === 'pending' ? 2000 : false;
    },
  });
}

export function useJobLeads(jobId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.leads(jobId),
    queryFn: async () => {
      const response = await api.leads.getByJobId(jobId);
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch leads');
      }
      return response.data;
    },
    enabled: !!jobId,
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: UploadFormData) => api.jobs.create(data),
    onSuccess: (response) => {
      if (response.success) {
        // Invalidate jobs list to refetch
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.jobs });
        
        // Set the new job data in cache
        queryClient.setQueryData(
          QUERY_KEYS.job(response.data.id),
          response.data
        );
      }
    },
  });
}

export function usePauseJob() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => api.jobs.pause(id),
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
    mutationFn: (id: string) => api.jobs.resume(id),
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
    mutationFn: (id: string) => api.jobs.cancel(id),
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
    mutationFn: (id: string) => api.jobs.delete(id),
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
      const blob = await api.leads.exportCsv(jobId);
      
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