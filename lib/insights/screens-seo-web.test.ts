import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";

const dataset = withDatasetDefaults(JSON.parse(readFileSync("data/demo/yogabar/fixture-2026-12-21/dataset.json", "utf8"))) as unknown as Dataset;
const dash = buildDashboard(dataset);

test("seo screen: actions answer a rival before a rising-demand idea, each on its own evidence where it can", () => {
  const v = dash.screens.seo;
  assert.ok(v);
  assert.equal(v.actions.length, 3);
  // A rising-demand idea proves growth ("+70%"), not a rival's lead: it never takes a slot from one that answers a rival.
  for (const a of v.actions) assert.ok(!/^[+−-]\d/.test(a.proof.themName), `${a.title} rests on a rival or an open search`);
  assert.deepEqual(
    v.actions.map((a) => a.topic?.split(":")[0]),
    ["kw", "branded", "kw"],
  );
  assert.ok(v.actions.some((a) => a.evidenceId === "seo.open"), "the open-searches action is shown");
  for (const a of v.actions) assert.ok(a.evidenceId && v.evidence.some((e) => e.id === a.evidenceId), `${a.title} links its evidence`);
});

test("seo and web screens: More detail names only parts with data, including the ones the CMO asked to keep", () => {
  const seo = dash.screens.seo!;
  for (const n of ["Search demand, keyword by keyword", "Who ranks for your category, and why", "How the tracked brands rank", "How these numbers are made"]) {
    assert.ok(seo.more.includes(n), `seo More detail has ${n}`);
  }
  const web = dash.screens.web!;
  assert.ok(web.more.includes("SEO audit in four parts: schema, technical, on-page, off-page"));
  assert.ok(web.more.includes("The other website fixes"));
  assert.ok(!web.more.some((n) => /meta ads/i.test(n)), "where Meta ads send people lives on Ads");
});

test("web screen: the first-screen claim reads as a sentence with the rival count", () => {
  const e = dash.screens.web!.evidence.find((x) => x.id === "web.first-screen");
  assert.ok(e);
  assert.match(e.claim, /^\d+ of \d+ rivals pass the "[a-z]/);
  assert.match(e.claim, /your site does not yet\.$/);
});

test("an empty dataset gives no seo or web More detail parts that need data", () => {
  const blank = structuredClone(dataset);
  for (const k of Object.keys(blank) as (keyof Dataset)[]) {
    if (Array.isArray(blank[k])) (blank as unknown as Record<string, unknown[]>)[k] = k === "brands" ? (blank.brands as unknown[]) : [];
  }
  const empty = buildDashboard(blank);
  const seo = empty.screens.seo;
  if (seo) assert.ok(!seo.more.includes("Who ranks for your category, and why"));
  const web = empty.screens.web;
  if (web) assert.ok(!web.more.includes("Head to head, front by front"));
});
