import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildInfluencers } from "./influencers";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const golden = JSON.parse(readFileSync(join(dir, "golden.json"), "utf8"));
const out = buildInfluencers(dataset) as unknown as Record<string, unknown>;

for (const key of ["inflRows", "inflIns", "inflStats", "creators", "shared", "recruit", "legCat", "legTier"]) {
  test(`influencers: ${key} matches golden`, () => {
    assert.deepStrictEqual(out[key], golden[key]);
  });
}

test("influencers: no tagged posts yields empty sections", () => {
  const empty = buildInfluencers({ ...dataset, taggedPosts: [], creators: [] });
  assert.deepStrictEqual(empty.inflRows, []);
  assert.deepStrictEqual(empty.creators, []);
  assert.equal(empty.inflStats.posts, 0);
});

test("influencers: a shared creator who tags several rivals is not described as tagging 'both brands'", () => {
  const copy = structuredClone(dataset);
  const client = copy.brands.find((b) => b.is_client)!;
  const sharedOwner = buildInfluencers(copy).shared.find((c) => c.brandList.includes(client.name))!.u.replace(/^@/, "");
  const named = new Set(copy.taggedPosts.filter((t) => t.owner_username === sharedOwner).map((t) => t.brand_id));
  const extra = copy.brands.find((b) => !named.has(b.id))!;
  const post = copy.taggedPosts.find((t) => t.owner_username === sharedOwner)!;
  copy.taggedPosts.push({ ...post, id: `${post.id}-x`, short_code: `${post.short_code}x`, brand_id: extra.id });
  const ins = buildInfluencers(copy).inflIns.find((i) => i.p.includes(`@${sharedOwner}`) && i.p.includes("ambassador"))!;
  assert.ok(!ins.p.includes("both brands"), ins.p);
  assert.ok(ins.p.includes(client.short) && ins.p.includes(extra.short), ins.p);
});

test("influencers: a single shared creator's heading names every rival they tag, in the singular", () => {
  const copy = structuredClone(dataset);
  const client = copy.brands.find((b) => b.is_client)!;
  const shared = buildInfluencers(copy).shared.filter((c) => c.brandList.includes(client.name));
  const keep = shared[0].u.replace(/^@/, "");
  const drop = new Set(shared.slice(1).map((c) => c.u.replace(/^@/, "")));
  copy.taggedPosts = copy.taggedPosts.filter((t) => !(drop.has(t.owner_username) && t.brand_id === client.id));
  const named = new Set(copy.taggedPosts.filter((t) => t.owner_username === keep).map((t) => t.brand_id));
  const extra = copy.brands.find((b) => !named.has(b.id))!;
  const post = copy.taggedPosts.find((t) => t.owner_username === keep)!;
  copy.taggedPosts.push({ ...post, id: `${post.id}-x`, short_code: `${post.short_code}x`, brand_id: extra.id });
  const ins = buildInfluencers(copy).inflIns.find((i) => i.p.includes(`@${keep}`) && i.p.includes("ambassador"))!;
  assert.match(ins.h, /^1 of your creators also tags /);
  for (const b of copy.brands.filter((b) => !b.is_client && (named.has(b.id) || b.id === extra.id))) assert.ok(ins.h.includes(b.short), ins.h);
});
