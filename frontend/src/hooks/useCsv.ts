import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useValidateCsv() {
  return useMutation({
    mutationFn: (file: File) => api.csv.validate(file),
  });
}