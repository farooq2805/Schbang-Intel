import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { ScreenId } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { copiesARivalYouLead, dateRange, overviewVerdict } from "./audit";
import { themesIn } from "./gads";
import { buildDashboard } from "./index";

const load = (f: string) => withDatasetDefaults(JSON.parse(readFileSync(f, "utf8"))) as unknown as Dataset;
const fixture = load("data/demo/yogabar/fixture-2026-12-21/dataset.json");
const served = load("data/demo/yogabar/dataset.json");
const AUDITED: ScreenId[] = ["content", "ads", "infl", "seo", "ai", "web", "comp", "shelf"];
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

test("dateRange: one day, one month, two months", () => {
  assert.equal(dateRange(["2026-12-28T10:00:00Z"]), "28 Dec 2026");
  assert.equal(dateRange(["2026-12-28", "2026-12-21T01:00:00Z"]), "21–28 Dec 2026");
  assert.equal(dateRange(["2026-11-30", "2026-12-28"]), "30 Nov – 28 Dec 2026");
  assert.equal(dateRange([]), "");
});

test("copy-a-rival suppression: no 'the way <rival> does' when you already match or lead", () => {
  const proof = (you: string, them: string) => ({ label: "x", you, them, themName: "R" });
  assert.equal(copiesARivalYouLead({ title: "Brief fitness creators the way R does", proof: proof("15 of 21", "12 of 21") }), true);
  assert.equal(copiesARivalYouLead({ title: "Brief fitness creators the way R does", proof: proof("3 of 21", "12 of 21") }), false);
  assert.equal(copiesARivalYouLead({ title: "Restock the #1 listing", proof: proof("9", "1") }), false);
});

