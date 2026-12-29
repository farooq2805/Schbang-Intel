import type { CreativeGroupView, Item } from "@/lib/model/dashboard";

/** id (ad_archive_id, creative_id, shortcode) -> its creative group, for the galleries. */
export function groupIndex(groups: CreativeGroupView[] | undefined): Map<string, CreativeGroupView> {
  const m = new Map<string, CreativeGroupView>();
  for (const g of groups ?? []) for (const id of g.ids) m.set(id, g);
  return m;
}

const TOKENS = /[A-Za-z0-9_-]{6,}/g;

/** The group an item belongs to, read from the ids in its source link. */
export function groupOfItem(it: Item, idx: Map<string, CreativeGroupView>): CreativeGroupView | undefined {
  for (const t of it.link.match(TOKENS) ?? []) {
    const g = idx.get(t);
    if (g && g.src === it.src) return g;
  }
  return undefined;
}

/**
 * One tile per distinct creative (v3 spec 5.3): items in the same group show once (the first, so keep the
 * caller's sort), and ad items outside every own-page group (retailer ads that name the brand) are left out.
 * Instagram items with no group are kept. With no groups at all the list is unchanged.
 */
export function dedupeItems(items: Item[], groups: CreativeGroupView[] | undefined): Item[] {
  if (!groups?.length) return items;
  const idx = groupIndex(groups);
  const seen = new Set<string>();
  const hashes = new Set<string>();
  const out: Item[] = [];
  for (const it of items) {
    const g = groupOfItem(it, idx);
    if (!g) {
      if (it.src === "ig") out.push(it);
      continue;
    }
    if (seen.has(g.key) || (g.hash && hashes.has(`${g.brandId}|${g.hash}`))) continue;
    seen.add(g.key);
    if (g.hash) hashes.add(`${g.brandId}|${g.hash}`);
    out.push(it);
  }
  return out;
}
