-- ─────────────────────────────────────────────
-- NutriTech — Supabase Setup for Realtime + RLS
-- Run this in Supabase → SQL Editor
-- ─────────────────────────────────────────────
--
-- ⚠️  IMPORTANT — HOW RLS AFFECTS DIFFERENT CLIENTS:
--   • service_role key  → BYPASSES RLS entirely. Backend services, pipelines,
--                         IoT firmware, and any app using the service_role key
--                         are completely unaffected by the policies below.
--   • anon key (browser/frontend) → RLS APPLIES. The policies below control
--                         what the React dashboard / other anon clients can do.
--   • authenticated users → RLS applies but you can add auth.uid() checks later.
--
-- So: only add RLS if your other software uses the anon key AND you want to
--     restrict it. All backend/IoT code using service_role is always unaffected.
-- ─────────────────────────────────────────────

-- 1. Enable Realtime
alter publication supabase_realtime add table ml.computed_scores;
alter publication supabase_realtime add table ml.processed_readings;
alter publication supabase_realtime add table ml.plant_health_labels;
alter publication supabase_realtime add table public.sensor_data;

-- 2. Enable RLS on tables (does NOT block service_role key)
alter table ml.computed_scores        enable row level security;
alter table ml.processed_readings     enable row level security;
alter table ml.plant_health_labels    enable row level security;
alter table experiment.tub_config     enable row level security;
alter table experiment.tubs           enable row level security;
alter table experiment.experiments    enable row level security;
alter table experiment.mapping        enable row level security;
alter table public.sensor_data        enable row level security;
alter table public.sensor_status      enable row level security;

-- 3. ml.computed_scores — anon: read only
create policy "anon read computed_scores"
  on ml.computed_scores for select using (true);

-- 4. ml.processed_readings — anon: read only
create policy "anon read processed_readings"
  on ml.processed_readings for select using (true);

-- 5. ml.plant_health_labels — anon: read + insert (lab UI scores labels)
create policy "anon read health_labels"
  on ml.plant_health_labels for select using (true);
create policy "anon insert health_labels"
  on ml.plant_health_labels for insert with check (true);

-- 6. experiment.tub_config — anon: read + write (lab UI saves params)
create policy "anon read tub_config"
  on experiment.tub_config for select using (true);
create policy "anon insert tub_config"
  on experiment.tub_config for insert with check (true);
create policy "anon update tub_config"
  on experiment.tub_config for update using (true);

-- 7. experiment.tubs — anon: read only
create policy "anon read tubs"
  on experiment.tubs for select using (true);

-- 8. experiment.experiments — anon: read only
create policy "anon read experiments"
  on experiment.experiments for select using (true);

-- 9. experiment.mapping — anon: read only
create policy "anon read mapping"
  on experiment.mapping for select using (true);

-- 10. public.sensor_data — anon: read + insert + update
--     Allows other anon-key apps (e.g. mobile app, field tools) to still write.
--     The pipeline uses service_role so it bypasses this anyway.
create policy "anon read sensor_data"
  on public.sensor_data for select using (true);
create policy "anon insert sensor_data"
  on public.sensor_data for insert with check (true);
create policy "anon update sensor_data"
  on public.sensor_data for update using (true);

-- 11. public.sensor_status — anon: read + insert + update
--     Other apps managing sensor active/inactive status can still write.
create policy "anon read sensor_status"
  on public.sensor_status for select using (true);
create policy "anon insert sensor_status"
  on public.sensor_status for insert with check (true);
create policy "anon update sensor_status"
  on public.sensor_status for update using (true);

-- 12. Verify
select * from pg_publication_tables where pubname = 'supabase_realtime';

