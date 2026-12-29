create table if not exists demo_meta (
  key text primary key,
  value text not null
);

create table if not exists candidates (
  id text primary key,
  market text not null,
  role_title text not null,
  status text not null,
  score integer,
  recommendation text,
  bias_risk_flag boolean not null default false,
  protected_notes_excluded jsonb not null default '[]'::jsonb,
  profile jsonb not null,
  rubric_breakdown jsonb,
  screened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tasks (
  id text primary key,
  candidate_id text not null,
  title text not null,
  stage text not null,
  status text not null,
  owner_bot text not null,
  sla_due text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists drafts (
  id text primary key,
  kind text not null,
  candidate_id text not null,
  status text not null,
  payload jsonb not null,
  signed_off_by text,
  signed_off_at timestamptz,
  dispatch_status text not null default 'MANUAL_DISPATCH_PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists interview_slots (
  id text primary key,
  market text not null,
  starts_at text not null,
  ends_at text not null,
  panel text not null,
  mode text not null
);

create table if not exists bypass_records (
  id text primary key,
  status text not null,
  source text not null,
  summary text not null,
  remediated_candidate_id text,
  created_at timestamptz not null default now(),
  remediated_at timestamptz
);

create table if not exists audit_log (
  seq integer primary key,
  event_id text not null unique,
  occurred_at text not null,
  actor text not null,
  action text not null,
  detail text not null,
  payload jsonb not null,
  prev_hash text not null,
  hash text not null
);

create index if not exists idx_candidates_status on candidates (status);
create index if not exists idx_drafts_status on drafts (status);
create index if not exists idx_tasks_status on tasks (status);
