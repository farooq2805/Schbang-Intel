import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { metaStats, metaAdList, metaFootnote, googleFootnote, clientBrand, joinAnd } from "../components/dashboard/screens/Ads.tsx";
import { aiHeadline, qGrid, toggleQ } from "../components/dashboard/screens/Ai.tsx";

const g = JSON.parse(readFileSync(new URL("../data/demo/yogabar/golden.json", import.meta.url), "utf8"));

test("meta stat tiles match the prototype", () => {
  assert.equal(clientBrand(g), "Yoga Bar");
  assert.deepEqual(metaStats(g), {
    live: "103",
    feedPct: "82%",
    feedSub: "18 of 22 sampled ads",
    grams: "6 of 12",
    gramsSub: "25g · 26g · 28g · 31g",
    longest: "325 days",
    longestSub: "“Pure 25g Protein. No Junk. No Bloat.”",
  });
});

test("ad list filters and sorts by days live", () => {
  const all = metaAdList(g.items, "all");
  assert.equal(all.length, g.items.filter((i) => i.src === "meta").length);
  assert.ok(all.every((x, i) => i === 0 || (all[i - 1].days ?? 0) >= (x.days ?? 0)));
  assert.equal(metaAdList(g.items, "Yoga Bar").length, 12);
});

test("footnotes are derived", () => {
  assert.equal(metaFootnote(g), "*Whole Truth and RiteBite counts are ads that name the brand, including retailer ads.");
  assert.match(googleFootnote(g), /RiteBite and True Elements show no ads on their main domains\./);
  assert.equal(joinAnd(["a", "b", "c"]), "a, b and c");
});

test("ai headline and question table", () => {
  assert.deepEqual(aiHeadline(g), { pct: "62%", sub: "15 of 24 answers · 8 buyer questions × 3 engines" });
  assert.equal(qGrid(3), "minmax(0, 1fr) repeat(3, 96px) 56px");
  assert.equal(toggleQ(null, 2), 2);
  assert.equal(toggleQ(2, 2), null);
  assert.equal(toggleQ(2, 3), 3);
});
