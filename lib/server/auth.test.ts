import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_COOKIE,
  authorizeClient,
  b64url,
  clientCookieName,
  createAdminSession,
  createClientCookie,
  fromB64url,
  isAdminRequest,
  newShareToken,
  readCookie,
  requireAdmin,
  safeEqual,
  serializeCookie,
  signToken,
  verifyAdminSession,
  verifyToken,
  type ClientLookup,
} from "./auth";
import { createAttemptLimiter, handleLogin, MAX_FAILURES } from "@/app/api/admin/login/login";

const SECRET = "test-secret-0123456789abcdef";
const NOW = 1_800_000_000;
const ENV = { ADMIN_PASSWORD: "hunter2-long", SESSION_SECRET: SECRET };

test("base64url round-trips and rejects junk", () => {
  const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255]);
  assert.deepEqual(fromB64url(b64url(bytes)), bytes);
  assert.equal(fromB64url("abc$"), null);
});

test("signToken/verifyToken: valid, expired, wrong secret, tampered", async () => {
  const tok = await signToken({ sub: "admin", iat: NOW, exp: NOW + 60 }, SECRET);
  assert.equal((await verifyToken(tok, SECRET, NOW))?.sub, "admin");
  assert.equal(await verifyToken(tok, SECRET, NOW + 60), null, "expired at exp");
  assert.equal(await verifyToken(tok, "other-secret", NOW), null);
  assert.equal(await verifyToken(tok, "", NOW), null);

  const [body, sig] = tok.split(".");
  const forged = b64url(new TextEncoder().encode(JSON.stringify({ sub: "admin", iat: NOW, exp: NOW + 99999 })));
  assert.equal(await verifyToken(`${forged}.${sig}`, SECRET, NOW), null, "payload swapped");
  const flipped = sig.slice(0, -2) + (sig.at(-2) === "A" ? "B" : "A") + sig.at(-1);
  assert.equal(await verifyToken(`${body}.${flipped}`, SECRET, NOW), null, "signature flipped");
  assert.equal(await verifyToken(`${body}`, SECRET, NOW), null);
  assert.equal(await verifyToken(`${body}.${sig}.x`, SECRET, NOW), null);
  assert.equal(await verifyToken(null, SECRET, NOW), null);
});

test("admin sessions", async () => {
  const s = await createAdminSession(SECRET, NOW, 3600);
  assert.equal(await verifyAdminSession(s, ENV, NOW + 10), true);
  assert.equal(await verifyAdminSession(s, ENV, NOW + 3600), false);
  assert.equal(await verifyAdminSession(s, { SESSION_SECRET: SECRET }, NOW), false, "no password = disabled");
  const notAdmin = await signToken({ sub: "c:x", iat: NOW, exp: NOW + 60 }, SECRET);
  assert.equal(await verifyAdminSession(notAdmin, ENV, NOW), false);
});

test("safeEqual compares in constant time and handles lengths", async () => {
  assert.equal(await safeEqual("abc", "abc"), true);
  assert.equal(await safeEqual("abc", "abd"), false);
  assert.equal(await safeEqual("abc", "abcd"), false);
  assert.equal(await safeEqual("", ""), true);
  const t = newShareToken();
  assert.match(t, /^[0-9a-f]{48}$/);
  assert.notEqual(t, newShareToken());
});

test("cookie helpers", () => {
  const c = serializeCookie("a", "x y", { maxAge: 10 });
  assert.match(c, /^a=x%20y; Path=\/; Max-Age=10; HttpOnly; SameSite=Lax; Secure$/);
  assert.doesNotMatch(serializeCookie("a", "b", { maxAge: 1, secure: false }), /Secure/);
  assert.equal(readCookie("x=1; a=x%20y; b=2", "a"), "x y");
  assert.equal(readCookie("x=1", "a"), undefined);
  assert.equal(readCookie(null, "a"), undefined);
});

test("requireAdmin / isAdminRequest", async () => {
  const s = await createAdminSession(SECRET);
  const ok = new Request("https://x.test/api/admin/notes", { headers: { cookie: `${ADMIN_COOKIE}=${s}` } });
  assert.equal(await isAdminRequest(ok, ENV), true);
  assert.equal(await requireAdmin(ok, ENV), null);
  const anon = new Request("https://x.test/api/admin/notes");
  assert.equal((await requireAdmin(anon, ENV))?.status, 401);
  assert.equal((await requireAdmin(ok, {}))?.status, 503);
});

// ---------------------------------------------------------------------------
// authorizeClient
// ---------------------------------------------------------------------------

