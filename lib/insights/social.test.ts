import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildItems } from "./creatives";
import { buildSocial } from "./social";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8")) as Record<string, unknown>;
const out = buildSocial(dataset, buildItems(dataset)) as Record<string, unknown>;

for (const k of ["social", "socialIns", "brandBars"]) {
  test(`social: ${k} matches golden`, () => {
    assert.deepStrictEqual(out[k], golden[k]);
  });
}

test("social: computed cards do not depend on analyst notes", () => {
  const bare = { ...dataset, notes: { ...dataset.notes, socialInsights: undefined } } as Dataset;
  const ins = buildSocial(bare, buildItems(bare)).socialIns;
  assert.deepStrictEqual(ins, (golden.socialIns as unknown[]).slice(0, 3));
});
