import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { ActionView, Move, ScreenId } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import { findingOf, firstSentence, homeOf, STAGE_OF, STAGES } from "./screens";
import { lostQuestionMove, tabCandidates } from "./tabs";

const dataset = withDatasetDefaults(JSON.parse(readFileSync("data/demo/yogabar/fixture-2026-12-21/dataset.json", "utf8"))) as unknown as Dataset;
const dash = buildDashboard(dataset);
const SCREENS = Object.keys(STAGE_OF) as ScreenId[];
const allActions = (): ActionView[] => SCREENS.flatMap((k) => dash.screens[k]?.actions ?? []);

/** Every view the screens are built from, as text, for tracing numbers. */
const { screens: _s, system: _y, ...rest } = dash;
void _s;
void _y;
const SOURCE_TEXT = JSON.stringify(rest);
const numbers = (s: string) => (s.replace(/−/g, "-").match(/\d+(?:[.,]\d+)*/g) ?? []).filter((n) => n.length > 0);

test("screens: every stage screen has a view in its stage, 3-4 KPIs, at most 3 actions and 4 evidence blocks", () => {
  for (const k of SCREENS) {
    const v = dash.screens[k];
    assert.ok(v, `view for ${k}`);
    assert.equal(v.key, k);
    assert.equal(v.stage, STAGE_OF[k], k);
    assert.ok(v.answer.length > 20, `${k} answer`);
    assert.ok(v.answer.split(/\s+/).length <= 32, `${k} answer is short: ${v.answer}`);
    assert.ok(v.kpis.length >= 3 && v.kpis.length <= 4, `${k}: ${v.kpis.length} KPIs`);
    assert.ok(v.actions.length >= 1 && v.actions.length <= 3, `${k}: ${v.actions.length} actions`);
    assert.ok(v.evidence.length <= 4, `${k}: ${v.evidence.length} evidence blocks`);
    assert.ok(v.source.length > 0, `${k} source`);
    assert.equal(v.empty, false);
    for (const p of v.kpis) {
      assert.ok(p.label.split(/\s+/).length <= 6, `${k}: KPI label ${p.label}`);
      if (p.them == null) assert.equal(p.themName, null);
    }
  }
});

test("screens: every action is complete, verb first and lives on exactly one screen", () => {
  const seen = new Map<string, string>();
  for (const k of SCREENS) {
    for (const a of dash.screens[k]!.actions) {
      assert.ok(!seen.has(a.id), `${a.id} on ${seen.get(a.id)} and ${k}`);
      seen.set(a.id, k);
      assert.equal(a.screen, k);
      assert.equal(a.stage, STAGE_OF[k]);
      for (const f of ["title", "finding", "how", "channel", "measure", "timeToImpact", "leverageLabel"] as const) assert.ok(a[f], `${a.id}: ${f}`);
      assert.ok(/^[A-Z]/.test(a.title), a.title);
      assert.ok(!/\d/.test(a.why), `${a.id}: why has no numbers`);
      assert.ok(["low", "medium", "high"].includes(a.impact) && ["low", "medium", "high"].includes(a.effort));
      if (a.evidenceId) assert.ok(dash.screens[k]!.evidence.some((e) => e.id === a.evidenceId), `${a.id}: evidence ${a.evidenceId} is on the screen`);
    }
  }
  assert.ok(!allActions().some((a) => a.topic === "attention"), "the blend has no home");
});

test("screens: finding and measure numbers come from the move they were built from", () => {
  const cands = tabCandidates(dash as never);
  const pool: Move[] = [
    ...dash.board.moves,
    ...Object.values(cands).flat(),
    ...dash.shelf.moves,
    ...dash.reddit.moves,
    ...dash.lost.map((l, i) => lostQuestionMove(l, i)),
  ];
  for (const a of allActions()) {
    // A screen may shorten a title (refine), so the id alone also finds the move.
    const m = pool.find((x) => x.id === a.id && x.title === a.title) ?? pool.find((x) => x.title === a.title) ?? pool.find((x) => x.id === a.id);
    assert.ok(m, `source move for ${a.id}`);
    const src = `${m.gap} ${m.proof.label} ${m.proof.us} ${m.proof.them} ${m.outcome}`;
    for (const n of [...numbers(a.finding), ...numbers(a.measure)]) assert.ok(src.includes(n), `${a.id}: ${n} not in its move`);
    assert.ok(m.gap.startsWith(a.finding.replace(/\.$/, "").split("; ")[0]), `${a.id}: finding is from the gap`);
  }
});

