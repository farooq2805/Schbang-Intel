-- Schbang Intel schema. Mirrors lib/model/rows.ts one to one (snake_case columns).
-- Run once on a fresh Supabase project (SQL editor or `supabase db push`).
-- The app talks to these tables only from the server with the service role key,
-- so RLS is enabled on every table with no policies: anon / authenticated keys
-- can read or write nothing.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name          text not null,
  share_token   text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  brand_colors  jsonb not null default '{"primary":"#FF6428","accent":"#0B0A0B"}'::jsonb,
  ai_questions  text[] not null default '{}',
  ai_engines    text[] not null default '{chatgpt,perplexity,gemini}',
  country       text not null default 'IN',
  category      text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- brands: the client's own brand (is_client) and its competitors
-- ---------------------------------------------------------------------------
create table if not exists public.brands (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  name            text not null,
  short           text not null,
  is_client       boolean not null default false,
  sort            integer not null default 0,
  ig_handle       text,
  website         text,
  domain          text,
  meta_page_name  text,
  meta_page_id    text,
  aliases         text[] not null default '{}',
  logo_path       text,
  updated_at      timestamptz not null default now(),
  unique (client_id, name)
);
create index if not exists brands_client_id_idx on public.brands (client_id, sort);
-- exactly one client brand per client (at most one enforced here; the app ensures one exists)
create unique index if not exists brands_one_client_brand_idx on public.brands (client_id) where is_client;

-- ---------------------------------------------------------------------------
-- runs: one Apify (or internal) job
-- ---------------------------------------------------------------------------
create table if not exists public.runs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients(id) on delete cascade,
  source        text not null check (source in ('ig_profiles','ig_posts','meta_ads','google_ads','ai_answers','ig_tagged','creators','website')),
  status        text not null default 'queued' check (status in ('queued','running','succeeded','failed')),
  apify_run_id  text,
  items         integer not null default 0,
  cost_usd      numeric(12,4),
  error         text,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index if not exists runs_client_started_idx on public.runs (client_id, started_at desc);

