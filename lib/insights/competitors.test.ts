import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildCompetitors, clientShades, googleStat } from "./competitors";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));
const golden = JSON.parse(readFileSync(path.join(dir, "golden.json"), "utf8"));

test("comp, h2h and brands match golden.json", () => {
  const out = buildCompetitors(ds);
  assert.deepStrictEqual(out.brands, golden.brands);
  assert.deepStrictEqual(out.comp, golden.comp);
  assert.deepStrictEqual(out.h2h, golden.h2h);
});

test("client shades fall back to colours derived from primary", () => {
  const copy: Dataset = structuredClone(ds);
  copy.client.brand_colors = { primary: "#F8E800", accent: "#F80060" };
  const s = clientShades(copy);
  assert.equal(s.border, "#E5D600");
  assert.match(s.tint, /^#[0-9A-F]{6}$/);
});

test("generic: works when brands are renamed and reordered", () => {
  const copy: Dataset = structuredClone(ds);
  const client = copy.brands.find((b) => b.is_client)!;
  client.short = "Acme";
  const out = buildCompetitors(copy);
  assert.equal(out.comp[0].short, "Acme");
  assert.equal(Object.keys(out.h2h).length, copy.brands.length - 1);
  assert.ok(Object.values(out.h2h).every((rows) => rows.every((r) => !r.lead.includes("Yoga Bar"))));
});

test("googleStat marks a platform-capped same-day pull as a floor, not an earlier one", () => {
  const copy: Dataset = structuredClone(ds);
  const b = copy.brands.find((x) => !x.is_client)!;
  const day = "2026-12-28T10:00:00.000Z";
  const ads = Array.from({ length: 40 }, (_, i) => ({ ...copy.googleAds[0], creative_id: `CRX${i}`, brand_id: b.id, captured_at: day }));
  const creatives = ads.map((a, i) => ({
    ...copy.googleAdCreatives![0],
    creative_id: a.creative_id,
    brand_id: b.id,
    platforms: i < 30 ? (["SEARCH"] as const).slice() : (["YOUTUBE"] as const).slice(),
    captured_at: day,
  }));
  copy.googleAds = [...copy.googleAds.filter((g) => g.brand_id !== b.id), ...ads];
  copy.googleAdCreatives = [...copy.googleAdCreatives!.filter((g) => g.brand_id !== b.id), ...creatives];
  assert.equal(googleStat(copy, b).label, "40+");
  // Creatives from another capture day say nothing about these rows.
  copy.googleAdCreatives = copy.googleAdCreatives.map((r) => (r.brand_id === b.id ? { ...r, captured_at: "2026-12-22T09:00:00.000Z" } : r));
  assert.equal(googleStat(copy, b).label, "40");
});
