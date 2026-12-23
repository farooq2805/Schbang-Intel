import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { KeywordVolumeRow } from "@/lib/model/rows";
import { applySeedTiers, decodePlannerBuffer, mergeKeywordRows, monthOfHeader, parseKeywordPlanner, parsePct, parseTier, parseTieredSeeds, splitLine, tierFromFileName } from "./keywordPlanner";

// Synthetic fixture in Keyword Planner's export format (UTF-16LE + BOM, tabs, two title lines). Not real data.
const buf = readFileSync(join(process.cwd(), "data/samples/keyword-planner/tiny-export.csv"));
const opts = {
  clientId: "c-test",
  country: "in",
  capturedAt: "2026-12-22T00:00:00.000Z",
  seeds: ["protein bar"],
  brands: [{ id: "b-x", name: "Brandname Foods", short: "Brandname", aliases: [] }],
};

test("decodes UTF-16LE with a BOM", () => {
  const s = decodePlannerBuffer(buf);
  assert.ok(s.startsWith("Keyword Stats"));
  assert.ok(s.includes("Avg. monthly searches"));
});

test("decodes UTF-8 and strips its BOM", () => {
  assert.equal(decodePlannerBuffer(new TextEncoder().encode("\uFEFFKeyword,Avg. monthly searches")), "Keyword,Avg. monthly searches");
});

test("parses the export into keyword rows without inventing values", () => {
  const { rows, warnings, dateRange } = parseKeywordPlanner(decodePlannerBuffer(buf), opts);
  assert.equal(dateRange, "December 1, 2025 - November 30, 2026");
  assert.equal(rows.length, 3, "duplicate 'protein bar' (case-insensitive) is dropped");

  const [a, b, c] = rows;
  assert.equal(a.keyword, "protein bar");
  assert.equal(a.country, "IN");
  assert.equal(a.volume, 1000);
  assert.deepEqual(a.monthly, [
    { month: "2026-10", volume: 900 },
    { month: "2026-11", volume: 1100 },
  ]);
  assert.equal(a.qoq_change_pct, 0);
  assert.equal(a.yoy_change_pct, 50);
  assert.equal(a.competition, "HIGH");
  assert.equal(a.competition_index, 95);
  assert.equal(a.mom_change_pct, 22.2);
  assert.equal(a.group, "seed");
  // INR bids are not put into USD fields
  assert.equal(a.bid_low_usd, null);
  assert.equal(a.bid_high_usd, null);
  assert.equal(a.cpc_usd, null);
  assert.equal(a.difficulty, null);
  assert.equal(a.intent, null);

  assert.equal(b.volume, null, "a range is not a number");
  assert.equal(b.volume_range, "1K – 10K");
  assert.equal(b.group, "category");
  assert.deepEqual(b.monthly, []);

  assert.equal(c.keyword, "brandname snacks, plus", "quoted cell with a comma");
  assert.equal(c.volume, null);
  assert.equal(c.group, "brand");
  assert.equal(c.brand_id, "b-x");
  assert.equal(c.qoq_change_pct, -10);

  assert.ok(warnings.some((w) => /INR/.test(w)));
  assert.ok(warnings.some((w) => /range/.test(w)));
});

test("USD bids are kept", () => {
  const csv = "Keyword,Currency,Avg. monthly searches,Competition,Top of page bid (low range),Top of page bid (high range)\nfoo,USD,\"1,300\",Medium,0.05,0.40\n";
  const { rows } = parseKeywordPlanner(csv, opts);
  assert.equal(rows[0].volume, 1300);
  assert.equal(rows[0].competition, "MEDIUM");
  assert.equal(rows[0].bid_low_usd, 0.05);
  assert.equal(rows[0].bid_high_usd, 0.4);
});

test("no header -> no rows and a warning", () => {
  const r = parseKeywordPlanner("hello\nworld", opts);
  assert.equal(r.rows.length, 0);
  assert.equal(r.warnings.length, 1);
});

test("helpers", () => {
  assert.equal(monthOfHeader("Searches: Dec 2025"), "2025-12");
  assert.equal(monthOfHeader("Searches: September 2026"), "2026-09");
  assert.equal(monthOfHeader("Competition"), null);
  assert.equal(parsePct("+900%"), 900);
  assert.equal(parsePct("−50%"), -50);
  assert.equal(parsePct("--"), null);
  assert.deepEqual(splitLine('a,"b, c","d ""e"""', ","), ["a", "b, c", 'd "e"']);
});

test("merge replaces by keyword and keeps list membership", () => {
  const base: Omit<KeywordVolumeRow, "keyword" | "volume" | "group" | "brand_id"> = { client_id: "c", country: "IN", language: "en", monthly: [], cpc_usd: null, bid_low_usd: null, bid_high_usd: null, competition: null, competition_index: null, difficulty: null, intent: null, trend: null, mom_change_pct: null, qoq_change_pct: null, yoy_change_pct: null, captured_at: "x" };
  const existing: KeywordVolumeRow[] = [
    { ...base, keyword: "Protein Bar", volume: 1, group: "trend", brand_id: null },
    { ...base, keyword: "oats", volume: 2, group: "category", brand_id: null },
  ];
  const incoming: KeywordVolumeRow[] = [
    { ...base, keyword: "protein bar", volume: 10, group: "seed", brand_id: null },
    { ...base, keyword: "muesli", volume: 3, group: "category", brand_id: null },
  ];
  const m = mergeKeywordRows(existing, incoming);
  assert.equal(m.replaced, 1);
  assert.equal(m.added, 1);
  assert.deepEqual(
    m.rows.map((r) => [r.keyword, r.volume, r.group]),
    [
      ["protein bar", 10, "trend"],
      ["oats", 2, "category"],
      ["muesli", 3, "category"],
    ],
  );
});

