import { fetchWithTimeout } from "@/lib/server/http";

/**
 * Minimal Apify REST client (no SDK). Server only: the token bills the
 * Apify account. Every request goes through `fetchWithTimeout`; tests inject
 * a fake `fetcher` with the same signature.
 *
 *   POST /v2/acts/<id>/runs?waitForFinish=60   start the run (waits up to 60 s)
 *   GET  /v2/actor-runs/<runId>?waitForFinish=60   long-poll until it finishes
 *   GET  /v2/datasets/<datasetId>/items?offset=&limit=   page through the items
 */

export const APIFY_BASE = "https://api.apify.com/v2";

export type Fetcher = typeof fetchWithTimeout;

export interface RunActorOptions {
  /** Actor run timeout on Apify's side (seconds). Also bounds our polling. */
  timeoutSecs?: number;
  memoryMbytes?: number;
  /** Stop paging after this many dataset items. */
  maxItems?: number;
  /** Hard spend cap for pay-per-result / pay-per-event actors (Apify `maxTotalChargeUsd` run option). */
  maxTotalChargeUsd?: number;
}

export interface ActorRunResult {
  runId: string;
  items: unknown[];
  costUsd: number | null;
}

export interface ApifyRunner {
  runActor(actorId: string, input: unknown, opts?: RunActorOptions): Promise<ActorRunResult>;
}

export class ApifyError extends Error {
  constructor(
    message: string,
    readonly runId: string | null = null,
    readonly status: string | null = null,
  ) {
    super(message);
    this.name = "ApifyError";
  }
}

interface ApifyClientOptions {
  token: string;
  fetcher?: Fetcher;
  baseUrl?: string;
  /** Seconds the API holds each run/poll request open (max 60). */
  waitSecs?: number;
  pageSize?: number;
  /** Pause between polls when the API returns early (ms). */
  pollDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const TERMINAL = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT", "TIMED_OUT"]);

interface RunData {
  id?: string;
  status?: string;
  statusMessage?: string;
  defaultDatasetId?: string;
  usageTotalUsd?: number;
}

/** "apify/instagram-scraper" and "apify~instagram-scraper" both work. */
export const actorPath = (actorId: string) => encodeURIComponent(actorId.trim().replace("/", "~"));

export function createApifyClient(opts: ApifyClientOptions): ApifyRunner {
  const fetcher = opts.fetcher ?? fetchWithTimeout;
  const base = (opts.baseUrl ?? APIFY_BASE).replace(/\/$/, "");
  const wait = Math.min(60, Math.max(0, opts.waitSecs ?? 60));
  const pageSize = opts.pageSize ?? 1000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const headers = { Authorization: `Bearer ${opts.token}`, Accept: "application/json" };
  const reqTimeout = (wait + 30) * 1000;

  async function call<T>(url: string, init: RequestInit = {}): Promise<{ body: T; res: Response }> {
    const res = await fetcher(url, { ...init, headers: { ...headers, ...(init.headers ?? {}) } }, reqTimeout);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new ApifyError(`Apify ${init.method ?? "GET"} ${new URL(url).pathname} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
    }
    return { body: (await res.json()) as T, res };
  }

  return {
    async runActor(actorId, input, ro = {}) {
      const qs = new URLSearchParams({ waitForFinish: String(wait) });
      if (ro.timeoutSecs) qs.set("timeout", String(Math.round(ro.timeoutSecs)));
      if (ro.memoryMbytes) qs.set("memory", String(Math.round(ro.memoryMbytes)));
      if (ro.maxTotalChargeUsd != null && ro.maxTotalChargeUsd > 0) qs.set("maxTotalChargeUsd", String(ro.maxTotalChargeUsd));
      const started = await call<{ data?: RunData }>(`${base}/acts/${actorPath(actorId)}/runs?${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input ?? {}),
      });
      let run = started.body.data ?? {};
      const runId = run.id;
      if (!runId) throw new ApifyError(`Apify ${actorId}: run response without id`);

      // Poll until terminal. Our own deadline: the actor timeout plus slack.
      const deadline = now() + ((ro.timeoutSecs ?? 600) + 120) * 1000;
      while (!TERMINAL.has(String(run.status))) {
        if (now() > deadline) throw new ApifyError(`Apify ${actorId}: run ${runId} still ${run.status} at deadline`, runId, run.status ?? null);
        const t0 = now();
        const polled = await call<{ data?: RunData }>(`${base}/actor-runs/${encodeURIComponent(runId)}?waitForFinish=${wait}`);
        run = { ...run, ...(polled.body.data ?? {}) };
        if (!TERMINAL.has(String(run.status)) && now() - t0 < 1000) await sleep(opts.pollDelayMs ?? 2000);
      }
      const costUsd = typeof run.usageTotalUsd === "number" ? run.usageTotalUsd : null;
      if (run.status !== "SUCCEEDED") {
        throw new ApifyError(
          `Apify ${actorId}: run ${runId} ${run.status}${run.statusMessage ? `: ${run.statusMessage}` : ""}`,
          runId,
          run.status ?? null,
        );
      }

      const items: unknown[] = [];
      const datasetId = run.defaultDatasetId;
      if (datasetId) {
        const cap = ro.maxItems ?? Infinity;
        for (let offset = 0; items.length < cap; ) {
          const limit = Math.min(pageSize, cap - items.length);
          const page = await call<unknown>(
            `${base}/datasets/${encodeURIComponent(datasetId)}/items?clean=true&format=json&offset=${offset}&limit=${limit}`,
          );
          const rows = Array.isArray(page.body) ? page.body : [];
          items.push(...rows);
          offset += rows.length;
          const total = Number(page.res.headers.get("x-apify-pagination-total"));
          if (rows.length < limit || (Number.isFinite(total) && total > 0 && offset >= total)) break;
        }
      }
      return { runId, items, costUsd };
    },
  };
}

/** Client from APIFY_TOKEN, or null when it is not set (refresh disabled). */
export function apifyFromEnv(env: NodeJS.ProcessEnv = process.env): ApifyRunner | null {
  const token = env.APIFY_TOKEN?.trim();
  return token ? createApifyClient({ token }) : null;
}
