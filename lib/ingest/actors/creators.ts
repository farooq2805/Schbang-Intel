import type { CreatorRow } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { bool, isObj, normHandle, num, str, strOrNull } from "../util";

/**
 * apify~instagram-profile-scraper for the creators who tagged a tracked brand
 * -> CreatorRow. The usernames come from the tagged posts (see refresh.ts),
 * so `buildInput` here only shapes a given list.
 */

export const creatorsInput = (usernames: string[]) => ({ usernames: usernames.map(normHandle).filter(Boolean) });

export const creators: ActorSource<CreatorRow> = {
  source: "creators",
  actorId: "apify~instagram-profile-scraper",
  table: "creators",
  onConflict: "username",
  timeoutSecs: 270,
  memoryMbytes: 1024,

  /** Creators are chosen from tagged posts at refresh time; nothing to build from brands alone. */
  buildInput() {
    return null;
  },

  normalise(items, ctx) {
    const rows: CreatorRow[] = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const username = str(it.username).trim();
      if (!username || seen.has(username.toLowerCase())) continue;
      seen.add(username.toLowerCase());
      rows.push({
        username,
        full_name: str(it.fullName),
        followers: num(it.followersCount),
        biography: str(it.biography),
        business_category: strOrNull(it.businessCategoryName),
        verified: bool(it.verified),
        updated_at: ctx.capturedAt,
      });
    }
    return { rows, media: [] };
  },
};
