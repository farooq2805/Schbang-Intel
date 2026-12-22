import type { ClientRow } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { isObj, isoOrNull, normHandle, num, numOrNull, str, strList } from "../util";

/**
 * apify/instagram-hashtag-scraper (reels) for the client's discovery hashtags
 * (client.discovery_hashtags) -> HashtagHit, one per reel. Not stored: the
 * prospects source (same refresh) picks the owners that are not tracked yet,
 * profile-scrapes them and keeps each owner's most-played reel as the
 * "surfaced post".
 */

export const REELS_PER_HASHTAG = 25;
export const MAX_HASHTAGS = 10;

export interface HashtagHit {
  hashtag: string; // without #, lower-case
  owner: string; // username, lower-case
  owner_full_name: string;
  shortcode: string;
  url: string;
  type: "Video" | "Sidecar" | "Image";
  plays: number | null;
  likes: number; // -1 when hidden
  comments: number;
  caption: string;
  timestamp: string; // ISO
  image_url: string | null; // CDN URL: only used to download the thumbnail, never stored
  paid_partnership: boolean;
}

/** "#High Protein" | "highprotein" -> "highprotein". */
export const normTag = (t: unknown): string =>
  str(t)
    .trim()
    .replace(/^#/, "")
    .replace(/\s+/g, "")
    .toLowerCase();

export function discoveryHashtags(client: Pick<ClientRow, "discovery_hashtags">, max = MAX_HASHTAGS): string[] {
  const out: string[] = [];
  for (const t of client.discovery_hashtags ?? []) {
    const s = normTag(t);
    if (s && /^[\p{L}\p{N}_]+$/u.test(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, max);
}

/** Hashtag from the scraper's inputUrl (https://www.instagram.com/explore/tags/<tag>). */
export function hashtagFromInputUrl(v: unknown): string {
  const m = /\/explore\/tags\/([^/?#]+)/i.exec(str(v));
  return m ? normTag(decodeURIComponent(m[1])) : "";
}

const kind = (v: unknown): HashtagHit["type"] => {
  const s = str(v).toLowerCase();
  if (s.includes("video") || s === "clips") return "Video";
  if (s.includes("sidecar") || s.includes("carousel")) return "Sidecar";
  return "Image";
};

export const instagramHashtag: ActorSource<HashtagHit> = {
  source: "ig_hashtag",
  actorId: "apify~instagram-hashtag-scraper",
  table: "", // in memory only
  onConflict: "",
  timeoutSecs: 300,
  memoryMbytes: 1024,
  maxTotalChargeUsd: 1,
  maxItems: REELS_PER_HASHTAG * MAX_HASHTAGS,

  buildInput(client) {
    const hashtags = discoveryHashtags(client);
    return hashtags.length ? { hashtags, resultsType: "reels", resultsLimit: REELS_PER_HASHTAG } : null;
  },

  normalise(items) {
    const rows: HashtagHit[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const shortcode = str(it.shortCode ?? it.shortcode).trim();
      const owner = normHandle(it.ownerUsername);
      const timestamp = isoOrNull(it.timestamp);
      const hashtag = hashtagFromInputUrl(it.inputUrl);
      if (!shortcode || !owner || !timestamp) continue;
      const key = `${hashtag}|${shortcode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const plays = numOrNull(it.videoPlayCount) ?? numOrNull(it.igPlayCount) ?? numOrNull(it.videoViewCount);
      rows.push({
        hashtag,
        owner,
        owner_full_name: str(it.ownerFullName),
        shortcode,
        url: str(it.url) || `https://www.instagram.com/p/${shortcode}/`,
        type: kind(it.productType === "clips" ? "clips" : it.type),
        plays: plays || null,
        likes: it.likesCount == null ? -1 : num(it.likesCount, -1),
        comments: Math.max(0, num(it.commentsCount)),
        caption: str(it.caption),
        timestamp,
        image_url: str(it.displayUrl) || strList(it.images)[0] || null,
        paid_partnership: it.paidPartnership === true,
      });
    }
    return { rows, media: [] };
  },
};
