import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrandRow, Dataset, KeywordVolumeRow, ShelfRow } from "@/lib/model/rows";
import { buildKeywords } from "./keywords";
import { TIER_ORDER, buildKeywordTiers, keywordTierClassifier } from "./keywordTiers";
import { buildDashboard } from "./index";

const dataset = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const kt = buildKeywordTiers(dataset);

test("demo: five tiers in round order; counts add up and unmeasured keywords never get a number", () => {
  assert.equal(kt.empty, false);
  assert.deepEqual(
    kt.tiers.map((t) => t.k),
    [...TIER_ORDER],
  );
  assert.equal(kt.total, dataset.keywordVolumes.length);
  assert.equal(
    kt.tiers.reduce((a, t) => a + t.total, 0),
    kt.total,
    "every keyword sits in exactly one tier",
  );
  assert.equal(kt.measured + kt.notMeasured, kt.total);
  assert.equal(kt.notMeasured, dataset.keywordVolumes.filter((r) => r.volume === null).length);
  for (const t of kt.tiers) {
    assert.equal(t.measured + t.notMeasured, t.total);
    if (!t.measured) assert.equal(t.volumeLabel, "Not measured yet");
    for (const b of t.brands) if (!b.measured) assert.equal(b.volumeLabel, "Not measured yet");
  }
  assert.match(kt.gapNote, /Keyword Planner/);
  assert.match(kt.gapNote, /never a number/);
});

test("demo: the seed list's 115 keywords carry their tier, 58 of them measured", () => {
  const listed = dataset.keywordVolumes.filter((r) => r.tier);
  assert.equal(listed.length, 115);
  assert.equal(listed.filter((r) => r.volume !== null).length, 58);
  // planned seeds are counted only by the tier view: the keyword table and its totals are unchanged
  const kw = buildKeywords(dataset);
  assert.ok(!kw.rows.some((r) => dataset.keywordVolumes.find((x) => x.keyword === r.keyword)?.not_measured));
});

test("demo: brand and competitor tiers reconcile with branded demand on the same screen", () => {
  const kw = buildKeywords(dataset);
  const brand = kt.tiers.find((t) => t.k === "brand")!;
  const comp = kt.tiers.find((t) => t.k === "competitor")!;
  const me = kw.brandDemand.find((b) => b.me)!;
  assert.equal(brand.volume, me.volume);
  assert.equal(kt.client.volume, me.volume);
  for (const b of comp.brands) assert.equal(b.volume, kw.brandDemand.find((x) => x.brand === b.brand)!.volume, b.short);
  assert.equal(
    kt.rivals.volume,
    kw.brandDemand.filter((b) => !b.me).reduce((a, b) => a + b.volume, 0),
  );
  assert.equal(comp.brands.length, dataset.brands.filter((b) => !b.is_client).length);
});

test("demo: not-on-page-one lists come from Google page one only, biggest first", () => {
  const serp = new Set(dataset.serpResults.map((r) => r.keyword));
  for (const t of kt.tiers) {
    for (const m of t.offPageOne) assert.ok(serp.has(m.keyword), m.keyword);
    const v = t.offPageOne.map((m) => m.volume);
    assert.deepEqual(v, [...v].sort((a, b) => b - a));
  }
});

test("demo: SEO screen shows the tier block with a claim, within 4 evidence blocks", () => {
  const v = buildDashboard(dataset).screens.seo!;
  const e = v.evidence.find((x) => x.id === "seo.tiers");
  assert.ok(e);
  assert.equal(e.claim, `Your brand gets ${kt.client.volumeLabel} searches a month; the ${kt.rivals.n} rivals' brands get ${kt.rivals.volumeLabel}.`);
  assert.ok(v.evidence.length <= 4);
  assert.ok(v.actions.length <= 3);
  assert.ok(v.actions.some((a) => a.evidenceId === "seo.tiers"));
});

// ---------------------------------------------------------------------------
// The classifier works from the dataset alone: synthetic brands, no tier field
// ---------------------------------------------------------------------------

function brand(id: string, name: string, short: string, isClient: boolean, sort: number): BrandRow {
  return { id, name, short, is_client: isClient, sort, aliases: [], ig_handle: null, domain: null } as unknown as BrandRow;
}

