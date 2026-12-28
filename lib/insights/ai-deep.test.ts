import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { answerBlocks, brandMatcher, buildAiDeep, monthLabel, UNSTABLE_PTS } from "./ai-deep";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const out = buildAiDeep(dataset);
const client = dataset.brands.find((b) => b.is_client)!;

test("aiDeep: platform share leaves partial months out and ranks by the window average", () => {
  const p = out.platforms!;
  assert.ok(p);
  const partial = new Set(dataset.aiPlatformShare.filter((r) => r.partial).map((r) => monthLabel(r.month)));
  for (const m of p.months) assert.ok(!partial.has(m));
  assert.ok(p.months.length <= 12);
  for (let i = 1; i < p.rows.length; i++) assert.ok(p.rows[i - 1].avg >= p.rows[i].avg);
  const top = p.rows[0];
  const mean = top.series.reduce((a, b) => a + b, 0) / top.series.length;
  assert.ok(Math.abs(mean - top.avg) < 0.06);
  assert.equal(p.rows.reduce((a, r) => a + r.led, 0), p.months.length);
});

test("aiDeep: a one-month jump past the threshold flags the data as unstable", () => {
  const p = out.platforms!;
  assert.ok(p.swing);
  assert.equal(p.unstable, p.swing!.pts >= UNSTABLE_PTS);
  if (p.unstable) assert.match(p.soWhat.p, /average, not the latest month/);
});

test("aiDeep: no platform rows -> panel and weighted view are null (not measured)", () => {
  const ds = structuredClone(dataset);
  ds.aiPlatformShare = [];
  const o = buildAiDeep(ds);
  assert.equal(o.platforms, null);
  assert.equal(o.weighted, null);
  assert.ok(o.engines.every((e) => e.share === null));
});

test("aiDeep: engine cards agree with the stored flags", () => {
  for (const e of out.engines) {
    const rs = dataset.aiAnswers.filter((r) => r.engine === e.key);
    assert.equal(e.of, rs.length);
    assert.equal(e.cited, rs.filter((r) => r.client_cited).length);
    assert.equal(e.citations, rs.reduce((a, r) => a + r.cited_domains.length, 0));
    assert.ok(e.hits >= rs.filter((r) => r.client_mentioned).length);
    if (e.rank !== null) assert.ok(e.rank >= 1 && e.rank <= e.rankOf);
    assert.ok(e.top.every((t) => t.n === e.board[0].n));
  }
});

test("aiDeep: weighted share follows the stated formula", () => {
  const w = out.weighted!;
  let num = 0;
  let den = 0;
  for (const e of out.engines) {
    if (e.share === null) continue;
    num += (e.hits / e.of) * e.share;
    den += e.share;
  }
  assert.equal(w.pct, `${Math.round((num / den) * 100)}%`);
});

test("aiDeep: answers mark tracked brand names by id and skip names inside domains", () => {
  const m = brandMatcher(dataset.brands);
  const blocks = answerBlocks(`Try **${client.name}** or www.${client.short.toLowerCase().replace(/\s/g, "")}.com\\.`, m);
  const parts = blocks.flatMap((b) => b.parts);
  const hit = parts.filter((p) => p.b === client.id);
  assert.equal(hit.length, 1);
  assert.equal(hit[0].s, true);
  assert.ok(parts.map((p) => p.t).join("").endsWith(".com."));
  assert.equal(out.answers.length, dataset.aiAnswers.length);
  for (const q of out.questions) {
    assert.equal(q.missing, out.answers.filter((a) => a.qi === q.i && !a.named).length);
  }
});

test("aiDeep: generic over brand names", () => {
  const ds = structuredClone(dataset);
  const c = ds.brands.find((b) => b.is_client)!;
  const old = c.name;
  c.name = "Acme Foods";
  c.short = "Acme";
  c.aliases = [];
  for (const r of ds.aiAnswers) {
    r.brands_named = r.brands_named.map((n) => (n === old ? "Acme Foods" : n));
    r.answer_md = r.answer_md.split(old).join("Acme Foods");
  }
  const o = buildAiDeep(ds);
  assert.deepEqual(
    o.engines.map((e) => e.hits),
    out.engines.map((e) => e.hits),
  );
  const s = JSON.stringify({ ...o, answers: [] });
  assert.ok(!s.includes(old));
});
