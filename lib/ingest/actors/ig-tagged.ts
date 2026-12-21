import type { TaggedPostRow } from "@/lib/model/rows";
import { igUrl, type ActorSource } from "../types";
import { bool, isObj, isoOrNull, list, normHandle, num, obj, str } from "../util";
import { brandFromInputUrl, brandsByHandle } from "./common";

/**
 * apify~instagram-tagged-scraper -> TaggedPostRow: posts by anyone that tagged
 * a tracked brand. The brand is the profile whose tagged feed was scraped
 * (`inputUrl`), else the first tracked brand in `taggedUsers`.
 */

export const TAGGED_PER_BRAND = 40;

export const igTagged: ActorSource<TaggedPostRow> = {
  source: "ig_tagged",
  actorId: "apify~instagram-tagged-scraper",
  table: "tagged_posts",
  onConflict: "brand_id,id",
  timeoutSecs: 240,
  memoryMbytes: 1024,

  buildInput(_client, brands) {
    const username = brands.map((b) => b.ig_handle && normHandle(b.ig_handle)).filter(Boolean) as string[];
    return username.length ? { username, resultsLimit: TAGGED_PER_BRAND } : null;
  },

  normalise(items, ctx) {
    const byHandle = brandsByHandle(ctx.brands);
    const rows: TaggedPostRow[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const id = str(it.id).trim();
      const shortCode = str(it.shortCode).trim();
      const postedAt = isoOrNull(it.timestamp);
      if (!(id || shortCode) || !postedAt) continue;
      const brand =
        brandFromInputUrl(byHandle, it.inputUrl) ??
        list(it.taggedUsers)
          .map((u) => byHandle.get(normHandle(obj(u).username)))
          .find(Boolean);
      if (!brand) continue;
      const key = `${brand.id}|${id || shortCode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const owner = normHandle(it.ownerUsername);
      rows.push({
        id: id || shortCode,
        brand_id: brand.id,
        short_code: shortCode,
        owner_username: str(it.ownerUsername).trim(),
        product_type: str(it.productType),
        posted_at: postedAt,
        plays: num(it.videoPlayCount) || num(it.igPlayCount) || num(it.videoViewCount) || 0,
        likes: it.likesCount == null ? -1 : num(it.likesCount, -1),
        paid_partnership: bool(it.paidPartnership) || bool(it.isPaidPartnership),
        caption: str(it.caption),
        url: str(it.url) || (shortCode ? `https://www.instagram.com/p/${shortCode}/` : igUrl(owner)),
        captured_at: ctx.capturedAt,
      });
    }
    return { rows, media: [] };
  },
};
