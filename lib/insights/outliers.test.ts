import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import type { ScreenId } from "@/lib/model/dashboard";
import type { OutlierView } from "@/lib/model/dashboard";
import {
  brandNeedles,
  compact,
  distinctLearn,
  findOutliers,
  hookOf,
  learnLine,
  multipleLabel,
  offerOf,
  OUTLIER_FLOOR_Q,
  OUTLIER_RULE,
  outlierFloor,
  outlierOf,
  quantile,
  sizeBand,
  stripWithout,
  topicsOf,
  uniqueByItem,
  whyLine,
  whyTraits,
} from "./outliers";

const load = (f: string) => withDatasetDefaults(JSON.parse(readFileSync(f, "utf8"))) as unknown as Dataset;
const fixture = load("data/demo/yogabar/fixture-2026-12-21/dataset.json");
const served = load("data/demo/yogabar/dataset.json");

type It = { id: string; g: string; v: number; collab?: boolean };
const opts = { groupOf: (t: It) => t.g, valueOf: (t: It) => t.v, idOf: (t: It) => t.id, baseOf: (t: It) => !t.collab };
const mk = (g: string, vs: number[]): It[] => vs.map((v, i) => ({ id: `${g}${i}`, g, v }));

test("findOutliers: fewer than 5 items gives none", () => {
  assert.deepEqual(findOutliers(mk("a", [1, 1, 1, 100]), opts), []);
});

test("findOutliers: a median of 0 gives none", () => {
  assert.deepEqual(findOutliers(mk("a", [0, 0, 0, 0, 0, 50]), opts), []);
});

test("findOutliers: exactly 3× the median is an outlier; just under is not", () => {
  const hits = findOutliers(mk("a", [10, 10, 10, 10, 10, 30, 29]), opts);
  assert.deepEqual(hits.map((h) => h.value), [30]);
  assert.equal(hits[0].multiple, 3);
  assert.equal(hits[0].usual, 10);
  assert.equal(hits[0].n, 7);
});

test("findOutliers: collabs stay out of the base but can be hits", () => {
  const xs: It[] = [...mk("a", [10, 10, 10, 10, 10]), { id: "c", g: "a", v: 40, collab: true }, { id: "d", g: "a", v: 1000, collab: true }];
  const hits = findOutliers(xs, opts);
  assert.deepEqual(hits.map((h) => h.item.id), ["d", "c"]);
  assert.ok(hits.every((h) => h.usual === 10 && h.n === 5));
});

test("findOutliers: per group, deterministic, sorted by multiple then id", () => {
  const xs = [...mk("b", [5, 5, 5, 5, 5, 50]), ...mk("a", [10, 10, 10, 10, 10, 100, 100])];
  const a = findOutliers(xs, opts);
  const b = findOutliers([...xs].reverse(), opts);
  assert.deepEqual(a.map((h) => h.item.id), b.map((h) => h.item.id));
  assert.deepEqual(a.map((h) => h.item.id), ["a5", "a6", "b5"]);
  assert.ok(a.every((h) => h.multiple >= 3));
});

test("findOutliers: strong = robust z on log values >= 3", () => {
  const hits = findOutliers(mk("a", [10, 11, 12, 13, 14, 15, 1000]), opts);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].strong, true);
  assert.ok(hits[0].z >= 3);
});