-- ---------------------------------------------------------------------------
-- ig_profile_snapshots
-- ---------------------------------------------------------------------------
create table if not exists public.ig_profile_snapshots (
  brand_id         uuid not null references public.brands(id) on delete cascade,
  captured_at      timestamptz not null,
  followers        bigint not null default 0,
  posts_count      integer not null default 0,
  sample_n         integer not null default 0,
  median_eng       double precision not null default 0,
  er               double precision not null default 0,
  video_share      integer not null default 0,
  posts_per_week   double precision not null default 0,
  first_post_date  date,
  last_post_date   date,
  primary key (brand_id, captured_at)
);
create index if not exists ig_profile_snapshots_brand_captured_idx on public.ig_profile_snapshots (brand_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- ig_posts
-- ---------------------------------------------------------------------------
create table if not exists public.ig_posts (
  shortcode             text primary key,
  brand_id              uuid not null references public.brands(id) on delete cascade,
  type                  text not null check (type in ('Video','Sidecar','Image')),
  caption               text not null default '',
  posted_at             timestamptz not null,
  likes                 bigint not null default 0,
  comments              bigint not null default 0,
  plays                 bigint,
  duration_s            double precision,
  url                   text not null,
  image_path            text not null default '',
  owner_username        text not null default '',
  hashtags              text[] not null default '{}',
  mentions              text[] not null default '{}',
  music                 text,
  child_count           integer not null default 0,
  latest_comments       jsonb not null default '[]'::jsonb,
  pinned                boolean not null default false,
  followers_at_capture  bigint not null default 0,
  captured_at           timestamptz not null
);
create index if not exists ig_posts_brand_posted_idx on public.ig_posts (brand_id, posted_at desc);
create index if not exists ig_posts_brand_captured_idx on public.ig_posts (brand_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- meta_ads
-- ---------------------------------------------------------------------------
create table if not exists public.meta_ads (
  ad_archive_id      text primary key,
  brand_id           uuid not null references public.brands(id) on delete cascade,
  page_name          text not null default '',
  title              text not null default '',
  body               text not null default '',
  display_format     text not null default '',
  cta_text           text,
  link_url           text,
  start_date         date,
  end_date           date,
  is_active          boolean not null default false,
  platforms          text[] not null default '{}',
  image_path         text,
  library_url        text not null default '',
  page_total_active  integer,
  page_total_capped  boolean not null default false,
  captured_at        timestamptz not null
);
create index if not exists meta_ads_brand_captured_idx on public.meta_ads (brand_id, captured_at desc);
create index if not exists meta_ads_brand_active_idx on public.meta_ads (brand_id) where is_active;

-- ---------------------------------------------------------------------------
-- google_ads
-- ---------------------------------------------------------------------------
create table if not exists public.google_ads (
  creative_id      text primary key,
  brand_id         uuid not null references public.brands(id) on delete cascade,
  advertiser_id    text not null default '',
  advertiser_name  text not null default '',
  format           text not null default '',
  first_shown      timestamptz,
  last_shown       timestamptz,
  served_days      integer not null default 0,
  library_url      text not null default '',
  image_path       text,
  headlines        text[] not null default '{}',
  captured_at      timestamptz not null
);
create index if not exists google_ads_brand_captured_idx on public.google_ads (brand_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- ai_answers (per client, not per brand)
-- ---------------------------------------------------------------------------
create table if not exists public.ai_answers (
  id                text primary key,
  client_id         uuid not null references public.clients(id) on delete cascade,
  question          text not null,
  engine            text not null,
  engine_label      text not null default '',
  answer_md         text not null default '',
  client_mentioned  boolean not null default false,
  client_position   integer,
  client_cited      boolean not null default false,
  brands_named      text[] not null default '{}',
  others_named      text[] not null default '{}',
  cited_domains     text[] not null default '{}',
  captured_at       timestamptz not null
);
create index if not exists ai_answers_client_captured_idx on public.ai_answers (client_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- tagged_posts: posts by anyone that tag a tracked brand
-- ---------------------------------------------------------------------------
create table if not exists public.tagged_posts (
  id                text not null,
  brand_id          uuid not null references public.brands(id) on delete cascade,
  short_code        text not null default '',
  owner_username    text not null default '',
  product_type      text not null default '',
  posted_at         timestamptz not null,
  plays             bigint not null default 0,
  likes             bigint not null default 0,
  paid_partnership  boolean not null default false,
  caption           text not null default '',
  url               text not null default '',
  captured_at       timestamptz not null,
  primary key (brand_id, id)
);
create index if not exists tagged_posts_brand_captured_idx on public.tagged_posts (brand_id, captured_at desc);
create index if not exists tagged_posts_owner_idx on public.tagged_posts (owner_username);

-- ---------------------------------------------------------------------------
-- creators: global (shared across clients), joined via tagged_posts.owner_username
-- ---------------------------------------------------------------------------
create table if not exists public.creators (
  username           text primary key,
  full_name          text not null default '',
  followers          bigint not null default 0,
  biography          text not null default '',
  business_category  text,
  verified           boolean not null default false,
  updated_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- web_snapshots
-- ---------------------------------------------------------------------------
create table if not exists public.web_snapshots (
  brand_id        uuid not null references public.brands(id) on delete cascade,
  captured_at     timestamptz not null,
  url             text not null default '',
  html_kb         double precision not null default 0,
  script_tags     integer not null default 0,
  image_tags      integer not null default 0,
  response_ms     integer not null default 0,
  martech         jsonb not null default '[]'::jsonb,
  products_count  integer,
  products_by_year jsonb,
  primary key (brand_id, captured_at)
);
create index if not exists web_snapshots_brand_captured_idx on public.web_snapshots (brand_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- client_notes: analyst-written copy (lib/model/notes.ts ClientNotes)
-- ---------------------------------------------------------------------------
create table if not exists public.client_notes (
  client_id   uuid primary key references public.clients(id) on delete cascade,
  notes       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists brands_set_updated_at on public.brands;
create trigger brands_set_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

drop trigger if exists creators_set_updated_at on public.creators;
create trigger creators_set_updated_at before update on public.creators
  for each row execute function public.set_updated_at();

drop trigger if exists client_notes_set_updated_at on public.client_notes;
create trigger client_notes_set_updated_at before update on public.client_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: enabled everywhere, no policies (service role only)
-- ---------------------------------------------------------------------------
alter table public.clients              enable row level security;
alter table public.brands               enable row level security;
alter table public.runs                 enable row level security;
alter table public.ig_profile_snapshots enable row level security;
alter table public.ig_posts             enable row level security;
alter table public.meta_ads             enable row level security;
alter table public.google_ads           enable row level security;
alter table public.ai_answers           enable row level security;
alter table public.tagged_posts         enable row level security;
alter table public.creators             enable row level security;
alter table public.web_snapshots        enable row level security;
alter table public.client_notes         enable row level security;

-- ---------------------------------------------------------------------------
-- Storage: public bucket for downloaded creatives (never store IG/FB CDN URLs)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;
