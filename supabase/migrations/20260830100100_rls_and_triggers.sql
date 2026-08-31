-- Access helpers, triggers, and row-level security for the Atlas schema.

-- ---------------------------------------------------------------- helpers
-- These live in `private` (not exposed to PostgREST) and are SECURITY DEFINER
-- so a policy on `issues` can read `org_members` without re-entering RLS and
-- recursing. Each one pins the caller's identity internally via auth.uid();
-- none of them take a user id from the caller.
-- auth.uid() is wrapped in (select ...) throughout so Postgres evaluates it
-- once per statement instead of once per row.

create or replace function private.org_role(p_org_id uuid)
returns public.org_role
language sql stable security definer set search_path = ''
as $$
  select m.role
  from public.org_members m
  where m.org_id = p_org_id
    and m.user_id = (select auth.uid());
$$;

create or replace function private.project_role(p_project_id uuid)
returns public.org_role
language sql stable security definer set search_path = ''
as $$
  select m.role
  from public.projects p
  join public.org_members m on m.org_id = p.org_id
  where p.id = p_project_id
    and m.user_id = (select auth.uid());
$$;

create or replace function private.issue_role(p_issue_id uuid)
returns public.org_role
language sql stable security definer set search_path = ''
as $$
  select m.role
  from public.issues i
  join public.projects p on p.id = i.project_id
  join public.org_members m on m.org_id = p.org_id
  where i.id = p_issue_id
    and m.user_id = (select auth.uid());
$$;

-- True when the caller shares at least one org with the given user; gates who
-- can see whose profile.
create or replace function private.shares_org_with(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.org_members mine
    join public.org_members theirs on theirs.org_id = mine.org_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------- triggers

-- Mirrors a new auth user into public.profiles so the app always has a name to
-- render. display_name falls back to the local part of the email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Assigns the per-project issue number. Always overwrites whatever the client
-- sent, so issue keys cannot be forged or collided with.
create or replace function public.set_issue_key()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.projects
     set next_key = next_key + 1
   where id = new.project_id
   returning next_key - 1 into new.key_num;
  return new;
end;
$$;

create trigger issues_set_key
  before insert on public.issues
  for each row execute function public.set_issue_key();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger issues_touch_updated_at
  before update on public.issues
  for each row execute function public.touch_updated_at();

create trigger comments_touch_updated_at
  before update on public.comments
  for each row execute function public.touch_updated_at();

-- Records field-level history. SECURITY DEFINER so it can write to `activity`
-- while clients have no insert path to it at all.
create or replace function public.log_issue_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'created', null, new.title);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'status', old.status::text, new.status::text);
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'assignee', old.assignee_id::text, new.assignee_id::text);
  end if;

  if new.priority is distinct from old.priority then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'priority', old.priority::text, new.priority::text);
  end if;

  if new.sprint_id is distinct from old.sprint_id then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'sprint', old.sprint_id::text, new.sprint_id::text);
  end if;

  if new.points is distinct from old.points then
    insert into public.activity (issue_id, actor_id, field, old_value, new_value)
    values (new.id, v_actor, 'points', old.points::text, new.points::text);
  end if;

  return new;
end;
$$;

create trigger issues_log_activity_insert
  after insert on public.issues
  for each row execute function public.log_issue_activity();

create trigger issues_log_activity_update
  after update on public.issues
  for each row execute function public.log_issue_activity();

-- Whoever creates an org becomes its admin, in the same transaction as the
-- insert. WHY a trigger: doing this as a second client call can half-fail and
-- strand an org nobody can administer.
create or replace function public.claim_new_org()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null then
    return new;
  end if;
  insert into public.org_members (org_id, user_id, role)
  values (new.id, v_actor, 'admin')
  on conflict do nothing;
  return new;
end;
$$;

create trigger orgs_claim_creator
  after insert on public.orgs
  for each row execute function public.claim_new_org();

