-- Schbang Intel: Reddit consumer pulse (public posts and comments about a
-- tracked brand). Row type: lib/model/rows.ts (RedditRow). Same access model
-- as 001-005: RLS on, no policies, service role only.
--
-- Public consumer opinion and allegations, never verified fact. No usernames
-- are stored: the ingest drops author fields and replaces "u/name" mentions.
-- themes / sentiment come from the keyword rules in
-- lib/shared/reddit-classify.ts. One row per Reddit item; a re-capture
-- upserts on id (upvotes and comment counts move).

create table if not exists public.reddit_items (
  id            text primary key,                                   -- Reddit fullname: t3_... post, t1_... comment
  brand_id      uuid not null references public.brands(id) on delete cascade,
  kind          text not null check (kind in ('post','comment')),
  thread_id     text not null,                                      -- the post's fullname
  thread_title  text not null default '',
  community     text not null default '',                           -- 'r/Fitness_India'
  text          text not null default '',
  upvotes       integer not null default 0,
  comments      integer not null default 0,                         -- post: comments; comment: direct replies
  created_at    timestamptz not null,
  url           text not null default '',                           -- thread URL
  themes        text[] not null default '{}',                       -- protein_claim, listing_accuracy, freshness, price_value, taste, hostility, product_love
  sentiment     text not null default 'neutral' check (sentiment in ('pos','neg','mixed','neutral')),
  captured_at   timestamptz not null default now()
);
create index if not exists reddit_items_brand_idx on public.reddit_items (brand_id, created_at);
create index if not exists reddit_items_thread_idx on public.reddit_items (thread_id);

alter table public.reddit_items enable row level security;
