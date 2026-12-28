import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, ProspectPost, ProspectRow } from "@/lib/model/rows";
import { buildInfluencers } from "./influencers";
import { buildProspects, categoryVocabulary, nichePlays, prospectTier } from "./prospects";
import { kfmt } from "./format";

const dir = join(process.cwd(), "data/demo/yogabar");
const demo = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function post(over: Partial<ProspectPost> = {}): ProspectPost {
  return {
    url: "https://www.instagram.com/p/x/",
    shortcode: "x",
    thumb_path: null,
    type: "Video",
    likes: 500,
    comments: 20,
    plays: null,
    caption: "High protein paneer breakfast recipe from Mumbai",
    timestamp: "2026-12-18T10:00:00.000Z",
    mentions: [],
    hashtags: ["breakfast"],
    paid_partnership: false,
    ...over,
  };
}
function prospect(u: string, over: Partial<ProspectRow> = {}): ProspectRow {
  return {
    client_id: demo.client.id,
    username: u,
    full_name: u,
    bio: "Easy healthy recipes | Mumbai",
    followers: 20_000,
    following: 100,
    posts_count: 300,
    verified: false,
    is_business: false,
    category: null,
    external_url: null,
    profile_url: `https://www.instagram.com/${u}/`,
    pic_path: null,
    discovered_via: ["overnightoats"],
    surfaced_post: null,
    recent_posts: Array.from({ length: 6 }, () => post()),
    fetched_at: "2026-12-22T00:00:00Z",
    ...over,
  };
}
const client = demo.brands.find((b) => b.is_client)!;
const rival = demo.brands.find((b) => !b.is_client && b.ig_handle)!;

test("prospects: tiers by follower count", () => {
  assert.equal(prospectTier(0), "nano");
  assert.equal(prospectTier(9_999), "nano");
  assert.equal(prospectTier(10_000), "micro");
  assert.equal(prospectTier(99_999), "micro");
  assert.equal(prospectTier(100_000), "mid");
  assert.equal(prospectTier(1_000_000), "macro");
});

test("prospects: engagement is the median (likes + comments) / followers, hidden likes left out", () => {
  const posts = [post({ likes: 100, comments: 0 }), post({ likes: 300, comments: 0 }), post({ likes: 200, comments: 0 }), post({ likes: -1, comments: 5 })];
  const g = buildProspects({ ...demo, prospects: [prospect("er_test", { followers: 10_000, recent_posts: posts })] });
  const v = g.prospects[0];
  assert.equal(v.er, 2); // median of 1%, 3%, 2%
  assert.equal(v.erLabel, "2.0%");
  assert.equal(v.sampleN, 3);
  assert.ok(v.flags.some((f) => f.t === "Likes hidden on 1 of 4 posts"));
});

test("prospects: engagement is not scored on fewer than 3 visible posts", () => {
  const posts = [post(), post({ likes: -1 }), post({ likes: -1 })];
  const v = buildProspects({ ...demo, prospects: [prospect("few", { recent_posts: posts })] }).prospects[0];
  assert.equal(v.er, null);
  assert.equal(v.erLabel, "–");
});

test("prospects: competitor ties are flagged and cut the fit", () => {
  const clean = prospect("clean_one");
  const tied = prospect("tied_one", { recent_posts: [post({ mentions: [rival.ig_handle!] }), ...clean.recent_posts.slice(1)] });
  const g = buildProspects({ ...demo, prospects: [clean, tied] });
  const a = g.prospects.find((p) => p.u === "clean_one")!;
  const b = g.prospects.find((p) => p.u === "tied_one")!;
  assert.ok(b.flags.some((f) => f.tone === "bad" && f.t.includes(rival.short)));
  assert.ok(b.fitReasons.some((r) => r.pts < 0 && r.t.includes(rival.short)));
  assert.ok(a.fit - b.fit >= 14, `${a.fit} vs ${b.fit}`);
  assert.ok(a.flags.some((f) => f.tone === "good"));
});

test("prospects: a handle variant in mentions or hashtags counts as a tie", () => {
  const p = prospect("variant", { recent_posts: [post({ hashtags: [`${rival.ig_handle!.replace(/\./g, "")}fit`] }), post({ mentions: [`${rival.ig_handle}fit`] })] });
  const v = buildProspects({ ...demo, prospects: [p] }).prospects[0];
  assert.ok(v.flags.some((f) => f.tone === "bad" && f.t.includes(rival.short)), JSON.stringify(v.flags));
});

test("prospects: creators who already post about the client are excluded", () => {
  const tied = prospect("already_ours", { recent_posts: [post({ caption: `Loving my @${client.ig_handle} bar` }), post()] });
  const g = buildProspects({ ...demo, prospects: [tied, prospect("untapped")] });
  assert.deepEqual(g.prospects.map((p) => p.u), ["untapped"]);
  assert.match(g.method.excluded, /1 already posting about/);
});