/** The evidence rule: a claim naming an item, a superlative or a count of items carries the item. */
const NAMED = /\b(longest|top|#1|best|most|highest|strongest|only|winning|outlier)\b|\b\d+ (ads|listings|questions|creators|posts|searches)\b/i;

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  const d = buildDashboard(ds);

  test(`audit (${name}): every audited screen has a scope with dates, a verdict, <= 3 of each part, and findings with one chip`, () => {
    for (const k of AUDITED) {
      const v = d.screens[k];
      if (!v || v.empty) continue;
      assert.ok(v.audit?.line.startsWith("What we audited: "), `${k} scope`);
      assert.match(v.audit!.line, /captured \d{1,2}/, `${k}: the scope line carries its capture date`);
      assert.ok(v.verdict && words(v.verdict) <= 25, `${k} verdict: ${v.verdict}`);
      assert.ok(!/\(/.test(v.verdict!), `${k}: no parentheses in the verdict`);
      assert.ok((v.scoreline ?? []).length <= 3);
      assert.ok((v.findings ?? []).length <= 3);
      assert.ok((v.outliers ?? []).length <= 3);
      assert.ok((v.recommendations ?? []).length <= 3);
      for (const f of v.findings ?? []) {
        assert.ok(["strength", "gap", "risk"].includes(f.verdict));
        assert.ok(words(f.text) <= 25, `${f.id}: ${f.text}`);
      }
      const kpis = (v.findings ?? []).map((f) => f.kpiId).filter(Boolean);
      assert.equal(new Set(kpis).size, kpis.length, `${k}: no two findings rest on one KPI`);
    }
  });

  test(`audit (${name}): every recommendation answers a finding on its screen, with a because-line`, () => {
    for (const k of AUDITED) {
      const v = d.screens[k];
      if (!v || v.empty) continue;
      for (const r of v.recommendations ?? []) {
        assert.ok(r.findingId && v.findings!.some((f) => f.id === r.findingId), `${r.id} -> ${r.findingId}`);
        assert.ok(r.because, `${r.id} because`);
        assert.ok(!copiesARivalYouLead(r), `${r.id}: copies a rival the client already leads`);
      }
      assert.equal(new Set((v.recommendations ?? []).map((r) => r.findingId)).size, (v.recommendations ?? []).length, `${k}: one recommendation per finding`);
    }
  });

  test(`audit (${name}): the evidence rule, a named claim shows its item`, () => {
    for (const k of AUDITED) {
      for (const f of d.screens[k]?.findings ?? []) {
        if (!NAMED.test(f.text)) continue;
        assert.ok(f.exemplars.length >= 1, `${f.id} names an item without showing it: ${f.text}`);
        const num = f.exemplars[0].num.match(/[\d.,]+[KM]?/)?.[0];
        if (num && f.exemplars[0].kind !== "creator") assert.ok(f.text.includes(num), `${f.id}: ${num} in "${f.text}"`);
      }
      for (const o of d.screens[k]?.outliers ?? []) assert.ok(o.item.id && o.item.num, `${o.id} carries its item`);
    }
    for (const i of d.adIntel?.meta.insights ?? []) if (/longest|kept \d+ creatives?/.test(i.h)) assert.ok(i.exemplars?.length, `adIntel: ${i.h}`);
  });

  test(`audit (${name}): headline -> action, both ways, on Overview`, () => {
    const s = d.system;
    if (!s.top.length) return;
    assert.deepEqual([...(s.verdictStages ?? [])].sort(), [...new Set(s.top.map((a) => a.stage))].sort());
    assert.ok(s.verdict && words(s.verdict) <= 20, `Overview verdict: ${s.verdict}`);
    assert.ok(!/\(/.test(s.verdict!));
    assert.ok(s.audit?.line.includes("captured"));
    for (const st of s.stages) assert.ok(st.verdict, st.key);
  });
}

test("audit (served demo): the 685-day claim shows both MuscleBlaze creatives, and the verdict reads the proven counts", () => {
  const d = buildDashboard(served);
  const f = d.screens.ads!.findings!.find((x) => x.id === "ads.longest")!;
  assert.ok(f, "longest finding");
  assert.match(f.text, /kept 2 creatives live for 685 days, since 11 Feb 2025/);
  const ids = f.exemplars.flatMap((e) => [e.id]);
  const groups = d.creativeGroups!.filter((g) => f.exemplars.some((e) => e.id === g.ids[0]));
  assert.ok(groups.some((g) => g.ids.includes("1889890055163725")), `exemplars ${ids.join(",")}`);
  assert.ok(groups.some((g) => g.ids.includes("1302729857652675")));
  assert.match(d.screens.ads!.verdict!, /keeps 19 proven creatives running; you keep 1/);
});

test("overviewVerdict: names exactly the stages of the top 3", () => {
  const st = (key: "discover" | "search" | "consider" | "buy", verdict: "gap" | "risk" | "strength") => ({ key, verdict, leads: [] }) as never;
  const a = (stage: string) => ({ stage }) as never;
  const v = overviewVerdict([st("discover", "gap"), st("search", "strength"), st("consider", "gap"), st("buy", "risk")], [a("buy"), a("discover")]);
  assert.deepEqual(v.problems, ["discover", "buy"]);
  assert.equal(v.text, "You win shoppers who are already looking, but you lose shoppers before they search and at empty shelf slots.");
});

test("audit (served demo): every screen is an audit section with findings and recommendations", () => {
  const d = buildDashboard(served);
  for (const k of AUDITED) {
    const v = d.screens[k]!;
    assert.ok((v.findings ?? []).length >= 2, `${k}: findings`);
    assert.ok((v.recommendations ?? []).length >= 1, `${k}: recommendations`);
    assert.ok((v.scoreline ?? []).length >= 2, `${k}: scoreline`);
    assert.ok((v.howWeKnow ?? []).some((h) => h.startsWith("Sources:")), `${k}: sources in How we know`);
  }
  assert.equal(d.screens.comp!.title, "Proof & reputation");
  assert.equal((d.screens.web!.outliers ?? []).length, 0, "Website has no outlier strip: one site per brand");
  // Quoted items carry their words; a thread quote never names a user.
  for (const k of AUDITED)
    for (const f of d.screens[k]!.findings ?? [])
      for (const e of f.exemplars) {
        if (e.kind === "ai-answer" || e.kind === "reddit-thread") assert.ok(e.excerpt && e.excerpt.split(/\s+/).length <= 31, `${f.id}: excerpt`);
        assert.ok(!/\bu\/\w/.test(e.excerpt ?? ""), `${f.id}: no Reddit usernames`);
      }
  // No banned surface words in what the screens say.
  const said = AUDITED.flatMap((k) => {
    const v = d.screens[k]!;
    return [v.verdict ?? "", ...(v.findings ?? []).map((f) => f.text), ...(v.scoreline ?? []).map((x) => `${x.label} ${x.note ?? ""}`), ...(v.recommendations ?? []).map((r) => `${r.title} ${r.because}`)];
  }).join("\n");
  assert.doesNotMatch(said, /\bfronts?\b|Les Binet|schema score|like for like|Top performer|\bUTC\b/i);
});

test("audit: a brand's own claim (patented, trusted by) is not counted as proof", () => {
  const d = buildDashboard(served);
  const proof = d.gads.themes.find((t) => t.k === "proof");
  const own = d.gads.themes.find((t) => t.k === "own_claim");
  assert.ok(proof && own, "both themes exist");
  for (const g of served.googleAdCreatives ?? []) {
    const text = [...g.headlines, ...g.descriptions, g.headline, g.description].join(" ");
    if (/patented/i.test(text) && !/\btested\b|certified|trustified|\blab\b|third[- ]party/i.test(text)) assert.ok(!themesIn(g).includes("proof"), `${g.creative_id}: patented alone is not proof`);
  }
});
