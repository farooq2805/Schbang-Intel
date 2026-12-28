import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { adTags, buildCreatives, commentTheme, istTime, pySlice } from "./creatives";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8")) as Record<string, unknown>;

test("creatives: items matches golden", () => {
  assert.deepStrictEqual(buildCreatives(dataset).items, golden.items);
});

test("creatives: helpers", () => {
  assert.equal(istTime("2026-12-11T09:30:25.000Z").posted, "Fri 11 Dec, 3:00 PM");
  assert.equal(istTime("2026-12-11T18:40:00.000Z").posted, "Sat 12 Dec, 12:10 AM");
  assert.equal(commentTheme("  "), null);
  assert.equal(commentTheme("Where can I buy this?"), "Question");
  assert.equal(commentTheme("order not received"), "Complaint");
  assert.equal(pySlice("💪💪💪", 2), "💪💪");
  assert.deepStrictEqual(adTags({ title: "", body: "Pure 25g Protein. No Junk." }), ["Protein claim", "Clean label"]);
});
