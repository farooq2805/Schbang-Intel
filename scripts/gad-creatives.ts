/**
 * Google Ads Transparency Center pulls, one per platform filter
 * (silva95gustavo~google-ads-scraper items) -> GoogleAdCreativeRow, shared by
 * build-demo-web-ads.ts (22 Dec bundle) and build-demo-refresh.ts (later captures).
 *
 * - A creative seen under several platform filters is one row listing each
 *   platform, with the widest served window any filter reported.
 * - Brand: the brand whose host matches the `domain=` of the item's startUrl.
 *   Within a searched domain only the advertiser with the most creatives is kept
 *   (drops unrelated advertisers that share a search hit).
 * - captured_at: the newest capture time of the pulls the creative appeared in.
 *
 * Pure apart from the `image` callback; bundle items are parsed data, never executed.
 */
import type { BrandRow, GadFormat, GadPlatform, GoogleAdCreativeRow } from "@/lib/model/rows";

export const GAD_PLATFORMS: GadPlatform[] = ["SEARCH", "YOUTUBE", "SHOPPING"];

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/**
 * Preview captures that are Google's "500. That's an error." page, not an ad
 * (sha256 of the captured jpg). Such rows keep image_path null.
 */
export const ERROR_PREVIEW_SHA256 = new Set([
  "d6a68ffd2413522fae560040c739a803eac8a90ad295785ba971651e9b1d570a",
  "86e9594b6c46cf09cdb9f5dfbcd27cb47c5e4f25e46767bb3d13a33b8119cf25",
]);
const YT_WATCH = /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]+/;

export interface GadPull {
  platform: GadPlatform;
  items: unknown[];
  capturedAt: string; // ISO
}

/** The `domain=` an item's startUrl searched, lower-case, without www. */
export const searchedHost = (startUrl: unknown) => (/[?&]domain=([^&]+)/.exec(str(startUrl))?.[1] ?? "").toLowerCase().replace(/^www\./, "");

/** Majority advertiser per searched domain, from (domain, advertiser) pairs. */
export function majorityAdvertiser(pairs: { domain: string; advertiser: string }[]): Map<string, string> {
  const perDomain = new Map<string, Map<string, number>>();
  for (const { domain, advertiser } of pairs) {
    const m = perDomain.get(domain) ?? new Map<string, number>();
    m.set(advertiser, (m.get(advertiser) ?? 0) + 1);
    perDomain.set(domain, m);
  }
  return new Map([...perDomain].map(([d, m]) => [d, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

export function buildGadCreatives(
  pulls: GadPull[],
  brandByHost: Map<string, BrandRow>,
  /** Local image path for a creative, or null. Called once per kept creative. */
  image: (id: string, raw: Raw) => string | null,
) {
  const seen = new Map<string, { raw: Raw; platforms: Set<GadPlatform>; domain: string; capturedAt: string }>();
  for (const { platform: p, items, capturedAt } of pulls) {
    for (const r of items as Raw[]) {
      if (!r || typeof r !== "object" || r.error) continue;
      const id = str(r.creativeId);
      if (!id) continue;
      const domain = searchedHost(r.startUrl);
      const cur = seen.get(id);
      if (cur) {
        cur.platforms.add(p);
        if (capturedAt > cur.capturedAt) cur.capturedAt = capturedAt;
        // Same creative under another filter: keep the widest served window.
        const a = cur.raw;
        if (str(r.firstShown) && str(r.firstShown) < str(a.firstShown)) a.firstShown = r.firstShown;
        if (str(r.lastShown) > str(a.lastShown)) a.lastShown = r.lastShown;
        a.numServedDays = Math.max(numOrNull(a.numServedDays) ?? 0, numOrNull(r.numServedDays) ?? 0);
      } else {
        seen.set(id, { raw: { ...r }, platforms: new Set([p]), domain, capturedAt });
      }
    }
  }

  const ownerOf = majorityAdvertiser([...seen.values()].map(({ raw, domain }) => ({ domain, advertiser: str(raw.advertiserName) })));

  const rows: GoogleAdCreativeRow[] = [];
  const dropped = new Map<string, number>();
  let images = 0;
  for (const [id, { raw, platforms, domain, capturedAt }] of seen) {
    const brand = brandByHost.get(domain);
    const adv = str(raw.advertiserName);
    if (!brand || ownerOf.get(domain) !== adv) {
      dropped.set(adv, (dropped.get(adv) ?? 0) + 1);
      continue;
    }
    const vars = (Array.isArray(raw.variations) ? raw.variations : []) as Raw[];
    const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
    const headlines = uniq(vars.map((v) => str(v.headline)));
    const descriptions = uniq(vars.map((v) => str(v.description) || str(v.body)));
    const first = vars.find((v) => str(v.headline) || str(v.description) || str(v.body)) ?? vars[0] ?? {};
    const fmt = str(raw.format).toUpperCase();
    const image_path = image(id, raw);
    if (image_path) images++;
    rows.push({
      creative_id: id,
      brand_id: brand.id,
      advertiser_id: str(raw.advertiserId),
      advertiser_name: adv,
      format: (fmt === "IMAGE" || fmt === "VIDEO" ? fmt : "TEXT") as GadFormat,
      platforms: GAD_PLATFORMS.filter((p) => platforms.has(p)),
      first_shown: str(raw.firstShown),
      last_shown: str(raw.lastShown),
      served_days: numOrNull(raw.numServedDays) ?? 0,
      headline: str(first.headline).trim(),
      description: (str(first.description) || str(first.body)).trim(),
      headlines,
      descriptions,
      variations: vars.length,
      click_url: strOrNull(vars.find((v) => str(v.clickUrl))?.clickUrl),
      cta: strOrNull(vars.find((v) => str(v.cta))?.cta),
      // Only stable YouTube watch links: googlevideo.com playback URLs are signed,
      // expire within hours and carry the scraper's IP, so they are dropped.
      video_url: strOrNull(vars.find((v) => YT_WATCH.test(str(v.videoUrl)))?.videoUrl),
      image_path,
      library_url: str(raw.adLibraryUrl),
      captured_at: capturedAt,
    });
  }
  const sort = new Map([...brandByHost.values()].map((b) => [b.id, b.sort]));
  rows.sort(
    (a, b) => (sort.get(a.brand_id) ?? 0) - (sort.get(b.brand_id) ?? 0) || b.last_shown.localeCompare(a.last_shown) || a.creative_id.localeCompare(b.creative_id),
  );
  return { rows, images, dropped };
}
