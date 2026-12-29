import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildCreativeGroups } from "./creativeGroups";
import { buildAdIntel, destinationOf, hooksIn, hostOf, isReadable } from "./adintel";
import { ownAds } from "./ads";
import { daysBetween } from "./format";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

test("hook rules match the plain cases and skip near misses", () => {
  assert.deepEqual(hooksIn("Pure 25g Protein. No Junk."), ["protein", "clean"]);
  assert.ok(hooksIn("28g protein | No added sugar").includes("sugar"));
  assert.ok(hooksIn("Shop now at 299/-").includes("price"));
  assert.ok(hooksIn("Use MAX20 for 20% Off").includes("offer"));
  assert.ok(hooksIn("Delivered in 10 mins").includes("delivery"));
  assert.ok(!hooksIn("Magnesium Matrix delivers 440mg").includes("delivery"), "'delivers' is not a delivery promise");
  assert.ok(!hooksIn("vitamins for everyone").includes("delivery"));
});

test("catalogue templates are not readable copy", () => {
  assert.equal(isReadable("{{product.brand}}"), false);
  assert.equal(isReadable(""), false);
  assert.equal(isReadable("Up to 31g protein. No added sugar."), true);
});

test("destinations and hosts", () => {
  assert.equal(destinationOf("https://link.blinkit.com/bln/abc"), "qc");
  assert.equal(destinationOf("https://zepto.com/DeepLink?id=1"), "qc");
  assert.equal(destinationOf("https://mbl.app.link/x"), "app");
  assert.equal(destinationOf("www.example.in/"), "home");
  assert.equal(destinationOf("https://www.example.in/collections/oats"), "category");
  assert.equal(destinationOf("https://www.example.in/products/oats-1kg?x=1"), "product");
  assert.equal(destinationOf(null), "none");
  assert.equal(hostOf("https://link.blinkit.com/bln/abc"), "blinkit.com");
});

test("meta intel counts reconcile with the dataset", () => {
  const v = buildAdIntel(demo);
  assert.equal(v.empty, false);
  for (const b of v.meta.brands) {
    const row = demo.brands.find((x) => x.name === b.brand)!;
    const ads = ownAds(demo, row).filter((a) => a.is_active);
    assert.equal(b.n, ads.length);
    assert.equal(b.formats.reduce((a, f) => a + f.n, 0), b.n);
    assert.equal(b.dests.reduce((a, f) => a + f.n, 0), b.n);
    assert.equal(b.ctas.reduce((a, f) => a + f.n, 0), b.n);
    assert.ok(b.new7 <= b.new30 && b.new30 <= b.n);
    // top ads are the longest-running distinct creatives (own page, product-feed tiles left out), one tile each
    const groups = buildCreativeGroups(demo).filter((g) => g.src === "meta" && g.brandId === row.id && !g.catalogue && g.active);
    const ages = groups.map((g) => g.days ?? -1).sort((x, y) => y - x);
    assert.deepEqual(b.top.map((t) => t.days), ages.slice(0, b.top.length).map((x) => Math.max(0, x)));
    assert.equal(new Set(b.top.map((t) => t.img ?? t.id)).size, b.top.length, "no two top tiles share a picture");
    void daysBetween;
    for (const h of b.hooks) assert.ok(h.n <= b.readable && h.n > 0);
    for (const t of b.top) if (t.img) assert.ok(t.img.startsWith("/demo/"));
    assert.ok(b.soWhat.length > 10);
  }
  assert.ok(/longest-running/i.test(v.meta.pickRule));
});

test("google intel: top ads by days served, surfaces counted per creative", () => {
  const v = buildAdIntel(demo);
  for (const b of v.google.brands) {
    const row = demo.brands.find((x) => x.name === b.brand)!;
    const rows = demo.googleAdCreatives.filter((r) => r.brand_id === row.id);
    assert.equal(b.n, rows.length);
    for (let i = 1; i < b.top.length; i++) assert.ok(b.top[i - 1].days >= b.top[i].days || !b.top[i - 1].t);
    for (const s of b.surfaces) assert.equal(s.n, rows.filter((r) => r.platforms.includes(s.k as never)).length);
    if (b.n) assert.equal(b.longestDays, Math.max(...rows.map((r) => r.served_days)));
  }
});
