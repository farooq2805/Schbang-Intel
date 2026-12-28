import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import { channelLine, possessive, times, timeFor, toneFor } from "./tabs";

const dataset = withDatasetDefaults(JSON.parse(readFileSync("data/demo/yogabar/fixture-2026-12-21/dataset.json", "utf8"))) as unknown as Dataset;
const dash = buildDashboard(dataset);
const TABS = ["content", "ads", "ai", "seo", "comp", "infl", "web"] as const;

test("tabs: every listed screen gets a verdict with 2-3 moves", () => {
  for (const k of TABS) {
    const v = dash.tabs[k];
    assert.ok(v, `verdict for ${k}`);
    assert.ok(v.headline.length > 10, k);
    assert.ok(["good", "bad", "warn", "neutral"].includes(v.tone));
    assert.ok(v.moves.length >= 2 && v.moves.length <= 3, `${k}: ${v.moves.length} moves`);
    const ids = new Set(v.moves.map((m) => m.id));
    assert.equal(ids.size, v.moves.length, `${k}: unique move ids`);
    for (const m of v.moves) {
      // a tab's own move, or the Overview move on the same idea (which keeps its deep link)
      const board = dash.board.moves.find((x) => x.id === m.id);
      assert.equal(m.screen, board ? board.screen : k, `${k}: ${m.id} screen`);
      assert.ok(m.nextStep, `${k}: ${m.id} next step`);
      assert.ok(m.title && m.gap && m.do && m.outcome && m.team && m.timeToImpact, `${k}: ${m.id} complete`);
    }
  }
});

test("tabs: headlines carry a rank and compare with a rival", () => {
  for (const k of TABS) {
    const h = dash.tabs[k]!.headline;
    // web leads with its broadest finding ("trails rivals on 5 of 6 fronts"), the rest with a rank
    assert.match(h, k === "web" ? /\d+ of \d+/ : /#\d+ of \d+/, `${k}: ${h}`);
  }
  // The demo client leads AI answers and trails on Meta ads.
  assert.equal(dash.tabs.ai!.tone, "good");
  assert.match(dash.tabs.ai!.headline, /^You lead/);
  assert.equal(dash.tabs.ads!.tone, "bad");
});

test("tabs: numbers in verdicts come from the views", () => {
  const meta = dash.versus.channels.find((c) => c.k === "meta")!;
  const me = meta.cells.find((c) => c.me)!;
  assert.ok(dash.tabs.ads!.headline.includes(me.label));
  const share = dash.kw.brandDemand.find((b) => b.me)!.share;
  assert.ok(dash.tabs.seo!.headline.includes(`${share}%`));
});

test("tabs: no rupees or company financials", () => {
  const s = JSON.stringify(dash.tabs);
  assert.doesNotMatch(s, /₹|\brevenue\b|\bcrore\b|\bCr\b|net loss|marketing spend/i);
});

test("tabs: empty dataset gives no verdicts and does not throw", () => {
  const empty = structuredClone(dataset);
  for (const k of Object.keys(empty) as (keyof Dataset)[]) {
    if (Array.isArray(empty[k])) (empty as unknown as Record<string, unknown[]>)[k] = k === "brands" ? (empty.brands as unknown[]) : [];
  }
  const d = buildDashboard(empty);
  for (const k of TABS) {
    const v = d.tabs[k];
    if (v) assert.ok(v.headline.length > 0);
  }
});

test("tabs helpers", () => {
  assert.equal(times(754, 103), "7.3×");
  assert.equal(times(100, 100), "");
  assert.equal(times(1000, 10), "100×");
  assert.equal(times(null, 3), "");
  assert.equal(toneFor(1, 5), "good");
  assert.equal(toneFor(3, 5), "warn");
  assert.equal(toneFor(4, 5), "bad");
  assert.equal(toneFor(null, 5), "neutral");
  assert.equal(timeFor("low"), "2-4 weeks");
  assert.equal(possessive("True Elements"), "True Elements'");
  assert.equal(possessive("RiteBite"), "RiteBite's");
  const c = dash.versus.channels.find((x) => x.k === "ai")!;
  assert.match(channelLine(c), /^You lead/);
});

test("tabs + screens: a creator who tags you and two rivals reads 'A and B', creators who split read 'A or B'", () => {
  const copy = structuredClone(dataset);
  const client = copy.brands.find((b) => b.is_client)!;
  const shared = dash.shared.filter((c) => c.brandList.includes(client.name));
  assert.ok(shared.length >= 1);
  // Before: the fixture's shared creators each tag the client and one rival.
  const before = JSON.stringify(dash);
  assert.ok(!/creators? tags? you and [^."]* and /.test(before));
  // One shared creator also tags every other rival: every shared creator now tags them all only if there is one.
  const owner = shared[0].u.replace(/^@/, "");
  const post = copy.taggedPosts.find((t) => t.owner_username === owner)!;
  const mine = new Set(copy.taggedPosts.filter((t) => t.owner_username === owner).map((t) => t.brand_id));
  const extra = copy.brands.filter((b) => !mine.has(b.id) && !b.is_client)[0];
  copy.taggedPosts.push({ ...post, id: `${post.id}-x`, short_code: `${post.short_code}x`, brand_id: extra.id });
  copy.taggedPosts = copy.taggedPosts.filter((t) => !shared.slice(1).some((c) => c.u === `@${t.owner_username}`) || t.brand_id === client.id);
  const text = JSON.stringify(buildDashboard(copy));
  assert.match(text, /1 creator tags you, [^."]+ and [^."]+\./);
  assert.ok(text.includes(extra.short));
  assert.match(text, /1 creator already posts for you, [^."]+ and /);
});
