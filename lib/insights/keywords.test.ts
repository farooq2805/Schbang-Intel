import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, KeywordVolumeRow } from "@/lib/model/rows";
import { AI_SCENARIO_DEFAULT_PCT, OPPORTUNITY_MIN, buildKeywords, clusterHeads, headFor, mergeVariants, vfmt, yoyFromMonthly } from "./keywords";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const kw = buildKeywords(dataset);

function row(p: Partial<KeywordVolumeRow> & { keyword: string }): KeywordVolumeRow {
  const months = Array.from({ length: 24 }, (_, i) => ({ month: `20${25 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, volume: p.volume ?? 0 }));
  return {
    client_id: "c",
    country: "IN",
    language: "en",
    volume: 1000,
    monthly: months,
    cpc_usd: 0.1,
    bid_low_usd: null,
    bid_high_usd: null,
    competition: "HIGH",
    competition_index: 90,
    difficulty: null,
    intent: "transactional",
    trend: "flat",
    mom_change_pct: 0,
    qoq_change_pct: null,
    yoy_change_pct: null,
    group: "category",
    brand_id: null,
    captured_at: "2026-12-22T00:00:00.000Z",
    ...p,
  };
}

test("keywords: empty dataset gives an empty view", () => {
  const v = buildKeywords({ ...dataset, keywordVolumes: [] });
  assert.equal(v.empty, true);
  assert.equal(v.rows.length, 0);
  assert.equal(v.ai.label, "Scenario, not measured");
});

test("keywords: vfmt keeps Keyword Planner buckets readable", () => {
  assert.equal(vfmt(3600), "3.6K");
  assert.equal(vfmt(40500), "40.5K");
  assert.equal(vfmt(110000), "110K");
  assert.equal(vfmt(3131070), "3.1M");
  assert.equal(vfmt(880), "880");
  assert.equal(vfmt(2000), "2K");
});

test("keywords: yoy compares the last 12 months with the 12 before", () => {
  const m = Array.from({ length: 24 }, (_, i) => ({ month: `x-${String(i).padStart(2, "0")}`, volume: i < 12 ? 100 : 150 }));
  assert.equal(yoyFromMonthly(m), 50);
  assert.equal(yoyFromMonthly(m.slice(0, 20)), null);
});

test("keywords: close variants (same series, CPC, competition) are merged", () => {
  const a = row({ keyword: "acme bar", volume: 5000 });
  const b = row({ keyword: "acmebar", volume: 5000 });
  const c = row({ keyword: "acme oats", volume: 5000, cpc_usd: 0.2 });
  const { kept, merged } = mergeVariants([a, b, c]);
  assert.deepEqual(kept.map((r) => r.keyword), ["acme bar", "acme oats"]);
  assert.deepEqual(merged, [{ keyword: "acmebar", into: "acme bar" }]);
});

test("keywords: cluster heads and assignment come from the seeds", () => {
  const heads = clusterHeads(["protein bar", "best protein bar in india", "oats", "rolled oats", "healthy snacks", "whey protein"]);
  assert.deepEqual(heads, ["protein bar", "oats", "healthy snacks", "whey protein"]);
  assert.equal(headFor("protein bar price", heads), "protein bar");
  assert.equal(headFor("protein oats", heads), "oats");
  assert.equal(headFor("keto snacks", heads), "healthy snacks"); // noun match
  assert.equal(headFor("protein powder", heads), "whey protein"); // noun match
  assert.equal(headFor("makhana", heads), null);
});

test("keywords: demo totals count non-brand keywords once", () => {
  assert.equal(kw.empty, false);
  const nonBrand = kw.rows.filter((r) => r.group !== "brand" && !r.brand);
  assert.equal(kw.total.keywords, nonBrand.length);
  assert.equal(kw.total.volume, nonBrand.reduce((a, r) => a + (r.volume ?? 0), 0));
  assert.equal(kw.seedTotal.keywords, (dataset.client.seo_keywords ?? []).length);
  // close variants are dropped from the rows
  const set = new Set(kw.rows.map((r) => r.keyword.replace(/[^a-z]/g, "")));
  assert.equal(set.size, kw.rows.length);
  assert.equal(kw.total.noData, kw.rows.filter((r) => r.volume === null).length);
  assert.ok(kw.rows.every((r, i) => i === 0 || (kw.rows[i - 1].volume ?? -1) >= (r.volume ?? -1)));
});

test("keywords: rows carry 12-month sparks and page-one top 3 where searched", () => {
  for (const r of kw.rows) if (r.volume !== null) assert.equal(r.spark.length, 12);
  const serpKws = new Set(dataset.serpResults.map((r) => r.keyword));
  for (const r of kw.rows) {
    assert.equal(r.serpTracked, serpKws.has(r.keyword));
    if (r.serpTracked) assert.ok(r.top3.length > 0 && r.top3.length <= 3);
    if (r.clientTop3) assert.ok(r.top3.some((t) => t.me));
  }
});

test("keywords: opportunities are big, page-one-checked keywords where the client is not top 3", () => {
  assert.ok(kw.opportunities.length > 0);
  for (const o of kw.opportunities) {
    const r = kw.rows.find((x) => x.keyword === o.keyword)!;
    assert.ok(r.serpTracked && !r.clientTop3 && (r.volume ?? 0) >= OPPORTUNITY_MIN);
    assert.ok(o.why && o.do && o.outcome);
    assert.ok(!/\d+%/.test(o.outcome), "no invented uplift numbers");
  }
  for (let i = 1; i < kw.opportunities.length; i++) assert.ok(kw.opportunities[i - 1].volume >= kw.opportunities[i].volume);
});

test("keywords: branded demand covers every brand, ranked", () => {
  assert.equal(kw.brandDemand.length, dataset.brands.length);
  assert.equal(kw.brandDemand.filter((b) => b.me).length, 1);
  kw.brandDemand.forEach((b, i) => {
    assert.equal(b.rank, i + 1);
    assert.equal(b.volume, b.terms.reduce((a, t) => a + t.volume, 0));
  });
  const shares = kw.brandDemand.reduce((a, b) => a + b.share, 0);
  assert.ok(shares >= 98 && shares <= 102);
});

test("keywords: clusters add up to the total", () => {
  assert.equal(
    kw.clusters.reduce((a, c) => a + c.volume, 0),
    kw.rows.filter((r) => r.group !== "brand" && !r.brand).reduce((a, r) => a + (r.volume ?? 0), 0),
  );
});

test("keywords: the AI scenario is labelled and derived only from Google volume", () => {
  assert.equal(kw.ai.label, "Scenario, not measured");
  assert.equal(kw.ai.defaultPct, AI_SCENARIO_DEFAULT_PCT);
  assert.equal(kw.ai.basis, kw.total.volume);
  assert.equal(kw.ai.defaultResult, Math.round((kw.total.volume * AI_SCENARIO_DEFAULT_PCT) / 100));
  assert.match(kw.ai.note, /No AI-assistant search volume/);
  assert.match(kw.source, /Keyword Planner/);
  assert.match(kw.source, /22 Dec 2026/);
});

test("keywords: no hard-coded brand names (renamed brands follow the data)", () => {
  const ds = structuredClone(dataset);
  const client = ds.brands.find((b) => b.is_client)!;
  const old = client.name;
  client.name = "Acme Crunch";
  client.short = "Acme";
  const v = buildKeywords(ds);
  const s = JSON.stringify({ h: v.headline, i: v.insights, a: v.actions, o: v.opportunities.map((o) => [o.why, o.do, o.outcome]) });
  assert.ok(!s.includes(old));
  assert.ok(s.includes("Acme"));
});
