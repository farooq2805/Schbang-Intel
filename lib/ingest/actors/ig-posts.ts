import type { IgPostRow } from "@/lib/model/rows";
import { igUrl, type ActorSource, type MediaRef } from "../types";
import { bool, isObj, isoOrNull, list, normHandle, num, numOrNull, obj, str, strList } from "../util";
import { brandFromInputUrl, brandsByHandle, postType } from "./common";

/**
 * apify~instagram-scraper (resultsType "posts", or "details" with post URLs)
 * -> IgPostRow. A post belongs to the brand that owns it, else to the brand
 * whose profile it was scraped from (collab posts are owned by the creator).
 */

export const POSTS_PER_BRAND = 12;

export const igPosts: ActorSource<IgPostRow> = {
  source: "ig_posts",
  actorId: "apify~instagram-scraper",
  table: "ig_posts",
  onConflict: "shortcode",
  timeoutSecs: 270,
  memoryMbytes: 1024,

  buildInput(_client, brands) {
    const directUrls = brands.filter((b) => b.ig_handle).map((b) => igUrl(normHandle(b.ig_handle)) + "/");
    return directUrls.length
      ? { directUrls, resultsType: "posts", resultsLimit: POSTS_PER_BRAND, addParentData: false }
      : null;
  },

  normalise(items, ctx) {
    const byHandle = brandsByHandle(ctx.brands);
    const rows: IgPostRow[] = [];
    const media: MediaRef[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const shortcode = str(it.shortCode ?? it.shortcode).trim();
      const postedAt = isoOrNull(it.timestamp);
      if (!shortcode || !postedAt || seen.has(shortcode)) continue;
      const owner = str(it.ownerUsername).trim();
      const brand =
        byHandle.get(normHandle(owner)) ??
        brandFromInputUrl(byHandle, it.inputUrl) ??
        list(it.coauthorProducers)
          .map((c) => byHandle.get(normHandle(obj(c).username)))
          .find(Boolean);
      if (!brand) continue;
      seen.add(shortcode);
      const type = postType(it.type ?? it.productType);
      const plays = numOrNull(it.videoPlayCount) ?? numOrNull(it.videoViewCount);
      const music = obj(it.musicInfo);
      const song = str(music.song_name).trim();
      const row: IgPostRow = {
        shortcode,
        brand_id: brand.id,
        type,
        caption: str(it.caption),
        posted_at: postedAt,
        likes: it.likesCount == null ? -1 : num(it.likesCount, -1),
        comments: Math.max(0, num(it.commentsCount)),
        plays: plays || null,
        duration_s: plays ? numOrNull(it.videoDuration) : null,
        url: str(it.url) || `https://www.instagram.com/p/${shortcode}/`,
        image_path: "",
        owner_username: owner || normHandle(brand.ig_handle),
        hashtags: strList(it.hashtags),
        mentions: strList(it.mentions),
        music: !song || /^original audio$/i.test(song) || bool(music.uses_original_audio) ? null : song,
        child_count: list(it.childPosts).length,
        latest_comments: list(it.latestComments)
          .filter(isObj)
          .map((c) => ({ text: str(c.text), owner: str(c.ownerUsername) || null })),
        pinned: bool(it.isPinned),
        followers_at_capture: ctx.followersByBrand?.[brand.id] ?? 0,
        captured_at: ctx.capturedAt,
      };
      rows.push(row);
      const img = str(it.displayUrl) || strList(it.images)[0];
      if (img) media.push({ row: row as unknown as Record<string, unknown>, field: "image_path", id: shortcode, url: img });
    }
    return { rows, media };
  },
};
