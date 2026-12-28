import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildAi } from "./ai";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8"));

const KEYS = ["qrows", "eng", "sov", "domains", "aiTotal", "aiN", "hidden", "lost", "aiIns"] as const;
const out = buildAi(dataset);

for (const k of KEYS) {
  test(`ai: ${k} matches golden`, () => {
    assert.deepStrictEqual(out[k], golden[k]);
  });
}

test("ai: no Date.now and generic over brand names", () => {
  const renamed = structuredClone(dataset);
  const client = renamed.brands.find((b) => b.is_client)!;
  const old = client.name;
  client.name = "Acme Foods";
  for (const r of renamed.aiAnswers) r.brands_named = r.brands_named.map((n) => (n === old ? "Acme Foods" : n));
  const o = buildAi(renamed);
  assert.equal(o.aiTotal, out.aiTotal);
  assert.equal(o.sov[0].brand, "Acme Foods");
  assert.match(o.aiIns[0].p, /^Acme Foods is ranked first/);
});
