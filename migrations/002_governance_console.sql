alter table bypass_records add column if not exists kind text;
alter table bypass_records add column if not exists hub text;
alter table bypass_records add column if not exists actor text;
alter table bypass_records add column if not exists candidate_id text;

create table if not exists bot_console_log (
  id text primary key,
  bot_id text not null,
  command text not null,
  read_only boolean not null default false,
  response jsonb not null,
  created_at timestamptz not null default now()
);
