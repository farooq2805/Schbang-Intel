import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset, SourceKey } from "@/lib/model/rows";
import type { ApifyRunner } from "./apify";
import type { Fetcher } from "./http";
import type { MediaSaver } from "./media";
import { refreshAllClients, refreshClient, type IngestStore, type RunResult } from "./refresh";

const root = path.resolve(__dirname, "../..");
const sample = (f: string) => JSON.parse(readFileSync(path.join(root, "data/samples", f), "utf8")) as unknown[];
const demo = JSON.parse(readFileSync(path.join(root, "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const NOW = new Date("2026-12-21T12:00:00.000Z");

function fakeStore(over: Partial<IngestStore> = {}) {
  const upserts: { table: string; rows: Record<string, unknown>[]; onConflict: string }[] = [];
  const runs = new Map<string, { source: SourceKey; result?: RunResult }>();
  let n = 0;
  const store: IngestStore = {
    async getClientWithBrands(slug) {
      return slug === demo.client.slug ? { client: demo.client, brands: demo.brands } : null;
    },
    async upsertRows(table, rows, onConflict) {
      upserts.push({ table, rows: rows as Record<string, unknown>[], onConflict });
    },
    async startRun(_c, source) {
      const id = `run${++n}`;
      runs.set(id, { source });
      return { id };
    },
    async finishRun(id, result) {
      runs.get(id)!.result = result;
    },
    async getCreatorsUpdatedAt() {
      return { justjigs_: "2026-12-10T00:00:00Z", fitxjayant_: "2026-10-01T00:00:00Z" };
    },
    async listClients() {
      return [
        { slug: demo.client.slug, active: true },
        { slug: "paused", active: false },
      ];
    },
    ...over,
  };
  return { store, upserts, runs };
}

/** The prospects profile run asks for the hashtag-reel owners (data/samples/ig_hashtag.json). */
const isProspectCall = (i: Record<string, unknown>) => Array.isArray(i.usernames) && (i.usernames as string[]).includes("fitoorfitnessbyprakhar");

function fakeApify(fail: string[] = []) {
  const calls: { actorId: string; input: Record<string, unknown>; opts?: Record<string, unknown> }[] = [];
  const apify: ApifyRunner = {
    async runActor(actorId, input, opts) {
      const i = input as Record<string, unknown>;
      calls.push({ actorId, input: i, opts: opts as Record<string, unknown> | undefined });
      if (fail.includes(actorId)) throw new Error(`boom ${actorId}`);
      const brandsRun = Array.isArray(i.usernames) && (i.usernames as string[]).includes(demo.brands[0].ig_handle!);
      const items =
        actorId === "apify~instagram-profile-scraper"
          ? sample(brandsRun ? "ig_profiles.json" : isProspectCall(i) ? "prospects.json" : "creators.json")
          : {
              "apify~instagram-scraper": "postdet.json",
              "curious_coder~facebook-ads-library-scraper": "fb2.json",
              "silva95gustavo~google-ads-scraper": "gads_brand.json",
              "hyperbach~ai-search-answers": "ai.json",
              "apify~instagram-tagged-scraper": "tagged.json",
              "apify~google-search-scraper": "serp.json",
              "apify~google-trends-scraper": "trends.json",
              "apify~instagram-hashtag-scraper": "ig_hashtag.json",
            }[actorId];
      return { runId: `apify-${calls.length}`, items: typeof items === "string" ? sample(items) : items ?? [], costUsd: 0.01 };
    },
  };
  return { apify, calls };
}

const media: MediaSaver = {
  async save(r) {
    if (r.id === "25162329396779019") throw new Error("cdn 403");
    return `https://sb.example/media/${r.client}/${r.source}/${r.id}.jpg`;
  },
};
const web = {
  assertUrl: async (raw: string) => new URL(raw),
  fetcher: (async (u: string | URL) =>
    String(u).includes("products.json")
      ? new Response("no", { status: 404 })
      : new Response('<script src="https://cdn.shopify.com/x.js"></script><img>', { headers: { "content-type": "text/html" } })) as Fetcher,
};

test("refreshClient: all sources, rows upserted, runs recorded, images stored", async () => {
  const { store, upserts, runs } = fakeStore();
  const { apify, calls } = fakeApify();
  const r = await refreshClient(demo.client.slug, { store, apify, media, web, now: () => NOW, log: () => {} });
  assert.equal(r.error, null);
  assert.equal(r.ok, true, JSON.stringify(r.sources.filter((s) => s.status !== "succeeded")));
  assert.deepEqual(r.sources.map((s) => s.source), [
    "ig_profiles", "ig_posts", "meta_ads", "google_ads", "ai_answers", "ig_tagged", "creators", "website",
    "serp", "trends", "ig_hashtag", "prospects",
  ]);
  const tables = Object.fromEntries(upserts.map((u) => [u.table, u]));
  assert.equal(tables.ig_profile_snapshots.onConflict, "brand_id,captured_at");
  assert.equal(tables.ig_posts.rows.length, 4);
  // posts ran after profiles: follower counts carried over
  const ybPost = tables.ig_posts.rows.find((p) => p.shortcode === "DgxI72NIrsO")!;
  assert.equal(ybPost.followers_at_capture, 184908);
  assert.match(String(ybPost.image_path), /^https:\/\/sb\.example\/media\/yogabar\/ig_posts\/DgxI72NIrsO\.jpg$/);
  assert.ok(upserts.every((u) => u.rows.every((row) => !/cdninstagram|fbcdn/.test(String(row.image_path ?? "")))));
  const failedImg = tables.meta_ads.rows.find((m) => m.ad_archive_id === "25162329396779019")!;
  assert.equal(failedImg.image_path, null, "failed download leaves no image");
  assert.match(r.sources.find((s) => s.source === "meta_ads")!.error!, /1 of \d+ images not saved/);
  // web snapshot keeps the products-by-year split (jsonb column)
  assert.ok("products_by_year" in tables.web_snapshots.rows[0]);
  assert.equal(tables.web_snapshots.rows.length, demo.brands.filter((b) => b.website || b.domain).length);
  // creators: tagged owners minus fresh ones (justjigs_ updated 11 days ago)
  const cr = calls.find(
    (c) => c.actorId === "apify~instagram-profile-scraper" && !(c.input.usernames as string[]).includes(demo.brands[0].ig_handle!) && !isProspectCall(c.input),
  )!;
  const names = cr.input.usernames as string[];
  assert.ok(!names.includes("justjigs_"));
  assert.ok(names.includes("fitxjayant_"), "stale (>30 days) creator refreshed");
  assert.equal(names.length, 3);
  // SEO: one actor run fills several tables
  assert.equal(tables.serp_queries.rows.length, 2);
  assert.ok(tables.serp_results.rows.length >= 10);
  assert.equal(tables.serp_results.onConflict, "client_id,keyword,position,fetched_at");
  assert.equal(tables.trend_series.rows.length, 2);
  assert.ok(tables.trend_regions.rows.length > 0 && tables.trend_queries.rows.length > 0);
  assert.equal(tables.serp_queries.rows[0].fetched_at, NOW.toISOString());
  // hashtag reels are not stored; their owners (minus tracked/known) are profiled as prospects
  assert.ok(!upserts.some((u) => u.table === ""));
  const pc = calls.find((c) => isProspectCall(c.input))!;
  assert.ok(!(pc.input.usernames as string[]).includes("justjigs_"));
  assert.equal(tables.prospects.onConflict, "client_id,username");
  assert.deepEqual(tables.prospects.rows.map((p) => p.username), ["fitoorfitnessbyprakhar"]);
  const pro = tables.prospects.rows[0] as { pic_path: string; surfaced_post: { thumb_path: string }; recent_posts: { thumb_path: string | null }[] };
  assert.equal(pro.pic_path, "https://sb.example/media/yogabar/prospects/fitoorfitnessbyprakhar_pic.jpg");
  assert.match(pro.surfaced_post.thumb_path, /\/prospects\/fitoorfitnessbyprakhar_reel\.jpg$/);
  assert.equal(pro.recent_posts.filter((x) => x.thumb_path).length, 3);
  assert.ok(!/cdninstagram|fbcdn/.test(JSON.stringify(tables.prospects.rows)));
  // spend caps reach Apify
  for (const id of ["apify~google-search-scraper", "apify~google-trends-scraper", "apify~instagram-hashtag-scraper"]) {
    const c = calls.find((x) => x.actorId === id)!;
    assert.ok(Number(c.opts?.maxTotalChargeUsd) > 0, id);
  }
  assert.ok(Number(pc.opts?.maxTotalChargeUsd) > 0);
  // runs
  assert.equal(runs.size, 12);
  for (const run of runs.values()) assert.equal(run.result?.status, "succeeded", run.source);
  const pr = [...runs.values()].find((x) => x.source === "ig_profiles")!.result!;
  assert.equal(pr.items, 2);
  assert.equal(pr.cost_usd, 0.01);
  assert.match(String(pr.apify_run_id), /^apify-/);
  assert.equal(r.cost_usd, 0.11);
});

test("refreshClient: prospects need ig_hashtag in the same refresh; known creators are not prospected", async () => {
  const { store } = fakeStore();
  const r = await refreshClient(demo.client.slug, { store, apify: fakeApify().apify, media: null, now: () => NOW, log: () => {}, sources: ["prospects"] });
  assert.equal(r.sources[0].status, "skipped");
  assert.match(r.sources[0].error!, /ig_hashtag/);

  const s2 = fakeStore({ getCreatorsUpdatedAt: async () => ({ fitoorfitnessbyprakhar: "2026-12-01T00:00:00Z" }) });
  const fa = fakeApify();
  await refreshClient(demo.client.slug, { store: s2.store, apify: fa.apify, media: null, now: () => NOW, log: () => {}, sources: ["ig_hashtag", "prospects"] });
  const pc = fa.calls.find((c) => c.actorId === "apify~instagram-profile-scraper")!;
  assert.ok(!(pc.input.usernames as string[]).includes("fitoorfitnessbyprakhar"), "already a stored creator");
  assert.ok((pc.input.usernames as string[]).length > 0);
});

test("refreshClient: one failed source is recorded, others continue; no token", async () => {
  const { store, runs } = fakeStore();
  const { apify } = fakeApify(["curious_coder~facebook-ads-library-scraper"]);
  const r = await refreshClient(demo.client.slug, { store, apify, media: null, web, now: () => NOW, log: () => {}, sources: ["meta_ads", "google_ads"] });
  assert.equal(r.ok, false);
  const meta = r.sources.find((s) => s.source === "meta_ads")!;
  assert.equal(meta.status, "failed");
  assert.match(meta.error!, /boom/);
  assert.equal(r.sources.find((s) => s.source === "google_ads")!.status, "succeeded");
  assert.equal([...runs.values()].find((x) => x.source === "meta_ads")!.result!.status, "failed");

  const s2 = fakeStore();
  const r2 = await refreshClient(demo.client.slug, { store: s2.store, apify: null, media: null, now: () => NOW, log: () => {}, sources: ["ai_answers"] });
  assert.equal(r2.sources[0].status, "failed");
  assert.match(r2.sources[0].error!, /APIFY_TOKEN/);
});

test("refreshClient: never throws (store errors, unknown client, creators cap)", async () => {
  const { store } = fakeStore({
    async upsertRows() {
      throw new Error("db down");
    },
  });
  const r = await refreshClient(demo.client.slug, { store, apify: fakeApify().apify, media: null, now: () => NOW, log: () => {}, sources: ["ig_tagged"] });
  assert.equal(r.sources[0].status, "failed");
  assert.match(r.sources[0].error!, /db down/);

  const missing = await refreshClient("nope", { store, apify: null, media: null, log: () => {} });
  assert.match(missing.error!, /not found/);

  const s3 = fakeStore({ getTaggedOwners: async () => Array.from({ length: 150 }, (_, i) => `u${i}`), getCreatorsUpdatedAt: async () => ({}) });
  const fa = fakeApify();
  await refreshClient(demo.client.slug, { store: s3.store, apify: fa.apify, media: null, now: () => NOW, log: () => {}, sources: ["creators"] });
  assert.equal((fa.calls[0].input.usernames as string[]).length, 100, "max 100 creators per run");
});

test("refreshAllClients: active clients only, time budget", async () => {
  const { store } = fakeStore();
  const r = await refreshAllClients({ store, apify: null, media: null, log: () => {}, sources: ["ai_answers"] });
  assert.equal(r.error, null);
  assert.deepEqual(r.clients.map((c) => c.slug), [demo.client.slug]);
  let t = 0;
  const r2 = await refreshAllClients({ store, apify: null, media: null, log: () => {}, sources: ["ai_answers"], budgetMs: 10, clock: () => (t += 100) });
  assert.deepEqual(r2.skipped, [demo.client.slug]);
});
