-- Schbang Intel: SEO & search (Google page one + Google Trends) and good-fit
-- influencer prospects. Row types: lib/model/rows.ts (SerpQueryRow,
-- SerpResultRow, TrendSeriesRow, TrendRegionRow, TrendQueryRow, ProspectRow).
-- Same access model as 001: RLS on, no policies, service role only.
-- SEO tables keep history (one capture per fetched_at); the store reads the
-- newest capture per keyword / term. Prospects are one row per client and
-- username, overwritten on refresh.

-- ---------------------------------------------------------------------------
-- clients: keywords and hashtags that drive the new sources
-- ---------------------------------------------------------------------------
alter table public.clients add column if not exists seo_keywords       jsonb not null default '[]'::jsonb;
alter table public.clients add column if not exists discovery_hashtags jsonb not null default '[]'::jsonb;

-- runs: new source keys
alter table public.runs drop constraint if exists runs_source_check;
alter table public.runs add constraint runs_source_check check (source in (
  'ig_profiles','ig_posts','meta_ads','google_ads','ai_answers','ig_tagged','creators','website',
  'serp','trends','ig_hashtag','prospects'
));

-- ---------------------------------------------------------------------------
-- serp_queries: one Google search per keyword (People also ask, related, AI Overview)
-- ---------------------------------------------------------------------------
create table if not exists public.serp_queries (
  client_id         uuid not null references public.clients(id) on delete cascade,
  keyword           text not null,
  country           text not null default 'IN',
  people_also_ask   jsonb not null default '[]'::jsonb,  -- string[]
  related_searches  jsonb not null default '[]'::jsonb,  -- string[]
  total_results     bigint,
  ai_overview       text,
  fetched_at        timestamptz not null,
  primary key (client_id, keyword, fetched_at)
);
create index if not exists serp_queries_client_fetched_idx on public.serp_queries (client_id, fetched_at desc);

-- ---------------------------------------------------------------------------
-- serp_results: organic page-one results, one row per keyword x position
-- ---------------------------------------------------------------------------
create table if not exists public.serp_results (
  client_id   uuid not null references public.clients(id) on delete cascade,
  keyword     text not null,
  position    integer not null check (position >= 1),
  url         text not null,
  domain      text not null default '',
  title       text not null default '',
  snippet     text not null default '',
  fetched_at  timestamptz not null,
  primary key (client_id, keyword, position, fetched_at)
);
create index if not exists serp_results_client_fetched_idx on public.serp_results (client_id, fetched_at desc);
create index if not exists serp_results_domain_idx on public.serp_results (client_id, domain);

-- ---------------------------------------------------------------------------
-- trend_series: Google Trends interest over time (single term or comparison)
-- ---------------------------------------------------------------------------
create table if not exists public.trend_series (
  client_id      uuid not null references public.clients(id) on delete cascade,
  term           text not null,                         -- term, or comparison terms joined with ','
  terms          jsonb not null default '[]'::jsonb,    -- string[]
  is_comparison  boolean not null default false,
  brand_ids      jsonb not null default '[]'::jsonb,    -- (uuid | null)[] aligned with terms
  geo            text not null default 'IN',
  time_range     text not null default '',
  points         jsonb not null default '[]'::jsonb,    -- TrendPoint[]
  averages       jsonb not null default '[]'::jsonb,    -- number[] aligned with terms
  fetched_at     timestamptz not null,
  primary key (client_id, term, fetched_at)
);
create index if not exists trend_series_client_fetched_idx on public.trend_series (client_id, fetched_at desc);

-- ---------------------------------------------------------------------------
-- trend_regions: interest by state / region
-- ---------------------------------------------------------------------------
create table if not exists public.trend_regions (
  client_id   uuid not null references public.clients(id) on delete cascade,
  term        text not null,
  region      text not null default '',
  geo_code    text not null,
  "values"    jsonb not null default '[]'::jsonb,       -- number[] aligned with the series' terms
  fetched_at  timestamptz not null,
  primary key (client_id, term, geo_code, fetched_at)
);
create index if not exists trend_regions_client_fetched_idx on public.trend_regions (client_id, fetched_at desc);

-- ---------------------------------------------------------------------------
-- trend_queries: related queries (top / rising, with 'Breakout' / '+N%')
-- ---------------------------------------------------------------------------
create table if not exists public.trend_queries (
  client_id   uuid not null references public.clients(id) on delete cascade,
  term        text not null,
  kind        text not null check (kind in ('top','rising')),
  rank        integer not null default 0,
  query       text not null,
  value       double precision not null default 0,
  formatted   text not null default '',
  fetched_at  timestamptz not null,
  primary key (client_id, term, kind, query, fetched_at)
);
create index if not exists trend_queries_client_fetched_idx on public.trend_queries (client_id, fetched_at desc);

-- ---------------------------------------------------------------------------
-- prospects: good-fit creators found via the client's discovery hashtags
-- ---------------------------------------------------------------------------
create table if not exists public.prospects (
  client_id       uuid not null references public.clients(id) on delete cascade,
  username        text not null,
  full_name       text not null default '',
  bio             text not null default '',
  followers       integer not null default 0,
  following       integer not null default 0,
  posts_count     integer not null default 0,
  verified        boolean not null default false,
  is_business     boolean not null default false,
  category        text,
  external_url    text,
  profile_url     text not null default '',
  pic_path        text,                                  -- Storage URL, never a CDN URL
  discovered_via  jsonb not null default '[]'::jsonb,    -- string[] hashtags
  surfaced_post   jsonb,                                 -- ProspectSurfacedPost
  recent_posts    jsonb not null default '[]'::jsonb,    -- ProspectPost[]
  fetched_at      timestamptz not null,
  updated_at      timestamptz not null default now(),
  primary key (client_id, username)
);

drop trigger if exists prospects_set_updated_at on public.prospects;
create trigger prospects_set_updated_at before update on public.prospects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: enabled, no policies (service role only), as in 001
-- ---------------------------------------------------------------------------
alter table public.serp_queries   enable row level security;
alter table public.serp_results   enable row level security;
alter table public.trend_series   enable row level security;
alter table public.trend_regions  enable row level security;
alter table public.trend_queries  enable row level security;
alter table public.prospects      enable row level security;
