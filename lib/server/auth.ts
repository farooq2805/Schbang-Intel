/**
 * Access control for Schbang Intel.
 *
 * - Admin session: an HMAC-SHA256 signed, expiring token in an httpOnly cookie
 *   (`ADMIN_COOKIE`), signed with SESSION_SECRET. Format:
 *   `<base64url(JSON payload)>.<base64url(signature)>`.
 * - Client links: `/c/<slug>?t=<share_token>`. After a valid visit the proxy
 *   stores the token in a signed per-client cookie (`clientCookieName(slug)`)
 *   so links keep working after navigation; `authorizeClient` checks either.
 *
 * Web Crypto only (`globalThis.crypto.subtle`): this module is imported by
 * proxy.ts as well as by route handlers and server components.
 */

export const ADMIN_COOKIE = "si_admin";
/** Admin sessions last 12 hours. */
export const ADMIN_SESSION_TTL_S = 12 * 60 * 60;
/** Client link cookies last 30 days (re-issued on every visit with ?t=). */
export const CLIENT_COOKIE_TTL_S = 30 * 24 * 60 * 60;
/** The bundled demo client (served by the demo store with share_token "demo"). */
export const DEMO_SLUG = "yogabar";

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

export interface AuthEnv {
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  NODE_ENV?: string;
}

const envOf = (env?: AuthEnv): AuthEnv => env ?? (process.env as AuthEnv);

/** Admin is enabled only when both a password and a signing secret are set. */
export function isAdminConfigured(env?: AuthEnv): boolean {
  const e = envOf(env);
  return Boolean(e.ADMIN_PASSWORD && e.SESSION_SECRET);
}

function supabaseConfigured(env?: AuthEnv): boolean {
  const e = envOf(env);
  return Boolean((e.SUPABASE_URL ?? e.NEXT_PUBLIC_SUPABASE_URL) && e.SUPABASE_SERVICE_ROLE_KEY);
}

// ---------------------------------------------------------------------------
// encoding + primitives
// ---------------------------------------------------------------------------

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("Web Crypto is not available");
  return s;
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = subtle().importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    if (keyCache.size > 8) keyCache.clear();
    keyCache.set(secret, k);
  }
  return k;
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  return new Uint8Array(await subtle().sign("HMAC", await hmacKey(secret), enc.encode(data)));
}

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest("SHA-256", enc.encode(s)));
}

/** Constant-time comparison of two equal-length byte arrays. */
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Constant-time string comparison. Both sides are hashed first so neither the
 * content nor the length of the secret leaks through timing.
 */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  return bytesEqual(ha, hb);
}

/** A fresh random share token (48 hex chars, 192 bits). */
export function newShareToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------
// signed tokens
// ---------------------------------------------------------------------------

export interface SignedPayload {
  /** Subject: "admin" for admin sessions, "c:<slug>" for client cookies. */
  sub: string;
  /** Expiry, seconds since epoch. */
  exp: number;
  iat: number;
  [k: string]: unknown;
}

/** Signs `payload` with HMAC-SHA256. */
export async function signToken(payload: SignedPayload, secret: string): Promise<string> {
  if (!secret) throw new Error("signToken: empty secret");
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(secret, body));
  return `${body}.${sig}`;
}

/** Returns the payload when the signature is valid and the token has not expired, else null. */
export async function verifyToken(
  token: string | null | undefined,
  secret: string | null | undefined,
  nowS: number = Math.floor(Date.now() / 1000),
): Promise<SignedPayload | null> {
  if (!token || !secret || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const sigBytes = fromB64url(sig);
  if (!sigBytes || sigBytes.length !== 32) return null;
  const expected = await hmac(secret, body);
  if (!bytesEqual(expected, sigBytes)) return null;
  const raw = fromB64url(body);
  if (!raw) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(dec.decode(raw));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const p = payload as SignedPayload;
  if (typeof p.sub !== "string" || typeof p.exp !== "number" || !Number.isFinite(p.exp)) return null;
  if (p.exp <= nowS) return null;
  return p;
}

// ---------------------------------------------------------------------------
// admin session
// ---------------------------------------------------------------------------

export async function createAdminSession(
  secret: string,
  nowS: number = Math.floor(Date.now() / 1000),
  ttlS: number = ADMIN_SESSION_TTL_S,
): Promise<string> {
  return signToken({ sub: "admin", iat: nowS, exp: nowS + ttlS }, secret);
}

export async function verifyAdminSession(
  token: string | null | undefined,
  env?: AuthEnv,
  nowS?: number,
): Promise<boolean> {
  const e = envOf(env);
  if (!isAdminConfigured(e)) return false;
  const p = await verifyToken(token, e.SESSION_SECRET, nowS);
  return p?.sub === "admin";
}

/** Checks a password against ADMIN_PASSWORD in constant time. */
export async function checkAdminPassword(password: string, env?: AuthEnv): Promise<boolean> {
  const e = envOf(env);
  if (!e.ADMIN_PASSWORD) return false;
  return safeEqual(password, e.ADMIN_PASSWORD);
}

export interface CookieOptions {
  maxAge: number;
  path?: string;
  /** Defaults to true outside `next dev` on plain http. */
  secure?: boolean;
}

/** Serialises a Set-Cookie header value (httpOnly, sameSite=lax). */
export function serializeCookie(name: string, value: string, opts: CookieOptions): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${opts.path ?? "/"}`,
    `Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (opts.secure ?? true) parts.push("Secure");
  return parts.join("; ");
}

