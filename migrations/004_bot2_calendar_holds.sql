create table if not exists calendar_holds (
  id text primary key,
  hiring_manager_id text not null,
  hiring_manager_name text not null,
  slot_id text not null,
  hub text not null,
  starts_at text not null,
  ends_at text not null,
  timezone_label text not null,
  status text not null,
  simulated boolean not null default true,
  created_at timestamptz not null default now()
);
