import { test } from "node:test";
import assert from "node:assert/strict";
import { brandTermMatcher, brandTerms } from "./brand-terms";

const brands = [
  { id: "a", name: "Acme Crunch", short: "Acme Crunch", aliases: ["Acmecrunch"], ig_handle: "acme.crunch", domain: "acmecrunch.in" },
  { id: "b", name: "Zenith Max Fuel", short: "Zenith", aliases: [], ig_handle: "zenith_maxfuel", domain: "zenith.com" },
  { id: "c", name: "The Real Deal", short: "Real Deal", aliases: [], ig_handle: "therealdealfoods", domain: "therealdealfoods.com" },
];

test("brand terms: sub-brand left after removing the short name", () => {
  assert.ok(brandTerms(brands[1]).includes("max fuel"));
});

test("brand terms: matches spaced, compact and sub-brand forms, not generic words", () => {
  const m = brandTermMatcher(brands);
  assert.equal(m("acme crunch muesli"), "a");
  assert.equal(m("acmecrunch"), "a");
  assert.equal(m("max fuel bar"), "b");
  assert.equal(m("real deal peanut butter"), "c");
  assert.equal(m("protein bar"), null);
  assert.equal(m("crunchy peanut butter"), null);
});
