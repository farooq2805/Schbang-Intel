import { test } from "node:test";
import assert from "node:assert/strict";
import type { Move } from "@/lib/model/dashboard";
import { byPriority, dedupeMoves, finish, gapImpact, levelsFor, seoImpact, shelfImpact, timeForTopic } from "./moves";

const mv = (o: Partial<Move>): Move => ({
  id: "x",
  title: "X",
  gap: "",
  proof: { label: "", them: "", us: "", leader: "" },
  do: "",
  outcome: "",
  timeToImpact: "4-8 weeks",
  effort: "medium",
  impact: "medium",
  team: "SEO",
  screen: "seo",
  ...o,
});

test("time to impact follows the channel, not the effort", () => {
  assert.equal(timeForTopic("stock"), "a few days");
  assert.equal(timeForTopic("kw:whey protein"), "2-3 months");
  assert.equal(timeForTopic("gads:reenable"), "1-2 weeks");
  assert.equal(timeForTopic("unknown", "fallback"), "fallback");
});

test("impact rules state their basis", () => {
  assert.equal(seoImpact(450_000).impact, "high");
  assert.equal(seoImpact(84_000).impact, "medium");
  assert.equal(seoImpact(5_000).impact, "low");
  assert.equal(gapImpact(7.3).impact, "high");
  assert.equal(gapImpact(1.7).impact, "medium");
  assert.equal(shelfImpact(5, 18).impact, "high");
  assert.match(seoImpact(84_000).basis, /20K-100K/);
  assert.deepEqual(levelsFor("gads:reenable"), { effort: "low", impact: "high" });
  assert.deepEqual(levelsFor("meta:volume"), { effort: "medium", impact: "high" });
});

test("dedupe: first move on a topic wins, then id, then title", () => {
  const out = dedupeMoves([
    mv({ id: "a", title: "Match on Meta", topic: "meta:volume" }),
    mv({ id: "b", title: "Close the gap on Meta", topic: "meta:volume" }),
    mv({ id: "a", title: "Other" }),
    mv({ id: "c", title: "match on meta" }),
    mv({ id: "d", title: "New" }),
  ]);
  assert.deepEqual(out.map((m) => m.id), ["a", "d"]);
});

test("priority: impact first, then lower effort; finish fills time and next step", () => {
  const xs = [mv({ id: "m", impact: "medium", effort: "low" }), mv({ id: "h2", impact: "high", effort: "medium" }), mv({ id: "h1", impact: "high", effort: "low" })];
  assert.deepEqual([...xs].sort(byPriority).map((m) => m.id), ["h1", "h2", "m"]);
  const f = finish(mv({ topic: "stock", team: "Quick-commerce/Marketplace" }));
  assert.equal(f.timeToImpact, "a few days");
  assert.match(f.nextStep!, /Quick-commerce\/Marketplace team/);
});
