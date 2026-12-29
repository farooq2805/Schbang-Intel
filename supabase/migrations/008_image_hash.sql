-- SHA-1 (hex) of each stored creative image, written at ingest (lib/ingest/media.ts).
-- Insights group ads that share an image into one creative (lib/insights/creativeGroups.ts).
alter table public.meta_ads            add column if not exists image_hash text;
alter table public.google_ad_creatives add column if not exists image_hash text;
alter table public.ig_posts            add column if not exists image_hash text;
alter table public.ig_week_posts       add column if not exists image_hash text;
