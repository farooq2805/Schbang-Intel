import type { BrandRow, MetaAdRow } from "@/lib/model/rows";
import type { ActorSource, MediaRef } from "../types";
import { bool, dayOrNull, isObj, list, num, numOrNull, obj, str, strList, type Raw } from "../util";

/**
 * curious_coder~facebook-ads-library-scraper -> MetaAdRow.
 *
 * Each brand is searched by its Ad Library page (`view_all_page_id`) when the
 * page id is known, else by exact-phrase keyword. The scraper's `total` is the
 * number of active ads for the search: exact for a page search, but only a
 * lower bound / not page-specific for a keyword search (`page_total_capped`).
 */

const LIBRARY = "https://www.facebook.com/ads/library/";

export function libraryUrl(brand: BrandRow, country: string): string {
  const qs = new URLSearchParams({ active_status: "active", ad_type: "all", country: country || "ALL" });
  if (brand.meta_page_id) qs.set("view_all_page_id", brand.meta_page_id);
  else {
    qs.set("q", brand.meta_page_name || brand.name);
    qs.set("search_type", "keyword_exact_phrase");
  }
  qs.set("media_type", "all");
  return `${LIBRARY}?${qs.toString().replace(/\+/g, "%20")}`;
}

/** Python str.title(): "AUDIENCE_NETWORK" -> "Audience_Network" (matches stored data). */
export const pyTitle = (p: string) => p.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());

const lc = (s: unknown) => str(s).trim().toLowerCase();
const templated = (s: string) => /\{\{.*?\}\}/.test(s);

/** The search a scraped item came from: page id or keyword. */
function searchOf(url: string): { pageId: string | null; q: string | null } {
  try {
    const u = new URL(url);
    return { pageId: u.searchParams.get("view_all_page_id"), q: u.searchParams.get("q") };
  } catch {
    return { pageId: null, q: null };
  }
}

/**
 * Destination URL of the ad: unwraps l.facebook.com redirects and drops
 * query parameters that are unrendered `{{...}}` ad-name templates.
 */
export function cleanLink(raw: unknown): string | null {
  let s = str(raw).trim();
  if (!s) return null;
  try {
    let u = new URL(s);
    if (/(^|\.)l\.facebook\.com$/.test(u.hostname) && u.searchParams.get("u")) u = new URL(u.searchParams.get("u")!);
    for (const [k, v] of [...u.searchParams.entries()]) if (templated(v) || templated(k)) u.searchParams.delete(k);
    s = u.toString();
  } catch {
    return templated(s) ? null : s;
  }
  return s;
}

function firstText(...vals: unknown[]): string {
  for (const v of vals) {
    const s = str(v).trim();
    if (s && !templated(s)) return s;
  }
  return "";
}

function imageOf(s: Raw): string | null {
  const imgs = list(s.images).map(obj);
  const vids = list(s.videos).map(obj);
  const cards = list(s.cards).map(obj);
  for (const c of [...imgs, ...vids, ...cards]) {
    const u = str(c.original_image_url) || str(c.resized_image_url) || str(c.video_preview_image_url);
    if (u) return u;
  }
  return null;
}

export const metaAds: ActorSource<MetaAdRow> = {
  source: "meta_ads",
  actorId: "curious_coder~facebook-ads-library-scraper",
  table: "meta_ads",
  onConflict: "ad_archive_id",
  timeoutSecs: 270,
  memoryMbytes: 1024,

  buildInput(client, brands) {
    const urls = brands.map((b) => ({ url: libraryUrl(b, client.country) }));
    return urls.length ? { urls, count: brands.length * 12, scrapeAdDetails: false, limitPerSource: 12 } : null;
  },

  normalise(items, ctx) {
    const rows: MetaAdRow[] = [];
    const media: MediaRef[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const id = str(it.ad_archive_id ?? it.adArchiveID).trim();
      if (!id || seen.has(id)) continue;
      const s = obj(it.snapshot);
      const pageId = str(it.page_id ?? s.page_id);
      const pageName = str(it.page_name ?? s.page_name);
      const search = searchOf(str(it.url));
      // The advertiser's own page first; ads by other pages (retailers) stay with the brand whose search found them.
      const brand =
        ctx.brands.find((b) => b.meta_page_id && b.meta_page_id === pageId) ??
        ctx.brands.find((b) => b.meta_page_name && lc(b.meta_page_name) === lc(pageName)) ??
        ctx.brands.find((b) => search.pageId && b.meta_page_id === search.pageId) ??
        ctx.brands.find((b) => search.q && [b.meta_page_name, b.name].some((n) => n && lc(n) === lc(search.q)));
      if (!brand) continue;
      seen.add(id);
      const cards = list(s.cards).map(obj);
      const link =
        [s.link_url, ...cards.map((c) => c.link_url)].map(cleanLink).find((l) => l && !/canvas_doc/.test(l)) ??
        [s.link_url, ...cards.map((c) => c.link_url)].map(cleanLink).find(Boolean) ??
        null;
      const total = numOrNull(it.total);
      const row: MetaAdRow = {
        ad_archive_id: id,
        brand_id: brand.id,
        page_name: pageName,
        title: firstText(s.title, cards[0]?.title),
        body: firstText(obj(s.body).text, typeof s.body === "string" ? s.body : "", cards[0]?.body),
        display_format: str(s.display_format).toUpperCase(),
        cta_text: firstText(s.cta_text, cards[0]?.cta_text) || null,
        link_url: link,
        start_date: dayOrNull(it.start_date_formatted ?? it.start_date),
        end_date: dayOrNull(it.end_date_formatted ?? it.end_date),
        is_active: bool(it.is_active),
        platforms: strList(it.publisher_platform).map(pyTitle),
        image_path: null,
        library_url: str(it.ad_library_url) || `${LIBRARY}?id=${id}`,
        page_total_active: total == null ? null : num(total),
        page_total_capped: total != null && !search.pageId && Boolean(search.q),
        captured_at: ctx.capturedAt,
      };
      rows.push(row);
      const img = imageOf(s);
      if (img) media.push({ row: row as unknown as Record<string, unknown>, field: "image_path", id, url: img });
    }
    return { rows, media };
  },
};
