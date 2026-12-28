import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { KpiView, ScreenId } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";
import { SMALL_SAMPLE, STAGE_OF } from "./screens";

/**
 * One story across the product: the rival a screen names is the rival Overview names for that screen, the
 * Overview answer names only rivals that lead a measure somewhere, a leader is never bare, and a leader
 * crowned from fewer than 3 items is called a small sample.
 */

const dataset = withDatasetDefaults(JSON.parse(readFileSync("data/demo/yogabar/fixture-2026-12-21/dataset.json", "utf8"))) as unknown as Dataset;
const dash = buildDashboard(dataset);
const SCREENS = Object.keys(STAGE_OF) as ScreenId[];
const kpisOf = (k: ScreenId): KpiView[] => dash.screens[k]?.kpis ?? [];
const ahead = (k: KpiView) => !!k.themName && k.them != null && (k.themLabel === "Leader" || k.themLabel === "Best rival") && k.state !== "lead" && k.state !== "none";

test("consistency: each stage card names, per screen, the leader of that screen's primary KPI", () => {
  for (const st of dash.system.stages) {
    for (const k of st.screens) {
      const v = dash.screens[k];
      if (!v || v.empty || !v.kpis[0]) continue;
      const lead = st.leads.find((l) => l.screen === k);
      assert.ok(lead, `${st.key}: a lead line for ${k}`);
      const p = v.kpis[0];
      assert.equal(lead.kpiId, p.id, `${k}: the card reads the primary KPI`);
      assert.equal(lead.leader, ahead(p) ? p.themName : null, `${k}: same leader on Overview and on the screen`);
      if (lead.leader) {
        // A shared lead names every rival level on it ("Whole Truth and True Elements lead schema score").
        const also = p.themAlso ?? [];
        assert.ok(lead.line.startsWith(lead.leader) && lead.line.includes(also.length ? " lead " : " leads "), `${k}: "${lead.line}" names the measure with the leader`);
        for (const n of also) assert.ok(lead.line.includes(n), `${k}: "${lead.line}" names ${n}, level with the leader`);
        assert.ok(lead.line.includes(p.them!) && lead.line.includes(p.you), `${k}: the card shows the screen's numbers`);
      }
    }
    assert.ok(!/\bthe leader\b/i.test(st.line), `${st.key}: no bare "leader" in "${st.line}"`);
  }
});

test("consistency: the Overview answer names only rivals that lead a measure on some screen", () => {
  const s = dash.system;
  const names = (dash.client.roster ?? []).filter((r) => !r.isClient).map((r) => r.short);
  const named = names.filter((n) => s.answer.includes(n));
  assert.ok(named.length >= 1, "the answer names at least one rival");
  for (const n of named) {
    const r = s.rivals.find((x) => x.short === n);
    assert.ok(r && r.wins.length, `${n} is named in the answer and leads a measure`);
    assert.ok(
      SCREENS.some((k) => kpisOf(k).some((p) => ahead(p) && p.themName === n)),
      `${n} leads a KPI on some screen`,
    );
  }
  // Every rival win is a KPI on its screen, with the same numbers.
  for (const r of [...s.rivals, ...s.untracked]) {
    for (const w of r.wins) {
      const p = kpisOf(w.screen).find((x) => x.id === w.kpiId);
      if (!p) {
        assert.ok(!r.tracked && w.screen === "shelf", `${r.short}: ${w.kpiId} is a shelf search an untracked brand owns`);
        continue;
      }
      const leaders = [p.themName, ...(p.themAlso ?? [])];
      assert.ok(leaders.includes(r.short), `${w.kpiId}: ${r.short} leads it`);
      assert.deepEqual(w.sharedWith ?? [], leaders.filter((x) => x !== r.short), `${w.kpiId}: a shared lead says who shares it`);
      assert.equal(p.them, w.them);
      assert.equal(p.you, w.you);
      assert.equal(!!p.smallSample, !!w.smallSample);
    }
    assert.ok(r.role.length > 0, `${r.short}: a role line`);
  }
  assert.ok(s.rivals.every((r) => r.tracked) && s.untracked.every((r) => !r.tracked));
});

