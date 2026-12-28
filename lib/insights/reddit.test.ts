import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset, RedditRow } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import { QUOTE_MAX, buildReddit, clip, emptyReddit, mask, netSentiment, sentimentMix } from "./reddit";

const demo = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const r = buildReddit(demo);

function row(o: Partial<RedditRow> & { id: string }): RedditRow {
  return {
    brand_id: demo.brands.find((b) => b.is_client)!.id,
    kind: "comment",
    thread_id: "t3_a",
    thread_title: "A thread",
    community: "r/test",
    text: "Some text that is long enough to quote here.",
    upvotes: 1,
    comments: 0,
    created_at: "2026-10-01T00:00:00Z",
    url: "https://www.reddit.com/r/test/comments/a/a_thread/",
    themes: [],
    sentiment: "neutral",
    captured_at: "2026-12-22T00:00:00Z",
    ...o,
  };
}

test("demo: rows carry no usernames and link to threads", () => {
  assert.ok(demo.reddit.length > 0);
  for (const x of demo.reddit) {
    assert.ok(!("username" in x) && !("author" in x));
    assert.doesNotMatch(x.text, /(^|[^\w/])\/?u\/[A-Za-z0-9_-]{2,}/);
    assert.match(x.url, /^https:\/\/www\.reddit\.com\/r\/[^/]+\/comments\/[^/]+\/[^/]+\/$/);
  }
});

test("demo: view is filled, sorted and bounded", () => {
  assert.equal(r.empty, false);
  assert.ok(r.posts > 0 && r.comments > 0);
  assert.ok(r.threads.length === r.posts);
  for (let i = 1; i < r.threads.length; i++) assert.ok(r.threads[i - 1].upvotes >= r.threads[i].upvotes);
  for (let i = 1; i < r.themes.length; i++) assert.ok(r.themes[i - 1].share >= r.themes[i].share);
  assert.equal(r.mix.reduce((a, s) => a + s.pct, 0), 100);
  assert.ok(r.netSentiment >= -100 && r.netSentiment <= 100);
  for (const t of r.themes) {
    assert.equal(t.mix.reduce((a, s) => a + s.pct, 0), 100, t.k);
    assert.ok(t.quotes.length >= 1 && t.quotes.length <= 2, t.k);
    for (const q of t.quotes) {
      assert.ok(q.text.length <= QUOTE_MAX, q.text);
      assert.ok(q.url.startsWith("https://www.reddit.com/r/"));
    }
  }
  assert.ok(r.verdict.length > 20);
});

test("demo: risk, moves and notes", () => {
  assert.ok(["low", "medium", "high"].includes(r.risk.level));
  assert.ok(r.risk.top.length > 0 && r.risk.top.every((x) => x.net < 0));
  assert.ok(r.risk.quote && r.risk.quote.text.length <= QUOTE_MAX);
  assert.ok(r.moves.length >= 2);
  const lv = { low: 1, medium: 2, high: 3 } as const;
  for (let i = 1; i < r.moves.length; i++) assert.ok(lv[r.moves[i - 1].impact] >= lv[r.moves[i].impact]);
  for (const m of r.moves) {
    assert.equal(m.screen, "content");
    assert.ok(m.title && m.gap && m.do && m.outcome && m.proof.them && m.proof.us);
    assert.doesNotMatch(JSON.stringify(m), /₹|revenue|crore|\bCr\b|sales/i);
  }
  assert.ok(r.moves.some((m) => m.team === "Quick-commerce/Marketplace"));
  assert.ok(r.notes.some((n) => /not verified/i.test(n)));
  assert.ok(r.notes.some((n) => /no rival comparison/i.test(n)));
});

test("board and content tab pick up the strongest Reddit move", () => {
  const d = buildDashboard(demo);
  const top = d.reddit.moves[0];
  assert.ok(top);
  // one move per idea: the Reddit move (or its merge with the Google ad-copy proof gap) shares its topic
  const same = (m: { id: string; topic?: string }) => m.id === top.id || (!!top.topic && m.topic === top.topic);
  assert.equal(d.board.moves.filter(same).length, top.impact === "high" ? 1 : 0);
  assert.ok(d.tabs.content!.moves.some(same));
  assert.equal(top.team, "Community");
  assert.match(top.title, /^(Publish|Match|Guarantee|Answer)\b/);
  assert.equal(top.proof.leader, "Upvotes");
});

test("empty and rival-only data give an empty view", () => {
  assert.deepStrictEqual(buildReddit({ ...demo, reddit: [] }), emptyReddit());
  const rival = demo.brands.find((b) => !b.is_client)!;
  assert.equal(buildReddit({ ...demo, reddit: [row({ id: "x", brand_id: rival.id })] }).empty, true);
});

test("rival rows drop the 'client only' note and stay out of the client's numbers", () => {
  const rival = demo.brands.find((b) => !b.is_client)!;
  const ds = { ...demo, reddit: [row({ id: "p", kind: "post", sentiment: "neg", themes: ["freshness"], upvotes: 10 }), row({ id: "q", brand_id: rival.id, sentiment: "pos", upvotes: 500 })] };
  const v = buildReddit(ds);
  assert.equal(v.netSentiment, -100);
  assert.ok(!v.notes.some((n) => /no rival comparison/i.test(n)));
});

test("helpers: weighting, rounding, masking, clipping", () => {
  const rows = [row({ id: "a", sentiment: "pos", upvotes: 30 }), row({ id: "b", sentiment: "neg", upvotes: 10 }), row({ id: "c", sentiment: "neutral", upvotes: 60 })];
  assert.equal(netSentiment(rows), 50); // (30 - 10) / 40, neutral left out
  assert.deepEqual(sentimentMix(rows).map((s) => s.pct), [10, 0, 60, 30]);
  assert.equal(mask("this is shit"), "this is sh*t");
  assert.equal(mask("fuck this"), "f**k this");
  const long = "word ".repeat(60);
  assert.ok(clip(long).length <= QUOTE_MAX && clip(long).endsWith("…"));
  assert.equal(clip("short"), "short");
});
