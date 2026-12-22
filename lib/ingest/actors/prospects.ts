import type { ProspectPost, ProspectRow, ProspectSurfacedPost } from "@/lib/model/rows";
import type { ActorSource, MediaRef } from "../types";
import { bool, isObj, isoOrNull, list, normHandle, num, numOrNull, str, strList, strOrNull } from "../util";
import { postType } from "./common";
import type { HashtagHit } from "./instagram-hashtag";

/**
 * apify/instagram-profile-scraper on the owners of the client's hashtag reels
 * -> ProspectRow (good-fit influencer candidates). Brands, cafes, stores and
 * magazines, private accounts and accounts under MIN_PROSPECT_FOLLOWERS are
 * dropped (`isProspectCandidate`). Images (profile picture, first 3 recent
 * posts, the surfaced reel) go through media storage; rows never keep a CDN URL.
 */

export const MIN_PROSPECT_FOLLOWERS = 5000;
export const MAX_PROSPECTS_PER_RUN = 40;
export const PROSPECT_THUMBS = 3;
export const CAPTION_MAX = 500;

/** Instagram business categories that mean "a business, not a creator". */
export const EXCLUDED_CATEGORIES = [
  "food & drink",
  "product/service",
  "shopping & retail",
  "magazine",
  "entrepreneur",
  "advertising/marketing",
  "restaurant",
  "cafe",
  "bakery",
  "grocery store",
  "retail company",
  "food delivery service",
  "brand",
];

/** Bio phrases of accounts that sell products or run a venue. */
export const SELLING_BIO =
  /\bdm (?:to|for) order|\border (?:now|online|here)\b|\bshop now\b|\bdeliver(?:y|ies|ed)\b|\bshipping\b|\bships\b|\bavailable on (?:amazon|flipkart|blinkit|zepto|swiggy|instamart)|\bbulk orders?\b|\bpre-?order\b|\bwholesale\b|\bin every order\b|\b(?:local )?caf[eé]\b(?! ?(?:reviews?|hopping|hopper))|\bmon-?fri\b|\bour (?:store|outlet|products)\b/i;

/** Why a profile is not a prospect, or null when it is one. */
export function prospectExclusion(p: { followers: number; category: string | null; bio: string; private?: boolean }): string | null {
  if (p.private) return "private account";
  if (p.category && EXCLUDED_CATEGORIES.includes(p.category.trim().toLowerCase())) return `business category ${p.category}`;
  const m = SELLING_BIO.exec(p.bio);
  if (m) return `bio sells products ("${m[0]}")`;
  if (p.followers < MIN_PROSPECT_FOLLOWERS) return `fewer than ${MIN_PROSPECT_FOLLOWERS} followers`;
  return null;
}

export const isProspectCandidate = (p: Parameters<typeof prospectExclusion>[0]) => prospectExclusion(p) === null;

/**
 * Owners to profile-scrape: not a tracked brand and not in `exclude`
 * (creators already stored, tagged-post owners), ordered by their best reel's
 * plays, capped.
 */
export function prospectUsernames(hits: HashtagHit[], exclude: Iterable<string>, max = MAX_PROSPECTS_PER_RUN): string[] {
  const skip = new Set([...exclude].map(normHandle));
  const best = new Map<string, number>();
  for (const h of hits) {
    if (!h.owner || skip.has(h.owner)) continue;
    best.set(h.owner, Math.max(best.get(h.owner) ?? 0, h.plays ?? 0, h.likes));
  }
  return [...best.keys()].sort((a, b) => best.get(b)! - best.get(a)! || a.localeCompare(b)).slice(0, max);
}

/** The owner's most-played reel among the hits. */
export function surfacedHit(hits: HashtagHit[], owner: string): HashtagHit | undefined {
  return hits
    .filter((h) => h.owner === owner)
    .sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0) || b.likes - a.likes || a.shortcode.localeCompare(b.shortcode))[0];
}

/** Storage id for a prospect image: "<username with . -> _>_<kind>" (kind: pic | post0..2 | reel). */
export const prospectImageKey = (username: string, kind: string) => `${username.replace(/\./g, "_")}_${kind}`;

