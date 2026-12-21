import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bestCreatives, clientBrand, fallbackStats } from "../components/dashboard/screens/Overview.tsx";
import { contentList, socialBrand } from "../components/dashboard/screens/Content.tsx";

const g = JSON.parse(readFileSync(new URL("../data/demo/yogabar/golden.json", import.meta.url), "utf8"));
const client = clientBrand(g);

test("client brand comes from the data", () => {
  assert.equal(client, g.brands[0].b);
  assert.equal(clientBrand({ ...g, client: { name: "X" } }), "X");
});

test("bestCreatives: top 4 posts by vsMed then top 4 meta ads by days, client only", () => {
  const best = bestCreatives(g.items, client);
  assert.equal(best.length, 8);
  assert.ok(best.every((i) => i.brand === client));
  assert.deepEqual(best.slice(0, 4).map((i) => i.src), ["ig", "ig", "ig", "ig"]);
  assert.deepEqual(best.slice(4).map((i) => i.src), ["meta", "meta", "meta", "meta"]);
  const posts = best.slice(0, 4).map((i) => i.vsMed);
  assert.deepEqual(posts, [...posts].sort((a, b) => b - a));
  const ads = best.slice(4).map((i) => i.days);
  assert.deepEqual(ads, [...ads].sort((a, b) => b - a));
  assert.equal(best[0].vsMed, Math.max(...g.items.filter((i) => i.src === "ig" && i.brand === client).map((i) => i.vsMed)));
});

test("contentList filters and sorts like the prototype", () => {
  const all = contentList(g.items, "all", "all", "top");
  assert.equal(all.length, g.items.filter((i) => i.src === "ig").length);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].eng >= all[i].eng);
  const reels = contentList(g.items, client, "reel", "plays");
  assert.ok(reels.length > 0 && reels.every((i) => i.brand === client && i.kindKey === "reel"));
  for (let i = 1; i < reels.length; i++) assert.ok((reels[i - 1].plays ?? 0) >= (reels[i].plays ?? 0));
  const latest = contentList(g.items, "all", "all", "new");
  for (let i = 1; i < latest.length; i++) assert.ok(latest[i - 1].date >= latest[i].date);
});

test("social block falls back to the client for All brands", () => {
  assert.equal(socialBrand(g, "all"), client);
  assert.ok(g.social[socialBrand(g, "all")]);
  assert.equal(socialBrand(g, g.brands[2].b), g.brands[2].b);
});

test("fallback hero tiles derive ranks from comp", () => {
  const s = fallbackStats(g.comp);
  assert.equal(s.length, 4);
  const me = g.comp.find((c) => c.me);
  assert.equal(s[0].v, me.ai);
  assert.equal(s[1].v, me.er);
  assert.match(s[0].s, new RegExp(`of ${g.comp.length} brands`));
});
