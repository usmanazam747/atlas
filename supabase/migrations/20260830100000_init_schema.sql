-- Atlas core schema: orgs -> projects -> sprints/issues -> comments/activity.
-- Every table is RLS-protected; access always resolves through org membership.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create type public.org_role       as enum ('admin', 'member', 'viewer');
create type public.sprint_state   as enum ('planned', 'active', 'completed');
create type public.issue_type     as enum ('task', 'bug', 'story', 'epic');
create type public.issue_status   as enum ('todo', 'in_progress', 'in_review', 'done');
create type public.issue_priority as enum ('low', 'medium', 'high', 'urgent');

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  avatar_url   text,
  created_at   timestamptz not null default now()
);

create table public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 80),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  created_at timestamptz not null default now()
);

create table public.org_members (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.org_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  key        text not null check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name       text not null check (length(trim(name)) between 1 and 80),
  lead_id    uuid references public.profiles (id) on delete set null,
  -- Monotonic counter behind the human-readable issue key (ATL-1, ATL-2...).
  -- WHY a stored counter and not max(key_num)+1: the max version hands two
  -- concurrent inserts the same key. The UPDATE ... RETURNING below takes a
  -- row lock, so concurrent inserts serialise and each gets a distinct key.
  next_key   integer not null default 1,
  created_at timestamptz not null default now(),
  unique (org_id, key)
);

create table public.sprints (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 80),
  goal       text,
  state      public.sprint_state not null default 'planned',
  start_at   timestamptz,
  end_at     timestamptz,
  created_at timestamptz not null default now(),
  constraint sprints_end_after_start check (start_at is null or end_at is null or end_at > start_at)
);

-- At most one active sprint per project, enforced by the database rather than
-- by whichever code path happens to call "start sprint".
create unique index sprints_one_active_per_project
  on public.sprints (project_id)
  where state = 'active';

create table public.issues (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  -- Always replaced by the set_issue_key trigger; the default exists only so
  -- clients (and generated types) treat the column as server-assigned.
  key_num     integer not null default 0,
  title       text not null check (length(trim(title)) between 1 and 200),
  description text check (description is null or length(description) <= 20000),
  type        public.issue_type not null default 'task',
  status      public.issue_status not null default 'todo',
  priority    public.issue_priority not null default 'medium',
  assignee_id uuid references public.profiles (id) on delete set null,
  reporter_id uuid not null references public.profiles (id),
  parent_id   uuid references public.issues (id) on delete cascade,
  sprint_id   uuid references public.sprints (id) on delete set null,
  points      smallint check (points is null or points between 0 and 100),
  labels      text[] not null default '{}',
  -- Fractional rank: dropping a card between two neighbours writes (a+b)/2 to
  -- one row instead of renumbering the whole column. numeric is arbitrary
  -- precision, so repeated halving does not run out in practice.
  rank        numeric not null default 1000,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, key_num),
  constraint issues_not_own_parent check (parent_id is null or parent_id <> id)
);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references public.issues (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (length(trim(body)) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only. Written exclusively by a security-definer trigger, so a client
-- that forgets to log a change cannot produce a gap in the history.
create table public.activity (
  id         bigint generated always as identity primary key,
  issue_id   uuid not null references public.issues (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  field      text not null,
  old_value  text,
  new_value  text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- indexes
-- Postgres does not index foreign keys automatically; unindexed FKs make both
-- joins and ON DELETE CASCADE fall back to sequential scans.

create index org_members_user_id_idx  on public.org_members (user_id);
create index projects_org_id_idx      on public.projects (org_id);
create index projects_lead_id_idx     on public.projects (lead_id);
create index sprints_project_id_idx   on public.sprints (project_id);
create index issues_assignee_id_idx   on public.issues (assignee_id);
create index issues_reporter_id_idx   on public.issues (reporter_id);
create index issues_parent_id_idx     on public.issues (parent_id);
create index issues_sprint_id_idx     on public.issues (sprint_id);
create index comments_author_id_idx   on public.comments (author_id);
create index activity_actor_id_idx    on public.activity (actor_id);

-- Covers the board query (issues of a project, grouped by column, in order).
create index issues_board_idx on public.issues (project_id, status, rank);
-- Covers the backlog query: unsprinted issues of a project, in rank order.
create index issues_backlog_idx on public.issues (project_id, rank) where sprint_id is null;
create index comments_issue_created_idx on public.comments (issue_id, created_at);
create index activity_issue_created_idx on public.activity (issue_id, created_at desc);
