-- Schbang Intel: stored images for creator content (TaggedPostRow.image_path, CreatorRow.pic_path).
-- Each holds a Storage URL or a /demo/ path, never a platform CDN URL.
alter table public.tagged_posts add column if not exists image_path text;
alter table public.creators     add column if not exists pic_path   text;
