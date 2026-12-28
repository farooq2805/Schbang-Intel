import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, GoogleAdCreativeRow } from "@/lib/model/rows";
import { ALWAYS_ON_DAYS, BURST_DAYS, GAD_CAP, THEME_DEFS, buildGoogleAds, snippet, themesIn } from "./gads";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const v = buildGoogleAds(demo);
const client = demo.brands.find((b) => b.is_client)!;
const rows = demo.googleAdCreatives;

test("gads: empty dataset gives an empty view", () => {
  const ds = clone(demo);
  ds.googleAdCreatives = [];
  const e = buildGoogleAds(ds);
  assert.equal(e.empty, true);
  assert.equal(e.gallery.length, 0);
});

test("gads: deterministic", () => {
  assert.deepStrictEqual(buildGoogleAds(clone(demo)), v);
});

test("gads: one totals row per brand, client first, counts match the rows", () => {
  assert.equal(v.empty, false);
  assert.equal(v.brands.length, demo.brands.length);
  assert.equal(v.brands[0].brand, client.name);
  assert.equal(v.brands[0].me, true);
  for (const b of v.brands) {
    const id = demo.brands.find((x) => x.name === b.brand)!.id;
    const mine = rows.filter((r) => r.brand_id === id);
    assert.equal(b.n, mine.length, b.short);
    assert.equal(b.byFormat.reduce((a, f) => a + f.n, 0), b.n, `${b.short} formats sum to n`);
    for (const p of b.byPlatform) {
      assert.equal(p.n, mine.filter((r) => r.platforms.includes(p.k as GoogleAdCreativeRow["platforms"][number])).length);
      assert.equal(p.capped === true, p.n >= GAD_CAP);
      assert.equal(p.display, p.n >= GAD_CAP ? `${p.n}+` : String(p.n));
    }
    assert.equal(b.alwaysOn, mine.filter((r) => r.served_days >= ALWAYS_ON_DAYS).length);
    assert.equal(b.burst, mine.filter((r) => r.served_days <= BURST_DAYS).length);
  }
  assert.equal(v.gallery.length, rows.length);
  assert.equal(v.platforms.reduce((a, p) => a + p.n, 0) >= rows.length, true);
});

test("gads: a brand with no ads is an opportunity, not an error", () => {
  const none = v.brands.filter((b) => b.empty);
  assert.ok(none.length >= 1);
  for (const b of none) {
    assert.equal(b.n, 0);
    assert.ok(b.emptyReason);
    assert.ok(v.insights.some((i) => i.h.startsWith(`${b.short}: 0 Google ads`)));
    assert.ok(v.actions.some((a) => a.title.includes(b.short)));
  }
});

test("gads: capped platforms show 30+ and honesty notes are present", () => {
  assert.ok(v.brands.some((b) => b.capped && b.display.endsWith("+")));
  const notes = v.notes.join(" ");
  assert.match(notes, /up to 30/);
  assert.match(notes, /no spend, impressions/);
  assert.match(notes, /Performance Max/);
  assert.match(v.source, /latest up to 30 per platform per brand/);
});

test("gads: gallery images are local /demo/ paths; text ads carry copy", () => {
  for (const c of v.gallery) {
    if (c.image) assert.ok(c.image.startsWith("/demo/"), c.image);
    assert.match(c.link, /^https:\/\/adstransparency\.google\.com\//);
  }
  assert.ok(v.gallery.some((c) => c.format === "TEXT" && c.title && !c.image));
  // client first
  const firstOther = v.gallery.findIndex((c) => !c.me);
  assert.ok(v.gallery.slice(firstOther).every((c) => !c.me));
});

test("gads: themes count brands' creatives and quote matching lines", () => {
  for (const t of v.themes) {
    assert.equal(t.total, t.byBrand.reduce((a, x) => a + x.n, 0));
    assert.equal(t.clientN, t.byBrand.find((x) => x.me)!.n);
    const def = THEME_DEFS.find((d) => d.k === t.k)!;
    for (const e of t.examples) assert.ok(def.re.test(e.t.replace(/…/g, "")), `${t.k}: ${e.t}`);
  }
  for (let i = 1; i < v.themes.length; i++) assert.ok(v.themes[i - 1].total >= v.themes[i].total);
});

test("gads: themesIn and snippet", () => {
  const r = { ...rows[0], headline: "Order Now. COD Available - Upto 50% Off", description: "26g protein per bar at ₹99", headlines: [], descriptions: [] };
  const ks = themesIn(r);
  for (const k of ["cod", "discount", "protein_grams", "price"]) assert.ok(ks.includes(k), k);
  assert.equal(snippet("short COD text", /COD/), "short COD text");
  const long = `${"word ".repeat(30)}COD Available ${"tail ".repeat(30)}`;
  const s = snippet(long, /COD/);
  assert.ok(s.includes("COD") && s.startsWith("…") && s.endsWith("…") && s.length < 90);
});

test("gads: actions are prescriptive (do + outcome) and insights cite numbers", () => {
  assert.ok(v.actions.length >= 3 && v.actions.length <= 5);
  for (const a of v.actions) {
    assert.ok(a.title && a.do && a.outcome && a.why);
    assert.notEqual(a.title, a.do);
  }
  assert.equal(v.stats.length, 4);
  assert.ok(v.insights.every((i) => /\d/.test(i.h + i.p)));
});

test("gads: live and timeline counts add up", () => {
  for (const r of v.timeline.rows) {
    const b = v.brands.find((x) => x.brand === r.brand)!;
    assert.equal(r.counts.reduce((a, x) => a + x, 0), b.n);
    assert.equal(r.counts.length, v.timeline.months.length);
  }
  for (const r of v.longevity.rows) {
    const b = v.brands.find((x) => x.brand === r.brand)!;
    assert.equal(r.counts.reduce((a, x) => a + x, 0), b.n);
  }
});

test("gads: no brand names are hard-coded (rename survives)", () => {
  const ds = clone(demo);
  const c = ds.brands.find((b) => b.is_client)!;
  c.name = "Acme Crunch";
  c.short = "Acme";
  const r = buildGoogleAds(ds);
  assert.equal(r.brands[0].short, "Acme");
  assert.match(r.headline.title, /Acme/);
});

test("gads: video links are stable YouTube watch URLs, never signed googlevideo playback URLs", () => {
  assert.ok(rows.every((r) => !r.video_url || /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/.test(r.video_url)));
  const ds = clone(demo);
  const r = ds.googleAdCreatives.find((x) => x.format === "VIDEO")!;
  r.video_url = "https://rr1---sn-x.googlevideo.com/videoplayback?expire=1&ip=1.2.3.4";
  assert.equal(buildGoogleAds(ds).gallery.find((c) => c.id === r.creative_id)?.video, null);
});

test("gads: live is read from the pull date when the dataset's asOf is later", () => {
  const ds = clone(demo);
  const pulled = (ds.googleAdCreatives ?? []).map((r) => r.captured_at.slice(0, 10)).sort().at(-1)!;
  const atPull = { ...ds, asOf: pulled };
  const later = { ...ds, asOf: new Date(Date.parse(`${pulled}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10) };
  const a = buildGoogleAds(atPull);
  const b = buildGoogleAds(later);
  assert.ok(a.brands.some((x) => x.live > 0));
  assert.deepStrictEqual(b.brands.map((x) => x.live), a.brands.map((x) => x.live));
  assert.match(b.headline.body, new RegExp(`before the .* pull`));
  assert.doesNotMatch(a.headline.body, /before the/);
});
