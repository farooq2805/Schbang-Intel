import type { GoogleAdRow } from "@/lib/model/rows";
import type { ActorSource, MediaRef } from "../types";
import { isObj, isoOrNull, list, normDomain, num, obj, sameOrSubdomain, str } from "../util";

/**
 * silva95gustavo~google-ads-scraper (Google Ads Transparency Center, searched
 * by the brand's domain) -> GoogleAdRow. The brand is the one whose domain the
 * item's `startUrl` searched.
 */

export const transparencyUrl = (domain: string, country: string) =>
  `https://adstransparency.google.com/?${new URLSearchParams({ domain: normDomain(domain), region: country || "anywhere" })}`;

/** Variation headlines and descriptions, trimmed and de-duplicated (case-insensitive), in order. */
export function headlinesOf(variations: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of variations.map(obj)) {
    for (const k of ["headline", "description", "title"]) {
      const s = str(v[k]).replace(/\s+/g, " ").trim();
      if (s && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        out.push(s);
      }
    }
  }
  return out;
}

function searchedDomain(startUrl: unknown): string {
  try {
    return normDomain(new URL(str(startUrl)).searchParams.get("domain"));
  } catch {
    return "";
  }
}

export const googleAds: ActorSource<GoogleAdRow> = {
  source: "google_ads",
  actorId: "silva95gustavo~google-ads-scraper",
  table: "google_ads",
  onConflict: "creative_id",
  timeoutSecs: 270,
  memoryMbytes: 1024,

  buildInput(client, brands) {
    const startUrls = brands.filter((b) => b.domain).map((b) => ({ url: transparencyUrl(b.domain!, client.country) }));
    return startUrls.length ? { startUrls, maxItems: 60 * startUrls.length } : null;
  },

  normalise(items, ctx) {
    const rows: GoogleAdRow[] = [];
    const media: MediaRef[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const id = str(it.creativeId).trim();
      if (!id || seen.has(id)) continue;
      const dom = searchedDomain(it.startUrl);
      const brand =
        (dom && ctx.brands.find((b) => b.domain && normDomain(b.domain) === dom)) ||
        ctx.brands.find((b) => b.domain && dom && sameOrSubdomain(dom, b.domain)) ||
        ctx.brands.find((b) => str(it.brand) && (b.name === it.brand || b.short === it.brand));
      if (!brand) continue;
      seen.add(id);
      const variations = list(it.variations);
      const format = str(it.format).toUpperCase() || "UNKNOWN";
      const row: GoogleAdRow = {
        creative_id: id,
        brand_id: brand.id,
        advertiser_id: str(it.advertiserId),
        advertiser_name: str(it.advertiserName),
        format,
        first_shown: isoOrNull(it.firstShown) ?? ctx.capturedAt,
        last_shown: isoOrNull(it.lastShown) ?? ctx.capturedAt,
        served_days: num(it.numServedDays),
        library_url: str(it.adLibraryUrl),
        image_path: null,
        headlines: headlinesOf(variations),
        captured_at: ctx.capturedAt,
      };
      rows.push(row);
      if (format === "IMAGE") {
        const img = variations.map((v) => str(obj(v).imageUrl)).find(Boolean) || str(it.previewUrl);
        if (img) media.push({ row: row as unknown as Record<string, unknown>, field: "image_path", id, url: img });
      }
    }
    return { rows, media };
  },
};
