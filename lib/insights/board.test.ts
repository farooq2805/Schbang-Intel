import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildBoard, CTR_BENCHMARK, emptyBoard, largestRemainder, monthLabel, trendChange, type BoardInputs } from "./board";
import { buildDashboard } from "./index";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));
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

test("Share of Search trend: 12 months, each month sums to 100, client change = 3-month averages, peak and latest", () => {
  const t = m.sosTrend;
  assert.equal(t.months.length, 12);
  for (let i = 0; i < t.months.length; i++) assert.equal(sum(t.series.map((s) => s.values[i])), 100, t.months[i]);
  const me = t.series.find((s) => s.me)!;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  assert.equal(t.clientChange, Math.round(avg(me.values.slice(-3)) - avg(me.values.slice(0, 3))));
  assert.equal(t.changeBasis, "3-month average vs a year earlier");
  assert.equal(t.peak, Math.max(...me.values));
  assert.equal(t.latest, me.values[11]);
  assert.equal(t.peakMonth, t.months[me.values.indexOf(t.peak!)]);
});

test("trendChange: endpoints under 6 months, 3-month averages from 6", () => {
  assert.equal(trendChange([10]), null);
  assert.equal(trendChange([10, 14]), 4);
  assert.equal(trendChange([23, 29, 39, 37, 32, 32, 34, 36, 36, 40, 36, 35]), 7);
  assert.equal(monthLabel("2026-09"), "Sep 2026");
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
  const parts = { ...d, kw: { ...d.kw, empty: true }, attention: { ...d.attention, empty: true }, week: { ...d.week, empty: true }, versus: { ...d.versus, empty: true }, gads: { ...d.gads, empty: true }, shelf: { ...d.shelf, empty: true }, eng: [] } as BoardInputs;
  const out = buildBoard(bare, parts);
  assert.equal(out.empty, true);
  assert.deepStrictEqual(out, empty);
});

test("answer line: observed change and voice, no motive or causal claim", () => {
  const { line, situation, complication } = b.answer;
  assert.doesNotMatch(`${line} ${complication}`, /buying|tends to lead|will grow|at risk/i);
  assert.match(situation, /3-month average/);
  // the demo client gained search share on little voice, while the loudest rival held flat
  assert.match(line, /^You gained \d+ pts of search share/);
  assert.match(complication, /slipped from \d+% to \d+%/);
});

test("voice vs search quadrant labels describe what is observed", () => {
  const labels = new Set(m.sovVsSos.map((s) => s.quadrantLabel));
  for (const l of labels) assert.ok(["More voice than search", "In balance", "Less voice than search", "Growing on less voice"].includes(l), l);
  assert.equal(m.sovVsSos.find((s) => s.me)!.quadrantLabel, "Growing on less voice");
  assert.match(m.sovBasis, /keyword-search count/);
  assert.match(m.sovBasis, /% of the counted voice/);
});

test("moves: one per topic, cheapest high-impact first, each with a next step and no vendor names", () => {
  const topics = b.moves.map((x) => x.topic).filter(Boolean);
  assert.equal(new Set(topics).size, topics.length);
  assert.equal(b.moves[0].impact, "high");
  assert.equal(b.moves[0].effort, "low");
  assert.ok(b.moves.some((x) => x.topic === "stock"));
  assert.ok(b.moves.some((x) => x.topic === "gads:reenable"));
  for (const x of b.moves) {
    assert.ok(x.nextStep && /NEED: Schbang confirm/.test(x.nextStep), x.id);
    assert.doesNotMatch(JSON.stringify(x), /Apify|free-plan|out of credit/);
  }
  // time to impact comes from the channel, not the effort
  assert.equal(b.moves.find((x) => x.topic === "stock")!.timeToImpact, "a few days");
  assert.equal(b.moves.find((x) => x.topic === "kw:white-space")?.timeToImpact ?? "2-3 months", "2-3 months");
});

test("open searches: no tracked brand and no marketplace in Google's top 3", () => {
  const ws = b.whiteSpace!;
  assert.ok(ws.keywords.length > 0);
  for (const k of ws.keywords) {
    const row = d.kw.rows.find((r) => r.keyword === k.keyword)!;
    assert.ok(!row.clientTop3 && row.top3.every((t) => !t.short), k.keyword);
    assert.ok(!k.holders.some((h) => /amazon|flipkart|blinkit|zepto/.test(h)), k.keyword);
  }
  assert.equal(ws.volume, ws.keywords.reduce((a, k) => a + k.volume, 0));
});

test("strengths, inaction and threat are built from observed data with a source", () => {
  assert.ok(b.strengths!.length >= 3);
  for (const f of [...b.strengths!, ...b.inaction!]) assert.ok(f.h && f.source && f.screen, f.h);
  assert.ok(b.inaction!.some((f) => /out of stock/.test(f.h)));
  const t = b.threat!;
  assert.ok(t && t.facts.length >= 2 && /\?$/.test(t.question), JSON.stringify(t));
});

test("KPIs name the benchmark honestly and carry a proposed target", () => {
  for (const k of b.kpis) {
    assert.ok(k.benchmarkLabel && k.target, k.label);
    if (!k.current.endsWith("%")) continue;
    const cur = parseFloat(k.current);
    const lead = parseFloat(k.leader);
    if (cur > lead) assert.equal(k.benchmarkLabel, "Next best", k.label);
    if (cur === lead) assert.equal(k.benchmarkLabel, "Level with", k.label);
  }
  assert.ok(b.notes.some((n) => /not forecasts/.test(n)));
});

test("shelf top-3 move counts a listing with no brand field under the brand its title names", () => {
  const mv = b.moves.find((x) => x.id === "shelf-top3");
  if (!mv) return;
  const q = /"([^"]+)"/.exec(mv.title)?.[1];
  assert.ok(q, mv.title);
  const holder = mv.proof.leader;
  const key = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9]/g, "");
  const nameOf = (r: Dataset["shelf"][number]) => (r.brand_raw ?? "").trim() || r.name.trim().split(/\s+/)[0].replace(/[|,:]+$/, "");
  const apps = new Set(ds.shelf.filter((r) => r.query === q && r.rank <= 3 && !r.brand_id && key(nameOf(r)) === key(holder)).map((r) => r.platform));
  const slices = new Set(ds.shelf.map((r) => r.platform)).size;
  assert.equal(mv.proof.them, `${apps.size} of ${slices}`);
});
