import { createHash, timingSafeEqual } from "node:crypto";
import { refreshAllClients, type RefreshAllResult } from "./refresh";

/**
 * Weekly refresh behind Vercel Cron. Vercel sends `Authorization: Bearer
 * $CRON_SECRET`. 503 when CRON_SECRET is unset, 401 when the header is wrong.
 */

/** Constant-time string compare (hash first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

export interface CronDeps {
  env?: NodeJS.ProcessEnv;
  refreshAll?: (budgetMs: number) => Promise<RefreshAllResult>;
}

/** Leave headroom under the route's maxDuration (300 s) to answer. */
export const CRON_BUDGET_MS = 240_000;

export async function handleCronRequest(req: Request, deps: CronDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return Response.json({ error: "Cron is disabled: set CRON_SECRET." }, { status: 503 });
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!m || !safeEqual(m[1].trim(), secret)) return Response.json({ error: "Unauthorized." }, { status: 401 });

  const refreshAll = deps.refreshAll ?? ((budgetMs: number) => refreshAllClients({ budgetMs }));
  const started = Date.now();
  try {
    const r = await refreshAll(CRON_BUDGET_MS);
    const summary = {
      ok: !r.error && r.clients.every((c) => c.ok),
      error: r.error,
      duration_ms: Date.now() - started,
      skipped: r.skipped,
      cost_usd: Math.round(r.clients.reduce((s, c) => s + c.cost_usd, 0) * 10_000) / 10_000,
      clients: r.clients.map((c) => ({
        slug: c.slug,
        ok: c.ok,
        error: c.error,
        cost_usd: c.cost_usd,
        sources: c.sources.map((s) => ({ source: s.source, status: s.status, items: s.items, error: s.error })),
      })),
    };
    return Response.json(summary, { status: r.error ? 500 : 200 });
  } catch (e) {
    console.error("[cron] refresh failed", e);
    return Response.json({ ok: false, error: "Refresh failed." }, { status: 500 });
  }
}
