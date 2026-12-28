import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { assertDataset } from "./demo-store";

const root = process.cwd();
const ds = JSON.parse(readFileSync(join(root, "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

test("demo dataset: web/ads arrays are present and valid", () => {
  assertDataset(ds);
  assert.ok(ds.googleAdCreatives.length > 0);
  assert.ok(ds.pageSpeed.length > 0);
  assert.ok(ds.siteShots.length > 0);
  assert.ok(ds.siteAudits.length > 0);
});

test("demo dataset: every image path is a local /demo/ file", () => {
  const paths = [
    ...ds.googleAdCreatives.map((r) => r.image_path),
    ...ds.siteShots.flatMap((r) => [r.fold_path, r.full_path]),
  ].filter((p): p is string => p != null);
  assert.ok(paths.length > 0);
  for (const p of paths) {
    assert.match(p, /^\/demo\//);
    assert.ok(existsSync(join(root, "public", p)), `missing ${p}`);
  }
});

test("demo dataset: blocked shots and audits carry no measurements", () => {
  for (const s of ds.siteShots.filter((r) => r.blocked)) assert.equal(s.fold_path ?? s.full_path, null);
  for (const a of ds.siteAudits.filter((r) => r.blocked)) {
    assert.equal(a.title_len, null);
    assert.deepEqual(a.jsonld_types, []);
  }
  for (const r of ds.googleAdCreatives) assert.ok(r.platforms.length > 0);
});
