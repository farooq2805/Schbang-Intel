/**
 * Distinct creatives per brand, for every client-facing gallery.
 *
 * The Ad Library lists every ad row; catalogue (product-feed) ads and re-runs
 * share one image, so one creative can fill many tiles. Here ads are grouped
 * into creatives: the same image (`image_hash`) or the same title + body is one
 * creative (union-find, so A~B by image and B~C by copy is one group). Only the
 * brand's own page counts (retailer ads that name the brand are counted apart);
 * product-feed ads fold into one card per brand and are never "proven".
 *
 * Pure: no I/O, no clock (ages use ds.asOf). No brand names: every name comes
 * from BrandRow. `buildItems` (golden key `items`) is not touched.
 */
import type { CreativeGroupView } from "@/lib/model/dashboard";
import type { BrandRow, Dataset, GoogleAdCreativeRow, IgPostRow, MetaAdRow } from "@/lib/model/rows";
import { ownAds } from "./ads";
import { daysBetween } from "./format";

/** A creative live this many days or more is "proven" (the brand keeps paying for it). */
export const PROVEN_DAYS = 90;
export const PROVEN_RULE = `Proven = your own ad, not a product-feed tile, live ${PROVEN_DAYS}+ days.`;
const CAPTION_MAX = 70;

const META_FORMAT: Record<string, string> = { IMAGE: "Static image", VIDEO: "Video", CAROUSEL: "Carousel", DCO: "Auto-mixed", DPA: "Product-feed" };
const GOOGLE_FORMAT: Record<string, string> = { TEXT: "Text ad", IMAGE: "Image ad", VIDEO: "Video ad" };
const IG_FORMAT: Record<string, string> = { Video: "Reel", Sidecar: "Carousel", Image: "Image" };

/** Lower case, whitespace collapsed (emoji kept). */
export function normCopy(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** A product-feed template ("{{product.name}}") or empty copy cannot be read. */
const unreadable = (s: string) => !s.trim() || /\{\{[^}]+\}\}/.test(s);

/** Caption: the title, else the first line of the body, at most 70 characters; "" when unreadable. */
export function captionOf(title: string, body: string): string {
  const pick = [title, body].map((x) => (x ?? "").trim()).find((x) => x && !unreadable(x)) ?? "";
  const line = (pick.split(/\n/).map((x) => x.trim()).find(Boolean) ?? "").replace(/\s+/g, " ");
  return line.length > CAPTION_MAX ? `${line.slice(0, CAPTION_MAX - 1).trimEnd()}…` : line;
}

/**
 * Connected components of items that share a key. `keysOf` returns the keys an item has (image hash, copy);
 * two items with any key in common end in one group. Groups keep the input order of their first item.
 */
