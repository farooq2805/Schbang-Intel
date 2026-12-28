import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, IgWeekPostRow } from "@/lib/model/rows";
import { buildWeek, isUnusual, weekWindows, wowLabelOf, wowPct } from "./week";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

function post(o: Partial<IgWeekPostRow> & { shortcode: string; brand_id: string; posted_at: string }): IgWeekPostRow {
  return {
    owner_username: "x",
    is_collab: false,
    format: "reel",
    likes: 10,
    comments: 0,
    plays: 100,
    caption: "",
    hashtags: [],
    url: `https://www.instagram.com/p/${o.shortcode}/`,
    image_path: null,
    child_count: 0,
    paid_partnership: false,
    coauthors: [],
    captured_at: "2026-12-22T15:00:00.000Z",
    ...o,
  };
}

/** Two brands (client + rival) with only the given week posts / stories. */
function mini(posts: IgWeekPostRow[], stories: Dataset["igStories"] = []): Dataset {
  const ds = structuredClone(demo);
  const client = ds.brands.find((b) => b.is_client)!;
  const rival = ds.brands.find((b) => !b.is_client)!;
  ds.brands = [client, rival];
  ds.igProfiles = ds.igProfiles.filter((p) => p.brand_id === client.id || p.brand_id === rival.id);
  ds.igWeekPosts = posts.map((p) => ({ ...p, brand_id: p.brand_id === "C" ? client.id : rival.id }));
  ds.igStories = stories.map((s) => ({ ...s, brand_id: s.brand_id === "C" ? client.id : rival.id }));
  return ds;
}

test("week: windows are the 7 days ending on the newest capture, and the 7 before", () => {
  const { thisWeek, lastWeek } = weekWindows(demo);
  assert.deepEqual([thisWeek.from, thisWeek.to, lastWeek.from, lastWeek.to], ["2026-12-16", "2026-12-22", "2026-12-09", "2026-12-15"]);
  assert.equal(thisWeek.label, "16–22 Dec");
});

test("week: WoW labels", () => {
  assert.equal(wowPct(3, 2), 50);
  assert.equal(wowPct(3, 0), null);
  assert.equal(wowLabelOf(3, 0), "new");
  assert.equal(wowLabelOf(0, 0), "n/a");
  assert.equal(wowLabelOf(1, 2), "-50%");
  assert.equal(wowLabelOf(50, 2), "25×");
});

test("week: empty dataset gives an empty view", () => {
  const w = buildWeek(mini([]));
  assert.equal(w.empty, true);
  assert.equal(w.dominant, null);
});

test("week: collabs are counted apart and never added to own totals", () => {
  const w = buildWeek(
    mini([
      post({ shortcode: "a", brand_id: "C", posted_at: "2026-12-20T10:00:00Z", likes: 100, comments: 10 }),
      post({ shortcode: "b", brand_id: "C", posted_at: "2026-12-21T10:00:00Z", likes: 5000, comments: 0, is_collab: true, owner_username: "creator" }),
      post({ shortcode: "c", brand_id: "R", posted_at: "2026-12-19T10:00:00Z", format: "carousel", plays: null, likes: 300, comments: 20 }),
      post({ shortcode: "d", brand_id: "R", posted_at: "2026-12-10T10:00:00Z", format: "image", plays: null, likes: 50, comments: 0 }),
    ]),
  );
  const [c, r] = w.brands;
  assert.ok(c.me);
  assert.equal(c.thisWeek.posts, 1);
  assert.equal(c.thisWeek.collabs, 1);
  assert.equal(c.thisWeek.eng, 110);
  assert.equal(c.collabEng, 5000);
  assert.equal(r.thisWeek.eng, 320);
  assert.equal(r.lastWeek.posts, 1);
  assert.equal(r.wowLabel.eng, "6.4×");
  // the rival wins on own engagement despite the client's big collab
  assert.equal(r.rank, 1);
  assert.equal(w.dominant?.brand, r.brand);
  assert.equal(w.posts.length, 3, "this week only, own + collab");
  assert.ok(w.posts.find((p) => p.shortcode === "b")?.collab);
  assert.equal(w.formats[1].winner, "carousel");
});

