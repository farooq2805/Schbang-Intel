-- Schbang Intel: Google Ads by platform, website speed, screenshots and
-- technical SEO. Row types: lib/model/rows.ts (GoogleAdCreativeRow,
-- PageSpeedRow, SiteShotRow, SiteAuditRow). Same access model as 001/002:
-- RLS on, no policies, service role only.
-- No history: one row per key, overwritten on refresh (the store reads all rows).

-- ---------------------------------------------------------------------------
-- google_ad_creatives: Transparency Center creatives pulled per platform filter
-- (SEARCH / YOUTUBE / SHOPPING; latest up to 30 per domain per platform).
-- Separate from google_ads (the older all-format pull).
-- ---------------------------------------------------------------------------
create table if not exists public.google_ad_creatives (
  creative_id      text primary key,
  brand_id         uuid not null references public.brands(id) on delete cascade,
  advertiser_id    text not null default '',
  advertiser_name  text not null default '',
  format           text not null default 'TEXT' check (format in ('TEXT','IMAGE','VIDEO')),
  platforms        jsonb not null default '[]'::jsonb,  -- ('SEARCH'|'YOUTUBE'|'SHOPPING')[]
  first_shown      timestamptz,
  last_shown       timestamptz,
  served_days      integer not null default 0,
  headline         text not null default '',
  description      text not null default '',
  headlines        jsonb not null default '[]'::jsonb,  -- string[]
  descriptions     jsonb not null default '[]'::jsonb,  -- string[]
  variations       integer not null default 0,
  click_url        text,
  cta              text,
  video_url        text,
  image_path       text,                                -- Storage URL, never a Google CDN URL
  library_url      text not null default '',
  captured_at      timestamptz not null default now()
);
create index if not exists google_ad_creatives_brand_idx on public.google_ad_creatives (brand_id);

-- ---------------------------------------------------------------------------
-- page_speed: Google PageSpeed Insights, one row per brand x url x strategy
-- ---------------------------------------------------------------------------
create table if not exists public.page_speed (
  brand_id            uuid not null references public.brands(id) on delete cascade,
  page                text not null check (page in ('home','plp','pdp')),
  url                 text not null,
  final_url           text,
  primary_domain      boolean not null default true,
  strategy            text not null check (strategy in ('mobile','desktop')),
  ok                  boolean not null default false,
  error               text,
  perf                integer,
  a11y                integer,
  bp                  integer,
  seo                 integer,
  lab                 jsonb,                             -- {fcp_ms,lcp_ms,cls,tbt_ms,si_ms,tti_ms} | null
  field               jsonb,                             -- {lcp_ms,inp_ms,cls,fcp_ms,ttfb_ms:{p,category},overall,origin_fallback} | null
  opportunities       jsonb not null default '[]'::jsonb,
  failed_audits       jsonb not null default '[]'::jsonb,
  lighthouse_version  text,
  captured_at         timestamptz not null default now(),
  primary key (brand_id, url, strategy)
);

-- ---------------------------------------------------------------------------
-- site_shots: screenshots per page and device (Storage paths)
-- ---------------------------------------------------------------------------
create table if not exists public.site_shots (
  brand_id     uuid not null references public.brands(id) on delete cascade,
  page         text not null check (page in ('home','plp','search','pdp')),
  device       text not null check (device in ('desk','mob')),
  url          text not null default '',
  fold_path    text,
  full_path    text,
  blocked      boolean not null default false,
  captured_at  timestamptz not null default now(),
  primary key (brand_id, page, device)
);

-- ---------------------------------------------------------------------------
-- site_audits: technical SEO read of a page's raw HTML + robots.txt / sitemap.xml
-- ---------------------------------------------------------------------------
create table if not exists public.site_audits (
  brand_id            uuid not null references public.brands(id) on delete cascade,
  page                text not null check (page in ('home','plp','pdp')),
  url                 text not null default '',
  http_status         integer,
  blocked             boolean not null default false,
  title               text,
  title_len           integer,
  meta_desc           text,
  meta_desc_len       integer,
  h1_count            integer,
  canonical           text,
  og_count            integer,
  og_image            boolean,
  twitter_card        boolean,
  jsonld_types        jsonb not null default '[]'::jsonb,  -- string[]
  img_count           integer,
  img_alt_pct         integer,
  lazy_img_pct        integer,
  hreflang            integer,
  viewport_ok         boolean,
  noindex             boolean,
  robots_has_sitemap  boolean,
  sitemap_ok          boolean,
  script_count        integer,
  html_kb             integer,
  captured_at         timestamptz not null default now(),
  primary key (brand_id, page)
);

alter table public.google_ad_creatives enable row level security;
alter table public.page_speed          enable row level security;
alter table public.site_shots          enable row level security;
alter table public.site_audits         enable row level security;
