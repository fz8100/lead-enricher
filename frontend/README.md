# Lead Enricher Frontend

React frontend for the Healthcare CSV processing system.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API URL
```

3. Start development server:
```bash
npm run dev
```

## Features

### CSV Upload
- Drag-and-drop interface
- File validation (CSV only, max 50MB)
- Real-time upload progress
- Apollo CSV structure validation
- Immediate processing start

### Job Dashboard
- Real-time job monitoring
- Progress tracking with statistics
- Pause/Resume/Delete controls
- Export functionality
- Auto-refresh for active jobs

### Key Components

- **CsvUpload**: File upload with validation
- **JobDashboard**: Job management and monitoring
- **JobCard**: Individual job status display

## Technologies

- React 18+ with TypeScript
- TanStack React Query for data fetching
- React Dropzone for file uploads
- Tailwind CSS for styling
- Lucide React for icons

## Development

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run lint` - Run linting
- `npm run preview` - Preview production build

## API Integration

The frontend communicates with the backend API at `/api`:
- File uploads use multipart form data
- Real-time updates via polling
- Automatic error handling with retries