-- ---------------------------------------------------------------- RLS
-- Roles: viewer reads; member reads + writes issues/comments; admin also
-- manages projects, sprints and membership. The UI hides buttons, but this is
-- what actually says no.

alter table public.profiles    enable row level security;
alter table public.orgs        enable row level security;
alter table public.org_members enable row level security;
alter table public.projects    enable row level security;
alter table public.sprints     enable row level security;
alter table public.issues      enable row level security;
alter table public.comments    enable row level security;
alter table public.activity    enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.shares_org_with(id)));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- orgs
create policy orgs_select on public.orgs for select to authenticated
  using ((select private.org_role(id)) is not null);
create policy orgs_insert on public.orgs for insert to authenticated
  with check (true);
create policy orgs_update on public.orgs for update to authenticated
  using ((select private.org_role(id)) = 'admin')
  with check ((select private.org_role(id)) = 'admin');
create policy orgs_delete on public.orgs for delete to authenticated
  using ((select private.org_role(id)) = 'admin');

-- org_members
create policy org_members_select on public.org_members for select to authenticated
  using ((select private.org_role(org_id)) is not null);
create policy org_members_write on public.org_members for all to authenticated
  using ((select private.org_role(org_id)) = 'admin')
  with check ((select private.org_role(org_id)) = 'admin');

-- projects
create policy projects_select on public.projects for select to authenticated
  using ((select private.org_role(org_id)) is not null);
create policy projects_write on public.projects for all to authenticated
  using ((select private.org_role(org_id)) = 'admin')
  with check ((select private.org_role(org_id)) = 'admin');

-- sprints
create policy sprints_select on public.sprints for select to authenticated
  using ((select private.project_role(project_id)) is not null);
create policy sprints_write on public.sprints for all to authenticated
  using ((select private.project_role(project_id)) = 'admin')
  with check ((select private.project_role(project_id)) = 'admin');

-- issues
create policy issues_select on public.issues for select to authenticated
  using ((select private.project_role(project_id)) is not null);
create policy issues_insert on public.issues for insert to authenticated
  with check (
    (select private.project_role(project_id)) in ('admin', 'member')
    and reporter_id = (select auth.uid())
  );
create policy issues_update on public.issues for update to authenticated
  using ((select private.project_role(project_id)) in ('admin', 'member'))
  with check ((select private.project_role(project_id)) in ('admin', 'member'));
create policy issues_delete on public.issues for delete to authenticated
  using ((select private.project_role(project_id)) in ('admin', 'member'));

-- comments
create policy comments_select on public.comments for select to authenticated
  using ((select private.issue_role(issue_id)) is not null);
create policy comments_insert on public.comments for insert to authenticated
  with check (
    (select private.issue_role(issue_id)) in ('admin', 'member')
    and author_id = (select auth.uid())
  );
create policy comments_update_own on public.comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy comments_delete on public.comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or (select private.issue_role(issue_id)) = 'admin'
  );

-- activity: readable by anyone with project access, writable by nobody.
-- The logging trigger is SECURITY DEFINER and bypasses RLS, so the absence of
-- an insert policy is the point rather than an oversight.
create policy activity_select on public.activity for select to authenticated
  using ((select private.issue_role(issue_id)) is not null);

-- ---------------------------------------------------------------- grants
-- GRANT and RLS are two independent gates: GRANT decides whether a role may
-- touch the table at all, RLS decides which rows it then sees. Policies alone
-- yield "permission denied for table" without these.
-- anon is deliberately granted nothing — every policy above is `to
-- authenticated`, so an anonymous caller has no reason to reach these tables.

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.profiles, public.orgs, public.org_members, public.projects,
  public.sprints, public.issues, public.comments
  to authenticated;

-- Read-only by design: the log is written solely by the security-definer
-- trigger, so clients get no insert/update/delete privilege at all.
grant select on public.activity to authenticated;
