-- Local development seed. Three users, one per role, so RLS can be exercised
-- rather than assumed. Password for all three: password123
--   alice@atlas.test  admin
--   bob@atlas.test    member
--   carol@atlas.test  viewer

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'alice@atlas.test',
   crypt('password123', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Alice Reyes"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'bob@atlas.test',
   crypt('password123', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Bob Nakamura"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'carol@atlas.test',
   crypt('password123', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Carol Diaz"}', now(), now());

-- GoTrue scans these token columns straight into Go strings, so a NULL makes
-- every sign-in fail with "Database error querying schema". Inserted rows have
-- to carry empty strings, not NULLs.
update auth.users set
  confirmation_token = '', recovery_token = '', email_change = '',
  email_change_token_new = '', email_change_token_current = '',
  phone_change = '', phone_change_token = '', reauthentication_token = ''
where email in ('alice@atlas.test', 'bob@atlas.test', 'carol@atlas.test');

-- GoTrue needs a matching identity row or email/password sign-in fails.
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email in ('alice@atlas.test', 'bob@atlas.test', 'carol@atlas.test');

insert into public.orgs (id, name, slug)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Atlas Labs', 'atlas-labs');

insert into public.org_members (org_id, user_id, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'member'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'viewer');

insert into public.projects (id, org_id, key, name, lead_id)
values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'ATL', 'Atlas Platform', '11111111-1111-1111-1111-111111111111');

insert into public.sprints (id, project_id, name, goal, state, start_at, end_at) values
  ('cccccccc-cccc-cccc-cccc-cccccccccc01', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Sprint 1', 'Ship the board and backlog', 'active',
   now() - interval '4 days', now() + interval '10 days'),
  ('cccccccc-cccc-cccc-cccc-cccccccccc02', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Sprint 2', 'Sprint reports and search', 'planned', null, null);

-- 26 issues: 14 in the active sprint spread across the four columns, 12 in the
-- backlog, so the board, the backlog and sprint completion all have real data.
with raw (title, type, status, priority, assignee, reporter, points, sprint, labels, rank) as (values
  ('Drag-and-drop board columns',           'story', 'done',        'high',   '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',  5, 1, array['board'],            1000),
  ('Issue detail side panel',               'story', 'done',        'medium', '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',  3, 1, array['board','ux'],       2000),
  ('Row level security policies',           'task',  'done',        'urgent', '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',  8, 1, array['backend','security'], 3000),
  ('Sprint carry-over on completion',       'story', 'in_review',   'high',   '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',  5, 1, array['sprints'],          1000),
  ('Comment thread on issues',              'story', 'in_review',   'medium', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',  3, 1, array['collab'],           2000),
  ('Activity log trigger',                  'task',  'in_progress', 'medium', '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',  2, 1, array['backend'],          1000),
  ('Backlog ordering with fractional rank', 'task',  'in_progress', 'high',   '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',  3, 1, array['backend'],          2000),
  ('Assignee avatar stack on cards',        'task',  'in_progress', 'low',    null,                                   '22222222-2222-2222-2222-222222222222',  1, 1, array['ux'],               3000),
  ('Keyboard drag for accessibility',       'task',  'todo',        'high',   '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',  3, 1, array['a11y','board'],     1000),
  ('Empty states for board columns',        'task',  'todo',        'low',    null,                                   '22222222-2222-2222-2222-222222222222',  1, 1, array['ux'],               2000),
  ('Optimistic move rollback on failure',   'bug',   'todo',        'urgent', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',  2, 1, array['board','bug'],      3000),
  ('Points badge overflows on long titles', 'bug',   'todo',        'low',    null,                                   '33333333-3333-3333-3333-333333333333',  1, 1, array['ux','bug'],         4000),
  ('Project switcher in the header',        'task',  'todo',        'medium', null,                                   '11111111-1111-1111-1111-111111111111',  2, 1, array['nav'],              5000),
  ('Seed data for local development',       'task',  'todo',        'low',    '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',  1, 1, array['tooling'],          6000),
  ('Realtime board sync',                   'epic',  'todo',        'high',   null,                                   '11111111-1111-1111-1111-111111111111', 13, 0, array['stage-2'],          1000),
  ('Full text search across issues',        'story', 'todo',        'medium', null,                                   '11111111-1111-1111-1111-111111111111',  8, 0, array['stage-2','search'], 2000),
  ('Saved filter views',                    'story', 'todo',        'medium', null,                                   '22222222-2222-2222-2222-222222222222',  5, 0, array['stage-2'],          3000),
  ('Attachments via Supabase Storage',      'story', 'todo',        'medium', null,                                   '11111111-1111-1111-1111-111111111111',  8, 0, array['stage-2'],          4000),
  ('At-mentions in comments',               'story', 'todo',        'low',    null,                                   '22222222-2222-2222-2222-222222222222',  5, 0, array['stage-2','collab'], 5000),
  ('Burndown chart',                        'story', 'todo',        'low',    null,                                   '11111111-1111-1111-1111-111111111111',  5, 0, array['stage-2','reports'],6000),
  ('Custom workflow states per project',    'epic',  'todo',        'high',   null,                                   '11111111-1111-1111-1111-111111111111', 13, 0, array['stage-2'],          7000),
  ('CSV import from Jira',                  'story', 'todo',        'low',    null,                                   '22222222-2222-2222-2222-222222222222',  8, 0, array['stage-2'],          8000),
  ('Command palette',                       'story', 'todo',        'medium', null,                                   '11111111-1111-1111-1111-111111111111',  5, 0, array['stage-2','ux'],     9000),
  ('Mobile responsive pass',                'task',  'todo',        'low',    null,                                   '22222222-2222-2222-2222-222222222222',  5, 0, array['stage-2','ux'],    10000),
  ('Webhooks for issue events',             'story', 'todo',        'low',    null,                                   '11111111-1111-1111-1111-111111111111',  8, 0, array['stage-2'],         11000),
  ('Bulk edit on the backlog',              'task',  'todo',        'medium', null,                                   '22222222-2222-2222-2222-222222222222',  3, 0, array['stage-2'],         12000)
)
insert into public.issues (project_id, title, type, status, priority, assignee_id, reporter_id, points, sprint_id, labels, rank)
select
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  r.title,
  r.type::public.issue_type,
  r.status::public.issue_status,
  r.priority::public.issue_priority,
  r.assignee::uuid,
  r.reporter::uuid,
  r.points,
  case when r.sprint = 1 then 'cccccccc-cccc-cccc-cccc-cccccccccc01'::uuid else null end,
  r.labels,
  r.rank
from raw r;

insert into public.comments (issue_id, author_id, body)
select i.id, '22222222-2222-2222-2222-222222222222',
       'Rank halving works, but we should watch precision if anyone reorders a thousand times.'
from public.issues i
where i.title = 'Backlog ordering with fractional rank';

insert into public.comments (issue_id, author_id, body)
select i.id, '11111111-1111-1111-1111-111111111111',
       'Reproduced: drop the card while offline and it snaps back but the badge keeps the new column colour.'
from public.issues i
where i.title = 'Optimistic move rollback on failure';
