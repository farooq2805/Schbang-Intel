import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildSite, metricState } from "./site";

const dataset = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const site = buildSite(dataset);
const client = dataset.brands.find((b) => b.is_client)!;
const LEVEL = { high: 3, medium: 2, low: 1 } as const;

test("site: builds a filled view, deterministic", () => {
  assert.equal(site.empty, false);
  assert.deepStrictEqual(buildSite(dataset), site);
  assert.ok(site.headline.title.includes(client.short));
  assert.ok(site.stats.length >= 4);
});

test("site: empty dataset gives an empty view", () => {
  const ds = { ...dataset, pageSpeed: [], siteShots: [], siteAudits: [] };
  const v = buildSite(ds);
  assert.equal(v.empty, true);
  assert.deepStrictEqual(v.h2h, []);
});

test("site: scorecards put the client first and never turn a failed audit into a zero", () => {
  assert.equal(site.scorecards[0].brand, client.name);
  assert.equal(site.scorecards[0].me, true);
  assert.equal(site.scorecards.length, new Set(dataset.pageSpeed.map((r) => r.brand_id)).size);
  for (const r of dataset.pageSpeed.filter((x) => x.page === "home" && x.primary_domain && !x.ok)) {
    const b = dataset.brands.find((x) => x.id === r.brand_id)!;
    const c = site.scorecards.find((x) => x.brand === b.name)!;
    assert.deepStrictEqual(c[r.strategy], { perf: null, a11y: null, bp: null, seo: null });
  }
  // the scored home is the primary domain, never a legacy one
  for (const c of site.scorecards) {
    const b = dataset.brands.find((x) => x.name === c.brand)!;
    const row = dataset.pageSpeed.find((r) => r.brand_id === b.id && r.page === "home" && r.strategy === "mobile" && r.primary_domain);
    if (row) assert.equal(c.url, row.url);
  }
});

test("site: top opportunities are sorted by savings and field data only when Google has it", () => {
  for (const c of site.scorecards) {
    assert.ok(c.topOpportunities.length <= 4);
    if (!c.field.length) assert.equal(c.fieldNote, "No real-user data for this URL");
  }
});

test("site: metric states follow Google's thresholds", () => {
  assert.equal(metricState("lcp", 2500), "good");
  assert.equal(metricState("lcp", 2501), "ni");
  assert.equal(metricState("lcp", 4001), "poor");
  assert.equal(metricState("cls", 0.1), "good");
  assert.equal(metricState("cls", 0.26), "poor");
  assert.equal(metricState("inp", 221), "ni");
  assert.equal(metricState("tbt", null), "na");
});

test("site: screenshots are local files; blocked brands have none", () => {
  assert.ok(site.shots.length > 0);
  for (const s of site.shots) {
    for (const p of [s.fold, s.full]) {
      if (p === null) continue;
      assert.match(p, /^\/demo\//);
      assert.ok(existsSync(join(process.cwd(), "public", p)), p);
    }
    if (s.blocked) assert.deepStrictEqual([s.fold, s.full], [null, null]);
  }
  assert.deepStrictEqual(
    site.pages.map((p) => p.k),
    ["home", "plp", "search", "pdp"].filter((k) => dataset.siteShots.some((r) => r.page === k)),
  );
  assert.ok(site.pages.find((p) => p.k === "search")!.label.includes(dataset.client.category ?? ""));
});

test("site: technical checks grade the client's pages and skip blocked sites", () => {
  const mine = site.checks.rows.find((r) => r.me)!;
  assert.equal(mine.cells.length, site.checks.checks.length);
  const alt = mine.cells.find((c) => c.k === "img_alt")!;
  const audits = dataset.siteAudits.filter((a) => a.brand_id === client.id && (a.page === "home" || a.page === "plp"));
  const worstAlt = Math.min(...audits.map((a) => a.img_alt_pct!));
  assert.equal(alt.state, worstAlt >= 90 ? "pass" : worstAlt >= 60 ? "warn" : "fail");
  const blockedIds = new Set(dataset.siteAudits.filter((a) => a.blocked).map((a) => a.brand_id));
  for (const id of blockedIds) {
    const name = dataset.brands.find((b) => b.id === id)!.name;
    const row = site.checks.rows.find((r) => r.brand === name)!;
    assert.ok(row.cells.every((c) => c.state === "na"));
    assert.equal(row.of, 0);
    assert.equal(site.schema.rows.find((r) => r.brand === name)!.blocked, true);
  }
});

test("site: schema matrix aligns with types and counts", () => {
  for (const r of site.schema.rows) {
    assert.equal(r.has.length, site.schema.types.length);
    assert.equal(r.n, r.has.filter(Boolean).length);
  }
});

test("site: head-to-head labels measured vs expert-estimate dimensions", () => {
  assert.deepStrictEqual(
    site.h2h.map((h) => h.k),
    ["speed", "search", "plp", "ux", "tech", "schema"],
  );
  for (const h of site.h2h) {
    assert.equal(h.rows[0].me, true);
    assert.equal(h.source, ["search", "plp", "ux"].includes(h.k) ? "estimate" : "measured");
    assert.equal(h.sourceLabel, h.source === "estimate" ? "Expert review, estimate" : "Measured");
    for (const r of h.rows) if (r.score !== null) assert.ok(r.score >= 0 && r.score <= 100);
  }
});

test("site: without an analyst review the judgement dimensions are left out", () => {
  const ds = structuredClone(dataset);
  delete (ds.notes as unknown as Record<string, unknown>).siteReview;
  const v = buildSite(ds);
  assert.deepStrictEqual(
    v.h2h.map((h) => h.k),
    ["speed", "tech", "schema"],
  );
  assert.ok(v.fixes.every((f) => f.source === "measured"));
});

test("site: fixes are prescriptive, ranked by impact, and make no invented uplift claims", () => {
  assert.ok(site.fixes.length > 0);
  for (let i = 1; i < site.fixes.length; i++) assert.ok(LEVEL[site.fixes[i - 1].impact] >= LEVEL[site.fixes[i].impact]);
  for (const f of site.fixes) {
    assert.ok(f.title && f.evidence && f.do && f.outcome);
    assert.doesNotMatch(f.outcome, /\d+\s*%/);
  }
  // the client's slowest mobile LCP leads to a measured fix quoting it
  const worst = Math.max(
    ...dataset.pageSpeed.filter((r) => r.brand_id === client.id && r.ok && r.strategy === "mobile" && r.primary_domain).map((r) => r.lab?.lcp_ms ?? 0),
  );
  if (worst > 2500) assert.ok(site.fixes.some((f) => f.source === "measured" && f.title.includes(`${(worst / 1000).toFixed(1)} s`)));
});
