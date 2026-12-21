import type { IgProfileSnapshotRow } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { bool, dayDiff, dayOrNull, isObj, list, median, normHandle, num, round, str } from "../util";
import { brandsByHandle } from "./common";

/**
 * apify~instagram-profile-scraper for the tracked brands -> one
 * IgProfileSnapshotRow per brand, with the stats computed from the profile's
 * `latestPosts` (usually 12) as defined in lib/model/rows.ts.
 */

export interface ProfileStats {
  sample_n: number;
  median_eng: number;
  er: number;
  video_share: number;
  posts_per_week: number;
  first_post_date: string;
  last_post_date: string;
}

/**
 * - median_eng: median of likes + comments (hidden likes, -1, count as 0)
 * - er: median_eng / followers * 100, 3 dp
 * - video_share: % of the sample that is video, integer
 * - posts_per_week: sample_n / calendar days from the oldest sample post to the capture date * 7, 1 dp
 */
export function profileStats(latestPosts: unknown[], followers: number, capturedAt: string): ProfileStats {
  const posts = latestPosts.filter(isObj).filter((p) => dayOrNull(p.timestamp));
  const n = posts.length;
  const dates = posts.map((p) => dayOrNull(p.timestamp)!).sort();
  const eng = posts.map((p) => Math.max(0, num(p.likesCount)) + Math.max(0, num(p.commentsCount)));
  const med = median(eng);
  const videos = posts.filter((p) => str(p.type).toLowerCase() === "video" || str(p.productType) === "clips").length;
  const capDay = capturedAt.slice(0, 10);
  const span = n ? Math.max(1, dayDiff(dates[0], capDay)) : 0;
  return {
    sample_n: n,
    median_eng: med,
    er: followers > 0 ? round((med / followers) * 100, 3) : 0,
    video_share: n ? Math.round((videos / n) * 100) : 0,
    posts_per_week: n ? round((n / span) * 7, 1) : 0,
    first_post_date: dates[0] ?? capDay,
    last_post_date: dates[n - 1] ?? capDay,
  };
}

export const igProfiles: ActorSource<IgProfileSnapshotRow> = {
  source: "ig_profiles",
  actorId: "apify~instagram-profile-scraper",
  table: "ig_profile_snapshots",
  onConflict: "brand_id,captured_at",
  timeoutSecs: 240,
  memoryMbytes: 1024,

  buildInput(_client, brands) {
    const usernames = brands.map((b) => b.ig_handle && normHandle(b.ig_handle)).filter(Boolean) as string[];
    return usernames.length ? { usernames } : null;
  },

  normalise(items, ctx) {
    const byHandle = brandsByHandle(ctx.brands);
    const rows: IgProfileSnapshotRow[] = [];
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const brand = byHandle.get(normHandle(it.username));
      if (!brand) continue;
      if (bool(it.private) && !list(it.latestPosts).length && !num(it.followersCount)) continue;
      const followers = num(it.followersCount);
      rows.push({
        brand_id: brand.id,
        captured_at: ctx.capturedAt,
        followers,
        posts_count: num(it.postsCount),
        ...profileStats(list(it.latestPosts), followers, ctx.capturedAt),
      });
    }
    return { rows, media: [] };
  },
};