const live: ClientLookup = async (slug) => (slug === "acme" ? { slug, share_token: "tok-acme-1", demo: false } : null);
const demo: ClientLookup = async (slug) => (slug === "demo-co" ? { slug, share_token: "demo", demo: true } : null);
const SUPA = { ...ENV, SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" };

test("authorizeClient: token in query", async () => {
  assert.deepEqual(await authorizeClient("acme", "tok-acme-1", null, { env: SUPA, lookup: live }), { ok: true, via: "token" });
  assert.deepEqual(await authorizeClient("acme", ["tok-acme-1"], {}, { env: SUPA, lookup: live }), { ok: true, via: "token" });
  assert.deepEqual(await authorizeClient("acme", "nope", null, { env: SUPA, lookup: live }), { ok: false, reason: "bad_token" });
  assert.deepEqual(await authorizeClient("acme", undefined, null, { env: SUPA, lookup: live }), {
    ok: false,
    reason: "missing_token",
  });
  assert.deepEqual(await authorizeClient("ghost", "x", null, { env: SUPA, lookup: live }), { ok: false, reason: "not_found" });
  assert.deepEqual(await authorizeClient("../etc", "x", null, { env: SUPA, lookup: live }), { ok: false, reason: "not_found" });
});

test("authorizeClient: signed per-client cookie", async () => {
  const value = await createClientCookie("acme", "tok-acme-1", SECRET, NOW);
  const jar = new Map([[clientCookieName("acme"), { value }]]);
  const opts = { env: SUPA, lookup: live, nowS: NOW + 5 };
  assert.deepEqual(await authorizeClient("acme", null, jar, opts), { ok: true, via: "cookie" });
  assert.deepEqual(await authorizeClient("acme", null, { [clientCookieName("acme")]: value }, opts), { ok: true, via: "cookie" });

  // regenerated token revokes the cookie
  const rotated: ClientLookup = async (slug) => ({ slug, share_token: "tok-acme-2", demo: false });
  assert.equal((await authorizeClient("acme", null, jar, { ...opts, lookup: rotated })).ok, false);
  // cookie for a wrong token never matches
  const wrong = await createClientCookie("acme", "guess", SECRET, NOW);
  assert.equal((await authorizeClient("acme", null, { [clientCookieName("acme")]: wrong }, opts)).ok, false);
  // cookie for another slug does not carry over
  const other = await createClientCookie("other", "tok-acme-1", SECRET, NOW);
  assert.equal((await authorizeClient("acme", null, { [clientCookieName("acme")]: other }, opts)).ok, false);
  // expired / wrong secret
  assert.equal((await authorizeClient("acme", null, jar, { ...opts, nowS: NOW + 40 * 86400 })).ok, false);
  assert.equal((await authorizeClient("acme", null, jar, { ...opts, env: { ...SUPA, SESSION_SECRET: "x" } })).ok, false);
});

test("authorizeClient: demo only without Supabase", async () => {
  assert.deepEqual(await authorizeClient("demo-co", undefined, null, { env: {}, lookup: demo }), { ok: true, via: "demo" });
  assert.equal((await authorizeClient("demo-co", undefined, null, { env: SUPA, lookup: demo })).ok, false);
  assert.deepEqual(await authorizeClient("demo-co", "demo", null, { env: SUPA, lookup: demo }), { ok: true, via: "token" });
});

test("authorizeClient: default lookup serves the bundled demo client", async () => {
  const r = await authorizeClient("yogabar", undefined, null, { env: {} });
  assert.deepEqual(r, { ok: true, via: "demo" });
  assert.deepEqual(await authorizeClient("no-such-client", undefined, null, { env: {} }), { ok: false, reason: "not_found" });
});

// ---------------------------------------------------------------------------
// POST /api/admin/login
// ---------------------------------------------------------------------------

const loginReq = (body: unknown, ip = "1.2.3.4") =>
  new Request("https://intel.test/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

test("login: 503 when not configured", async () => {
  const limiter = createAttemptLimiter();
  assert.equal((await handleLogin(loginReq({ password: "x" }), { env: {}, limiter })).status, 503);
  assert.equal((await handleLogin(loginReq({ password: "x" }), { env: { ADMIN_PASSWORD: "x" }, limiter })).status, 503);
});

test("login: validates the body", async () => {
  const limiter = createAttemptLimiter();
  assert.equal((await handleLogin(loginReq("{not json"), { env: ENV, limiter })).status, 400);
  assert.equal((await handleLogin(loginReq({}), { env: ENV, limiter })).status, 400);
  assert.equal((await handleLogin(loginReq({ password: 42 }), { env: ENV, limiter })).status, 400);
});

test("login: wrong password 401, right password sets a signed httpOnly cookie", async () => {
  const limiter = createAttemptLimiter();
  const bad = await handleLogin(loginReq({ password: "nope" }), { env: ENV, limiter });
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.get("set-cookie"), null);

  const res = await handleLogin(loginReq({ password: ENV.ADMIN_PASSWORD }), { env: ENV, limiter, now: NOW * 1000 });
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie") ?? "";
  assert.match(cookie, new RegExp(`^${ADMIN_COOKIE}=`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=43200/);
  const value = decodeURIComponent(cookie.split(";")[0].split("=").slice(1).join("="));
  assert.equal(await verifyAdminSession(value, ENV, NOW + 60), true);
  assert.equal(await verifyAdminSession(value, ENV, NOW + 43200), false);
});

test("login: per-IP attempt limit", async () => {
  const limiter = createAttemptLimiter();
  const now = NOW * 1000;
  for (let i = 0; i < MAX_FAILURES; i++) {
    assert.equal((await handleLogin(loginReq({ password: "x" }, "9.9.9.9"), { env: ENV, limiter, now })).status, 401);
  }
  const blocked = await handleLogin(loginReq({ password: ENV.ADMIN_PASSWORD }, "9.9.9.9"), { env: ENV, limiter, now });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  // other IPs unaffected
  assert.equal((await handleLogin(loginReq({ password: ENV.ADMIN_PASSWORD }, "8.8.8.8"), { env: ENV, limiter, now })).status, 200);
  // window expires
  const later = now + 16 * 60_000;
  assert.equal((await handleLogin(loginReq({ password: ENV.ADMIN_PASSWORD }, "9.9.9.9"), { env: ENV, limiter, now: later })).status, 200);
});
