import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GOLDEN_KEYS } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { buildDashboard } from "./index";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8")) as Record<string, unknown>;
const dash = buildDashboard(dataset);

for (const key of GOLDEN_KEYS) {
  test(`golden: ${key}`, () => {
    assert.deepStrictEqual(dash[key], golden[key]);
  });
}

test("golden: new sections are filled", () => {
  assert.equal(dash.client.slug, dataset.client.slug);
  assert.equal(dash.client.asOf, dataset.asOf);
  assert.ok(dash.overview.stats.length > 0);
  assert.ok(dash.web.site.length > 0);
  assert.ok(dash.plan.rows.length > 0);
});

/** Keys whose values are scraped or analyst-written text, quoted as-is. */
const FREE_TEXT = new Set([
  "text", "title", "cap", "excerpt", "comm", "t", "hashtags", "mentions", "q", "fix", "win",
  "topLabel", "link", "post", "named", "audio",
]);

function leaks(v: unknown, needles: string[], path: string, out: string[]): void {
  if (typeof v === "string") {
    for (const n of needles) if (v.includes(n)) out.push(`${path}: ${JSON.stringify(v.slice(0, 120))}`);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => leaks(x, needles, `${path}[${i}]`, out));
  } else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (needles.some((n) => k.includes(n))) out.push(`${path}: key ${JSON.stringify(k)}`);
      if (FREE_TEXT.has(k)) continue;
      leaks(x, needles, `${path}.${k}`, out);
    }
  }
}

test("genericity: renaming the client and a competitor leaves no old name behind", () => {
  const ds = structuredClone(dataset);
  const client = ds.brands.find((b) => b.is_client)!;
  const comp = ds.brands.find((b) => !b.is_client && b.sort === Math.max(...ds.brands.filter((x) => !x.is_client).map((x) => x.sort)))!;
  const oldNames = [client.name, comp.name];
  const [oldClient, oldComp] = oldNames;
  const swap = (s: string) => s.split(oldClient).join("Acme Crunch").split(oldComp).join("Zenith Foods");

  ds.client.name = "Acme Crunch";
  client.name = "Acme Crunch";
  client.short = "Acme";
  client.aliases = ["AcmeCrunch"];
  client.ig_handle = "acme.crunch";
  comp.name = "Zenith Foods";
  comp.short = "Zenith";
  comp.aliases = [];
  // Analyst notes are written per client, so an analyst would use the new names.
  ds.notes = JSON.parse(swap(JSON.stringify(ds.notes)));

  const d = buildDashboard(ds);
  const out: string[] = [];
  leaks(d, oldNames, "dashboard", out);
  assert.deepStrictEqual(out, []);
  assert.ok(JSON.stringify(d).includes("Acme Crunch"));
  assert.ok(JSON.stringify(d).includes("Zenith Foods"));
});
