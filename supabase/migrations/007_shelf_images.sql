-- Schbang Intel: local product image for digital-shelf rows (ShelfRow.image_path).
-- Holds a Storage URL or a /demo/ path, never a platform CDN URL.
alter table shelf_results add column if not exists image_path text;
