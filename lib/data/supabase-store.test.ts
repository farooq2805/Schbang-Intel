import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseStore, emptyNotes } from "./supabase-store";

/**
 * Tiny in-memory fake of the supabase-js query builder: from / select / eq /
 * in / order / range / upsert / update. Enforces the 1000-row page cap so the
 * store's paging is exercised. No network.
 */
type Row = Record<string, unknown>;
const CAP = 1000;

function fakeDb(tables: Record<string, Row[]>, pk: Record<string, string[]>) {
  const calls: { table: string; op: string; range?: [number, number] }[] = [];
  const db = {
    from(table: string) {
      tables[table] ??= [];
      const filters: ((r: Row) => boolean)[] = [];
      const orders: { col: string; asc: boolean }[] = [];
      let cols: string[] | null = null;
      let rng: [number, number] | null = null;
      let op: "select" | "update" = "select";
      let patch: Row = {};

      const run = () => {
        if (op === "update") {
          for (const r of tables[table]) if (filters.every((f) => f(r))) Object.assign(r, patch);
          calls.push({ table, op });
          return { data: null, error: null };
        }
        let rows = tables[table].filter((r) => filters.every((f) => f(r)));
        rows = [...rows].sort((a, b) => {
          for (const o of orders) {
            const x = a[o.col] as string | number;
            const y = b[o.col] as string | number;
            if (x < y) return o.asc ? -1 : 1;
            if (x > y) return o.asc ? 1 : -1;
          }
          return 0;
        });
        const [from, to] = rng ?? [0, CAP - 1];
        rows = rows.slice(from, Math.min(to + 1, from + CAP));
        calls.push({ table, op, range: rng ?? undefined });
        const data = rows.map((r) =>
          cols ? Object.fromEntries(cols.map((c) => [c, r[c]])) : structuredClone(r),
        );
        return { data, error: null };
      };

      const q = {
        select(c = "*") {
          cols = c === "*" ? null : c.split(",").map((s) => s.trim());
          return q;
        },
        eq(col: string, v: unknown) {
          filters.push((r) => r[col] === v);
          return q;
        },
        in(col: string, vs: unknown[]) {
          filters.push((r) => vs.includes(r[col]));
          return q;
        },
        order(col: string, o?: { ascending?: boolean }) {
          orders.push({ col, asc: o?.ascending !== false });
          return q;
        },
        range(a: number, b: number) {
          rng = [a, b];
          return q;
        },
        update(p: Row) {
          op = "update";
          patch = p;
          return q;
        },
        upsert(rows: Row[], o: { onConflict: string }) {
          const keys = o.onConflict.split(",");
          for (const row of rows) {
            const hit = tables[table].find((r) => keys.every((k) => r[k] === row[k]));
            if (hit) Object.assign(hit, row);
            else {
              const fresh: Row = { ...row };
              for (const k of pk[table] ?? []) fresh[k] ??= `gen-${tables[table].length + 1}`;
              tables[table].push(fresh);
            }
          }
          calls.push({ table, op: "upsert" });
          return Promise.resolve({ data: null, error: null });
        },
        then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) {
          return Promise.resolve(run()).then(res, rej);
        },
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, calls, tables };
}

function seed() {
  const client = {
    id: "c1",
    slug: "acme",
    name: "Acme",
    share_token: "tok",
    brand_colors: { primary: "#111111", accent: "#222222" },
    ai_questions: ["best bar?"],
    ai_engines: ["chatgpt"],
    country: "IN",
    active: true,
    created_at: "2026-12-01 00:00:00+00",
    updated_at: "2026-12-01 00:00:00+00",
  };
  const brand = (id: string, name: string, sort: number, is_client = false) => ({
    id, client_id: "c1", name, short: name, is_client, sort, ig_handle: name.toLowerCase(),
    website: null, domain: null, meta_page_name: null, meta_page_id: null, aliases: [], logo_path: null,
  });
  const posts: Row[] = [];
  for (let i = 0; i < 2500; i++) {
    posts.push({
      shortcode: `p${String(i).padStart(5, "0")}`, brand_id: i % 2 ? "b1" : "b2", type: "Video", caption: "",
      posted_at: "2026-12-10T10:00:00+00:00", likes: "12", comments: 3, plays: null, duration_s: null, url: "u",
      image_path: "/x.jpg", owner_username: "o", hashtags: ["a"], mentions: [], music: null, child_count: 0,
      latest_comments: JSON.stringify([{ text: "hi", owner: "z" }]), pinned: false, followers_at_capture: 100,
      captured_at: "2026-12-20T05:00:00+00:00",
    });
  }
  const tables: Record<string, Row[]> = {
    clients: [client, { ...client, id: "c2", slug: "other", name: "Beta" }],
    brands: [brand("b2", "Rival", 1), brand("b1", "Acme", 0, true), { ...brand("bx", "Elsewhere", 0), client_id: "c2" }],
    ig_profile_snapshots: [
      { brand_id: "b1", captured_at: "2026-12-01T00:00:00Z", followers: 10, posts_count: 1, sample_n: 1, median_eng: 1, er: 1, video_share: 0, posts_per_week: 1, first_post_date: "2026-11-01", last_post_date: "2026-11-30" },
      { brand_id: "b1", captured_at: "2026-12-21T09:00:00Z", followers: "20", posts_count: 2, sample_n: 12, median_eng: 5, er: "0.069", video_share: 83, posts_per_week: 2.5, first_post_date: "2026-11-02", last_post_date: "2026-12-20" },
      { brand_id: "b2", captured_at: "2026-12-15T00:00:00Z", followers: 30, posts_count: 3, sample_n: 12, median_eng: 2, er: 1, video_share: 50, posts_per_week: 1, first_post_date: "2026-11-01", last_post_date: "2026-12-14" },
      { brand_id: "bx", captured_at: "2027-01-01T00:00:00Z", followers: 1, posts_count: 1, sample_n: 1, median_eng: 1, er: 1, video_share: 0, posts_per_week: 1, first_post_date: "2026-11-01", last_post_date: "2026-11-30" },
    ],
    web_snapshots: [
      { brand_id: "b1", captured_at: "2026-12-01T00:00:00Z", url: "old", html_kb: 1, script_tags: 1, image_tags: 1, response_ms: 1, martech: [], products_count: null },
      { brand_id: "b1", captured_at: "2026-12-19T00:00:00Z", url: "new", html_kb: 2, script_tags: 2, image_tags: 2, response_ms: 2, martech: [{ name: "GA4", role: "analytics" }], products_count: 40 },
    ],
    ig_posts: posts,
    meta_ads: [{ ad_archive_id: "m1", brand_id: "b2", page_name: "Rival", title: "", body: "", display_format: "IMAGE", cta_text: null, link_url: null, start_date: "2026-12-01", end_date: null, is_active: true, platforms: ["Facebook"], image_path: null, library_url: "l", page_total_active: 7, page_total_capped: false, captured_at: "2026-12-21T12:30:00+00:00" }],
    google_ads: [],
    ai_answers: [{ id: "a1", client_id: "c1", question: "best bar?", engine: "chatgpt", engine_label: "ChatGPT", answer_md: "x", client_mentioned: true, client_position: 1, client_cited: false, brands_named: ["Acme"], others_named: [], cited_domains: [], captured_at: "2026-12-18T00:00:00Z" }],
    tagged_posts: [
      { id: "t1", brand_id: "b1", short_code: "s", owner_username: "creator_a", product_type: "clips", posted_at: "2026-12-01T00:00:00Z", plays: 100, likes: 5, paid_partnership: true, caption: "", url: "u", captured_at: "2026-12-20T00:00:00Z" },
      { id: "t2", brand_id: "b2", short_code: "s2", owner_username: "creator_a", product_type: "feed", posted_at: "2026-12-02T00:00:00Z", plays: 0, likes: -1, paid_partnership: false, caption: "", url: "u", captured_at: "2026-12-20T00:00:00Z" },
    ],
    creators: [
      { username: "creator_a", full_name: "A", followers: 5000, biography: "", business_category: null, verified: false, updated_at: "2026-12-20T00:00:00Z" },
      { username: "unrelated", full_name: "U", followers: 1, biography: "", business_category: null, verified: false, updated_at: "2026-12-20T00:00:00Z" },
    ],
    runs: [],
    client_notes: [],
  };
  return fakeDb(tables, { runs: ["id"], clients: ["id"] });
}

test("listClients returns id/slug/name/active ordered by name", async () => {
  const { db } = seed();
  const list = await createSupabaseStore(db).listClients();
  assert.deepEqual(list, [
    { id: "c1", slug: "acme", name: "Acme", active: true },
    { id: "c2", slug: "other", name: "Beta", active: true },
  ]);
});

test("getDataset returns null for an unknown slug", async () => {
  const { db } = seed();
  assert.equal(await createSupabaseStore(db).getDataset("nope"), null);
});

test("getDataset loads, pages, maps and picks latest snapshots", async () => {
  const { db, calls } = seed();
  const ds = (await createSupabaseStore(db).getDataset("acme"))!;
  assert.ok(ds);
  assert.equal(ds.client.created_at, "2026-12-01T00:00:00.000Z");
  assert.deepEqual(ds.client.brand_colors, { primary: "#111111", accent: "#222222" });
  assert.equal("updated_at" in ds.client, false);
  assert.deepEqual(ds.brands.map((b) => b.id), ["b1", "b2"]);

  // paging: 2500 posts over 3 requests
  assert.equal(ds.igPosts.length, 2500);
  assert.equal(calls.filter((c) => c.table === "ig_posts").length, 3);
  assert.equal(new Set(ds.igPosts.map((p) => p.shortcode)).size, 2500);
  const p = ds.igPosts[0];
  assert.equal(p.likes, 12);
  assert.deepEqual(p.latest_comments, [{ text: "hi", owner: "z" }]);
  assert.equal(p.posted_at, "2026-12-10T10:00:00.000Z");

  // latest snapshot per brand only, other clients' brands excluded
  assert.equal(ds.igProfiles.length, 2);
  const b1 = ds.igProfiles.find((s) => s.brand_id === "b1")!;
  assert.equal(b1.followers, 20);
  assert.equal(b1.er, 0.069);
  assert.equal(ds.web.length, 1);
  assert.equal(ds.web[0].url, "new");
  assert.deepEqual(ds.web[0].martech, [{ name: "GA4", role: "analytics" }]);

  assert.equal(ds.metaAds[0].page_total_active, 7);
  assert.equal(ds.aiAnswers[0].client_position, 1);
  assert.equal(ds.taggedPosts.length, 2);
  assert.deepEqual(ds.creators.map((c) => c.username), ["creator_a"]);

  // newest captured_at across sources (meta ad, 21 Dec 12:30), not other clients' data
  assert.equal(ds.asOf, "2026-12-21");
  assert.deepEqual(ds.notes, emptyNotes());
  assert.deepEqual(ds.runs, []);
});

test("notes round trip, merged over defaults", async () => {
  const { db, tables } = seed();
  const store = createSupabaseStore(db);
  assert.deepEqual(await store.getNotes("c1"), emptyNotes());
  const notes = { ...emptyNotes(), sources: "RoC filings", plan: [] };
  await store.saveNotes("c1", notes, "analyst@schbang");
  assert.equal(tables.client_notes[0].updated_by, "analyst@schbang");
  assert.deepEqual(await store.getNotes("c1"), notes);
  tables.client_notes[0].notes = { sources: "partial" };
  const merged = await store.getNotes("c1");
  assert.equal(merged.sources, "partial");
  assert.deepEqual(merged.headline, emptyNotes().headline);
});

test("runs: start, finish, list newest first", async () => {
  const { db } = seed();
  const store = createSupabaseStore(db);
  const r1 = await store.startRun("c1", "ig_posts", "apify-1");
  assert.equal(r1.status, "running");
  await new Promise((r) => setTimeout(r, 5));
  const r2 = await store.startRun("c1", "meta_ads");
  await store.finishRun(r1.id, { status: "succeeded", items: 42, cost_usd: 0.31 });
  await store.finishRun(r2.id, { status: "failed", error: "boom" });
  const runs = await store.listRuns("c1", 10);
  assert.deepEqual(runs.map((r) => r.id), [r2.id, r1.id]);
  assert.equal(runs[1].items, 42);
  assert.equal(runs[1].cost_usd, 0.31);
  assert.ok(runs[1].finished_at);
  assert.equal(runs[0].error, "boom");
  assert.equal((await store.listRuns("c1", 1)).length, 1);
});

test("upsertClient and upsertBrands keep ids stable by slug / name", async () => {
  const { db, tables } = seed();
  const store = createSupabaseStore(db);
  const c = await store.upsertClient({ slug: "acme", name: "Acme Foods" });
  assert.equal(c.id, "c1");
  assert.equal(c.name, "Acme Foods");
  assert.equal(c.share_token, "tok");
  const fresh = await store.upsertClient({ slug: "new", name: "New Co", active: true });
  assert.ok(fresh.id);

  const brands = await store.upsertBrands("c1", [
    { name: "Acme", short: "Acme", is_client: true, sort: 0 },
    { name: "Third", short: "Third", sort: 2 },
  ]);
  assert.equal(brands.find((b) => b.name === "Acme")!.id, "b1");
  assert.ok(brands.find((b) => b.name === "Third")!.id);
  assert.equal(tables.brands.filter((b) => b.client_id === "c1").length, 3);
});

test("upsertRows chunks writes and rejects unknown tables", async () => {
  const { db, calls, tables } = seed();
  const store = createSupabaseStore(db);
  const rows = Array.from({ length: 1200 }, (_, i) => ({ username: `u${i}`, followers: i }));
  await store.upsertRows("creators", rows, "username");
  assert.equal(calls.filter((c) => c.op === "upsert").length, 3);
  assert.equal(tables.creators.length, 1202);
  await assert.rejects(store.upsertRows("pg_user", rows, "x"), /unknown table/);
});

test("getDataset: SEO rows keep the newest capture per keyword / term; prospects mapped; defaults []", async () => {
  const empty = seed();
  const ds0 = (await createSupabaseStore(empty.db).getDataset("acme"))!;
  for (const k of ["serpQueries", "serpResults", "trendSeries", "trendRegions", "trendQueries", "prospects"] as const) {
    assert.deepEqual(ds0[k], [], k);
  }
  assert.deepEqual(ds0.client.seo_keywords, []);
  assert.deepEqual(ds0.client.discovery_hashtags, []);

  const { db, tables } = seed();
  tables.clients[0].seo_keywords = JSON.stringify(["oats"]);
  tables.clients[0].discovery_hashtags = ["fitfoodindia"];
  const OLD = "2026-12-01 00:00:00+00";
  const NEW = "2026-12-22T00:00:00+00:00";
  tables.serp_queries = [
    { client_id: "c1", keyword: "oats", country: "IN", people_also_ask: ["Old?"], related_searches: [], total_results: null, ai_overview: null, fetched_at: OLD },
    { client_id: "c1", keyword: "oats", country: "IN", people_also_ask: JSON.stringify(["Are oats healthy?"]), related_searches: ["rolled oats"], total_results: "1200", ai_overview: "Oats are…", fetched_at: NEW },
    { client_id: "c2", keyword: "oats", country: "IN", people_also_ask: [], related_searches: [], total_results: null, ai_overview: null, fetched_at: NEW },
  ];
  tables.serp_results = [
    { client_id: "c1", keyword: "oats", position: 1, url: "https://old.example/", domain: "old.example", title: "", snippet: "", fetched_at: OLD },
    { client_id: "c1", keyword: "oats", position: 1, url: "https://www.amazon.in/x", domain: "amazon.in", title: "Oats", snippet: "s", fetched_at: NEW },
    { client_id: "c1", keyword: "oats", position: "2", url: "https://acme.example/", domain: "acme.example", title: "Acme oats", snippet: "", fetched_at: NEW },
  ];
  tables.trend_series = [
    {
      client_id: "c1", term: "acme,rival", terms: ["acme", "rival"], is_comparison: true, brand_ids: ["b1", null], geo: "IN", time_range: "past 12 months",
      points: JSON.stringify([{ date: "2026-12-20", label: "Dec 20 – 26, 2026", values: ["4", 7], partial: true }]), averages: [3, 6], fetched_at: NEW,
    },
  ];
  tables.trend_regions = [{ client_id: "c1", term: "acme,rival", region: "Delhi", geo_code: "IN-DL", values: [100, 50], fetched_at: NEW }];
  tables.trend_queries = [{ client_id: "c1", term: "acme,rival", kind: "rising", rank: 1, query: "acme bar", value: 71100, formatted: "Breakout", fetched_at: NEW }];
  tables.prospects = [
    {
      client_id: "c1", username: "cook", full_name: "Cook", bio: "Recipes", followers: "12000", following: 10, posts_count: 300, verified: false, is_business: "true",
      category: "Digital creator", external_url: null, profile_url: "https://www.instagram.com/cook/", pic_path: "/m/cook_pic.jpg", discovered_via: ["fitfoodindia"],
      surfaced_post: JSON.stringify({ url: "u", shortcode: "s", hashtag: "fitfoodindia", thumb_path: null, plays: 900, likes: 50, comments: 2, caption: "c", timestamp: "2026-12-10T00:00:00Z" }),
      recent_posts: [{ url: "u2", shortcode: "s2", thumb_path: "/m/cook_post0.jpg", type: "Video", likes: -1, comments: 3, plays: null, caption: "", timestamp: "2026-12-11T00:00:00Z", mentions: ["rival"], hashtags: [], paid_partnership: false }],
      fetched_at: NEW, updated_at: NEW,
    },
    { ...{ client_id: "c2", username: "other" }, followers: 1, fetched_at: NEW },
  ];
  const ds = (await createSupabaseStore(db).getDataset("acme"))!;
  assert.deepEqual(ds.client.seo_keywords, ["oats"]);
  assert.deepEqual(ds.client.discovery_hashtags, ["fitfoodindia"]);
  assert.equal(ds.serpQueries.length, 1);
  assert.deepEqual(ds.serpQueries[0].people_also_ask, ["Are oats healthy?"]);
  assert.equal(ds.serpQueries[0].total_results, 1200);
  assert.equal(ds.serpQueries[0].fetched_at, "2026-12-22T00:00:00.000Z");
  assert.deepEqual(ds.serpResults.map((r) => [r.position, r.domain]), [[1, "amazon.in"], [2, "acme.example"]]);
  assert.deepEqual(ds.trendSeries[0].brand_ids, ["b1", null]);
  assert.deepEqual(ds.trendSeries[0].points, [{ date: "2026-12-20", label: "Dec 20 – 26, 2026", values: [4, 7], partial: true }]);
  assert.deepEqual(ds.trendRegions[0].values, [100, 50]);
  assert.equal(ds.trendQueries[0].kind, "rising");
  assert.equal(ds.trendQueries[0].formatted, "Breakout");
  assert.equal(ds.prospects.length, 1);
  const p = ds.prospects[0];
  assert.equal(p.followers, 12000);
  assert.equal(p.is_business, true);
  assert.equal("updated_at" in p, false);
  assert.equal(p.surfaced_post?.plays, 900);
  assert.equal(p.recent_posts[0].likes, -1);
  assert.equal(p.recent_posts[0].timestamp, "2026-12-11T00:00:00.000Z");
});
