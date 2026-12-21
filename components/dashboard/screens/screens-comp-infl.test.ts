import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dashboard } from "@/lib/model/dashboard";
import { competitorCreatives } from "./Competitors";
import { filterCreators, paidSubline, numWord, CREATOR_LIMIT } from "./Influencers";

const g = JSON.parse(
  readFileSync(path.join(process.cwd(), "data/demo/yogabar/golden.json"), "utf8"),
) as Dashboard;
const me = g.comp.find((c) => c.me)!;

test("competitorCreatives: no google, ig before meta, eng desc", () => {
  const rival = g.brands.find((b) => b.b !== me.brand)!.b;
  const list = competitorCreatives(g.items, rival);
  assert.ok(list.length > 0);
  assert.ok(list.every((i) => i.brand === rival && i.src !== "google"));
  const firstMeta = list.findIndex((i) => i.src === "meta");
  if (firstMeta >= 0) assert.ok(list.slice(firstMeta).every((i) => i.src === "meta"));
  const ig = list.filter((i) => i.src === "ig");
  for (let i = 1; i < ig.length; i++) assert.ok(ig[i - 1].eng >= ig[i].eng);
});

test("filterCreators: brand filter and sorts", () => {
  const all = filterCreators(g.creators, "all", "plays");
  assert.equal(all.length, g.creators.length);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].playsN >= all[i].playsN);
  const fol = filterCreators(g.creators, me.brand, "fol");
  assert.ok(fol.every((c) => c.brandList.includes(me.brand)));
  for (let i = 1; i < fol.length; i++) assert.ok(fol[i - 1].folN >= fol[i].folN);
  const ratio = filterCreators(g.creators, "all", "ratio");
  for (let i = 1; i < ratio.length; i++) assert.ok(ratio[i - 1].ratioN >= ratio[i].ratioN);
  assert.equal(CREATOR_LIMIT, 15);
});

test("paidSubline reproduces the prototype copy for the demo", () => {
  assert.equal(paidSubline(g.inflRows, g.inflStats.paid, me.brand, me.short), "All RiteBite. Yoga Bar: none");
  assert.equal(paidSubline(g.inflRows, 0, me.brand, me.short), "None disclosed by any brand");
  assert.equal(numWord(4), "four");
});
