import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildAttention, largestRemainder } from "./attention";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));
const v = buildAttention(ds);
const ch = (k: string) => v.channels.find((c) => c.k === k)!;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

test("largestRemainder sums to 100 (99 when a tie cannot split), equal values equal %, 0 for empty", () => {
  assert.deepStrictEqual(largestRemainder([1, 1, 1]), [33, 33, 33]);
  assert.deepStrictEqual(largestRemainder([1, 0, 1, 1]), [33, 0, 33, 33]);
  assert.deepStrictEqual(largestRemainder([2, 1, 1]), [50, 25, 25]);
  assert.deepStrictEqual(largestRemainder([0, 0]), [0, 0]);
  assert.equal(sum(largestRemainder([19, 30, 30, 21, 0])), 100);
});

test("every channel: one cell per brand, client first, shares sum to 100", () => {
  assert.equal(v.empty, false);
  assert.deepStrictEqual(v.channels.map((c) => c.k), ["gsearch", "youtube", "shopping", "meta", "organic", "instagram", "ai"]);
  for (const c of v.channels) {
    assert.equal(c.shares.length, ds.brands.length, c.k);
    assert.equal(c.shares[0].me, true, c.k);
    assert.equal(c.shares[0].color, ds.client.brand_colors.primary);
    const total = sum(c.shares.map((s) => s.pct));
    assert.ok(c.empty ? total === 0 : total >= 99 && total <= 100, c.k);
    for (const a of c.shares) for (const b of c.shares) if (a.n === b.n) assert.equal(a.pct, b.pct, c.k);
    assert.equal(c.total, sum(c.shares.map((s) => s.n)), c.k);
  }
});

test("Google channels count ads seen under each platform filter (capped sample)", () => {
  const n = (k: string) => ch(k).shares.map((s) => s.n);
  assert.deepStrictEqual(n("gsearch"), [19, 30, 30, 21, 0]);
  assert.deepStrictEqual(n("youtube"), [21, 30, 30, 29, 0]);
  assert.deepStrictEqual(n("shopping"), [15, 30, 30, 16, 0]);
  assert.match(ch("gsearch").note ?? "", /latest up to 30 per brand/);
  assert.equal(ch("gsearch").clientRank, 4);
  assert.ok(v.notes.some((x) => /no spend, impressions or Performance Max/.test(x)));
});

test("Meta, organic, Instagram and AI read the dataset rows", () => {
  assert.deepStrictEqual(ch("meta").shares.map((s) => s.n), [103, 754, 627, 137, 16]);
  assert.match(ch("meta").note ?? "", /lower bound/);
  assert.deepStrictEqual(ch("organic").shares.map((s) => s.n), [1, 0, 1, 1, 0]);
  assert.equal(ch("organic").clientRank, 1);
  assert.equal(ch("instagram").source, "estimate");
  assert.equal(ch("instagram").shares[0].n, Math.round(127.5 * 3.7));
  assert.deepStrictEqual(ch("ai").shares.map((s) => s.n), [15, 12, 6, 3, 4]);
});

test("blend is an equal-weight average with ranks", () => {
  assert.equal(sum(v.blended.map((b) => b.pct)), 100);
  const me = v.blended.find((b) => b.me)!;
  assert.equal(me.pct, 20);
  assert.equal(me.rank, 3);
  assert.deepStrictEqual([...v.blended].sort((a, b) => a.rank - b.rank).map((b) => b.rank), [1, 2, 3, 4, 5]);
  assert.match(v.blendedNote, /Equal-weight average of 7 channel shares/);
  assert.match(v.headline.title, /#3 of 5/);
});

test("gaps sorted by size; 2-3 prescriptive actions for the top gaps", () => {
  assert.equal(v.gaps[0].k, "instagram");
  const pts = v.gaps.map((g) => g.leaderPct - g.clientPct);
  assert.deepStrictEqual(pts, [...pts].sort((a, b) => b - a));
  assert.ok(v.gaps.every((g) => g.leaderPct > g.clientPct));
  assert.ok(v.actions.length >= 2 && v.actions.length <= 3);
  for (const a of v.actions) for (const k of ["title", "why", "do", "outcome"] as const) assert.ok(a[k].length > 0, k);
  assert.deepStrictEqual(v.actions.map((a) => a.title.split(" ")[0]), ["Post", "Ship", "Push"]);
});

test("a channel with no rows is marked empty, skipped from the blend and noted", () => {
  const v2 = buildAttention({ ...ds, aiAnswers: [], googleAdCreatives: [] });
  for (const k of ["ai", "gsearch", "youtube", "shopping"]) assert.equal(v2.channels.find((c) => c.k === k)!.empty, true);
  assert.match(v2.blendedNote, /3 channel shares/);
  assert.ok(v2.notes.some((n) => /No data yet for/.test(n)));
  assert.equal(sum(v2.blended.map((b) => b.pct)), 100);
});

test("no data at all gives an empty view", () => {
  const v3 = buildAttention({ ...ds, aiAnswers: [], googleAdCreatives: [], metaAds: [], serpResults: [], igProfiles: [] });
  assert.equal(v3.empty, true);
  assert.deepStrictEqual(v3.actions, []);
});