/** Reads one cookie from a raw Cookie header. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== name) continue;
    const v = part.slice(i + 1).trim();
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  }
  return undefined;
}

/** True when the request carries a valid admin session cookie. For route handlers (defence in depth). */
export async function isAdminRequest(req: Request, env?: AuthEnv): Promise<boolean> {
  return verifyAdminSession(readCookie(req.headers.get("cookie"), ADMIN_COOKIE), env);
}

/** 401/503 JSON response when the request is not an admin, else null. */
export async function requireAdmin(req: Request, env?: AuthEnv): Promise<Response | null> {
  if (!isAdminConfigured(env)) {
    return Response.json({ error: "Admin is disabled: set ADMIN_PASSWORD and SESSION_SECRET." }, { status: 503 });
  }
  if (!(await isAdminRequest(req, env))) return Response.json({ error: "Not signed in." }, { status: 401 });
  return null;
}

// ---------------------------------------------------------------------------
// client links
// ---------------------------------------------------------------------------

export function clientCookieName(slug: string): string {
  return `si_c_${slug.replace(/[^a-z0-9-]/g, "")}`;
}

/** Cookie value remembering a client link token. The token itself is not stored, only its hash. */
export async function createClientCookie(
  slug: string,
  token: string,
  secret: string,
  nowS: number = Math.floor(Date.now() / 1000),
  ttlS: number = CLIENT_COOKIE_TTL_S,
): Promise<string> {
  return signToken({ sub: `c:${slug}`, th: b64url(await sha256(token)), iat: nowS, exp: nowS + ttlS }, secret);
}

/** Minimal cookie-store shape: Next's `cookies()` result, a Map-like or a plain record. */
export type CookieJar =
  | { get(name: string): { value: string } | string | undefined }
  | Record<string, string | undefined>
  | null
  | undefined;

function jarGet(jar: CookieJar, name: string): string | undefined {
  if (!jar) return undefined;
  const g = (jar as { get?: unknown }).get;
  if (typeof g === "function") {
    const v = (g as (n: string) => { value: string } | string | undefined).call(jar, name);
    return typeof v === "string" ? v : v?.value;
  }
  const v = (jar as Record<string, unknown>)[name];
  return typeof v === "string" ? v : undefined;
}

export interface ClientAccessRecord {
  slug: string;
  share_token: string;
  /** True when served by the bundled demo store (no Supabase). */
  demo: boolean;
}

export type ClientLookup = (slug: string) => Promise<ClientAccessRecord | null>;

export interface AuthorizeOptions {
  env?: AuthEnv;
  nowS?: number;
  /** Override the client lookup (tests). Defaults to the Supabase store, else the demo store. */
  lookup?: ClientLookup;
}

export type ClientAccess =
  | { ok: true; via: "token" | "cookie" | "demo" }
  | { ok: false; reason: "not_found" | "missing_token" | "bad_token" };

async function defaultLookup(slug: string, env: AuthEnv): Promise<ClientAccessRecord | null> {
  if (supabaseConfigured(env)) {
    const [{ getServerSupabase }, { createSupabaseStore }] = await Promise.all([
      import("@/lib/server/supabase"),
      import("@/lib/data/supabase-store"),
    ]);
    const db = getServerSupabase();
    if (db) {
      const c = await createSupabaseStore(db).getClientBySlug(slug);
      return c ? { slug: c.slug, share_token: c.share_token, demo: false } : null;
    }
  }
  const { getDemoStore } = await import("@/lib/data/demo-store");
  const d = await getDemoStore().getDataset(slug);
  return d ? { slug: d.client.slug, share_token: d.client.share_token, demo: true } : null;
}

/**
 * Decides whether a visitor may see `/c/<slug>`.
 *
 * - `token` (the `?t=` query value) must match the client's share_token, or
 * - the signed per-client cookie (set by proxy.ts on a visit with `?t=`) must
 *   carry the hash of the current share_token (so regenerating the token
 *   revokes old cookies), or
 * - the client is served by the demo store and Supabase is not configured.
 *
 * Call it from app/c/[slug]/page.tsx:
 *   const access = await authorizeClient(slug, sp.t, await cookies());
 *   if (!access.ok) notFound();
 */
export async function authorizeClient(
  slug: string,
  token: string | string[] | null | undefined,
  cookies: CookieJar,
  opts: AuthorizeOptions = {},
): Promise<ClientAccess> {
  const env = envOf(opts.env);
  if (!SLUG.test(slug)) return { ok: false, reason: "not_found" };
  const rec = await (opts.lookup ? opts.lookup(slug) : defaultLookup(slug, env));
  if (!rec || !rec.share_token) return { ok: false, reason: "not_found" };

  const t = Array.isArray(token) ? token[0] : token;
  if (t) {
    if (t.length <= 256 && (await safeEqual(t, rec.share_token))) return { ok: true, via: "token" };
  }

  const secret = env.SESSION_SECRET;
  const raw = jarGet(cookies, clientCookieName(slug));
  if (raw && secret) {
    const p = await verifyToken(raw, secret, opts.nowS);
    if (p && p.sub === `c:${slug}` && typeof p.th === "string") {
      const want = fromB64url(p.th);
      if (want && bytesEqual(want, await sha256(rec.share_token))) return { ok: true, via: "cookie" };
    }
  }

  if (rec.demo && !supabaseConfigured(env)) return { ok: true, via: "demo" };
  return { ok: false, reason: t ? "bad_token" : "missing_token" };
}
