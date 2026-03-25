-- ─────────────────────────────────────────────────────────────
-- NutriTech: ml.ml_predictions table
-- Run this once in Supabase SQL Editor to store ML model outputs
-- separate from formula-based computed_scores.
-- ─────────────────────────────────────────────────────────────

create table if not exists ml.ml_predictions (
  id                bigserial primary key,
  tub_id            integer     not null,
  sensor_data_id    bigint      references public.sensor_data(id) on delete set null,
  predicted_health  real        not null,
  model_version     text,        -- ISO timestamp of training run
  created_at        timestamptz not null default now()
);

-- Index for quick lookups by tub
create index if not exists ml_predictions_tub_id_idx on ml.ml_predictions(tub_id, created_at desc);

-- Enable Row Level Security (consistent with the rest of ml schema)
alter table ml.ml_predictions enable row level security;

-- Allow service_role to read/write (pipeline)
create policy "service_role full access" on ml.ml_predictions
  for all using (true) with check (true);

-- Allow anon to read (dashboard)
create policy "anon read" on ml.ml_predictions
  for select using (true);
