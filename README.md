# Zameengar

Pakistani real estate marketplace (Vite + React + TypeScript + Tailwind + Supabase, deployed on Netlify).

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

Needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`.

## Database setup (required)

New database: paste `supabase/run_this_once.sql` into the Supabase **SQL Editor** and press Run (all three migrations below). If 0009 and 0010 are already applied, run only `supabase/run_update_2.sql`. Both are safe to run more than once.

1. `supabase/migrations/0009_security_and_features.sql` (security fixes, view counter, contact messages, projects)
2. `supabase/migrations/0010_marketplace_features.sql` (reviews, message threads, analytics, recycle bin, claims, newsletter, custom pages and fields)
3. `supabase/migrations/0011_staff_and_locations.sql` (staff roles, photo and approval controls, verified agencies, user deletion, activity log, cities and localities)

`/rss.xml` and the social link previews are Netlify Edge Functions, so they only work on Netlify (or `netlify dev`).
