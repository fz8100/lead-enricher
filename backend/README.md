# Lead Enricher Backend

Ultra-accurate Google Places and Yelp lead enrichment system backend built with Node.js, Express, TypeScript, and Prisma.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn
- VPN for scraping (external setup)

### Installation

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Initialize database**
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   ```

4. **Start development server**
   ```bash
   npm run dev
   ```

The server will start on `http://localhost:3000` (or the port specified in .env).

## 🏗️ Architecture

### Tech Stack
- **Runtime**: Node.js 18+ with TypeScript 5.0+
- **Framework**: Express.js with security middleware
- **Database**: SQLite with Prisma ORM
- **Validation**: Zod for runtime type checking
- **Logging**: Winston with structured logging
- **Real-time**: Socket.IO for progress updates

### Directory Structure

```
src/
├── app.ts                 # Main application setup
├── controllers/           # Route handlers
│   ├── JobController.ts   # CSV upload and job management
│   └── ConfigController.ts# Scraping configuration
├── middleware/            # Express middleware
│   └── errorHandler.ts    # Global error handling
├── models/               # Database models and connections
│   └── database.ts       # Prisma client setup
├── routes/               # API route definitions
│   ├── jobRoutes.ts      # Job management endpoints
│   └── configRoutes.ts   # Configuration endpoints
├── services/             # Business logic
│   └── JobService.ts     # Job processing logic
├── types/                # TypeScript type definitions
│   └── index.ts          # Shared types and interfaces
└── utils/                # Utility functions
    ├── csvParser.ts      # Apollo CSV parsing
    ├── logger.ts         # Winston logger configuration
    └── validateEnvironment.ts # Environment validation
```

## 📊 Database Schema

The system uses SQLite with Prisma ORM for simplicity and performance:

- **jobs** - Tracks CSV processing jobs
- **leads** - Stores Apollo.io lead data (exact CSV structure)
- **enrichments** - Google Places and Yelp enrichment results
- **match_validations** - Confidence scoring and accuracy tracking
- **configs** - System configuration settings
- **logs** - Application logs and audit trail

## 🔄 API Endpoints

### Job Management
- `POST /api/jobs` - Upload CSV and create scraping job
- `GET /api/jobs` - List all jobs with status
- `GET /api/jobs/:id` - Get job details and progress
- `POST /api/jobs/:id/pause` - Pause running job
- `POST /api/jobs/:id/resume` - Resume paused job
- `DELETE /api/jobs/:id` - Delete job and cleanup
- `GET /api/jobs/:id/export` - Export enriched results as CSV

### Progress Tracking
- `GET /api/jobs/:id/progress` - Real-time progress stats
- `GET /api/jobs/:id/logs` - Processing logs and errors
- `GET /api/jobs/:id/stats` - Accuracy and performance metrics

### Configuration
- `GET /api/config` - Get scraping settings
- `POST /api/config` - Update scraping configuration

### System
- `GET /health` - Health check endpoint
- `GET /api` - API documentation

## 🔧 Configuration

### Environment Variables

```bash
# Application
NODE_ENV=development
PORT=3000
FRONTEND_URL=http://localhost:5173

# Database
DATABASE_URL="file:./lead_enricher.db"

# Logging
LOG_LEVEL=info

# Scraping Settings
MAX_CONCURRENT_REQUESTS=5
REQUEST_DELAY_MIN=2000
REQUEST_DELAY_MAX=8000

# Optional API Keys (for future use)
GOOGLE_PLACES_API_KEY=your_api_key
YELP_API_KEY=your_api_key
```

## 📝 Scripts

```bash
# Development
npm run dev          # Start with hot reload
npm run build        # Build for production
npm start           # Start production server

# Code Quality
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint errors
npm run format       # Format with Prettier

# Database
npm run prisma:generate # Generate Prisma client
npm run prisma:migrate  # Run database migrations
npm run prisma:studio   # Open Prisma Studio
```

## 🏥 Healthcare-Specific Features

The system is optimized for Apollo.io healthcare data:

### CSV Structure Support
- Exact Apollo.io CSV field mapping
- Healthcare industry categorization
- Medical professional title recognition
- Business entity handling (LLC, PC, PA, etc.)

### Matching Optimization
- Multi-factor confidence scoring (phone, name, address, website)
- Healthcare-specific business name patterns
- Medical specialty abbreviations handling
- Geographic validation for medical practices

### Quality Assurance
- 90%+ target accuracy for healthcare leads
- Manual review queue for uncertain matches
- Comprehensive audit logging
- Performance metrics tracking

## 🔒 Security Features

- **Helmet.js** for security headers
- **CORS** configuration for frontend integration
- **Rate limiting** to prevent abuse
- **Input validation** and sanitization
- **Error handling** without information leakage
- **Environment validation** for security

## 📈 Monitoring & Logging

### Winston Logger
- Structured JSON logging
- Multiple log levels (error, warn, info, debug)
- File rotation and size management
- Separate logs for different components

### Health Monitoring
- Database connectivity checks
- Service status monitoring
- Performance metrics collection
- Error rate tracking

## 🚦 Status

**Current Phase**: Foundation Setup ✅
- [x] Project structure and dependencies
- [x] TypeScript configuration with strict mode
- [x] Express server with middleware stack
- [x] Prisma database schema (Apollo CSV structure)
- [x] Error handling and logging system
- [x] API route structure
- [x] Environment validation

**Next Phase**: Core Implementation
- [ ] CSV parsing and job creation
- [ ] Google Places scraping engine
- [ ] Yelp scraping engine
- [ ] Real-time progress tracking
- [ ] Match validation and confidence scoring

## 🤝 Contributing

1. Follow TypeScript strict mode rules
2. Use ESLint and Prettier for code quality
3. Write comprehensive error handling
4. Add logging for debugging and monitoring
5. Test all endpoints with proper validation

## 📚 Documentation

- **Prisma Schema**: `/prisma/schema.prisma`
- **API Types**: `/src/types/index.ts`
- **Environment Config**: `.env.example`
- **Project Requirements**: `../enricher.md`

---

Built for ultra-accurate healthcare lead enrichment with Apollo.io data.