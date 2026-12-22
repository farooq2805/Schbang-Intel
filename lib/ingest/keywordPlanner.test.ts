import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { KeywordVolumeRow } from "@/lib/model/rows";
import { decodePlannerBuffer, mergeKeywordRows, monthOfHeader, parseKeywordPlanner, parsePct, splitLine } from "./keywordPlanner";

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
