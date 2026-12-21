import { test } from "node:test";
import assert from "node:assert/strict";
import { handleCronRequest, safeEqual } from "./cron";
import type { RefreshAllResult } from "./refresh";

const req = (auth?: string) => new Request("https://app.example/api/cron/refresh", { headers: auth ? { authorization: auth } : {} });
const env = (CRON_SECRET?: string) => ({ CRON_SECRET }) as unknown as NodeJS.ProcessEnv;
const ok: RefreshAllResult = {
  clients: [{ slug: "acme", client_id: "c", captured_at: "x", ok: true, error: null, cost_usd: 0.5, sources: [{ source: "website", status: "succeeded", items: 1, cost_usd: 0, error: null, run_id: "r", apify_run_id: null }] }],
  skipped: [],
  error: null,
};

test("cron: 503 without CRON_SECRET, 401 on wrong or missing bearer", async () => {
  let called = 0;
  const refreshAll = async () => (called++, ok);
  assert.equal((await handleCronRequest(req("Bearer x"), { env: env(), refreshAll })).status, 503);
  assert.equal((await handleCronRequest(req(), { env: env("s3cret"), refreshAll })).status, 401);
  assert.equal((await handleCronRequest(req("Bearer s3cre"), { env: env("s3cret"), refreshAll })).status, 401);
  assert.equal((await handleCronRequest(req("s3cret"), { env: env("s3cret"), refreshAll })).status, 401);
  assert.equal(called, 0);
});

test("cron: right secret refreshes and returns a JSON summary", async () => {
  let budget = 0;
  const res = await handleCronRequest(req("Bearer s3cret"), { env: env("s3cret"), refreshAll: async (b) => ((budget = b), ok) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.cost_usd, 0.5);
  assert.deepEqual(body.clients[0].sources, [{ source: "website", status: "succeeded", items: 1, error: null }]);
  assert.ok(budget > 0 && budget < 300_000);
  const bad = await handleCronRequest(req("Bearer s3cret"), { env: env("s3cret"), refreshAll: async () => ({ ...ok, clients: [], error: "Supabase is not configured" }) });
  assert.equal(bad.status, 500);
});

test("safeEqual", () => {
  assert.ok(safeEqual("abc", "abc"));
  assert.ok(!safeEqual("abc", "abd"));
  assert.ok(!safeEqual("abc", "abcd"));
});

test("route: GET is wired to the handler (503 when CRON_SECRET is unset)", async () => {
  const saved = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  try {
    const { GET, maxDuration } = await import("@/app/api/cron/refresh/route");
    assert.equal(maxDuration, 300);
    assert.equal((await GET(req("Bearer x"))).status, 503);
    process.env.CRON_SECRET = "abc";
    assert.equal((await GET(req("Bearer nope"))).status, 401);
  } finally {
    if (saved === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = saved;
  }
});
