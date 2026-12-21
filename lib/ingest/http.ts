import { fetchWithTimeout } from "@/lib/server/http";
import { assertPublicHttpUrl } from "@/lib/server/ssrf";

/** Same signature as fetchWithTimeout, so tests can inject a fake. */
export type Fetcher = typeof fetchWithTimeout;
export type UrlGuard = (raw: string) => Promise<URL>;

export interface PublicFetchOptions {
  fetcher?: Fetcher;
  assertUrl?: UrlGuard;
  timeoutMs?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
}

export const DEFAULT_UA = "Mozilla/5.0 (compatible; SchbangIntelBot/1.0)";

/**
 * GET a URL that came from outside (a brand website, a CDN link in actor
 * output): every hop, redirects included, must pass the SSRF guard.
 */
export async function fetchPublic(url: string, o: PublicFetchOptions = {}): Promise<Response> {
  return (await fetchPublicFinal(url, o)).response;
}

/** fetchPublic plus the URL of the final hop (after redirects). */
export async function fetchPublicFinal(url: string, o: PublicFetchOptions = {}): Promise<{ response: Response; url: string }> {
  const fetcher = o.fetcher ?? fetchWithTimeout;
  const guard = o.assertUrl ?? assertPublicHttpUrl;
  let current = url;
  for (let hop = 0; hop <= (o.maxRedirects ?? 5); hop++) {
    const safe = await guard(current);
    const res = await fetcher(
      safe.toString(),
      { redirect: "manual", headers: { "User-Agent": DEFAULT_UA, ...(o.headers ?? {}) } },
      o.timeoutMs ?? 15_000,
    );
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel().catch(() => undefined);
      current = new URL(loc, safe).toString();
      continue;
    }
    return { response: res, url: safe.toString() };
  }
  throw new Error(`too many redirects: ${url}`);
}

export class TooLargeError extends Error {
  constructor(max: number) {
    super(`response larger than ${max} bytes`);
    this.name = "TooLargeError";
  }
}

/** Read a response body, aborting once it passes `maxBytes`. */
export async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => undefined);
    throw new TooLargeError(maxBytes);
  }
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new TooLargeError(maxBytes);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}
