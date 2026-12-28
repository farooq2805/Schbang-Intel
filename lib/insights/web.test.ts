import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildWeb } from "./web";

const dir = path.join(__dirname, "../../data/demo/yogabar");
const ds: Dataset = JSON.parse(readFileSync(path.join(dir, "fixture-2026-12-21", "dataset.json"), "utf8"));
const golden = JSON.parse(readFileSync(path.join(dir, "golden.json"), "utf8"));

test("webIns matches golden.json", () => {
  assert.deepStrictEqual(buildWeb(ds).webIns, golden.webIns);
});

test("web view matches the prototype's Website & business screen", () => {
  assert.deepStrictEqual(buildWeb(ds).web, {
    catalog: [
      { l: "Products on yogabars.in", v: "58", s: "20 added in 2025", tone: "neutral" },
    ],
    site: [
      { l: "Script tags on homepage", v: "246", s: "heavy for mobile", tone: "bad" },
      { l: "Images on homepage", v: "174", s: "", tone: "neutral" },
      { l: "Homepage HTML", v: "683 KB", s: "before images and scripts", tone: "neutral" },
      { l: "Server response", v: "0.67 s", s: "from our test location", tone: "good" },
    ],
    martech: [
      { name: "Shopify", role: "Store" },
      { name: "CleverTap", role: "Engagement and push" },
      { name: "Microsoft Clarity", role: "Heatmaps" },
      { name: "Judge.me", role: "Reviews" },
      { name: "LimeChat", role: "WhatsApp commerce" },
      { name: "Google Tag Manager", role: "Tracking" },
    ],
    domain: "yogabars.in",
  });
});

test("no website scan: empty site section", () => {
  const copy: Dataset = structuredClone(ds);
  copy.web = [];
  const w = buildWeb(copy).web;
  assert.deepStrictEqual(w.site, []);
  assert.deepStrictEqual(w.martech, []);
  assert.deepStrictEqual(w.catalog, []);
});
