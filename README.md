# Atlas

[![CI](https://github.com/usmanazam747/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/usmanazam747/atlas/actions/workflows/ci.yml)

A sprint tool with the parts of Jira teams actually use: board, backlog, sprints, issues, comments, and permissions that the **database** enforces.

![Board](docs/screenshots/atlas-board.png)

![Backlog](docs/screenshots/atlas-backlog.png)

**Stack:** React 19 · Vite · TypeScript (strict) · Tailwind 4 · TanStack Query · Zustand · dnd-kit · Supabase (Postgres, Auth, RLS) · Playwright

## What you can do

- Drag cards across a board; the order survives reloads.
- Plan in a backlog, start and complete sprints, carry unfinished issues over.
- Open an issue panel, comment, see an activity feed.
- Three roles: **admin** (everything), **member** (create/edit/move/comment), **viewer** (read only).

## Design notes

```mermaid
flowchart LR
  UI[React app<br/>TanStack Query hooks] -->|supabase-js, user JWT| API[PostgREST]
  API --> RLS{RLS policies<br/>+ GRANTs}
  RLS --> PG[(Postgres)]
  PG -->|BEFORE INSERT| K[ATL-n issue keys]
  PG -->|AFTER trigger| A[activity log]
```

- **Permissions live in the database.** Policies call `SECURITY DEFINER` helpers in a private schema. Hiding a button is a convenience; the policy refuses the write. A table needs both `GRANT` and RLS.
- **Server-assigned keys and history.** A trigger allocates `ATL-n` from a per-project counter and another writes the activity feed. Clients have no insert privilege on `activity`, so history cannot be forged.
- **Fractional ranking.** Dropping a card writes the midpoint between its neighbours: one row changes instead of renumbering a column (`src/lib/rank.ts`, unit-tested).

## Run it

Needs Node 22+, pnpm and Docker (local Supabase).

```bash
pnpm install
supabase start
cp .env.example .env.local
supabase db reset
pnpm dev
```

`supabase start` prints the local API URL and anon key; paste the anon key into `.env.local`. Then open http://localhost:5173. Seeded local-only accounts: `alice@atlas.test` (admin), `bob@atlas.test` (member), `carol@atlas.test` (viewer); the seed password is in `supabase/seed.sql`.

## Tests

```bash
pnpm check       # typecheck + lint + rank unit assertions
pnpm test:e2e    # Playwright: full sprint flow and viewer restrictions
```

## Roadmap (Stage 2)

Realtime updates, search, saved views, attachments, custom workflows.
