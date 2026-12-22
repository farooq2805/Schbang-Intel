-- Schbang Intel: keyword search volume (Google Keyword Planner) and this week
-- on Instagram (all feed formats + stories). Row types: lib/model/rows.ts
-- (KeywordVolumeRow, IgWeekPostRow, IgStoryRow). Same access model as
-- 001-003: RLS on, no policies, service role only.

-- ---------------------------------------------------------------------------
-- keyword_volumes: avg monthly searches per keyword and country. History kept
-- per captured_at; the store reads the newest capture per keyword.
-- No AI-assistant volume column: none is measured for this market.
-- ---------------------------------------------------------------------------
create table if not exists public.keyword_volumes (
  client_id          uuid not null references public.clients(id) on delete cascade,
  keyword            text not null,
  country            text not null default 'IN',
  language           text not null default 'en',
  volume             integer,                               -- null = Google returned no data
  monthly            jsonb not null default '[]'::jsonb,    -- {month:'YYYY-MM', volume}[] oldest first
  cpc_usd            numeric,
  bid_low_usd        numeric,
  bid_high_usd       numeric,
  competition        text check (competition in ('LOW','MEDIUM','HIGH')),
  competition_index  integer,
  difficulty         integer,
  intent             text check (intent in ('informational','navigational','commercial','transactional')),
  trend              text check (trend in ('rising','falling','flat')),
  mom_change_pct     numeric,
  qoq_change_pct     numeric,
  yoy_change_pct     numeric,
  "group"            text not null default 'category' check ("group" in ('seed','brand','category','trend')),
  brand_id           uuid references public.brands(id) on delete set null,
  captured_at        timestamptz not null default now(),
  primary key (client_id, keyword, captured_at)
);
create index if not exists keyword_volumes_client_idx on public.keyword_volumes (client_id, keyword);

-- ---------------------------------------------------------------------------
-- ig_week_posts: last two weeks of each brand's posts, every format; collabs
-- (posted by another account with the brand as co-author) flagged.
-- ---------------------------------------------------------------------------
create table if not exists public.ig_week_posts (
  shortcode         text primary key,
  brand_id          uuid not null references public.brands(id) on delete cascade,
  owner_username    text not null default '',
  is_collab         boolean not null default false,
  format            text not null check (format in ('reel','carousel','image')),
  posted_at         timestamptz not null,
  likes             integer,                                -- null = hidden
  comments          integer not null default 0,
  plays             bigint,
  caption           text not null default '',
  hashtags          jsonb not null default '[]'::jsonb,     -- string[]
  url               text not null default '',
  image_path        text,                                   -- Storage URL, never an Instagram CDN URL
  child_count       integer not null default 0,
  paid_partnership  boolean not null default false,
  coauthors         jsonb not null default '[]'::jsonb,     -- string[]
  captured_at       timestamptz not null default now()
);
create index if not exists ig_week_posts_brand_idx on public.ig_week_posts (brand_id, posted_at);

-- ---------------------------------------------------------------------------
-- ig_stories: stories live at capture (24 h). No view counts exist publicly.
-- ---------------------------------------------------------------------------
create table if not exists public.ig_stories (
  id                text primary key,
  brand_id          uuid not null references public.brands(id) on delete cascade,
  taken_at          timestamptz not null,
  media             text not null check (media in ('image','video')),
  duration_s        numeric,
  has_link          boolean not null default false,
  link_url          text,
  stickers          jsonb not null default '[]'::jsonb,     -- IgStorySticker[]
  music             boolean not null default false,
  paid_partnership  boolean not null default false,
  caption           text not null default '',
  image_path        text,
  captured_at       timestamptz not null default now()
);
create index if not exists ig_stories_brand_idx on public.ig_stories (brand_id, taken_at);

alter table public.keyword_volumes enable row level security;
alter table public.ig_week_posts   enable row level security;
alter table public.ig_stories      enable row level security;