function kwRow(keyword: string, volume: number | null, extra: Partial<KeywordVolumeRow> = {}): KeywordVolumeRow {
  return {
    client_id: "c",
    keyword,
    country: "IN",
    language: "en",
    volume,
    monthly: [],
    cpc_usd: null,
    bid_low_usd: null,
    bid_high_usd: null,
    competition: null,
    competition_index: null,
    difficulty: null,
    intent: null,
    trend: null,
    mom_change_pct: null,
    qoq_change_pct: null,
    yoy_change_pct: null,
    group: "category",
    brand_id: null,
    captured_at: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

function shelfRow(query: string, brandRaw: string | null, brandId: string | null): ShelfRow {
  return { client_id: "c", platform: "App", channel: "quick", query, rank: 1, product_id: null, name: "x", brand_id: brandId, brand_raw: brandRaw } as unknown as ShelfRow;
}

const synth = {
  client: { name: "Acme Crunch", category: "granola", country: "IN" },
  brands: [brand("b-acme", "Acme Crunch", "Acme", true, 0), brand("b-zen", "Zenith Foods", "Zenith", false, 1)],
  shelf: [shelfRow("trail mix", "Nutty Co", null), shelfRow("trail mix", "Acme Crunch", "b-acme"), shelfRow("granola", "NUTTY CO", null)],
  keywordVolumes: [] as KeywordVolumeRow[],
} as unknown as Dataset;

test("classifier: tiers come from dataset brands, the shelf's untracked brands and its searches", () => {
  const tierOf = keywordTierClassifier(synth);
  assert.deepEqual(tierOf(kwRow("acme crunch granola", 1)), { tier: "brand", brandId: "b-acme", shelfBrand: null });
  assert.deepEqual(tierOf(kwRow("zenith foods bar", 1)), { tier: "competitor", brandId: "b-zen", shelfBrand: null });
  assert.deepEqual(tierOf(kwRow("nutty co trail mix", 1)), { tier: "shelf-rival", brandId: null, shelfBrand: "Nutty Co" });
  assert.equal(tierOf(kwRow("best trail mix", 1)).tier, "product", "a shelf search is a product line");
  assert.equal(tierOf(kwRow("granola for kids", 1)).tier, "product", "the client's category is a product line");
  assert.equal(tierOf(kwRow("healthy snacks", 1)).tier, "generic");
  assert.equal(tierOf(kwRow("healthy snacks", 1, { tier: "product" })).tier, "product", "a listed tier wins");
});

test("tiers: unmeasured rows are counted, not summed; the claim inputs come from the brand and competitor tiers", () => {
  const ds = {
    ...synth,
    asOf: "2026-01-01",
    serpResults: [],
    keywordVolumes: [
      kwRow("acme crunch", 900, { group: "brand", brand_id: "b-acme" }),
      kwRow("acme crunch review", null, { tier: "brand", not_measured: true }),
      kwRow("zenith foods", 1200),
      kwRow("nutty co granola", null, { tier: "shelf-rival", not_measured: true }),
      kwRow("healthy snacks", 5000, { tier: "generic" }),
    ],
  } as unknown as Dataset;
  const v = buildKeywordTiers(ds);
  const by = new Map(v.tiers.map((t) => [t.k, t]));
  assert.equal(by.get("brand")!.volume, 900);
  assert.equal(by.get("brand")!.notMeasured, 1);
  assert.equal(by.get("competitor")!.volumeLabel, "1.2K");
  assert.equal(by.get("shelf-rival")!.volumeLabel, "Not measured yet");
  assert.equal(by.get("shelf-rival")!.brands[0].short, "Nutty Co");
  assert.equal(by.get("product")!.total, 0);
  assert.equal(v.notMeasured, 2);
  assert.deepEqual([v.client.volumeLabel, v.rivals.volumeLabel, v.rivals.n], ["900", "1.2K", 1]);
});

test("genericity: no tracked brand name in the tier module's source", () => {
  const src = readFileSync(join(process.cwd(), "lib/insights/keywordTiers.ts"), "utf8").toLowerCase();
  const shelfNames = [...new Set(dataset.shelf.map((r) => r.brand_raw).filter((x): x is string => !!x))];
  for (const n of [...dataset.brands.flatMap((b) => [b.name, b.short]), ...shelfNames]) assert.ok(!src.includes(n.toLowerCase()), n);
});
