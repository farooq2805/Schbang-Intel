import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildAds, buildGoogleAds, buildMetaAds, metaDestination } from "./ads";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8")) as Record<string, unknown>;

const KEYS = ["metaRows", "legF", "legD", "adsIns", "gstat", "ghead", "gmix", "legG", "gIns"] as const;

for (const k of KEYS) {
  test(`ads: ${k} matches golden`, () => {
    const out = buildAds(dataset) as Record<string, unknown>;
    assert.deepStrictEqual(out[k], golden[k]);
  });
}

test("ads: builders are split by channel", () => {
  assert.deepStrictEqual(Object.keys(buildMetaAds(dataset)).sort(), ["adsIns", "legD", "legF", "metaRows"]);
  assert.deepStrictEqual(Object.keys(buildGoogleAds(dataset)).sort(), ["gIns", "ghead", "gmix", "gstat", "legG"]);
});

test("ads: destination classifier", () => {
  assert.equal(metaDestination({ link_url: null }), "No link");
  assert.equal(metaDestination({ link_url: "https://link.blinkit.com/x" }), "Quick commerce");
  assert.equal(metaDestination({ link_url: "https://www.amazon.in/dp/1" }), "Marketplace");
  assert.equal(metaDestination({ link_url: "https://brand.example/p" }), "Own site / app");
});

test("ads: works for another client (no hard-coded brands)", () => {
  // Make the first competitor the client: copy must follow the dataset.
  const brands = dataset.brands.map((b) => ({ ...b, is_client: b.sort === 2, sort: b.sort === 2 ? -1 : b.sort }));
  const ds: Dataset = { ...dataset, brands, client: { ...dataset.client, name: brands.find((b) => b.is_client)!.name } };
  const out = buildAds(ds);
  const me = brands.find((b) => b.is_client)!;
  assert.equal(out.metaRows[0].short, me.short);
  assert.equal(out.metaRows[0].me, true);
  assert.equal(out.gstat[0].brand, me.name);
  for (const i of [...out.adsIns, ...out.gIns]) assert.ok(!/Yoga Bar/.test(i.h + i.p), i.p);
});

test("ads: empty dataset does not throw", () => {
  const ds: Dataset = { ...dataset, metaAds: [], googleAds: [] };
  const out = buildAds(ds);
  assert.deepStrictEqual(out.metaRows, []);
  assert.deepStrictEqual(out.adsIns, []);
  assert.equal(out.gstat.length, dataset.brands.length);
  assert.deepStrictEqual(out.gIns, []);
});
