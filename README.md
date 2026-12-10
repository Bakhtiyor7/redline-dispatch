# REDLINE Dispatch

Live dispatch board for a fictional armed medical response service in Seoul, 2099.
Built from scratch in 90 minutes at Supabase Builder Day Seoul (10 December 2026).

Open the page on your phone, report an injury, and a squad scrambles for you on
every screen that has the board open.

## How it works

- **Report:** pick an injury and a client tier. The app drops you in a random
  district and gives you a generated callsign. There is no login and no free text.
- **Dispatch:** plain rules pick the nearest free squad, then work out distance,
  ETA, threat level, squad size and loadout (`src/lib/dispatch.ts`).
- **Live board:** the incident is inserted into Supabase Postgres and pushed to
  every open screen with Supabase Realtime. Status (en route, on scene, extracted)
  is derived from the insert time, so there are no server jobs.

## Supabase

- One table, `public.incidents` (`supabase/migrations/0001_incidents.sql`).
- Row-level security: anyone can read and insert; nobody can update or delete.
  Check constraints limit every column to known values.
- The table is in the `supabase_realtime` publication.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in your project URL and publishable key
npm run dev
npm test
```

## Stack

Vite, React, TypeScript, Tailwind CSS, Supabase (Postgres + Realtime), Vitest.
Deployed on GitHub Pages (`npm run deploy`).

Live: https://bakhtiyor7.github.io/redline-dispatch/
