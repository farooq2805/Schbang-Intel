import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Runs the importer on the synthetic export saved under round-file names, as a dry run: the dataset is never written.
const fixture = join(process.cwd(), "data/samples/keyword-planner/tiny-export.csv");
const dataset = join(process.cwd(), "data/demo/yogabar/dataset.json");

function run(args) {
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/import-keyword-planner.ts", ...args, "--dry-run"], { encoding: "utf8" });
}

test("import-keyword-planner: round files get their tier, --tier covers the rest, and nothing is written on a dry run", () => {
  const dir = mkdtempSync(join(tmpdir(), "kp-"));
  try {
    const r3 = join(dir, "round-3-product.csv");
    const r4 = join(dir, "round-4-muscleblaze.csv");
    const plain = join(dir, "Keyword Stats 2026-12-22.csv");
    for (const f of [r3, r4, plain]) copyFileSync(fixture, f);
    const before = readFileSync(dataset, "utf8");
    const out = run([r3, r4, plain, "--tier", "generic"]);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /round-3-product\.csv: tier product;/);
    assert.match(out.stdout, /round-4-muscleblaze\.csv: tier competitor;/);
    assert.match(out.stdout, /Keyword Stats 2026-12-22\.csv: tier generic;/);
    assert.match(out.stdout, /Dry run: dataset not written\./);
    assert.equal(readFileSync(dataset, "utf8"), before);

    const bad = run([plain, "--tier", "rivals"]);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /Unknown --tier/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
