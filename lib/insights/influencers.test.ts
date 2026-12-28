import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildInfluencers } from "./influencers";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8"));
const out = buildInfluencers(dataset) as unknown as Record<string, unknown>;

for (const key of ["inflRows", "inflIns", "inflStats", "creators", "shared", "recruit", "legCat", "legTier"]) {
  test(`influencers: ${key} matches golden`, () => {
    assert.deepStrictEqual(out[key], golden[key]);
  });
}

test("influencers: no tagged posts yields empty sections", () => {
  const empty = buildInfluencers({ ...dataset, taggedPosts: [], creators: [] });
  assert.deepStrictEqual(empty.inflRows, []);
  assert.deepStrictEqual(empty.creators, []);
  assert.equal(empty.inflStats.posts, 0);
});