test("formatting helpers", () => {
  assert.equal(compact(71900), "71.9K");
  assert.equal(compact(222700), "223K");
  assert.equal(compact(1750000), "1.75M");
  assert.equal(compact(9761), "9,761");
  assert.equal(multipleLabel(28.4), "28× usual");
  assert.equal(multipleLabel(4.86), "4.9× usual");
  assert.equal(learnLine([]), "No clear trait in public data.");
  assert.equal(learnLine(["a reel", null, "a reel", "x", "y", "z"]), "Likely why: a reel; x; y.");
});

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  test(`outliers (${name}): rule, at most 3 per screen, top 3 without unusual, images are local files`, () => {
    const d = buildDashboard(ds);
    const o = d.outliers!;
    assert.equal(o.rule, OUTLIER_RULE);
    assert.ok(o.top.length <= 3);
    assert.ok(!o.top.some((v) => v.flags.includes("unusual")), "no unusual item on Overview");
    assert.equal(new Set(o.top.map((v) => v.screen)).size, o.top.length, "at most one per screen");
    for (const [k, xs] of Object.entries(o.byScreen)) {
      assert.ok(xs!.length <= 3, `${k}: ${xs!.length}`);
      assert.ok(o.rules[k as keyof typeof o.rules], `${k} states its rule`);
      assert.ok(xs!.filter((v) => !v.isClient).every((v, i, arr) => arr.findIndex((x) => x.item.brand === v.item.brand) === i), `${k}: one rival item per brand`);
    }
    for (const v of o.all) {
      if (v.kind !== "fix" && (v.channel === "posts" || v.channel === "reels" || v.channel === "meta" || v.channel === "google" || v.channel === "tagged")) assert.ok(v.multiple >= 3, `${v.id}: ${v.multiple}`);
      assert.equal(v.kind === "copy", !v.isClient, `${v.id}: copy is a rival's`);
      assert.ok(/^(Likely why: .+\.|No clear trait in public data\.|Top 3 today: .+\.|Out of stock on .+ when captured, for “.+”; public data can't show why\.)$/.test(v.learn), v.learn);
      if (v.item.img) {
        assert.ok(v.item.img.startsWith("/"), `${v.id}: local image`);
        assert.ok(existsSync(path.join("public", v.item.img)), `${v.id}: ${v.item.img} exists`);
      }
      if (v.channel === "ai" || v.channel === "search") assert.equal(v.item.img, null);
    }
  });
}

test("outliers (served demo): the 332-day static is the client's Meta outlier, and Overview has a Copy and a Double down", () => {
  const o = buildDashboard(served).outliers!;
  const mine = o.byScreen.ads?.find((v) => v.isClient && v.channel === "meta");
  assert.ok(mine, "client Meta outlier");
  assert.equal(mine.value, "332 days");
  assert.ok(mine.multiple >= 20);
  assert.ok(o.top.some((v) => v.kind === "copy"));
  assert.ok(o.top.some((v) => v.kind === "double-down" || v.kind === "fix"));
});

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  test(`outliers (${name}): no item twice on a screen; a finding's outlier item carries its multiple`, () => {
    const d = buildDashboard(ds);
    const all = d.outliers!.all;
    assert.equal(new Set(all.map((v) => `${v.screen}|${v.item.id}`)).size, all.length, "one view per item and screen");
    for (const [k, v] of Object.entries(d.screens)) {
      if (!v || k === "ai") continue;
      const ex = (v.findings ?? []).flatMap((f) => f.exemplars);
      const ids = new Set(ex.map((e) => e.id));
      const imgs = new Set(ex.map((e) => e.img).filter(Boolean));
      for (const o of v.outliers ?? []) {
        assert.ok(!ids.has(o.item.id), `${k}: ${o.item.id} is in a finding and the strip`);
        assert.ok(!o.item.img || !imgs.has(o.item.img), `${k}: ${o.item.img} is in a finding and the strip`);
      }
      for (const e of ex) {
        const o = outlierOf(all, k as ScreenId, e);
        if (o && o.kind !== "fix") {
          assert.equal(e.outlier?.label, o.multipleLabel, `${k}: ${e.id} carries its multiple`);
          // The thumbnail's number is the one the multiple is of.
          assert.ok(e.num.includes(o.value), `${k}: ${e.id} shows ${o.value}, the number its multiple is of`);
        }
      }
    }
  });
}

test("stripWithout backfills from the screen's other outliers and keeps the pick rule", () => {
  const d = buildDashboard(served);
  const all = d.outliers!.all;
  const first = d.outliers!.byScreen.ads ?? [];
  if (!first.length) return;
  const shown = { ids: new Set([first[0].item.id]), imgs: new Set<string>() };
  const strip = stripWithout(all, "ads", shown);
  assert.ok(!strip.some((v) => v.item.id === first[0].item.id));
  assert.ok(strip.length <= 3);
  assert.ok(strip.every((v) => v.screen === "ads"));
});

test("uniqueByItem keeps the first view of an item per screen", () => {
  const all = buildDashboard(served).outliers!.all;
  const twice = [...all, ...all];
  assert.deepEqual(uniqueByItem(twice), uniqueByItem(all));
});

// ---------------------------------------------------------------- the floor (minimum reach)

test("findOutliers: a brand with a tiny usual cannot make an ordinary result an outlier (pooled floor)", () => {
  // Brand "a" usually gets 60; its 1,093 is 18× that but below the top quarter of every brand's items.
  const xs = [...mk("a", [50, 55, 60, 60, 65, 1093]), ...mk("b", [1400, 1500, 1500, 1600, 2000, 2500]), ...mk("c", [700, 800, 900, 1000, 1200])];
  const floor = outlierFloor(xs, opts);
  assert.equal(floor, quantile(xs.map((x) => x.v), OUTLIER_FLOOR_Q));
  assert.ok(floor > 1093, `floor ${floor}`);
  assert.deepEqual(findOutliers(xs, opts).map((h) => h.item.id), []);
  // Without the floor the same item is an 18× outlier.
  const off = findOutliers(xs, { ...opts, floorQ: 0 });
  assert.deepEqual(off.map((h) => h.item.id), ["a5"]);
  assert.ok(off[0].multiple > 18 && off[0].floor === 0);
});

