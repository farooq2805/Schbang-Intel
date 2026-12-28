import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, ShelfRow } from "@/lib/model/rows";
import { buildShelf, cap, lrPct, platformLabel, untrackedKey, untrackedName } from "./shelf";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

function row(o: Partial<ShelfRow> & { platform: string; query: string; rank: number }): ShelfRow {
  return {
    client_id: "c",
    channel: /amazon|flipkart/i.test(o.platform) ? "ecom" : "quick",
    product_id: `${o.platform}-${o.query}-${o.rank}`,
    name: "Listing",
    brand_id: null,
    brand_raw: "Acme",
    pack_text: "100 g",
    grams: 100,
    price: 100,
    mrp: 125,
    discount_pct: 20,
    available: true,
    inventory: null,
    rating: 4.5,
    rating_count: 100,
    eta: null,
    url: "https://example.com/p",
    location: "Somewhere, City 100001",
    captured_at: "2026-12-22T10:00:00Z",
    ...o,
  };
}

/** Client + one rival, shelf rows given with brand_id "C" / "R" / null. */
function mini(rows: ShelfRow[]): Dataset {
  const ds = structuredClone(demo);
  const client = ds.brands.find((b) => b.is_client)!;
  const rival = ds.brands.find((b) => !b.is_client)!;
  ds.brands = [client, rival];
  ds.shelf = rows.map((r) => ({ ...r, brand_id: r.brand_id === "C" ? client.id : r.brand_id === "R" ? rival.id : null }));
  return ds;
}

