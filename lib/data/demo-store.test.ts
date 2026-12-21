import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { assertDataset, createDemoStore } from "./demo-store";

const ROOT = process.cwd();
const store = createDemoStore({ root: path.join(ROOT, "data", "demo") });

test("loads the yogabar demo dataset with the expected row counts", async () => {
  const d = await store.getDataset("yogabar");
  assert.ok(d, "dataset missing");
  assert.equal(d.client.slug, "yogabar");
  assert.equal(d.client.id, "c-yogabar");
  assert.equal(d.client.share_token, "demo");
  assert.deepEqual(d.client.brand_colors, { primary: "#F8E800", accent: "#F80060", tint: "#FFFBD6", border: "#E5D600" });
  assert.equal(d.asOf, "2026-12-21");
  assert.equal(d.client.ai_questions.length, 8);
  assert.deepEqual(d.client.ai_engines, ["chatgpt", "perplexity", "gemini"]);

  const counts = Object.fromEntries(
    (["brands", "igProfiles", "igPosts", "metaAds", "googleAds", "aiAnswers", "taggedPosts", "creators", "web", "runs"] as const).map(
      (k) => [k, d[k].length],
    ),
  );
  assert.deepEqual(counts, {
    brands: 5,
    igProfiles: 5,
    igPosts: 28,
    metaAds: 93,
    googleAds: 145,
    aiAnswers: 24,
    taggedPosts: 105,
    creators: 100,
    web: 1,
    runs: 8,
  });

  const client = d.brands.filter((b) => b.is_client);
  assert.equal(client.length, 1);
  assert.equal(client[0].name, d.client.name);
  assert.equal(d.brands[0].is_client, true, "client brand sorts first");

  // images saved for the prototype's creatives
  assert.equal(d.igPosts.filter((p) => p.image_path).length, 28);
  assert.equal(d.metaAds.filter((a) => a.image_path).length, 25);
  assert.equal(d.googleAds.filter((a) => a.image_path).length, 13);
  // brand-page ads (retailer ads found by the keyword searches are kept too)
  const pages = new Set(d.brands.map((b) => b.meta_page_name));
  assert.equal(d.metaAds.filter((a) => pages.has(a.page_name)).length, 72);
  assert.equal(new Set(d.metaAds.map((a) => a.ad_archive_id)).size, 93);
  assert.equal(d.aiAnswers.filter((a) => a.client_mentioned).length, 15);
  assert.equal(new Set(d.taggedPosts.map((t) => t.owner_username)).size, 96);

  // notes
  assert.equal(d.notes.plan.length, 5);
  assert.equal(d.notes.roadmap.length, 3);
  assert.equal(Object.keys(d.notes.profiles).length, 4);
  assert.equal(Object.keys(d.notes.positioning).length, 5);
});

test("every image path in the demo dataset exists under public/", async () => {
  const d = await store.getDataset("yogabar");
  assert.ok(d);
  const paths = [
    ...d.brands.map((b) => b.logo_path),
    ...d.igPosts.map((p) => p.image_path),
    ...d.metaAds.map((a) => a.image_path),
    ...d.googleAds.map((a) => a.image_path),
  ].filter((p): p is string => Boolean(p));
  assert.ok(paths.length > 60);
  for (const p of paths) {
    assert.match(p, /^\/demo\/yogabar\/[^/]+$/);
    assert.ok(existsSync(path.join(ROOT, "public", p)), `missing ${p}`);
  }
  const cdn = JSON.stringify(d).match(/https?:\/\/[^"]*(cdninstagram|fbcdn)[^"]*/);
  assert.equal(cdn, null, "no expiring CDN URLs");
});

test("caches datasets and lists demo clients", async () => {
  const a = await store.getDataset("yogabar");
  const b = await store.getDataset("yogabar");
  assert.equal(a, b);
  const clients = await store.listClients();
  assert.ok(clients.some((c) => c.slug === "yogabar" && c.active));
});

test("unknown or unsafe slugs return null", async () => {
  assert.equal(await store.getDataset("nope"), null);
  assert.equal(await store.getDataset("../yogabar"), null);
  assert.equal(await store.getDataset(""), null);
});

test("rejects malformed datasets", async () => {
  assert.throws(() => assertDataset({}), /client/);
  const dir = mkdtempSync(path.join(tmpdir(), "demo-store-"));
  mkdirSync(path.join(dir, "bad"));
  writeFileSync(path.join(dir, "bad", "dataset.json"), JSON.stringify({ client: { id: "x", slug: "bad", name: "Bad" } }));
  await assert.rejects(createDemoStore({ root: dir }).getDataset("bad"), /must be an array/);
});
