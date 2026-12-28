import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import { buildVersus, compact, times, winState, type VersusInputs } from "./versus";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));
const d = buildDashboard(ds);
const v = d.versus;
const ch = (k: string) => v.channels.find((c) => c.k === k)!;

test("formatters", () => {
  assert.equal(times(754, 103), "7.3×");
  assert.equal(times(24000, 349), "69×");
  assert.equal(compact(349), "349");
  assert.equal(compact(2140), "2.1K");
  assert.equal(compact(24300), "24K");
});

test("scoreboard: eight channels, every brand, client first, ranks follow the values", () => {
  assert.equal(v.empty, false);
  assert.deepStrictEqual(v.channels.map((c) => c.k), ["instagram", "meta", "gads", "organic", "branded", "ai", "speed", "attention"]);
  for (const c of v.channels) {
    assert.equal(c.cells.length, ds.brands.length, c.k);
    assert.equal(c.cells[0].me, true, c.k);
    assert.equal(c.cells[0].color, ds.client.brand_colors.primary, c.k);
    if (c.empty) continue;
    for (const a of c.cells)
      for (const b of c.cells) {
        if (a.v == null || b.v == null) continue;
        if (a.v > b.v) assert.ok(a.rank! < b.rank!, `${c.k}: ${a.short} > ${b.short}`);
        if (a.v === b.v) assert.equal(a.rank, b.rank, `${c.k}: ties share a rank`);
      }
    assert.ok(c.cells.some((x) => x.winner && x.short === c.winner), c.k);
    assert.equal(c.clientRank, c.cells[0].rank);
  }
});

test("channels read the already-built views", () => {
  assert.deepStrictEqual(ch("meta").cells.map((c) => c.v), [103, 754, 627, 137, 16]);
  assert.deepStrictEqual(ch("ai").cells.map((c) => c.v), [15, 12, 6, 3, 4]);
  assert.deepStrictEqual(ch("gads").cells.map((c) => c.v), d.gads.brands.map((b) => b.n));
  assert.deepStrictEqual(ch("speed").cells.map((c) => c.v), d.site.scorecards.map((s) => s.mobile.perf));
  assert.deepStrictEqual(
    ch("attention").cells.map((c) => c.v),
    ch("attention").cells.map((c) => d.attention.blended.find((b) => b.brand === c.brand)!.pct),
  );
  assert.equal(ch("ai").gapLabel, "You lead");
  assert.match(ch("meta").gapLabel, /7\.3× you$/);
  assert.match(ch("organic").gapLabel, /^Tied #1/);
  if (!d.week.empty) {
    assert.equal(ch("instagram").source, "measured");
    // unusual posts (likes far above comments) are left out of the ranking value
    assert.deepStrictEqual(
      ch("instagram").cells.map((c) => c.v),
      ch("instagram").cells.map((c) => {
        const t = d.week.brands.find((b) => b.brand === c.brand)!.thisWeek;
        return t.engClean ?? t.eng;
      }),
    );
  }
  if (!d.kw.empty) assert.deepStrictEqual(ch("branded").cells.map((c) => c.v), ch("branded").cells.map((c) => d.kw.brandDemand.find((b) => b.brand === c.brand)!.volume));
});

test("record and overall leave out share of attention", () => {
  const counted = v.channels.filter((c) => !c.empty && c.k !== "attention");
  assert.equal(v.record.channels, counted.length);
  assert.equal(v.record.wins + (v.record.ties ?? 0) + v.record.losses, counted.length);
  assert.equal(v.record.wins + (v.record.ties ?? 0), counted.filter((c) => c.clientRank === 1).length);
  // a shared #1 is a tie, not a win (demo: organic top 3 is a three-way tie)
  assert.ok(v.record.tieLabels!.includes("Google organic top 3"));
  assert.ok(!v.record.winLabels.includes("Google organic top 3"));
  assert.ok(!v.record.winLabels.includes("Share of attention") && !v.record.lossLabels.includes("Share of attention"));
  assert.equal(v.overall.length, ds.brands.length);
  for (let i = 1; i < v.overall.length; i++) assert.ok(v.overall[i - 1].wins >= v.overall[i].wins);
  assert.equal(v.overall[0].rank, 1);
});

test("edges: one per competitor, with proof, local pictures and a deep link", () => {
  const rivals = ds.brands.filter((b) => !b.is_client);
  assert.equal(v.edges.length, rivals.length);
  assert.deepStrictEqual(new Set(v.edges.map((e) => e.brand)), new Set(rivals.map((b) => b.name)));
  for (const e of v.edges) {
    assert.ok(e.title && e.do && e.outcome && e.why, e.short);
    assert.ok(e.proof.them && e.proof.us, e.short);
    if (e.img) assert.ok(e.img.startsWith("/demo/"), e.img);
    assert.notEqual(e.imgKind === "none", !!e.img);
    if (e.channel !== "attention") {
      const c = ch(e.channel);
      const them = c.cells.find((x) => x.brand === e.brand)!;
      assert.ok(them.rank! < (c.clientRank ?? Infinity), `${e.short} beats the client on ${e.channel}`);
    }
  }
  // Cards spread over channels when they can.
  assert.ok(new Set(v.edges.map((e) => e.channel)).size >= 2);
  if (v.hero?.img) assert.ok(!v.edges.some((e) => e.img === v.hero!.img), "edge pictures differ from the hero's");
});

test("hero is this week's dominant brand when the week is built", () => {
  assert.ok(v.hero);
  if (!d.week.empty && d.week.dominant) {
    assert.equal(v.hero!.brand, d.week.dominant.brand);
    assert.equal(v.hero!.screen, "content");
  }
  assert.ok(v.headline.title.length > 0);
  assert.ok(v.actions.length > 0 && v.actions.length <= 3);
});

test("without a weekly pull, Instagram falls back to the labelled estimate", () => {
  const parts: VersusInputs = { ...d, week: { ...d.week, empty: true, brands: [], dominant: null, posts: [], outliers: [] } };
  const out = buildVersus(ds, parts);
  const ig = out.channels.find((c) => c.k === "instagram")!;
  assert.equal(ig.source, "estimate");
  assert.deepStrictEqual(ig.cells.map((c) => c.v), d.attention.channels.find((c) => c.k === "instagram")!.shares.map((s) => s.n));
  assert.equal(out.hero?.screen, "comp");
});

test("empty inputs give an empty view", () => {
  const blank = {
    ...d,
    week: { ...d.week, empty: true, brands: [], dominant: null, posts: [], outliers: [] },
    kw: { ...d.kw, empty: true, brandDemand: [] },
    attention: { ...d.attention, empty: true, channels: [], blended: [] },
    gads: { ...d.gads, empty: true, brands: [] },
    site: { ...d.site, empty: true, scorecards: [] },
    seo: { ...d.seo, empty: true, sov: [] },
  };
  const out = buildVersus(ds, blank);
  assert.equal(out.empty, true);
  assert.equal(out.edges.length, 0);
  assert.equal(out.hero, null);
});

test("winState: a #1 needs a clear margin to count as a win", () => {
  const mk = (vals: number[]) =>
    ({ cells: vals.map((x, i) => ({ brand: `b${i}`, v: x, rank: 1 + vals.filter((y) => y > x).length })) }) as unknown as Parameters<typeof winState>[0];
  assert.equal(winState(mk([15, 12, 6]), "b0"), "win");
  assert.equal(winState(mk([86, 80, 74]), "b0"), "tie"); // 7.5% ahead: thin
  assert.equal(winState(mk([1, 1, 0]), "b0"), "tie");
  assert.equal(winState(mk([1, 5]), "b0"), null);
});
