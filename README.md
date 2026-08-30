# Atlas

A sprint tool with the parts of Jira teams actually use: a board, a backlog,
sprints, issues, comments, and permissions enforced by the database.

Stage 1 (this repo) is a working MVP. The Stage 2 feature push — realtime,
search, saved views, attachments, custom workflows — is tracked in the issues
labelled `stage-2`.

## Running it

Requires Node 22+, pnpm, and Docker (for local Supabase).

```bash
pnpm install
cp .env.example .env.local
supabase start        # first run pulls images; prints the local URLs
supabase db reset     # applies migrations + seed
pnpm dev              # http://localhost:5173
```

Atlas runs Supabase on the `545xx` port block rather than the default `543xx`,
so it can coexist with other local Supabase projects.

### Seeded accounts

Password for all three is `password123`.

| Email | Role | Can |
|---|---|---|
| alice@atlas.test | admin | everything, including starting/completing sprints |
| bob@atlas.test | member | create and edit issues, comment, move cards |
| carol@atlas.test | viewer | read only |

## Checks

```bash
pnpm check      # typecheck + lint + rank unit assertions
pnpm test:e2e   # Playwright: the full sprint flow, and the viewer restrictions
```

`pnpm test:e2e` resets the database first, so issue keys are deterministic.

## How it is put together

- `supabase/migrations/` — schema, then helpers, triggers, RLS and grants.
- `src/lib/queries.ts` — every server read and write, as TanStack Query hooks.
- `src/lib/rank.ts` — fractional ordering for the board and backlog.
- `src/pages/`, `src/components/` — board, backlog, issue panel, sprint bar.

Three things worth knowing before changing anything:

**Permissions live in the database.** Policies route through `SECURITY DEFINER`
helpers in the `private` schema. The UI hiding a button is a convenience; the
policy is what actually refuses the write. `GRANT` and RLS are separate gates —
a table needs both.

**Issue keys and the activity log are server-assigned.** A `BEFORE INSERT`
trigger allocates `ATL-n` from a per-project counter, and an `AFTER` trigger
writes the activity feed. Clients have no insert privilege on `activity` at all,
so history cannot be forged or accidentally skipped.

**Card order is a fraction, not an index.** Dropping a card writes the midpoint
between its neighbours — one row, not a renumbered column. See `src/lib/rank.ts`.