// ---------------------------------------------------------------------------
// Tiers: round files, the tiered seed list, merges
// ---------------------------------------------------------------------------

test("a round file's name sets its tier; other names leave it to the flag", () => {
  assert.equal(tierFromFileName("round-1-brand.csv"), "brand");
  assert.equal(tierFromFileName("/tmp/Round_2_generic (1).csv"), "generic");
  assert.equal(tierFromFileName("round-3-product.csv"), "product");
  assert.equal(tierFromFileName("round-4-muscleblaze.csv"), "competitor");
  assert.equal(tierFromFileName("round5-shelf-rival.csv"), "shelf-rival");
  assert.equal(tierFromFileName("Keyword Stats 2026-12-22 at 10_00_00.csv"), null);
  assert.equal(tierFromFileName("round-12.csv"), null);
  for (const [v, t] of [["1-brand", "brand"], ["2", "generic"], ["product", "product"], ["competitors", "competitor"], ["5-shelf-rival", "shelf-rival"], ["shelf", "shelf-rival"]] as const)
    assert.equal(parseTier(v), t, v);
  assert.equal(parseTier("rivals"), null);
});

test("the parser puts the round's tier on every row it reads", () => {
  const { rows } = parseKeywordPlanner(decodePlannerBuffer(buf), { ...opts, tier: "product" });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => r.tier === "product"));
  const plain = parseKeywordPlanner(decodePlannerBuffer(buf), opts).rows;
  assert.ok(plain.every((r) => !("tier" in r)), "no tier unless a round or flag gives one");
});

test("the tiered seed list parses: 115 seeds in five tiers", () => {
  const { seeds, warnings } = parseTieredSeeds(readFileSync(join(process.cwd(), "docs/keyword-planner/keywords-tiered.csv"), "utf8"));
  assert.deepEqual(warnings, []);
  assert.equal(seeds.length, 115);
  const n = (t: string) => seeds.filter((s) => s.tier === t).length;
  assert.deepEqual([n("brand"), n("generic"), n("product"), n("competitor"), n("shelf-rival")], [19, 14, 35, 27, 20]);
});

test("seed tiers tag measured rows and add unmeasured seeds with no number", () => {
  const measured = parseKeywordPlanner(decodePlannerBuffer(buf), opts).rows;
  const seeds = [
    { tier: "product" as const, line: "protein bar", keyword: measured[0].keyword },
    { tier: "competitor" as const, line: "brandname", keyword: "brandname bar" },
  ];
  const { rows, tagged, added } = applySeedTiers(measured, seeds, { clientId: "c-test", country: "in", addedAt: "2026-12-22T00:00:00.000Z", brandOf: (k) => (k.includes("brandname") ? "b-x" : null) });
  assert.equal(tagged, 1);
  assert.equal(added, 1);
  assert.equal(rows[0].tier, "product");
  assert.equal(rows[0].volume, measured[0].volume, "measured values are kept");
  const n = rows.find((r) => r.keyword === "brandname bar")!;
  assert.deepEqual([n.volume, n.not_measured, n.tier, n.brand_id, n.group, n.monthly.length], [null, true, "competitor", "b-x", "brand", 0]);
  // re-running adds nothing
  assert.equal(applySeedTiers(rows, seeds, { clientId: "c-test", country: "in", addedAt: "x", brandOf: () => null }).added, 0);
});

test("an import keeps a listed tier and turns a not-measured seed into a measured row", () => {
  const base = { client_id: "c", country: "IN", language: "en", monthly: [], cpc_usd: null, bid_low_usd: null, bid_high_usd: null, competition: null, competition_index: null, difficulty: null, intent: null, trend: null, mom_change_pct: null, qoq_change_pct: null, yoy_change_pct: null, captured_at: "x" } satisfies Omit<KeywordVolumeRow, "keyword" | "volume" | "group" | "brand_id">;
  const existing: KeywordVolumeRow[] = [
    { ...base, keyword: "oats", volume: null, group: "category", brand_id: null, tier: "product", not_measured: true },
    { ...base, keyword: "muesli", volume: 10, group: "seed", brand_id: null },
  ];
  const incoming: KeywordVolumeRow[] = [
    { ...base, keyword: "oats", volume: 500, group: "category", brand_id: null, tier: "generic" },
    { ...base, keyword: "muesli", volume: 20, group: "category", brand_id: null, tier: "product" },
    { ...base, keyword: "granola", volume: 30, group: "category", brand_id: null, tier: "product" },
  ];
  const { rows } = mergeKeywordRows(existing, incoming);
  const oats = rows.find((r) => r.keyword === "oats")!;
  assert.deepEqual([oats.volume, oats.tier, "not_measured" in oats], [500, "product", false]);
  const muesli = rows.find((r) => r.keyword === "muesli")!;
  assert.deepEqual([muesli.tier, muesli.group], ["product", "seed"], "an untiered row takes the round's tier");
  assert.equal(rows.find((r) => r.keyword === "granola")!.tier, "product");
});
