# Lead Enricher

An open-source tool that enriches business leads from a CSV file with public Google Places and Yelp data: ratings, review counts and listing details. It was built with healthcare practices in mind, but the matching works for any local business.

Upload a CSV, watch progress in real time, then export the enriched results.

> **Responsible use:** This project automates lookups against third-party websites. Before running it, make sure your use complies with the terms of service of Google, Yelp and any other source, and with applicable data-protection laws (e.g. GDPR, CCPA). You are responsible for how you use it.

## Features

- CSV upload (e.g. exports from CRMs or lead databases)
- Google Places and Yelp lookups for ratings and review counts
- Multi-factor matching on phone, name, address and website, with a confidence score
- Real-time job progress over WebSockets, with pause/resume
- Export of enriched results to CSV
- Optional [Apify](https://apify.com) actor for running enrichment in the cloud

### Matching

Each candidate listing is scored against the lead with weighted signals:

| Signal  | Weight |
| ------- | ------ |
| Phone   | 40%    |
| Name    | 25%    |
| Address | 20%    |
| Website | 15%    |

## Tech Stack

| Part        | Technology                                                         |
| ----------- | ------------------------------------------------------------------ |
| Backend     | Node.js, Express, TypeScript, Prisma (SQLite), Socket.IO, Cheerio  |
| Frontend    | React, TypeScript, Vite, TanStack Query, Tailwind CSS              |
| Cloud actor | Apify SDK, Puppeteer                                               |

## Project Structure

```
lead-enricher/
├── backend/        # Express API, job processing, scrapers, Prisma schema
├── frontend/       # React + Vite UI
├── apify-actor/    # Apify actor for cloud-based enrichment
├── simple-actor/   # Minimal Apify actor example
├── shared/         # Shared TypeScript types
├── deployment/     # Example Docker Compose / Nginx configuration
└── scripts/        # Helper scripts
```

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- (Optional) An Apify account and API token, if you want to use the cloud actor

### Backend

```bash
cd backend
npm install
cp .env.example .env          # then edit .env
npm run prisma:generate
npm run prisma:migrate        # creates the local SQLite database
npm run dev                   # API on http://localhost:3010
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env          # set VITE_API_URL to your backend URL
npm run dev                   # UI on http://localhost:3000
```

### Apify actor (optional)

```bash
cd apify-actor
npm install
npm run build
npx apify login               # uses your own Apify account
npx apify push
```

Then set `APIFY_TOKEN` and `APIFY_ACTOR_ID` in the backend `.env`.

## Configuration

See [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example) for the full list.

| Variable                                        | Description                                           |
| ----------------------------------------------- | ----------------------------------------------------- |
| `PORT`                                          | Backend port (default `3010`)                         |
| `DATABASE_URL`                                  | Prisma database URL, e.g. `file:./dev.db`             |
| `FRONTEND_URL`                                  | Allowed CORS origin for the UI                        |
| `SESSION_SECRET`                                | Long random string                                    |
| `MAX_CONCURRENT_REQUESTS`, `REQUEST_DELAY_MIN/MAX` | Throttling for outbound lookups                    |
| `APIFY_TOKEN`, `APIFY_ACTOR_ID`                 | Only needed for the Apify actor integration           |
| `GOOGLE_PLACES_API_KEY`, `YELP_API_KEY`         | Optional official API keys                            |
| `VITE_API_URL` (frontend)                       | Backend API URL, e.g. `http://localhost:3010/api`     |

> ⚠️ **Never commit real credentials.** `.env` files are git-ignored. Keep API tokens in environment variables or your platform's secret store.

## Scripts

**Backend:** `dev`, `build`, `start`, `lint`, `lint:fix`, `prisma:generate`, `prisma:migrate`, `prisma:studio`

**Frontend:** `dev`, `build`, `preview`, `lint`, `lint:fix`, `type-check`

**Apify actor:** `build`, `start`, `test`

## Contributing

Contributions are welcome!

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes
4. Open a pull request

Please open an issue first for larger changes. Do not include real lead data or credentials in issues, commits or pull requests.

## Security

If you find a security issue, please report it privately via GitHub's **Security → Report a vulnerability** on this repository rather than opening a public issue.

## License

Released under the [MIT License](LICENSE).
