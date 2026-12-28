import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";

const root = process.cwd();
const ds = JSON.parse(readFileSync(join(root, "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const ids = new Set(ds.brands.map((b) => b.id));

test("week dataset: keyword volumes are present, grouped and brand terms map to tracked brands", () => {
  assert.ok(ds.keywordVolumes.length > 0);
  for (const k of ds.keywordVolumes) {
    assert.equal(k.keyword, k.keyword.toLowerCase());
    if (k.group === "brand") assert.ok(k.brand_id && ids.has(k.brand_id), k.keyword);
    if (k.brand_id) assert.ok(ids.has(k.brand_id));
    for (const m of k.monthly) assert.match(m.month, /^\d{4}-\d{2}$/);
  }
  for (const s of ds.client.seo_keywords ?? []) assert.ok(ds.keywordVolumes.some((k) => k.keyword === s && k.group === "seed"), s);
});

test("week dataset: posts and stories use local images and known brands", () => {
  assert.ok(ds.igWeekPosts.length > 0 && ds.igStories.length > 0);
  for (const r of [...ds.igWeekPosts, ...ds.igStories]) {
    assert.ok(ids.has(r.brand_id));
    if (r.image_path) {
      assert.match(r.image_path, /^\/demo\//);
      assert.ok(existsSync(join(root, "public", r.image_path)), r.image_path);
    }
  }
  for (const p of ds.igWeekPosts) {
    if (p.format !== "reel") assert.equal(p.plays, null);
    assert.ok(p.likes === null || p.likes >= 0);
  }
  assert.ok(!JSON.stringify([ds.igWeekPosts, ds.igStories]).match(/"image_path":"https?:/));
});
