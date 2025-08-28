import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { NotificationProvider } from '@/components/ui/NotificationSystem';
import Dashboard from '@/pages/Dashboard';
import Upload from '@/pages/Upload';
import Jobs from '@/pages/Jobs';
import JobDetails from '@/pages/JobDetails';
import { queryClient } from '@/lib/queryClient';

function App() {
  const isDev = import.meta.env.DEV;
  
  return (
    <QueryClientProvider client={queryClient}>
      <NotificationProvider defaultPosition="top-right" maxNotifications={5}>
        <ErrorBoundary>
          <Router>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/upload" element={<Upload />} />
              <Route path="/jobs" element={<Jobs />} />
              <Route path="/jobs/:id" element={<JobDetails />} />
            </Routes>
          </Router>
        </ErrorBoundary>
        {isDev && (
          <ReactQueryDevtools initialIsOpen={false} />
        )}
      </NotificationProvider>
    </QueryClientProvider>
  );
}

export default App;