test("screens: every KPI, answer and evidence number traces to another view", () => {
  for (const k of SCREENS) {
    const v = dash.screens[k]!;
    const texts = [v.answer, ...v.kpis.flatMap((p) => [p.you, p.them ?? ""]), ...v.evidence.map((e) => e.claim)];
    for (const t of texts) for (const n of numbers(t)) assert.ok(SOURCE_TEXT.includes(n), `${k}: ${n} in "${t}"`);
  }
  for (const n of numbers(dash.system.answer)) assert.ok(SOURCE_TEXT.includes(n), `system answer: ${n}`);
});

test("system: 4 stages in journey order, one leak, top 3 one per stage and first on their screen", () => {
  const s = dash.system;
  assert.equal(s.empty, false);
  assert.deepEqual(
    s.stages.map((x) => x.key),
    STAGES.map((x) => x.key),
  );
  assert.ok(s.top.length <= 3);
  assert.equal(new Set(s.top.map((a) => a.stage)).size, s.top.length, "one per stage");
  s.top.forEach((a, i) => {
    assert.equal(a.overviewRank, i + 1);
    const home = dash.screens[a.screen]!;
    assert.equal(home.actions[0].id, a.id, `${a.id} is action 1 on ${a.screen}`);
    assert.equal(home.actions[0].title, a.title, "one wording everywhere");
  });
  assert.equal(s.stages.filter((x) => x.leak).length, s.leak ? 1 : 0);
  for (const st of s.stages) {
    assert.ok(st.line.split(/\s+/).length <= 14, `${st.key} line: ${st.line}`);
    assert.ok(st.kpi.label.length > 0);
  }
  assert.ok(s.scoreboard.length > 0 && s.scoreboard.length <= 9);
  assert.ok(!s.scoreboard.some((r) => r.k === "attention"));
});

test("system: the demo's leak, top 3 and blocker", () => {
  const s = dash.system;
  assert.equal(s.leak, "discover");
  assert.deepEqual(
    s.top.map((a) => a.id),
    // By severity: the Buy risk first, then the Gap stages by how far you trail the leader (5% vs 45%, then 8% vs 44%).
    ["shelf-stock", "proof-protein-claim", "gads-reenable"],
  );
  assert.deepEqual(s.top.map((a) => a.stage), ["buy", "consider", "discover"]);
  assert.deepEqual(s.stages.map((x) => x.verdict), ["gap", "gap", "gap", "risk"]);
  const buy = s.stages.find((x) => x.key === "buy")!;
  assert.ok(buy.blocker, "buy has a blocker");
  assert.equal(buy.state, "close");
  // The two rivals that lead stage measures, each with its win and numbers, then where you win.
  assert.match(s.answer, /^.+ out-shouts you \(44% of the voice vs your 8%\) and .+ out-pulls you on demand \(49% of brand searches vs your 34%\); you lead AI answers \(15 of 24\) and share of shelf \(22%\)\.$/);
  assert.equal(dash.screens.comp!.actions[0].id, "proof-protein-claim");
  assert.ok(!dash.screens.content!.actions.some((a) => a.topic?.startsWith("proof:") || a.topic?.startsWith("reddit:")), "proof and Reddit moves live on Competitors");
});

test("screens helpers", () => {
  assert.equal(firstSentence("10 ads stopped (last on 2 Dec 2026); MuscleBlaze keeps 37 live."), "10 ads stopped (last on 2 Dec 2026); MuscleBlaze keeps 37 live.");
  assert.equal(firstSentence("7.3× your ads. More text"), "7.3× your ads.");
  assert.equal(findingOf("450K searches a month. Nobody brands page one. More."), "450K searches a month. Nobody brands page one.");
  assert.equal(homeOf({ id: "x", topic: "proof:lab-tests", screen: "content" }), "comp");
  assert.equal(homeOf({ id: "x", topic: "reddit:freshness", screen: "content" }), "comp");
  assert.equal(homeOf({ id: "x", topic: "stock", screen: "ads" }), "shelf");
  assert.equal(homeOf({ id: "x", screen: "infl" }), "infl");
});

test("screens: an empty dataset gives an empty system and does not throw", () => {
  const empty = structuredClone(dataset);
  for (const k of Object.keys(empty) as (keyof Dataset)[]) {
    if (Array.isArray(empty[k])) (empty as unknown as Record<string, unknown[]>)[k] = k === "brands" ? (empty.brands as unknown[]) : [];
  }
  const d = buildDashboard(empty);
  assert.equal(d.system.top.length, 0);
  assert.equal(d.system.empty, true);
});
