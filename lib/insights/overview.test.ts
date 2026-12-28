import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildOverview } from "./overview";
import { buildPlan } from "./plan";
import { buildClient } from "./client";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));

test("overview matches the prototype's hero and winning/losing", () => {
  const o = buildOverview(ds);
  assert.deepStrictEqual(o.headline, {
    badge: "This month's headline",
    title: "AI already recommends you.",
    accent: "Instagram barely notices.",
    body: "Yoga Bar is named in 15 of 24 AI answers, more than any competitor. But its feed earns 0.07% engagement, 4th of 5, and none of the AI engines mention its biggest category: plant protein.",
  });
  assert.deepStrictEqual(o.stats, [
    { l: "Named in AI answers", v: "15/24", s: "#1 of 5 brands", tone: "accent" },
    { l: "Instagram engagement", v: "0.07%", s: "#4 of 5 brands", tone: "bad" },
    { l: "Active Meta ads", v: "103", s: "MuscleBlaze runs 627", tone: "neutral" },
    { l: "Google ads found", v: "29", s: "median 46 days live", tone: "neutral" },
  ]);
  assert.deepStrictEqual(o.winning, [
    { v: "15/24", t: "AI answers name Yoga Bar. Gemini puts you first for oats, muesli, shakes and office snacks." },
    { v: "83%", t: "Reels share of your feed: the format the algorithm favours." },
    { v: "2.1×", t: "The @just.loaf protein collab beat your median post. Creator collabs work." },
  ]);
  assert.deepStrictEqual(o.losing, [
    { v: "0/3", t: 'AI engines name you for "best plant protein powder", your largest shelf.' },
    { v: "0.07%", t: "Instagram engagement: True Elements gets 3× with less than half your audience." },
    { v: "46d", t: "Median Google ad life. The Whole Truth runs 149 days, MuscleBlaze 580." },
  ]);
});

test("overview: client with no Google ads", () => {
  const copy: Dataset = structuredClone(ds);
  const id = copy.brands.find((b) => b.is_client)!.id;
  copy.googleAds = copy.googleAds.filter((g) => g.brand_id !== id);
  const t = buildOverview(copy).stats[3];
  assert.deepStrictEqual(t, { l: "Google ads found", v: "0", s: "none on its main domain", tone: "neutral" });
});

test("plan matches the prototype's growth plan", () => {
  const p = buildPlan(ds);
  assert.equal(p.rows.length, 5);
  assert.deepStrictEqual(p.rows[3], {
    area: "Google ads",
    color: "#257DE0",
    evidence: "Ads live a median of 46 days vs 149 for The Whole Truth and 580 for MuscleBlaze",
    move: "Move to always-on search for protein keywords plus YouTube recipe cut-downs",
    kpi: "Median Google ad life",
    target: "46 → 120 days",
    service: "Performance media",
  });
  assert.deepStrictEqual(
    p.roadmap.map((r) => [r.days, r.title, r.items.length]),
    [["Days 1–30", "Fix and publish", 3], ["Days 31–60", "Scale what works", 3], ["Days 61–90", "Measure and lock in", 3]],
  );
});

test("client view", () => {
  const { roster, ...head } = buildClient(ds);
  assert.deepStrictEqual(head, {
    slug: "yogabar",
    name: "Yoga Bar",
    short: "Yoga Bar",
    logo: "/demo/yogabar/yogabar_logo.png",
    handle: "@yogabars.in",
    colors: { primary: "#F8E800", accent: "#F80060" },
    asOf: "2026-12-21",
    asOfLabel: "21 Dec 2026",
    sources: (ds.notes.sources ?? "").replace(/\s*\(via [^)]*\)/gi, ""),
  });
  assert.doesNotMatch(buildClient(ds).sources, /Apify/);
  // roster: every brand, client first, then competitors by sort
  assert.equal(roster.length, ds.brands.length);
  assert.equal(roster[0].isClient, true);
  assert.deepStrictEqual(
    roster.slice(1).map((b) => b.id),
    ds.brands.filter((b) => !b.is_client).sort((a, b) => a.sort - b.sort).map((b) => b.id),
  );
});
