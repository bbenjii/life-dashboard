# Life Dashboard

A personal life dashboard: habits, goals, schedule (Google Calendar), AI-generated tasks, weather, news, and real finance data (Plaid). Built with Express + Vite + React + Tailwind + shadcn/ui + Drizzle (SQLite).

## Stack

- **Frontend**: React 18, Vite, Tailwind CSS v3, shadcn/ui, TanStack Query, wouter (hash routing), Recharts
- **Backend**: Express, Drizzle ORM, better-sqlite3
- **Integrations**: Google Calendar, Plaid (via the `external-tool` CLI from the Perplexity Computer sandbox)

## Project structure

```
client/          React frontend
  src/
    components/dashboard/   All dashboard cards (Hero, Habits, Goals, Schedule, Tasks, Weather, News)
    lib/                    Types, query client
    pages/home.tsx          Main layout
server/          Express backend
  routes.ts      All /api/* routes (habits, goals, tasks, weather, news, calendar, finance)
  storage.ts     Drizzle-based SQLite storage layer
  index.ts       Server bootstrap
shared/
  schema.ts      Drizzle tables + Zod insert schemas (source of truth for types)
```

## Running locally

```bash
npm install
npm run dev        # starts Express + Vite on port 5000
```

Open http://localhost:5000.

> **Integrations note.** The Google Calendar and Plaid routes call the Perplexity `external-tool` CLI, which is only available inside the Perplexity Computer sandbox. Outside that environment, those endpoints will return fallback/error responses — the rest of the dashboard (habits, goals, tasks, weather, news) still works.

## Building for production

```bash
npm run build
NODE_ENV=production node dist/index.cjs
```

Serves the built frontend and API from port 5000.

## Key files

- `server/routes.ts` — `/api/finance` (Plaid balances + transactions → monthly trend + categories), `/api/calendar/events` (Google Calendar search + auto-classification), AI task generation, weather, news
- `client/src/components/dashboard/GoalsCard.tsx` — includes the `FinanceTab` that renders live Plaid data
- `client/src/components/dashboard/ScheduleCard.tsx` — live Google Calendar agenda
- `client/src/lib/types.ts` — shared frontend types including `FinanceResponse`

## Data

SQLite file `data.db` is created on first run in the project root. The db is gitignored; delete it to reset state.