test("shelf: helpers", () => {
  assert.deepEqual(lrPct([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(lrPct([0, 0]), [0, 0]);
  assert.equal(platformLabel("BlinkIt"), "Blinkit");
  assert.equal(platformLabel("Swiggy"), "Instamart");
  assert.equal(platformLabel("Nykaa"), "Nykaa");
  assert.equal(untrackedKey("Kellogg’s"), untrackedKey("KELLOGG'S"));
  assert.equal(untrackedName({ brand_raw: null, name: "Pintola All Natural" }), "Pintola");
  assert.equal(untrackedName({ brand_raw: " Sundrop ", name: "x" }), "Sundrop");
  assert.equal(cap("peanut butter"), "Peanut butter");
});

test("shelf: empty dataset gives an empty view", () => {
  const s = buildShelf(mini([]));
  assert.equal(s.empty, true);
  assert.equal(s.brands.length, 0);
});

test("shelf: shares, first-3, coverage, stock and moves on a small shelf", () => {
  const rows = [
    row({ platform: "BlinkIt", query: "bar", rank: 1, brand_id: "R", rating_count: 9000 }),
    row({ platform: "BlinkIt", query: "bar", rank: 2, brand_id: "C", available: false }),
    row({ platform: "BlinkIt", query: "bar", rank: 3, brand_id: null, brand_raw: "Acme" }),
    row({ platform: "BlinkIt", query: "bar", rank: 4, brand_id: "C" }),
    row({ platform: "Amazon", query: "bar", rank: 1, brand_id: "C", grams: 50, price: 100 }),
    row({ platform: "Amazon", query: "bar", rank: 2, brand_id: null, brand_raw: "ACME" }),
    row({ platform: "Amazon", query: "jam", rank: 1, brand_id: null, brand_raw: "Acme" }),
    row({ platform: "Amazon", query: "jam", rank: 2, brand_id: null, brand_raw: "Acme" }),
  ];
  const s = buildShelf(mini(rows));
  assert.equal(s.empty, false);
  assert.equal(s.topN, 4);
  assert.deepEqual(
    s.platforms.map((p) => [p.label, p.channel]),
    [
      ["Blinkit", "quick"],
      ["Amazon", "ecom"],
    ],
  );
  const me = s.brands.find((b) => b.me)!;
  assert.equal(me.positions, 3);
  assert.equal(me.shareLabel, "38%"); // 3 of 8
  assert.equal(me.first3Label, "2 of 3"); // Blinkit bar #2, Amazon bar #1; absent from jam
  assert.equal(me.outOfStock, 1);
  // per-slice shares sum to 100
  for (const sl of [...s.byPlatform, ...s.byQuery]) assert.equal(sl.cells.reduce((a, c) => a + c.share, 0), 100);
  // untracked spellings group under the most common one
  assert.equal(s.rivals[0].name, "Acme");
  assert.equal(s.rivals[0].positions, 4);
  // jam: client absent, Acme owns the first slots
  const jam = s.first3.find((r) => r.query === "jam")!;
  assert.equal(jam.clientSlots, 0);
  assert.equal(jam.owner, "Acme");
  // coverage: best rank per platform
  const cov = s.coverage.find((c) => c.me)!;
  assert.deepEqual(
    cov.cells.map((c) => c.label),
    ["#2 · 2", "#1 · 1"],
  );
  // stock flag for the client's #2 on Blinkit
  assert.equal(s.stock[0].rank, 2);
  assert.equal(s.stock[0].me, true);
  // price per 100 g: client median
  assert.equal(s.price.find((p) => p.query === "bar")!.points.find((p) => p.me)!.per100g, 100); // median of 100, 100, 200
  // moves: every one is a shelf move for the quick-commerce/marketplace team, no rupee outcomes
  assert.ok(s.moves.length >= 2);
  for (const m of s.moves) {
    assert.equal(m.team, "Quick-commerce/Marketplace");
    assert.equal(m.screen, "shelf");
    assert.doesNotMatch(m.outcome, /₹|revenue|crore|Cr\b/i);
  }
  assert.ok(s.moves.some((m) => m.id === "shelf-stock"));
  assert.ok(s.moves.some((m) => m.id === "shelf-take-first")); // rival holds #1 on Blinkit bar
});

test("shelf: demo reads the captured shelf", () => {
  const s = buildShelf(demo);
  assert.equal(s.empty, false);
  assert.equal(s.topN, 15);
  assert.deepEqual(
    s.platforms.map((p) => p.label),
    ["Blinkit", "Zepto", "Instamart", "BigBasket", "Amazon", "Flipkart"],
  );
  assert.deepEqual([...s.queries].sort(), ["muesli", "peanut butter", "protein bar"]);
  const me = s.brands.find((b) => b.me)!;
  assert.equal(me.positions, 58);
  assert.equal(me.rank, 1);
  assert.match(s.capturedLabel, /HSR Layout, Bengaluru, 22 Dec: top 15/);
  // every slice of 18 is captured, 3 first slots each
  assert.equal(s.first3.reduce((a, r) => a + r.slots, 0), 54);
  // social proof leaderboard includes the client
  assert.ok(s.reviewLeaders.some((r) => r.me));
  assert.ok(s.moves.length >= 3 && s.moves.length <= 4);
  assert.ok(s.insights.length >= 3);
  // no tracked brand name is hard-coded: a renamed client flows through
  const ds = structuredClone(demo);
  ds.brands.find((b) => b.is_client)!.short = "Zed";
  assert.match(buildShelf(ds).headline.title, /^Zed /);
});

test("shelf: product cards and your listing vs #1", () => {
  const rows = [
    row({ platform: "BlinkIt", query: "bar", rank: 1, brand_id: "R", rating_count: 9000, price: 80, grams: 50, image_path: "/demo/x/shelf/blinkit-1.jpg" }),
    row({ platform: "BlinkIt", query: "bar", rank: 2, brand_id: null, brand_raw: "Acme", image_path: "https://cdn.example.com/p.jpg" }),
    row({ platform: "BlinkIt", query: "bar", rank: 3, brand_id: "C", rating_count: 300, price: 100, grams: 50, available: false }),
    row({ platform: "Amazon", query: "bar", rank: 1, brand_id: "C", rating_count: 500 }),
    row({ platform: "Amazon", query: "bar", rank: 2, brand_id: "R", rating_count: 5000 }),
    row({ platform: "Amazon", query: "jam", rank: 1, brand_id: null, brand_raw: "Acme", rating_count: 50, price: 200, grams: 400 }),
  ];
  const s = buildShelf(mini(rows));
  // see first: per query, per platform, ranks 1-3 with local images only
  const bar = s.seeFirst!.find((r) => r.query === "bar")!;
  const bl = bar.cells.find((c) => c.label === "Blinkit")!;
  assert.deepEqual(bl.cards.map((c) => c.rank), [1, 2, 3]);
  assert.equal(bl.cards[0].image, "/demo/x/shelf/blinkit-1.jpg");
  assert.equal(bl.cards[1].image, ""); // remote CDN URL never shown
  assert.equal(bl.cards[2].me, true);
  assert.equal(bl.cards[2].available, false);
  assert.equal(bl.cards[0].mrpLabel, "₹125");
  assert.equal(bl.cards[0].discountLabel, "20% off");
  assert.equal(bl.cards[0].per100gLabel, "₹160/100 g");
  assert.equal(bl.clientBest, 3);
  // versus: Blinkit, rival #1 beats an out-of-stock client listing with 30x the ratings
  const vb = s.versus!.find((v) => v.query === "bar" && v.label === "Blinkit")!;
  assert.equal(vb.clientIsFirst, false);
  assert.equal(vb.us!.rank, 3);
  assert.equal(vb.metrics.find((m) => m.k === "Ratings")!.edge, "them");
  assert.equal(vb.metrics.find((m) => m.k === "Price per 100 g")!.edge, "them");
  assert.match(vb.soWhat, /out of stock/);
  assert.match(vb.soWhat, /30x your ratings/);
  // Amazon: client holds #1, compared with the next listing
  const va = s.versus!.find((v) => v.query === "bar" && v.label === "Amazon")!;
  assert.equal(va.clientIsFirst, true);
  assert.equal(va.them.rank, 2);
  assert.equal(va.tone, "good");
  assert.match(va.soWhat, /You hold #1/);
  // jam: client absent
  const vj = s.versus!.find((v) => v.query === "jam")!;
  assert.equal(vj.us, null);
  assert.match(vj.soWhat, /Not in the top/);
  assert.equal(vj.tone, "bad");
  // no rupee outcomes in so-whats beyond prices per 100 g, no revenue claims
  for (const v of s.versus!) assert.doesNotMatch(v.soWhat, /revenue|crore|sales lost/i);
});
