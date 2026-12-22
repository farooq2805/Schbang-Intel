import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildBoard, CTR_BENCHMARK, emptyBoard, largestRemainder, type BoardInputs } from "./board";
import { buildDashboard } from "./index";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "dataset.json"), "utf8"));
const d = buildDashboard(ds);
const b = d.board;
const m = b.marketShare;
const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

test("largestRemainder sums to 100 and keeps order", () => {
  assert.deepStrictEqual(largestRemainder([1, 1, 1]), [34, 33, 33]);
  assert.equal(sum(largestRemainder([527600, 366700, 106200, 44900, 31600])), 100);
  assert.deepStrictEqual(largestRemainder([0, 0]), [0, 0]);
});

test("board is built for the demo and every proxy lists every brand, client first", () => {
  assert.equal(b.empty, false);
  for (const p of [m.shareOfSearch, m.shareOfAI, m.shareOfShelf]) {
    assert.equal(p.empty, false, p.k);
    assert.equal(p.cells.length, ds.brands.length, p.k);
    assert.equal(p.cells[0].me, true, p.k);
    assert.equal(p.clientShare, p.cells[0].share, p.k);
    for (const a of p.cells) for (const c of p.cells) if (a.share > c.share) assert.ok(a.rank < c.rank, `${p.k}: ${a.short} vs ${c.short}`);
    assert.ok(p.cells.some((c) => c.short === p.leader && c.rank === 1), p.k);
    assert.ok(p.basis.length > 0, p.k);
  }
  assert.equal(sum(m.shareOfSearch.cells.map((c) => c.share)), 100);
  const ai = sum(m.shareOfAI.cells.map((c) => c.share));
  assert.ok(ai >= 97 && ai <= 100, `AI shares come from the attention channel as shown there (${ai})`);
  assert.ok(sum(m.shareOfShelf.cells.map((c) => c.share)) <= 100, "shelf leaves room for untracked brands");
});

test("Share of Search matches the keyword view and the AI share matches the attention channel", () => {
  for (const c of m.shareOfSearch.cells) assert.equal(c.share, d.kw.brandDemand.find((x) => x.brand === c.brand)!.share, c.short);
  const ai = d.attention.channels.find((c) => c.k === "ai")!;
  for (const c of m.shareOfAI.cells) assert.equal(c.share, ai.shares.find((x) => x.brand === c.brand)!.pct, c.short);
});

test("Share of Search trend: 12 months, each month sums to 100, client change = last - first", () => {
  const t = m.sosTrend;
  assert.equal(t.months.length, 12);
  for (let i = 0; i < t.months.length; i++) assert.equal(sum(t.series.map((s) => s.values[i])), 100, t.months[i]);
  const me = t.series.find((s) => s.me)!;
  assert.equal(t.clientChange, me.values[11] - me.values[0]);
});

test("Share of Voice vs Search: excess = SOV - SOS, quadrants follow the excess, basis says counts not spend", () => {
  assert.equal(m.sovVsSos.length, ds.brands.length);
  assert.equal(sum(m.sovVsSos.map((s) => s.sov)), 100);
  for (const s of m.sovVsSos) {
    assert.equal(s.excess, s.sov - s.sos, s.short);
    assert.equal(s.sos, m.shareOfSearch.cells.find((c) => c.brand === s.brand)!.share);
    if (s.excess >= 5) assert.equal(s.quadrant, "investing");
    else if (s.excess > -5) assert.equal(s.quadrant, "efficient");
    else assert.ok(s.quadrant === "at-risk" || s.quadrant === "under-investing");
  }
  assert.match(m.sovBasis, /not spend/);
});

test("demand capture: reach uses the labelled CTR benchmark on page-one ranks only", () => {
  const dc = b.demandCapture;
  assert.equal(dc.empty, false);
  assert.equal(dc.categorySearches, d.kw.total.volume);
  const client = ds.brands.find((x) => x.is_client)!;
  let want = 0;
  for (const r of d.kw.rows) {
    if (r.group === "brand" || !r.serpTracked || r.volume == null) continue;
    const pos = r.top3.filter((t) => t.short === client.short).map((t) => t.pos);
    if (pos.length) want += r.volume * CTR_BENCHMARK[Math.min(...pos)];
  }
  assert.equal(dc.clientReach, Math.round(want));
  assert.match(dc.ctrNote, /estimate/i);
  assert.ok(dc.missed.length > 0 && dc.missed.length <= 5);
  for (let i = 1; i < dc.missed.length; i++) assert.ok(dc.missed[i - 1].volume >= dc.missed[i].volume);
  for (const k of dc.missed) assert.equal(d.kw.rows.find((r) => r.keyword === k.keyword)!.clientTop3, false, k.keyword);
});

test("out-execution only lists rivals that beat the client on that channel", () => {
  assert.ok(b.outExecution.length > 0);
  for (const e of b.outExecution) {
    assert.equal(e.me, false);
    assert.ok(!e.img || e.img.startsWith("/"), "local images only");
  }
});

test("moves: 6-8, unique ids, ordered by impact then effort, every field filled, no rupees", () => {
  assert.ok(b.moves.length >= 6 && b.moves.length <= 8, `${b.moves.length} moves`);
  assert.equal(new Set(b.moves.map((x) => x.id)).size, b.moves.length);
  const n = { low: 1, medium: 2, high: 3 } as const;
  for (let i = 1; i < b.moves.length; i++) {
    const a = b.moves[i - 1];
    const c = b.moves[i];
    assert.ok(n[a.impact] > n[c.impact] || (n[a.impact] === n[c.impact] && n[a.effort] <= n[c.effort]), `${a.id} before ${c.id}`);
  }
  for (const x of b.moves) {
    for (const f of [x.title, x.gap, x.do, x.outcome, x.timeToImpact, x.team, x.proof.label, x.proof.them, x.proof.us]) assert.ok(f && f.length > 0, x.id);
    assert.doesNotMatch(JSON.stringify(x), /₹|\bCr\b|crore|revenue/i, x.id);
  }
  assert.ok(b.moves.some((x) => x.team === "Quick-commerce/Marketplace" && x.screen === "shelf"), "a shelf move from the e-com and quick-commerce data");
});

test("answer and KPIs are filled from the data", () => {
  assert.ok(b.answer.line && b.answer.situation && b.answer.complication && b.answer.resolution);
  const sos = m.shareOfSearch.cells[0];
  assert.ok(b.answer.situation.includes(`${sos.share}%`));
  assert.ok(b.kpis.length >= 4);
  assert.ok(b.kpis.every((k) => k.current && k.leader));
});

test("empty inputs give an empty board, not a crash", () => {
  const bare: Dataset = { ...ds, shelf: [] };
  const empty = emptyBoard();
  const parts = { ...d, kw: { ...d.kw, empty: true }, attention: { ...d.attention, empty: true }, week: { ...d.week, empty: true }, versus: { ...d.versus, empty: true }, eng: [] } as BoardInputs;
  const out = buildBoard(bare, parts);
  assert.equal(out.empty, true);
  assert.deepStrictEqual(out, empty);
});
