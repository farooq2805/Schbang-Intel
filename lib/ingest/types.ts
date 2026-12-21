import type { BrandRow, ClientRow, SourceKey } from "@/lib/model/rows";

/** What every normaliser knows about the run. */
export interface IngestContext {
  client: ClientRow;
  brands: BrandRow[];
  /** ISO timestamp of this capture (refresh start). */
  capturedAt: string;
  /** Latest follower count per brand id (from ig_profiles this run), for post ER. */
  followersByBrand?: Record<string, number>;
}

/**
 * An image a normalised row needs: refresh downloads `url` into Storage and
 * writes the public URL into `row[field]`. Rows never keep the CDN URL.
 */
export interface MediaRef {
  row: Record<string, unknown>;
  field: "image_path";
  id: string;
  url: string;
}

export interface Normalised<T> {
  rows: T[];
  media: MediaRef[];
}

export interface ActorSource<T> {
  source: SourceKey;
  actorId: string;
  table: string;
  onConflict: string;
  /** Apify-side run limits. */
  timeoutSecs: number;
  memoryMbytes: number;
  /** null = nothing to scrape for this client (source is skipped). */
  buildInput(client: ClientRow, brands: BrandRow[]): Record<string, unknown> | null;
  normalise(items: unknown[], ctx: IngestContext): Normalised<T>;
}

export const igUrl = (handle: string) => `https://www.instagram.com/${handle.replace(/^@/, "")}`;
