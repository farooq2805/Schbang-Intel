import type { BrandRow, ClientRow, SourceKey } from "@/lib/model/rows";

/** What every normaliser knows about the run. */
export interface IngestContext {
  client: ClientRow;
  brands: BrandRow[];
  /** ISO timestamp of this capture (refresh start). */
  capturedAt: string;
  /** Latest follower count per brand id (from ig_profiles this run), for post ER. */
  followersByBrand?: Record<string, number>;
  /** Hashtag reels from ig_hashtag this run, used by the prospects normaliser (surfaced post, discovered_via). */
  hashtagHits?: import("./actors/instagram-hashtag").HashtagHit[];
}

/**
 * An image a normalised row needs: refresh downloads `url` into Storage and
 * writes the public URL into `row[field]`. Rows never keep the CDN URL.
 */
export interface MediaRef {
  /** The object that holds the image field (a row, or a nested post object of a prospect row). */
  row: Record<string, unknown>;
  field: "image_path" | "pic_path" | "thumb_path";
  id: string;
  url: string;
}

export interface Normalised<T> {
  rows: T[];
  media: MediaRef[];
  /** Rows for other tables written by the same actor run (e.g. serp_results next to serp_queries). Upserted after `rows`. */
  extra?: { table: string; onConflict: string; rows: object[] }[];
}

export interface ActorSource<T> {
  source: SourceKey;
  actorId: string;
  /** "" = rows are not stored (used in memory by a later source in the chain, e.g. ig_hashtag). */
  table: string;
  onConflict: string;
  /** Apify-side run limits. */
  timeoutSecs: number;
  memoryMbytes: number;
  /** Spend cap per run (pay-per-result actors). */
  maxTotalChargeUsd?: number;
  /** Stop reading the dataset after this many items. */
  maxItems?: number;
  /** null = nothing to scrape for this client (source is skipped). */
  buildInput(client: ClientRow, brands: BrandRow[]): Record<string, unknown> | null;
  normalise(items: unknown[], ctx: IngestContext): Normalised<T>;
}

export const igUrl = (handle: string) => `https://www.instagram.com/${handle.replace(/^@/, "")}`;