test("consistency: a rival's role line is not built on a small-sample lead", () => {
  // MuscleBlaze-style: a 48% engagement share from 1 post must not make the rival "earn more engagement".
  for (const r of [...dash.system.rivals, ...dash.system.untracked]) {
    const solid = r.wins.filter((w) => !w.sharedWith?.length && !w.smallSample);
    if (!solid.length) continue;
    const thin = r.wins.filter((w) => w.smallSample);
    for (const w of thin) {
      const word = /engagement/i.test(w.measure) ? "engagement" : null;
      if (word && !solid.some((x) => x.measure.toLowerCase().includes(word)))
        assert.ok(!r.role.toLowerCase().includes(word), `${r.short}: role "${r.role}" leans on a small sample (${w.measure})`);
    }
  }
});

test("consistency: no KPI names a bare leader", () => {
  for (const k of SCREENS) {
    for (const p of kpisOf(k)) {
      if (p.themLabel === "Leader" || p.themLabel === "Best rival" || p.themLabel === "Next best" || p.themLabel === "Level with")
        assert.ok(p.themName, `${k}: ${p.id} has themLabel ${p.themLabel} without a name`);
    }
  }
  for (const k of SCREENS) assert.ok(!/\b(the|best) (leader|rival)\b/i.test(dash.screens[k]!.answer), `${k}: answer names its leader: ${dash.screens[k]!.answer}`);
});

test("consistency: a leader crowned from fewer than 3 items is called a small sample", () => {
  for (const k of SCREENS) {
    const v = dash.screens[k]!;
    for (const p of v.kpis) {
      if (p.themBasis) assert.equal(!!p.smallSample, p.themBasis.n < SMALL_SAMPLE, `${k}: ${p.id} small-sample flag`);
      if (!p.smallSample || !ahead(p)) continue;
      assert.match(p.note ?? "", /small sample/i, `${k}: ${p.id} tile says small sample`);
      if (v.answer.includes(p.themName!)) assert.match(v.answer, /sample/i, `${k}: answer crowns ${p.themName} from ${p.themBasis?.n} items`);
    }
    // The primary measure is never a small sample: a screen does not headline one post.
    assert.ok(!v.kpis[0]?.smallSample, `${k}: primary KPI rests on enough items`);
  }
  // The Overview answer's rival wins never rest on a small sample.
  for (const r of dash.system.rivals.filter((x) => dash.system.answer.includes(x.short))) {
    const w = r.wins.find((x) => x.stageKpi) ?? r.wins.find((x) => !x.smallSample);
    assert.ok(w && !w.smallSample, `${r.short}: headline win`);
  }
  // An action that replies to one rival post says so.
  const posts = new Map(dash.week.brands.map((b) => [b.short, b.thisWeek.posts]));
  for (const a of dash.screens.content!.actions.filter((x) => x.topic?.startsWith("ig:rival:"))) {
    if ((posts.get(a.proof.themName) ?? SMALL_SAMPLE) < SMALL_SAMPLE) assert.match(a.finding, /small sample/i, a.finding);
  }
});

test("consistency: Social content leads with posting volume, then engagement with its post count", () => {
  const v = dash.screens.content!;
  assert.equal(v.kpis[0].id, "content.posts");
  const share = v.kpis.find((p) => p.id === "content.share");
  assert.ok(share?.themBasis, "share of engagement records the posts it rests on");
  assert.match(v.answer, /posted the most this week/);
  assert.match(v.answer, /from \d+ posts?/);
});