test("prospects: tracked creators and brand accounts are excluded", () => {
  const known = demo.creators[0].username;
  const g = buildProspects({ ...demo, prospects: [prospect(known), prospect(rival.ig_handle!), prospect("fresh")] });
  assert.deepEqual(g.prospects.map((p) => p.u), ["fresh"]);
});

test("prospects: creators abroad or under 40 go to Also seen, after the main list", () => {
  const abroad = prospect("abroad", { bio: "Healthy recipes 🇬🇧 London", recent_posts: Array.from({ length: 6 }, () => post({ caption: "High protein oats breakfast" })) });
  const weak = prospect("weak", { bio: "Comedy and travel", followers: 2_000_000, recent_posts: [post({ caption: "travel vlog", hashtags: [], likes: 10, timestamp: "2026-06-01T00:00:00Z" })] });
  const g = buildProspects({ ...demo, prospects: [weak, abroad, prospect("good")] });
  assert.equal(g.prospects[0].u, "good");
  assert.equal(g.prospects[0].alsoSeen, undefined);
  assert.match(g.prospects.find((p) => p.u === "abroad")!.alsoSeen!, /outside India/);
  assert.match(g.prospects.find((p) => p.u === "weak")!.alsoSeen!, /below 40/);
});

test("prospects: demo data is ranked, scored 0-100 and every reason carries a number", () => {
  const g = buildProspects(demo);
  assert.equal(g.empty, false);
  assert.ok(g.prospects.length > 0);
  const main = g.prospects.filter((p) => !p.alsoSeen);
  for (let i = 1; i < main.length; i++) assert.ok(main[i - 1].fit >= main[i].fit - 1, "main list sorted by fit");
  for (const p of g.prospects) {
    assert.ok(p.fit >= 0 && p.fit <= 100);
    const sum = p.fitReasons.reduce((s, r) => s + r.pts, 0);
    assert.ok(Math.abs(sum - p.fit) <= 4, `${p.u}: reasons ${sum} vs fit ${p.fit}`);
    for (const r of p.fitReasons) assert.match(r.t, /\d|No play counts|No recent posts|not scored/, `${p.u}: ${r.t}`);
    assert.ok(p.thumbs.length <= 3);
  }
  assert.ok(main.every((p) => p.fit >= 40));
  assert.match(g.source, /pulled 22 Dec 2026/);
  assert.equal(g.stats.length, 4);
});

test("prospects: niche plays agree with the tracker insight on the same screen", () => {
  const np = nichePlays(demo);
  const best = [...np.med].sort((a, b) => b[1] - a[1])[0];
  const ins = buildInfluencers(demo).inflIns.map((i) => i.p).join(" ");
  assert.ok(ins.includes(`median ${kfmt(best[1])} plays`), `${best[0]} ${kfmt(best[1])} not in: ${ins}`);
});

test("prospects: category vocabulary comes from the client's keywords, not brand names", () => {
  const v = categoryVocabulary(demo);
  assert.ok(v.length > 5);
  for (const b of demo.brands) assert.ok(!v.includes((b.ig_handle ?? "").toLowerCase()));
  const other = clone(demo);
  other.client.seo_keywords = ["running shoes"];
  other.client.ai_questions = [];
  other.client.category = "sneaker";
  other.taggedPosts = [];
  assert.deepEqual(categoryVocabulary(other).sort(), ["running", "shoe", "sneaker"]);
});

test("prospects: generic with renamed brands", () => {
  const before = buildProspects(demo);
  const ds = clone(demo);
  const names = ["Alpha Foods", "Bravo Snacks", "Charlie Nutrition", "Delta Bites", "Echo Grains"];
  ds.brands.forEach((b, i) => {
    const old = b.ig_handle;
    b.name = names[i];
    b.short = names[i].split(" ")[0];
    b.ig_handle = `${names[i].toLowerCase().replace(/\s+/g, "")}_official`;
    b.aliases = [];
    // keep the creators' links to the brand: rewrite the handle in their posts
    for (const p of ds.prospects)
      for (const x of p.recent_posts) {
        x.mentions = x.mentions.map((m) => (old && m.toLowerCase().startsWith(old) ? b.ig_handle! : m));
        if (old) x.caption = x.caption.split(old).join(b.ig_handle!);
      }
  });
  ds.client.name = names[0];
  const after = buildProspects(ds);
  const json = JSON.stringify(after);
  for (const b of demo.brands) {
    if (b.ig_handle) assert.ok(!json.includes(`(${b.short}`) || b.short.length < 4, `old brand ${b.short} leaked`);
  }
  // creators without competitor ties score the same
  const untied = before.prospects.filter((p) => !p.flags.some((f) => f.t.startsWith("Already posts about")));
  for (const p of untied) {
    const q = after.prospects.find((x) => x.u === p.u);
    assert.ok(q, p.u);
    assert.equal(q!.fit, p.fit, p.u);
  }
});

test("prospects: empty dataset gives an empty view", () => {
  const g = buildProspects({ ...demo, prospects: [] });
  assert.equal(g.empty, true);
  assert.deepEqual(g.prospects, []);
  assert.deepEqual(g.stats, []);
  assert.equal(g.source, "");
});