export function groupByKeys<T>(items: T[], keysOf: (t: T) => (string | null | undefined)[]): T[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const seen = new Map<string, number>();
  items.forEach((t, i) => {
    for (const k of keysOf(t)) {
      if (!k) continue;
      const j = seen.get(k);
      if (j === undefined) seen.set(k, i);
      else {
        const a = find(i);
        const b = find(j);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
  });
  const out = new Map<number, T[]>();
  items.forEach((t, i) => {
    const r = find(i);
    out.set(r, [...(out.get(r) ?? []), t]);
  });
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g);
}

const metaDays = (a: MetaAdRow, asOf: string): number | null => (a.start_date ? Math.max(0, daysBetween(a.start_date.slice(0, 10), (a.is_active ? asOf : (a.end_date ?? asOf)).slice(0, 10))) : null);
const localImg = (p: string | null | undefined): string | null => (p && p.startsWith("/") ? p : p && /^https:\/\/[^/]+\.supabase\.co\//.test(p) ? p : null);
const minStr = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
const maxStr = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null;

function metaGroups(ds: Dataset, b: BrandRow): CreativeGroupView[] {
  const own = ownAds(ds, b);
  const base = { brandId: b.id, brand: b.short, me: b.is_client, src: "meta" as const };
  const feed = own.filter((a) => a.display_format === "DPA");
  const real = own.filter((a) => a.display_format !== "DPA");
  const out: CreativeGroupView[] = [];
  for (const g of groupByKeys(real, (a) => [a.image_hash ? `h:${a.image_hash}` : null, normCopy(a.body) ? `c:${normCopy(a.title)}|${normCopy(a.body)}` : null])) {
    const ranked = [...g].sort(
      (x, y) =>
        (metaDays(y, ds.asOf) ?? -1) - (metaDays(x, ds.asOf) ?? -1) ||
        Number(!!localImg(y.image_path)) - Number(!!localImg(x.image_path)) ||
        (x.ad_archive_id < y.ad_archive_id ? -1 : 1),
    );
    const lead = ranked[0];
    const withImg = ranked.find((a) => localImg(a.image_path)) ?? null;
    const days = ranked.map((a) => metaDays(a, ds.asOf)).filter((d): d is number => d !== null);
    const maxDays = days.length ? Math.max(...days) : null;
    const active = g.some((a) => a.is_active);
    const caption = captionOf(lead.title, lead.body) || g.map((a) => captionOf(a.title, a.body)).find(Boolean) || "";
    out.push({
      ...base,
      key: `meta:${lead.ad_archive_id}`,
      img: localImg(withImg?.image_path),
      hash: withImg?.image_hash ?? null,
      t: caption || META_FORMAT[lead.display_format] || "Ad",
      text: [lead.title, lead.body].filter((x) => x && !unreadable(x)).join("\n"),
      ads: g.length,
      ids: ranked.map((a) => a.ad_archive_id),
      days: maxDays,
      start: minStr(g.map((a) => a.start_date?.slice(0, 10))),
      lastSeen: active ? ds.asOf : maxStr(g.map((a) => a.end_date?.slice(0, 10))),
      format: META_FORMAT[lead.display_format] ?? (lead.display_format ? lead.display_format.charAt(0) + lead.display_format.slice(1).toLowerCase() : "Ad"),
      catalogue: false,
      proven: active && maxDays !== null && maxDays >= PROVEN_DAYS,
      active,
      link: lead.library_url || null,
    });
  }
  distinctCaptions(out, real, (id) => real.find((a) => a.ad_archive_id === id));
  if (feed.length) {
    const ranked = [...feed].sort((x, y) => (metaDays(y, ds.asOf) ?? -1) - (metaDays(x, ds.asOf) ?? -1));
    const withImg = ranked.find((a) => localImg(a.image_path)) ?? null;
    const products = new Set(feed.map((a) => a.image_hash ?? a.image_path ?? a.ad_archive_id)).size;
    const days = ranked.map((a) => metaDays(a, ds.asOf)).filter((d): d is number => d !== null);
    out.push({
      ...base,
      key: `meta-feed:${b.id}`,
      img: localImg(withImg?.image_path),
      hash: withImg?.image_hash ?? null,
      t: `Product-feed ads · ${feed.length} ${feed.length === 1 ? "ad" : "ads"} · ${products} ${products === 1 ? "image" : "images"}`,
      text: "",
      ads: feed.length,
      ids: ranked.map((a) => a.ad_archive_id),
      days: days.length ? Math.max(...days) : null,
      start: minStr(feed.map((a) => a.start_date?.slice(0, 10))),
      lastSeen: feed.some((a) => a.is_active) ? ds.asOf : maxStr(feed.map((a) => a.end_date?.slice(0, 10))),
      format: "Product-feed",
      catalogue: true,
      proven: false,
      active: feed.some((a) => a.is_active),
      link: ranked[0]?.library_url || null,
    });
  }
  return out;
}

/** Two creatives of one brand with the same headline read as one in a gallery: use the body's first line for those. */
function distinctCaptions(groups: CreativeGroupView[], _rows: MetaAdRow[], rowOf: (id: string) => MetaAdRow | undefined) {
  const count = new Map<string, number>();
  for (const g of groups) count.set(normCopy(g.t), (count.get(normCopy(g.t)) ?? 0) + 1);
  for (const g of groups) {
    if ((count.get(normCopy(g.t)) ?? 0) < 2) continue;
    const r = rowOf(g.ids[0]);
    const alt = r ? captionOf("", r.body) : "";
    if (alt && normCopy(alt) !== normCopy(g.t)) g.t = alt;
  }
}

function googleGroups(ds: Dataset, b: BrandRow): CreativeGroupView[] {
  const rows = (ds.googleAdCreatives ?? []).filter((r) => r.brand_id === b.id);
  const copyKey = (r: GoogleAdCreativeRow) => {
    const c = `${normCopy(r.headline)}|${normCopy(r.description)}`;
    return c !== "|" ? `c:${c}` : null;
  };
  return groupByKeys(rows, (r) => [r.image_hash ? `h:${r.image_hash}` : null, copyKey(r)]).map((g) => {
    const ranked = [...g].sort((x, y) => y.served_days - x.served_days || (x.creative_id < y.creative_id ? -1 : 1));
    const lead = ranked[0];
    const withImg = ranked.find((r) => localImg(r.image_path)) ?? null;
    const lastSeen = maxStr(g.map((r) => r.last_shown?.slice(0, 10)));
    const live = !!lastSeen && daysBetween(lastSeen, ds.asOf) <= 7;
    return {
      key: `google:${lead.creative_id}`,
      brandId: b.id,
      brand: b.short,
      me: b.is_client,
      src: "google" as const,
      img: localImg(withImg?.image_path),
      hash: withImg?.image_hash ?? null,
      t: captionOf(lead.headline, lead.description) || GOOGLE_FORMAT[lead.format] || "Google ad",
      text: [lead.headline, lead.description].filter(Boolean).join("\n"),
      ads: g.length,
      ids: ranked.map((r) => r.creative_id),
      days: Math.max(...g.map((r) => r.served_days)),
      start: minStr(g.map((r) => r.first_shown?.slice(0, 10))),
      lastSeen,
      format: GOOGLE_FORMAT[lead.format] ?? "Google ad",
      catalogue: false,
      proven: live && Math.max(...g.map((r) => r.served_days)) >= PROVEN_DAYS,
      active: live,
      link: lead.library_url || null,
    };
  });
}

function igGroups(ds: Dataset, b: BrandRow): CreativeGroupView[] {
  const rows = ds.igPosts.filter((p) => p.brand_id === b.id);
  return groupByKeys(rows, (p: IgPostRow) => [p.image_hash ? `h:${p.image_hash}` : null, `s:${p.shortcode}`]).map((g) => {
    const lead = g[0];
    return {
      key: `ig:${lead.shortcode}`,
      brandId: b.id,
      brand: b.short,
      me: b.is_client,
      src: "ig" as const,
      img: localImg(lead.image_path),
      hash: lead.image_hash ?? null,
      t: captionOf("", lead.caption) || IG_FORMAT[lead.type] || "Post",
      text: lead.caption,
      ads: g.length,
      ids: g.map((p) => p.shortcode),
      days: null,
      start: lead.posted_at.slice(0, 10),
      lastSeen: lead.posted_at.slice(0, 10),
      format: IG_FORMAT[lead.type] ?? "Post",
      catalogue: false,
      proven: false,
      active: true,
      link: lead.url || null,
    };
  });
}

/** Every brand's distinct creatives: Meta (own page), Google and Instagram, client first, then BrandRow.sort. */
export function buildCreativeGroups(ds: Dataset): CreativeGroupView[] {
  const brands = [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  return brands.flatMap((b) => [...metaGroups(ds, b), ...googleGroups(ds, b), ...igGroups(ds, b)]);
}

/** Meta ads found for a brand that ran from another page (retailers naming it), by page. */
export function retailerAds(ds: Dataset, brandId: string): { page: string; n: number }[] {
  const b = ds.brands.find((x) => x.id === brandId);
  if (!b) return [];
  const by = new Map<string, number>();
  for (const a of ds.metaAds) if (a.brand_id === b.id && a.page_name !== b.meta_page_name) by.set(a.page_name, (by.get(a.page_name) ?? 0) + 1);
  return [...by.entries()].map(([page, n]) => ({ page, n })).sort((x, y) => y.n - x.n || (x.page < y.page ? -1 : 1));
}

/** Gallery order: proven first, then days live (longest first), product-feed cards last. */
export function galleryOrder(a: CreativeGroupView, b: CreativeGroupView): number {
  return Number(a.catalogue) - Number(b.catalogue) || Number(b.proven) - Number(a.proven) || (b.days ?? -1) - (a.days ?? -1) || (a.key < b.key ? -1 : 1);
}
