-- Schbang Intel: digital shelf (e-commerce and quick-commerce search results).
-- Row type: lib/model/rows.ts (ShelfRow). Same access model as 001-004: RLS
-- on, no policies, service role only.
--
-- One row per product position in a platform's search results for a category
-- query, at one delivery location and moment. History kept per captured_at;
-- the store reads the newest capture per (platform, query).
-- No sponsored flag: the source does not expose one.

create table if not exists public.shelf_results (
  client_id      uuid not null references public.clients(id) on delete cascade,
  platform       text not null,                                   -- 'BlinkIt', 'Zepto', 'Swiggy', 'BigBasket', 'Amazon', 'Flipkart', ...
  channel        text not null check (channel in ('quick','ecom')), -- quick commerce vs marketplace
  query          text not null,
  rank           integer not null check (rank >= 1),
  product_id     text,
  name           text not null default '',
  brand_id       uuid references public.brands(id) on delete set null, -- null = a brand we do not track
  brand_raw      text,
  pack_text      text,
  grams          numeric,                                         -- parsed total pack weight; null when not parseable
  price          numeric,                                         -- INR
  mrp            numeric,                                         -- INR
  discount_pct   numeric,
  available      boolean not null default true,
  inventory      integer,
  rating         numeric,
  rating_count   integer,
  eta            text,
  url            text not null default '',
  location       text not null default '',
  captured_at    timestamptz not null default now(),
  primary key (client_id, platform, query, rank, captured_at)
);
create index if not exists shelf_results_client_idx on public.shelf_results (client_id, platform, query);
create index if not exists shelf_results_brand_idx on public.shelf_results (brand_id);

alter table public.shelf_results enable row level security;
