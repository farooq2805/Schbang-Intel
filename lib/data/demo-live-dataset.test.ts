import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { createDemoStore } from "./demo-store";

// The served demo dataset (data/demo/yogabar/dataset.json) is refreshed from new
// captures (scripts/build-demo-refresh.ts); numbers change with each one, so this
// checks only what must hold for any capture. Number checks use the frozen fixture.
const ROOT = process.cwd();
const live = createDemoStore({ root: path.join(ROOT, "data", "demo") });
const fixture = createDemoStore({ root: path.join(ROOT, "data", "demo", "yogabar") });

function imagePaths(d: Dataset): string[] {
  return [
    ...d.brands.map((b) => b.logo_path),
    ...d.igPosts.map((p) => p.image_path),
    ...d.igWeekPosts.map((p) => p.image_path),
    ...d.igStories.map((s) => s.image_path),
    ...d.metaAds.map((a) => a.image_path),
    ...d.googleAds.map((a) => a.image_path),
    ...d.googleAdCreatives.map((a) => a.image_path),
    ...d.siteShots.flatMap((s) => [s.fold_path, s.full_path]),
    ...d.shelf.map((s) => s.image_path),
    ...d.prospects.flatMap((p) => [p.pic_path, p.surfaced_post?.thumb_path, ...p.recent_posts.map((x) => x.thumb_path)]),
    ...d.taggedPosts.map((t) => t.image_path),
    ...d.creators.map((c) => c.pic_path),
  ].filter((p): p is string => Boolean(p));
}

test("live demo dataset: loads, same client and brands as the fixture, not older than it", async () => {
  const d = (await live.getDataset("yogabar"))!;
  const f = (await fixture.getDataset("fixture-2026-12-21"))!;
  assert.ok(d && f);
  assert.equal(d.client.id, f.client.id);
  assert.deepEqual(d.brands.map((b) => b.id), f.brands.map((b) => b.id));
  assert.ok(d.asOf >= f.asOf, `asOf ${d.asOf} is before the fixture's ${f.asOf}`);
  assert.equal(d.brands.filter((b) => b.is_client).length, 1);
});

test("live demo dataset: no row is dated after asOf", async () => {
  const d = (await live.getDataset("yogabar"))!;
  const stamps = [
    ...d.igProfiles.map((r) => r.captured_at),
    ...d.igPosts.map((r) => r.captured_at),
    ...d.metaAds.map((r) => r.captured_at),
    ...d.aiAnswers.map((r) => r.captured_at),
    ...d.taggedPosts.map((r) => r.captured_at),
    ...d.serpQueries.map((r) => r.fetched_at),
    ...d.trendSeries.map((r) => r.fetched_at),
    ...d.prospects.map((r) => r.fetched_at),
    ...d.igWeekPosts.map((r) => r.captured_at),
  ];
  for (const s of stamps) assert.ok(s.slice(0, 10) <= d.asOf, `${s} after asOf ${d.asOf}`);
});

test("live demo dataset: every image path is a local /demo/ file, no CDN URLs", async () => {
  const d = (await live.getDataset("yogabar"))!;
  const paths = imagePaths(d);
  assert.ok(paths.length > 0);
  for (const p of paths) {
    assert.match(p, /^\/demo\/yogabar\//);
    assert.ok(existsSync(path.join(ROOT, "public", p)), `missing ${p}`);
  }
  const cdn = JSON.stringify(d).match(/https?:\/\/[^"]*(cdninstagram|fbcdn|googlesyndication)[^"]*/);
  assert.equal(cdn, null, "no expiring CDN URLs");
});

test("live demo dataset: every Meta and Google creative with an image carries its image_hash", async () => {
  const d = (await live.getDataset("yogabar"))!;
  for (const r of [...d.metaAds, ...d.googleAdCreatives]) {
    if (!r.image_path) continue;
    assert.match(String(r.image_hash ?? ""), /^[0-9a-f]{40}$/, `${"ad_archive_id" in r ? r.ad_archive_id : r.creative_id}: image_hash`);
  }
});