test("findOutliers: an item at or above the floor and 3× its usual stays an outlier", () => {
  const xs = [...mk("a", [50, 55, 60, 60, 65, 9000]), ...mk("b", [1400, 1500, 1500, 1600, 2000, 2500])];
  const hits = findOutliers(xs, opts);
  assert.deepEqual(hits.map((h) => h.item.id), ["a5"]);
  assert.ok(hits[0].value >= hits[0].floor && hits[0].floor > 0);
});

test("quantile interpolates like the usual definition", () => {
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(quantile([1, 2, 3, 4], 0.75), 3.25);
  assert.equal(quantile([7], 0.75), 7);
});

test("the on-screen rule states the floor", () => {
  assert.match(OUTLIER_RULE, /3× the brand's usual/);
  assert.match(OUTLIER_RULE, /top quarter of all brands' items/);
});

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  test(`outliers (${name}): every creator-post outlier clears the top quarter of all brands' tagged plays`, () => {
    const o = buildDashboard(ds).outliers!;
    const plays = (ds.taggedPosts ?? []).filter((t) => t.plays > 0).map((t) => t.plays);
    const floor = quantile(plays, OUTLIER_FLOOR_Q);
    for (const v of o.all.filter((x) => x.channel === "tagged")) {
      const t = ds.taggedPosts.find((x) => (x.short_code || x.id) === v.item.id)!;
      assert.ok(t.plays >= floor, `${v.id}: ${t.plays} plays under the floor ${floor}`);
    }
  });
}

// ---------------------------------------------------------------- why-lines

test("hookOf: short first sentence quoted whole, long one cut to 6 words; hashtags, mentions, emoji dropped", () => {
  assert.equal(hookOf("Count your reps. Count your macros. 🧮\n#Gym"), "Count your reps.");
  assert.equal(hookOf("Once I was judged for my weight, my looks and even my existence."), "Once I was judged for my…");
  assert.equal(hookOf("fam time = 31g protein 🙏🏾 @someone\n#ad"), "fam time = 31g protein");
  assert.equal(hookOf("#only #hashtags\n😂"), null);
  assert.equal(hookOf(""), null);
});

test("hookOf, offerOf, topicsOf leave out words that name a tracked brand", () => {
  const needles = brandNeedles([{ name: "Acme Crunch", short: "Acme", aliases: ["AcmeCrunch"], ig_handle: "acme.crunch", domain: "acmecrunch.in" } as never]);
  assert.equal(hookOf("Acme Crunch is here", needles), null);
  assert.equal(offerOf("use code ACMECRUNCH10 now", needles), "an offer in the copy (a discount code)");
  assert.equal(topicsOf("#acmecrunch #oats", needles), "topic words: #oats");
});

test("offerOf quotes codes, % off and prices as written; a bare offer word is named", () => {
  assert.equal(offerOf("Use MAX20 for 20% off. No cheating!"), "an offer in the copy (code MAX20, “20% off”)");
  assert.equal(offerOf("You can use my code TUSHMB for an extra discount!"), "an offer in the copy (code TUSHMB)");
  assert.equal(offerOf("Now at ₹ 199 only"), "an offer in the copy (the price ₹199)");
  assert.equal(offerOf("Big sale this week"), "the word “sale” in the copy");
  assert.equal(offerOf("Breakfast doesn't have to be boring"), null);
});

test("topicsOf: rule words from the copy, else from hashtags, plus one topical hashtag; generic tags skipped", () => {
  assert.equal(topicsOf("So delicious with chocolate\n#fyp #explorepage #overnightoats"), "topic words: delicious, #overnightoats");
  assert.equal(topicsOf("Batao..\n#powerlifting #gym #trendingreels"), "topic words: #gym, #powerlifting");
  assert.equal(topicsOf("hello there #fyp #viralreels #28december"), null);
});

test("whyTraits: the lead says format, creator size, followers and reach past them; nothing past the data", () => {
  const t = whyTraits({ format: "reel", creator: { handle: "maker", followers: 2697 }, plays: 71900, text: "" });
  assert.equal(t.lead, "a reel by @maker, a nano creator with 2,697 followers (plays 27× their followers)");
  assert.deepEqual(t.rest, []);
  // Nothing distinctive: the line says what the number rests on.
  assert.equal(whyLine(t), "Likely why: a reel by @maker, a nano creator with 2,697 followers (plays 27× their followers); no other clear trait in public data.");
  const big = whyTraits({ format: "reel", creator: { handle: "big", followers: 246_000 }, plays: 1093, paid: true, text: "Laayek banoo..\n#gym" });
  assert.equal(big.lead, "a disclosed paid reel by @big, a macro creator with 246,000 followers");
  assert.equal(whyLine(big), "Likely why: a disclosed paid reel by @big, a macro creator with 246,000 followers; opens “Laayek banoo..”; topic words: #gym.");
  assert.equal(whyTraits({ format: "reel", creator: { handle: "x", followers: null }, text: "" }).lead, "a reel by @x (profile not captured)");
  assert.equal(whyTraits({ format: "carousel", ads: 2, text: "" }).lead, "a carousel run as 2 ads");
  assert.equal(whyTraits({ format: "reel", partner: "chef", paid: true, text: "" }).lead, "a paid-partnership reel with @chef");
  assert.deepEqual([sizeBand(9_999), sizeBand(10_000), sizeBand(100_000), sizeBand(1_000_000)], ["nano", "micro", "macro", "mega"]);
});

test("distinctLearn: two outliers with the same line get different ones, the bigger keeps its own", () => {
  const base = { channel: "posts", screen: "content", kind: "copy", isClient: false, metric: "likes + comments", usual: "100", n: 9, strong: false, flags: [], learn: "Likely why: a reel." };
  const a = { ...base, id: "posts:a", item: { id: "a", date: "posted 1 Dec 2026" }, value: "900", multiple: 9, multipleLabel: "9× usual" } as unknown as OutlierView;
  const b = { ...base, id: "posts:b", item: { id: "b", date: "posted 2 Dec 2026" }, value: "500", multiple: 5, multipleLabel: "5× usual" } as unknown as OutlierView;
  const [x, y] = distinctLearn([b, a]);
  assert.equal(y.learn, "Likely why: a reel.");
  assert.notEqual(x.learn, y.learn);
  assert.match(x.learn, /500/);
});

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  test(`outliers (${name}): why-lines are item-specific and never repeat`, () => {
    const d = buildDashboard(ds);
    const o = d.outliers!;
    const lines = o.all.map((v) => v.learn);
    assert.equal(new Set(lines).size, lines.length, "no two outliers share a why-line");
    for (const v of o.all) {
      assert.ok(!/gym and recovery angle/.test(v.learn), `${v.id}: generic niche phrase`);
      if (v.channel === "tagged") assert.match(v.learn, /^Likely why: an? (disclosed paid )?(reel|carousel|post) by @/, `${v.id}: names the creator`);
    }
    // Per screen too, strip and findings together (a finding's outlier carries its line).
    for (const [k, sv] of Object.entries(d.screens)) {
      const shown = [...(sv?.outliers ?? []).map((v) => v.learn), ...(sv?.findings ?? []).flatMap((f) => f.exemplars).map((e) => e.outlier?.learn).filter(Boolean)];
      const ids = [...(sv?.outliers ?? []).map((v) => v.item.id), ...(sv?.findings ?? []).flatMap((f) => f.exemplars).filter((e) => e.outlier).map((e) => e.id)];
      const byLine = new Map<string, Set<string>>();
      shown.forEach((l, i) => byLine.set(l!, new Set([...(byLine.get(l!) ?? []), ids[i]])));
      for (const [l, s] of byLine) assert.equal(s.size, 1, `${k}: "${l}" on ${[...s].join(", ")}`);
    }
    const top = o.top.map((v) => v.learn);
    assert.equal(new Set(top).size, top.length, "Overview: distinct lines");
  });

  test(`outliers (${name}): a creator-post outlier shows its stored thumbnail when one was captured`, () => {
    const o = buildDashboard(ds).outliers!;
    for (const v of o.all.filter((x) => x.channel === "tagged")) {
      const t = ds.taggedPosts.find((x) => (x.short_code || x.id) === v.item.id)!;
      // No tagged image: the same post's stored image as a brand's own (collab) post stands in.
      const post = (ds.igWeekPosts ?? []).find((p) => p.shortcode === t.short_code && p.image_path);
      assert.equal(v.item.img, t.image_path ?? post?.image_path ?? null);
    }
  });
}

test("served demo: creator rows carry stored pictures, and the creator list uses them", () => {
  const d = buildDashboard(served);
  const withPic = (served.creators ?? []).filter((c) => c.pic_path);
  if (!withPic.length) return;
  for (const c of d.creators) {
    const row = served.creators.find((x) => `@${x.username}` === c.u);
    assert.equal(c.pic ?? null, row?.pic_path ?? null, c.u);
    if (c.pic) assert.ok(existsSync(path.join("public", c.pic)), c.pic);
  }
});
