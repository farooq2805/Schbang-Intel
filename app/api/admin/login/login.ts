import {
  ADMIN_COOKIE,
  ADMIN_SESSION_TTL_S,
  type AuthEnv,
  checkAdminPassword,
  createAdminSession,
  isAdminConfigured,
  serializeCookie,
} from "@/lib/server/auth";
import { LoginSchema } from "@/app/admin/_lib/schemas";

/**
 * POST /api/admin/login logic, separate from route.ts so tests can call it
 * with their own env and attempt limiter.
 */

export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MS = 15 * 60_000;

type Entry = { failures: number; resetAt: number };

/** Per-IP failed-attempt counter (in-memory, best-effort like the proxy limiter). */
export function createAttemptLimiter(max = MAX_FAILURES, windowMs = FAILURE_WINDOW_MS) {
  const map = new Map<string, Entry>();
  return {
    /** Seconds until the IP may retry, or 0 when allowed. */
    blockedFor(ip: string, now = Date.now()): number {
      const e = map.get(ip);
      if (!e || e.resetAt <= now) return 0;
      return e.failures >= max ? Math.ceil((e.resetAt - now) / 1000) : 0;
    },
    fail(ip: string, now = Date.now()) {
      const e = map.get(ip);
      if (!e || e.resetAt <= now) map.set(ip, { failures: 1, resetAt: now + windowMs });
      else e.failures += 1;
      if (map.size > 10_000) for (const [k, v] of map) if (v.resetAt <= now) map.delete(k);
    },
    clear(ip: string) {
      map.delete(ip);
    },
  };
}
export type AttemptLimiter = ReturnType<typeof createAttemptLimiter>;

const defaultLimiter = createAttemptLimiter();

export function requestIp(req: Request): string {
  const h = req.headers;
  const xff = h.get("x-forwarded-for")?.split(",").pop()?.trim();
  return h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || xff || "unknown";
}

export interface LoginOptions {
  env?: AuthEnv;
  limiter?: AttemptLimiter;
  now?: number;
}

export async function handleLogin(req: Request, opts: LoginOptions = {}): Promise<Response> {
  const env = opts.env ?? (process.env as AuthEnv);
  const limiter = opts.limiter ?? defaultLimiter;
  const now = opts.now ?? Date.now();

  if (!isAdminConfigured(env)) {
    return Response.json({ error: "Admin is disabled: set ADMIN_PASSWORD and SESSION_SECRET." }, { status: 503 });
  }

  const ip = requestIp(req);
  const wait = limiter.blockedFor(ip, now);
  if (wait > 0) {
    return Response.json(
      { error: "Too many failed attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Password is required." }, { status: 400 });

  if (!(await checkAdminPassword(parsed.data.password, env))) {
    limiter.fail(ip, now);
    return Response.json({ error: "Wrong password." }, { status: 401 });
  }

  limiter.clear(ip);
  const nowS = Math.floor(now / 1000);
  const session = await createAdminSession(env.SESSION_SECRET!, nowS);
  const secure = env.NODE_ENV === "production" || new URL(req.url).protocol === "https:";
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": serializeCookie(ADMIN_COOKIE, session, { maxAge: ADMIN_SESSION_TTL_S, secure }),
        "Cache-Control": "no-store",
      },
    },
  );
}
