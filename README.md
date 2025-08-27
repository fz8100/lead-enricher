# Lead Enricher

Ultra-accurate healthcare lead enrichment system that scrapes Google Places and Yelp ratings/reviews for Apollo.io leads.

## 🎯 Project Overview

**Mission**: Achieve 90%+ accuracy in matching healthcare leads from Apollo.io with their corresponding Google Places and Yelp listings to extract ratings and review counts.

**Target Industries**: Medical practices, hospitals, dental offices, healthcare facilities

## ⚡ Quick Start

```bash
# Clone the repository
git clone https://github.com/fz8100/lead-enricher.git
cd lead-enricher

# Install dependencies (coming soon)
npm install

# Start development (coming soon)  
npm run dev
```

## 🏗️ Architecture

- **Backend**: Node.js + Express + TypeScript
- **Frontend**: React + TypeScript + Vite
- **Database**: SQLite + Prisma ORM  
- **Scraping**: Custom Google Places & Yelp scrapers
- **Anti-Detection**: User agent rotation, session management, intelligent delays

## 🚀 Features

- ✅ CSV upload with immediate processing
- ✅ Google Places scraper for ratings/reviews  
- ✅ Yelp scraper for ratings/reviews
- ✅ Multi-factor matching (phone, name, address, website)
- ✅ Healthcare-specific optimizations
- ✅ Real-time progress tracking
- ✅ Pause/resume functionality
- ✅ Export enriched results

## 📊 Target Accuracy

- **Primary Goal**: 90%+ correct matches
- **Phone Match**: 40% confidence weight
- **Name Match**: 25% confidence weight  
- **Address Match**: 20% confidence weight
- **Website Match**: 15% confidence weight

## 📁 Project Structure

```
lead-enricher/
├── backend/           # Node.js + Express API
├── frontend/          # React + TypeScript UI
├── shared/            # Shared TypeScript types
├── specification.md   # Project requirements
├── enricher.md       # Technical specification
├── Progress.md       # Development tracker
└── README.md         # This file
```

## 🔧 Development

### Prerequisites

- Node.js 18+
- npm or yarn
- TypeScript 5.0+
- NordVPN (for IP rotation)

### Development Commands

```bash
# Backend (coming soon)
cd backend
npm run dev          # Start development server
npm run build        # Build for production
npm run test         # Run tests

# Frontend (coming soon)
cd frontend  
npm run dev          # Start React dev server
npm run build        # Build for production
```

## 📈 Success Metrics

- **Processing Speed**: 100-500 leads per hour
- **Memory Usage**: <2GB for 10,000 leads
- **Error Rate**: <5% processing failures
- **Coverage Rate**: 95%+ successful enrichment

## 🛡️ Anti-Detection

- User agent rotation
- Random delays (2-8 seconds)
- Session management
- Cookie persistence
- External VPN integration (NordVPN)

## 📋 Development Status

See [Progress.md](./Progress.md) for detailed development tracking and current status.

## 📚 Documentation

- [specification.md](./specification.md) - Original requirements
- [rules.md](./rules.md) - Development standards  
- [enricher.md](./enricher.md) - Technical specification
- [Progress.md](./Progress.md) - Development tracker

## 🤝 Contributing

This is a private project for healthcare lead enrichment. Please follow the development rules in [rules.md](./rules.md).

## 📄 License

Private project - All rights reserved

---

**Last Updated**: 2025-08-27  
**Current Phase**: Foundation & Core Setup (Phase 1)