test("consistency: a screen whose top rival differs from its stage rival reconciles the two in its answer", () => {
  for (const st of dash.system.stages) {
    const sk = st.kpi;
    if (!ahead(sk)) continue;
    for (const k of st.screens) {
      const v = dash.screens[k];
      const p = v?.kpis[0];
      if (!v || !p || p.id === sk.id || !p.themName || p.themName === sk.themName) continue;
      assert.ok(v.answer.includes(sk.themName!), `${k}: answer names ${sk.themName}, the ${st.label} rival on Overview: ${v.answer}`);
    }
  }
});

test("consistency: a lead shared by several rivals is never credited to one rival alone", () => {
  for (const k of SCREENS) {
    for (const p of kpisOf(k)) {
      if (!ahead(p) || !p.themAlso?.length) continue;
      for (const n of [p.themName!, ...p.themAlso]) {
        const r = [...dash.system.rivals, ...dash.system.untracked].find((x) => x.short === n);
        assert.ok(r?.wins.some((w) => w.kpiId === p.id && w.sharedWith?.length), `${p.id}: ${n} is credited with the shared lead`);
      }
    }
  }
  // Demo: Whole Truth and True Elements both score 92 on schema; 3 of 4 rivals have no listing out of stock.
  const web = dash.screens.web!;
  assert.deepEqual(kpisOf("web").find((p) => p.id === "web.schema")?.themAlso, ["True Elements"]);
  assert.match(web.answer, /^Whole Truth and True Elements lead schema score/);
  const stock = kpisOf("shelf").find((p) => p.id === "shelf.stock")!;
  assert.equal(stock.themAlso?.length, 2);
  assert.equal(dash.screens.shelf!.actions.find((a) => a.evidenceId === "shelf.stock")?.proof.themName, "3 of 4 rivals");
});

test("consistency: a stage ahead on one screen and behind on another reads Mixed, not Close", () => {
  for (const st of dash.system.stages) {
    const states = st.screens.map((k) => dash.screens[k]?.kpis[0]?.state).filter(Boolean);
    const mixed = !st.blocker && states.includes("lead") && states.includes("behind");
    assert.equal(!!st.mixed, mixed, `${st.key}: mixed`);
  }
  assert.equal(dash.system.stages.find((s) => s.key === "search")?.mixed, true);
});

test("consistency: the Overview answer's own wins carry the screen's number, never a bare #1", () => {
  const s = dash.system;
  assert.ok(!/#1/.test(s.answer), s.answer);
  for (const id of ["ai.answers", "shelf.share"]) {
    const k = SCREENS.flatMap(kpisOf).find((p) => p.id === id);
    if (k?.state === "lead") assert.ok(s.answer.includes(`(${k.you})`), `${id}: ${k.you} in "${s.answer}"`);
  }
});

test("consistency: Website tiles agree with the head-to-head fronts", () => {
  const fronts = dash.site.h2h;
  const tech = fronts.find((h) => h.k === "tech")!;
  const tile = kpisOf("web").find((p) => p.id === "web.checks")!;
  assert.equal(tile.you, String(tech.clientScore));
  const best = tech.rows.filter((r) => !r.me && r.score != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  assert.equal(tile.themName, best.short);
  assert.equal(tile.state, tech.verdict === "behind" ? "behind" : tech.verdict === "ahead" ? "lead" : "close");
  // Two speed numbers on one screen: the tile names the front's average too.
  const speed = fronts.find((h) => h.k === "speed")!;
  const sTile = kpisOf("web").find((p) => p.id === "web.speed")!;
  assert.ok(sTile.note?.includes(`all tests averaged: ${speed.clientScore} vs`), sTile.note);
  assert.ok(dash.screens.web!.answer.includes(`${speed.clientScore} vs`), "the answer quotes the front's speed numbers");
});

test("consistency: share of search names its basis, so the latest month never reads as a second headline", () => {
  const v = dash.screens.seo!;
  assert.match(v.answer, /in an average month/);
  assert.match(v.answer, /from \d+% in [A-Z][a-z]{2} to \d+% in [A-Z][a-z]{2}/);
});
