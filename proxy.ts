import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  CLIENT_COOKIE_TTL_S,
  clientCookieName,
  createClientCookie,
  verifyAdminSession,
} from "@/lib/server/auth";

/**
 * Next.js 16 "proxy" (formerly middleware): admin gating, client-link cookies,
 * noindex headers and best-effort IP rate limiting for /api/*.
 *
 * Admin: /admin/** and /api/admin/** (except the login page and route) need a
 * valid signed session cookie (HMAC-SHA256 over Web Crypto, see
 * lib/server/auth.ts). Route handlers and the admin layout check it again.
 *
 * Client links: a visit to /c/<slug>?t=<token> stores a signed cookie holding
 * the token's hash, so the link keeps working after navigation. The proxy does
 * not look the token up (no database here): app/c/[slug]/page.tsx decides with
 * authorizeClient(), and a cookie for a wrong token simply never matches.
 *
 * Rate limiting: several routes trigger paid Apify runs, so without a throttle
 * a single client can run up the bill. This is in-memory (per instance on
 * serverless, not a global counter): it stops bursts, not a determined
 * distributed attacker. For hard guarantees, front it with a shared store
 * (Upstash, Vercel KV).
 *
 * The client IP comes from headers a platform sets (x-vercel-forwarded-for,
 * x-real-ip) before the client-controlled x-forwarded-for. Off Vercel, a client
 * can still send its own x-real-ip if no proxy overwrites it, so treat the
 * limit as best-effort.
 */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// Per-path budgets (requests per window). Paid or sensitive routes get tighter caps.
const LIMITS: Record<string, { limit: number; windowMs: number }> = {
  "/api/admin/login": { limit: 10, windowMs: 60_000 },
  "/api/admin/refresh": { limit: 6, windowMs: 60_000 },
  "/api/cron/refresh": { limit: 4, windowMs: 60_000 },
};
const DEFAULT_LIMIT = { limit: 60, windowMs: 60_000 };

export const config = { matcher: ["/api/:path*", "/admin/:path*", "/admin", "/c/:path*"] };

function clientIp(req: NextRequest): string {
  // The first x-forwarded-for entry is client-supplied and spoofable; the last
  // one is appended by the nearest proxy.
  const xff = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  return (
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    xff ||
    "unknown"
  );
}

/** Returns a 429 response when over budget, else null. */
function rateLimit(req: NextRequest, path: string): NextResponse | null {
  const rule = LIMITS[path] ?? DEFAULT_LIMIT;
  const key = `${clientIp(req)}:${path}`;
  const now = Date.now();

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    // Opportunistic cleanup so the map can't grow without bound.
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return null;
  }
  if (bucket.count >= rule.limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  bucket.count += 1;
  return null;
}

const isSecure = (req: NextRequest) => req.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production";

function noindex(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  if (path.startsWith("/api/")) {
    const limited = rateLimit(req, path);
    if (limited) return limited;
    if (path.startsWith("/api/admin/") && path !== "/api/admin/login" && path !== "/api/admin/logout") {
      const ok = await verifyAdminSession(req.cookies.get(ADMIN_COOKIE)?.value);
      if (!ok) {
        return noindex(NextResponse.json({ error: "Not signed in." }, { status: 401 }));
      }
    }
    return path.startsWith("/api/admin") ? noindex(NextResponse.next()) : NextResponse.next();
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    if (path !== "/admin/login") {
      const ok = await verifyAdminSession(req.cookies.get(ADMIN_COOKIE)?.value);
      if (!ok) {
        const url = req.nextUrl.clone();
        url.pathname = "/admin/login";
        url.search = "";
        url.searchParams.set("next", path);
        return noindex(NextResponse.redirect(url));
      }
    }
    return noindex(NextResponse.next());
  }

  if (path.startsWith("/c/")) {
    const res = noindex(NextResponse.next());
    const slug = path.split("/")[2] ?? "";
    const t = req.nextUrl.searchParams.get("t");
    const secret = process.env.SESSION_SECRET;
    if (t && t.length <= 256 && secret && /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
      res.cookies.set(clientCookieName(slug), await createClientCookie(slug, t, secret), {
        httpOnly: true,
        secure: isSecure(req),
        sameSite: "lax",
        path: `/c/${slug}`,
        maxAge: CLIENT_COOKIE_TTL_S,
      });
    }
    return res;
  }

  return NextResponse.next();
}
