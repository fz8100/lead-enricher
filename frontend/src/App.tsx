import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { NotificationProvider } from '@/components/ui/NotificationSystem';
import Dashboard from '@/pages/Dashboard';
import { queryClient } from '@/lib/queryClient';

function App() {
  const isDev = import.meta.env.DEV;
  
  return (
    <QueryClientProvider client={queryClient}>
      <NotificationProvider defaultPosition="top-right" maxNotifications={5}>
        <ErrorBoundary>
          <Dashboard />
        </ErrorBoundary>
        {isDev && (
          <ReactQueryDevtools initialIsOpen={false} />
        )}
      </NotificationProvider>
    </QueryClientProvider>
  );
}

export default App;