create table if not exists foundry_redactions (
  candidate_id text primary key,
  endpoint text not null,
  simulated boolean not null default true,
  latency_ms integer not null,
  redaction_count integer not null,
  raw_input jsonb not null,
  redacted_output jsonb not null,
  created_at timestamptz not null default now()
);
