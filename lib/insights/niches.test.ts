import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { MIN_CREATORS, buildNiches, candidates, nichesOf } from "./niches";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

test("niche rule: bio hits weigh 3, caption posts weigh 1", () => {
  assert.deepEqual(nichesOf({ profile: "Marathon runner", posts: [] }), ["endurance"]);
  assert.deepEqual(nichesOf({ profile: "", posts: ["my yoga flow", "more yoga"] }), []);
  assert.deepEqual(nichesOf({ profile: "", posts: ["yoga", "yoga today", "yoga again"] }), ["yoga"]);
});

test("niches are data-backed, ranked by opportunity, with bounded scores", () => {
  const v = buildNiches(demo);
  assert.equal(v.empty, false);
  assert.equal(v.pool, candidates(demo).length);
  for (let i = 0; i < v.niches.length; i++) {
    const n = v.niches[i];
    assert.ok(n.creators >= MIN_CREATORS);
    assert.ok(n.fit >= 0 && n.fit <= 100);
    assert.ok(n.opportunity <= n.fit);
    assert.ok(n.saturation >= 0 && n.saturation <= 100);
    assert.ok(n.examples.length > 0 && n.examples.length <= 3);
    for (const e of n.examples) if (e.pic) assert.ok(e.pic.startsWith("/demo/"));
    for (const r of n.rivals) assert.equal(r.me, false);
    if (i) assert.ok(v.niches[i - 1].opportunity >= n.opportunity);
  }
  assert.match(v.formula, /Opportunity/);
});