test("week: hidden likes count as 0 and the card falls back to comments", () => {
  const w = buildWeek(mini([post({ shortcode: "h", brand_id: "R", posted_at: "2026-12-20T10:00:00Z", format: "image", plays: null, likes: null, comments: 7 })]));
  const r = w.brands[1];
  assert.equal(r.thisWeek.eng, 7);
  assert.equal(r.hiddenLikes, 1);
  assert.equal(w.posts[0].metricLabel, "7 comments");
  assert.ok(w.notes.some((n) => n.includes("hid likes")));
});

test("week: a brand that posted nothing this week reads as zero, not missing", () => {
  const w = buildWeek(mini([post({ shortcode: "x", brand_id: "R", posted_at: "2026-12-20T10:00:00Z" })]));
  const c = w.brands[0];
  assert.equal(c.thisWeek.posts, 0);
  assert.equal(c.thisWeek.avgEng, null);
  assert.equal(c.bestFormat, null);
  assert.equal(c.rank, 2);
});

test("week demo: the 744K-play reel is flagged unusual, left out of the ranking, and still leads the outliers", () => {
  const w = buildWeek(demo);
  assert.equal(w.empty, false);
  const big = [...demo.igWeekPosts].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0))[0];
  const rb = demo.brands.find((b) => b.id === big.brand_id)!;
  // 24K likes and 2 comments, 219x the brand's median: likes far above comments
  assert.notEqual(w.dominant?.brand, rb.name);
  assert.equal(w.posts.find((p) => p.shortcode === big.shortcode)?.unusual, true);
  assert.equal(w.brands.find((b) => b.brand === rb.name)?.thisWeek.unusual, 1);
  assert.ok(w.insights.some((i) => /likes and 2 comments/.test(i.h)));
  assert.match(w.rankBasis, /left out of the ranking/);
  assert.equal(w.outliers[0].plays, 744179);
  // the ranking follows engagement without unusual posts
  const byClean = [...w.brands].sort((a, b) => (b.thisWeek.engClean ?? 0) - (a.thisWeek.engClean ?? 0));
  assert.equal(byClean[0].brand, w.dominant?.brand);
  assert.ok(w.outliers.length >= 4 && w.outliers.length <= 8);
  for (const o of w.outliers) assert.ok(o.thisWeek);
  assert.equal(w.brands[0].me, true);
  assert.deepEqual(
    w.brands.map((b) => b.rank).sort(),
    w.brands.map((_, i) => i + 1),
  );
  // totals match the data
  const tw = demo.igWeekPosts.filter((p) => p.posted_at.slice(0, 10) >= "2026-12-16");
  assert.equal(w.posts.length, tw.length);
  assert.equal(
    w.brands.reduce((a, b) => a + b.thisWeek.collabs, 0),
    tw.filter((p) => p.is_collab).length,
  );
  for (const p of w.posts) assert.ok(p.img === null || p.img.startsWith("/demo/"));
});

test("week demo: stories panel, insights and three prescriptive actions", () => {
  const w = buildWeek(demo);
  assert.equal(w.stories.empty, false);
  assert.equal(w.stories.brands.length, demo.brands.length);
  assert.equal(w.stories.brands.reduce((a, b) => a + b.n, 0), demo.igStories.length);
  assert.match(w.stories.note, /no public story views/i);
  const wt = w.stories.brands.find((b) => b.n === 15)!;
  assert.equal(w.stories.leader, wt.short);
  assert.ok(w.insights.length >= 3);
  assert.equal(w.actions.length, 3);
  for (const a of w.actions) assert.ok(a.title && a.why && a.do && a.outcome);
  assert.match(w.rankBasis, /own posts/);
});

test("isUnusual: 20x+ the median with comments under 0.1% of likes", () => {
  assert.equal(isUnusual({ likes: 24244, comments: 2 }, 110), true);
  assert.equal(isUnusual({ likes: 24244, comments: 400 }, 110), false); // comments keep pace
  assert.equal(isUnusual({ likes: 1500, comments: 0 }, 110), false); // under 20x
  assert.equal(isUnusual({ likes: null, comments: 3 }, 110), false);
});
