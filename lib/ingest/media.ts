import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchPublic, readCapped, type Fetcher, type UrlGuard } from "./http";

/**
 * Image storage for ingest. Instagram/Facebook CDN URLs expire within days, so
 * every creative is downloaded at ingest time and re-hosted in the public
 * Supabase Storage bucket `media` at <client>/<source>/<id>.jpg.
 */

export const MEDIA_BUCKET = "media";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface MediaStorage {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  publicUrl(path: string): string;
}

export interface MediaRequest {
  client: string; // client slug
  source: string; // SourceKey
  id: string; // row id (shortcode, ad id, creative id)
  url: string; // remote image URL
}

export interface MediaSaver {
  save(req: MediaRequest): Promise<string>;
  /** Same as save, plus the SHA-1 (hex) of the stored bytes, so rows can carry `image_hash` (creative dedupe). */
  saveHashed?(req: MediaRequest): Promise<{ url: string; hash: string }>;
}

/** SHA-1 of image bytes, hex: the `image_hash` stored with a row (same bytes = same creative). */
export function imageHash(bytes: Uint8Array): string {
  return createHash("sha1").update(bytes).digest("hex");
}

export interface MediaOptions {
  storage: MediaStorage;
  fetcher?: Fetcher;
  assertUrl?: UrlGuard;
  timeoutMs?: number;
  maxBytes?: number;
}

/** Path segment safe for Storage keys. */
export const safeSegment = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "_").slice(0, 120) || "_";

export const mediaPath = (r: Pick<MediaRequest, "client" | "source" | "id">) =>
  `${safeSegment(r.client)}/${safeSegment(r.source)}/${safeSegment(r.id)}.jpg`;

export class MediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaError";
  }
}

/** Download `req.url` (deadline, 5 MB cap, image/* only) and upload it; returns the public URL. */
export async function saveImage(req: MediaRequest, o: MediaOptions): Promise<string> {
  return (await saveImageHashed(req, o)).url;
}

/** saveImage, also returning the SHA-1 of the stored bytes. */
export async function saveImageHashed(req: MediaRequest, o: MediaOptions): Promise<{ url: string; hash: string }> {
  const res = await fetchPublic(req.url, {
    fetcher: o.fetcher,
    assertUrl: o.assertUrl,
    timeoutMs: o.timeoutMs ?? 20_000,
    headers: { Accept: "image/*" },
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new MediaError(`image ${req.id}: HTTP ${res.status}`);
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/") || type === "image/svg+xml") {
    await res.body?.cancel().catch(() => undefined);
    throw new MediaError(`image ${req.id}: unexpected content-type ${type || "(none)"}`);
  }
  const bytes = await readCapped(res, o.maxBytes ?? MAX_IMAGE_BYTES);
  if (!bytes.byteLength) throw new MediaError(`image ${req.id}: empty body`);
  const path = mediaPath(req);
  await o.storage.upload(path, bytes, type);
  return { url: o.storage.publicUrl(path), hash: imageHash(bytes) };
}

export function createMediaSaver(o: MediaOptions): MediaSaver {
  return { save: (req) => saveImage(req, o), saveHashed: (req) => saveImageHashed(req, o) };
}

/** Supabase Storage adapter for the `media` bucket (service-role client). */
export function supabaseMediaStorage(db: SupabaseClient, bucket = MEDIA_BUCKET): MediaStorage {
  const b = () => db.storage.from(bucket);
  return {
    async upload(path, bytes, contentType) {
      const { error } = await b().upload(path, bytes, { contentType, upsert: true, cacheControl: "31536000" });
      if (error) throw new MediaError(`storage upload ${path}: ${error.message}`);
    },
    publicUrl(path) {
      return b().getPublicUrl(path).data.publicUrl;
    },
  };
}
