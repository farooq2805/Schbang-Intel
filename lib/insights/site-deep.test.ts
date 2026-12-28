import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildSite } from "./site";

const dataset = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const deep = buildSite(dataset).deep;
const client = dataset.brands.find((b) => b.is_client)!;

test("site deep: four areas, client first, cells align with checks", () => {
  assert.equal(deep.empty, false);
  assert.deepStrictEqual(deep.areas.map((a) => a.k), ["schema", "technical", "onpage", "offpage"]);
  for (const a of deep.areas) {
    assert.equal(a.rows[0].brand, client.name);
    for (const r of a.rows) {
      assert.deepStrictEqual(r.cells.map((c) => c.k), a.checks.map((c) => c.k));
      assert.equal(r.pass, r.cells.filter((c) => c.state === "pass").length);
      assert.equal(r.of, r.cells.filter((c) => c.state !== "na").length);
    }
    assert.ok(["ahead", "behind", "level", "na"].includes(a.verdict.state));
  }
  assert.equal(deep.areas.find((a) => a.k === "offpage")!.measured, false);
});

test("site deep: a blocked site is never graded as a fail on page checks", () => {
  const blocked = new Set(dataset.siteDeepAudits.filter((r) => r.blocked).map((r) => r.brand_id));
  for (const id of blocked) {
    if (!dataset.siteDeepAudits.filter((r) => r.brand_id === id).every((r) => r.blocked)) continue;
    const name = dataset.brands.find((b) => b.id === id)!.name;
    for (const k of ["schema", "onpage"] as const) {
      const row = deep.areas.find((a) => a.k === k)!.rows.find((r) => r.brand === name)!;
      assert.ok(row.cells.every((c) => c.state === "na"), `${k} ${name}`);
    }
  }
});

test("site deep: client Product markup cells match the page read", () => {
  const pdp = dataset.siteDeepAudits.find((r) => r.brand_id === client.id && r.product);
  const row = deep.product.rows.find((r) => r.me)!;
  if (!pdp) return assert.equal(row.found, false);
  for (const c of row.cells) assert.equal(c.state === "pass", pdp.product![c.k as keyof typeof pdp.product]);
});

test("site deep: the snippet adds only missing properties and invents no values", () => {
  const s = deep.snippet;
  if (!s) return;
  for (const k of s.added) assert.ok(!s.kept.includes(k));
  // no literal prices, ratings or barcodes: every value is a template variable or a marked placeholder
  assert.doesNotMatch(s.text, /"(price|ratingValue|reviewCount|gtin13)":\s*"?\d/);
});

test("site deep: fixes are ranked and off-page says what is not measured", () => {
  const L = { high: 3, medium: 2, low: 1 } as const;
  for (const a of deep.areas)
    for (let i = 1; i < a.fixes.length; i++) assert.ok(L[a.fixes[i - 1].impact] >= L[a.fixes[i].impact]);
  assert.ok(deep.notMeasured.length > 0);
});

test("site deep: no deep rows gives an empty deep view", () => {
  const v = buildSite({ ...dataset, siteDeepAudits: [] }).deep;
  assert.equal(v.empty, true);
  assert.deepStrictEqual(v.areas, []);
});