export const prospects: ActorSource<ProspectRow> = {
  source: "prospects",
  actorId: "apify~instagram-profile-scraper",
  table: "prospects",
  onConflict: "client_id,username",
  timeoutSecs: 300,
  memoryMbytes: 1024,
  maxTotalChargeUsd: 0.5,
  maxItems: MAX_PROSPECTS_PER_RUN,

  /** Usernames come from this run's hashtag reels (see refresh.ts); nothing to build from the client alone. */
  buildInput() {
    return null;
  },

  normalise(items, ctx) {
    const hits = ctx.hashtagHits ?? [];
    const tracked = new Set(ctx.brands.map((b) => normHandle(b.ig_handle)).filter(Boolean));
    const rows: ProspectRow[] = [];
    const media: MediaRef[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const username = normHandle(it.username);
      if (!username || seen.has(username) || tracked.has(username)) continue;
      const followers = num(it.followersCount);
      const category = strOrNull(it.businessCategoryName);
      const bio = str(it.biography);
      if (!isProspectCandidate({ followers, category, bio, private: bool(it.private) })) continue;
      seen.add(username);

      // Thumbnails: the first PROSPECT_THUMBS posts in profile-grid order (latestPosts order,
      // pinned first), keyed post0..post2; the list is then sorted newest first.
      const recent: ProspectPost[] = list(it.latestPosts)
        .filter(isObj)
        .map((p, i) => {
          const shortcode = str(p.shortCode ?? p.shortcode).trim();
          const type = postType(p.type ?? p.productType);
          const plays = numOrNull(p.videoPlayCount) ?? numOrNull(p.videoViewCount);
          return {
            url: str(p.url) || `https://www.instagram.com/p/${shortcode}/`,
            shortcode,
            thumb_path: null,
            type,
            likes: p.likesCount == null ? -1 : num(p.likesCount, -1),
            comments: Math.max(0, num(p.commentsCount)),
            plays: type === "Video" ? plays || null : null,
            caption: str(p.caption).slice(0, CAPTION_MAX),
            timestamp: isoOrNull(p.timestamp) ?? "",
            mentions: strList(p.mentions).map(normHandle).filter(Boolean),
            hashtags: strList(p.hashtags).map((h) => h.replace(/^#/, "").toLowerCase()),
            paid_partnership: p.paidPartnership === true,
            _img: str(p.displayUrl) || strList(p.images)[0] || "",
            _i: i,
          };
        })
        .filter((p) => p.shortcode && p.timestamp)
        .map(({ _img, _i, ...p }) => {
          if (_img && _i < PROSPECT_THUMBS) {
            media.push({ row: p as unknown as Record<string, unknown>, field: "thumb_path", id: prospectImageKey(username, `post${_i}`), url: _img });
          }
          return p;
        })
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 12);

      const hit = surfacedHit(hits, username);
      const surfaced: ProspectSurfacedPost | null = hit
        ? {
            url: hit.url,
            shortcode: hit.shortcode,
            hashtag: hit.hashtag,
            thumb_path: null,
            plays: hit.plays,
            likes: hit.likes,
            comments: hit.comments,
            caption: hit.caption.slice(0, CAPTION_MAX),
            timestamp: hit.timestamp,
          }
        : null;
      if (surfaced && hit?.image_url) {
        media.push({ row: surfaced as unknown as Record<string, unknown>, field: "thumb_path", id: prospectImageKey(username, "reel"), url: hit.image_url });
      }

      const row: ProspectRow = {
        client_id: ctx.client.id,
        username,
        full_name: str(it.fullName),
        bio,
        followers,
        following: num(it.followsCount),
        posts_count: num(it.postsCount),
        verified: bool(it.verified),
        is_business: bool(it.isBusinessAccount),
        category,
        external_url: strOrNull(it.externalUrl),
        profile_url: `https://www.instagram.com/${username}/`,
        pic_path: null,
        discovered_via: [...new Set(hits.filter((h) => h.owner === username).map((h) => h.hashtag).filter(Boolean))].sort(),
        surfaced_post: surfaced,
        recent_posts: recent,
        fetched_at: ctx.capturedAt,
      };
      rows.push(row);
      const pic = str(it.profilePicUrlHD) || str(it.profilePicUrl);
      if (pic) media.push({ row: row as unknown as Record<string, unknown>, field: "pic_path", id: prospectImageKey(username, "pic"), url: pic });
    }
    return { rows, media };
  },
};
