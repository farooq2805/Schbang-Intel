import { test } from "node:test";
import assert from "node:assert/strict";
import { actorPath, apifyFromEnv, ApifyError, createApifyClient, type Fetcher } from "./apify";

interface Call { method: string; url: string; auth: string | null; body: unknown; timeoutMs?: number }

function fakeApify(script: (c: Call) => Response): { fetcher: Fetcher; calls: Call[] } {
  const calls: Call[] = [];
  const fetcher = (async (input: string | URL, init: RequestInit = {}, timeoutMs?: number) => {
    const h = new Headers(init.headers);
    const c: Call = {
      method: init.method ?? "GET",
      url: String(input),
      auth: h.get("authorization"),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      timeoutMs,
    };
    calls.push(c);
    return script(c);
  }) as Fetcher;
  return { fetcher, calls };
}

const noSleep = async () => {};

test("runActor: start -> poll -> paginated dataset items", async () => {
  let polls = 0;
  const all = Array.from({ length: 5 }, (_, i) => ({ n: i }));
  const { fetcher, calls } = fakeApify((c) => {
    const u = new URL(c.url);
    if (c.method === "POST") return Response.json({ data: { id: "run1", status: "RUNNING", defaultDatasetId: "ds1" } }, { status: 201 });
    if (u.pathname === "/v2/actor-runs/run1") {
      polls++;
      return Response.json({ data: { id: "run1", status: polls < 2 ? "RUNNING" : "SUCCEEDED", defaultDatasetId: "ds1", usageTotalUsd: 0.0421 } });
    }
    if (u.pathname === "/v2/datasets/ds1/items") {
      const off = Number(u.searchParams.get("offset"));
      const lim = Number(u.searchParams.get("limit"));
      return Response.json(all.slice(off, off + lim), { headers: { "x-apify-pagination-total": String(all.length) } });
    }
    return new Response("?", { status: 404 });
  });
  const client = createApifyClient({ token: "tok", fetcher, pageSize: 2, sleep: noSleep });
  const r = await client.runActor("apify/instagram-scraper", { a: 1 }, { timeoutSecs: 120, memoryMbytes: 1024 });
  assert.deepEqual(r, { runId: "run1", items: all, costUsd: 0.0421 });
  const start = calls[0];
  assert.equal(start.method, "POST");
  const su = new URL(start.url);
  assert.equal(su.pathname, "/v2/acts/apify~instagram-scraper/runs");
  assert.equal(su.searchParams.get("waitForFinish"), "60");
  assert.equal(su.searchParams.get("timeout"), "120");
  assert.equal(su.searchParams.get("memory"), "1024");
  assert.deepEqual(start.body, { a: 1 });
  assert.ok(calls.every((c) => c.auth === "Bearer tok"), "token as bearer header");
  assert.ok(calls.every((c) => !c.url.includes("tok")), "token never in URL");
  assert.ok(calls.every((c) => (c.timeoutMs ?? 0) > 0), "every request has a deadline");
  assert.equal(polls, 2);
  assert.equal(calls.filter((c) => c.url.includes("/datasets/")).length, 3);
});

test("runActor: failed run throws ApifyError with run id; HTTP errors throw", async () => {
  const { fetcher } = fakeApify((c) =>
    c.method === "POST"
      ? Response.json({ data: { id: "r2", status: "FAILED", statusMessage: "bad input", usageTotalUsd: 0.01 } })
      : new Response("x", { status: 500 }),
  );
  const client = createApifyClient({ token: "t", fetcher, sleep: noSleep });
  await assert.rejects(client.runActor("a~b", {}), (e: unknown) => e instanceof ApifyError && e.runId === "r2" && /FAILED: bad input/.test(e.message));

  const { fetcher: f2 } = fakeApify(() => new Response("unauthorized", { status: 401 }));
  await assert.rejects(createApifyClient({ token: "t", fetcher: f2 }).runActor("a~b", {}), /HTTP 401/);
});

test("runActor: maxItems stops paging; polling deadline", async () => {
  const { fetcher } = fakeApify((c) => {
    if (c.method === "POST") return Response.json({ data: { id: "r", status: "SUCCEEDED", defaultDatasetId: "d" } });
    return Response.json([1, 2, 3]);
  });
  const r = await createApifyClient({ token: "t", fetcher, pageSize: 3 }).runActor("a~b", {}, { maxItems: 3 });
  assert.deepEqual(r.items, [1, 2, 3]);
  assert.equal(r.costUsd, null);

  let t = 0;
  const { fetcher: f2 } = fakeApify(() => Response.json({ data: { id: "r", status: "RUNNING" } }));
  const c2 = createApifyClient({ token: "t", fetcher: f2, sleep: noSleep, now: () => (t += 60_000) });
  await assert.rejects(c2.runActor("a~b", {}, { timeoutSecs: 60 }), /still RUNNING at deadline/);
});

test("actorPath and env", () => {
  assert.equal(actorPath("user/actor"), "user~actor");
  assert.equal(apifyFromEnv({} as NodeJS.ProcessEnv), null);
  assert.ok(apifyFromEnv({ APIFY_TOKEN: "x" } as unknown as NodeJS.ProcessEnv));
});

test("runActor: maxTotalChargeUsd is sent as a run option (spend cap)", async () => {
  const { fetcher, calls } = fakeApify((c) =>
    c.method === "POST"
      ? Response.json({ data: { id: "r9", status: "SUCCEEDED" } }, { status: 201 })
      : new Response("?", { status: 404 }),
  );
  const client = createApifyClient({ token: "tok", fetcher, sleep: noSleep });
  await client.runActor("apify/google-search-scraper", {}, { maxTotalChargeUsd: 1.5 });
  assert.equal(new URL(calls[0].url).searchParams.get("maxTotalChargeUsd"), "1.5");
  await client.runActor("apify/google-search-scraper", {});
  assert.equal(new URL(calls[1].url).searchParams.get("maxTotalChargeUsd"), null);
});
