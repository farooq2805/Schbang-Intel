import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrams, shelfBrandMatcher, shelfChannel } from "./shelf-parse";

const brands = [
  { id: "a", name: "Acme Crunch", short: "Acme", aliases: ["AcmeCrunch"], ig_handle: "acme.crunch", domain: "acme.in" },
  { id: "z", name: "Zenith Max Protein", short: "Zenith", aliases: [], ig_handle: null, domain: null },
];

test("shelf brand: brand field decides when present", () => {
  const m = shelfBrandMatcher(brands);
  assert.equal(m("ACME CRUNCH", "Something else"), "a");
  assert.equal(m("Acmecrunch", ""), "a");
  assert.equal(m("Max Protein", "Daily bar"), "z"); // sub-brand left after the short name
  assert.equal(m("Other Foods", "Acme Crunch style bar"), null);
});

test("shelf brand: title prefix when the brand field is empty", () => {
  const m = shelfBrandMatcher(brands);
  assert.equal(m(null, "Acme Crunch Protein Bar | Dark Chocolate"), "a");
  assert.equal(m("", "AcmeCrunch Muesli 850g"), "a");
  assert.equal(m(null, "Zenith Max Protein Daily Bar"), "z");
  assert.equal(m(null, "Kellogg's Muesli vs Acme Crunch"), null);
});

test("parseGrams: sizes, multipacks, claims and counts", () => {
  assert.equal(parseGrams("350 g"), 350);
  assert.equal(parseGrams("1.2kg"), 1200);
  assert.equal(parseGrams("1 Kg"), 1000);
  assert.equal(parseGrams("6 x 52g"), 312);
  assert.equal(parseGrams("50 g x 3"), 150);
  assert.equal(parseGrams("2x350 g"), 700);
  assert.equal(parseGrams("900 g, Assorted"), 900);
  assert.equal(parseGrams("6 No, Choco Almond"), null);
  assert.equal(parseGrams("Combo of 2"), null);
  assert.equal(parseGrams(null), null);
  assert.equal(parseGrams("10g"), null); // implausible pack
  assert.equal(parseGrams("20g", "Power Up 20g Protein Bar"), null); // protein claim, not size
  assert.equal(parseGrams("60g", "Assorted 60g Protein Wafer Bars"), null);
  assert.equal(parseGrams("50g", "Daily Choco Berry Protein Bar 50g"), 50);
});

test("shelfChannel", () => {
  assert.equal(shelfChannel("BlinkIt"), "quick");
  assert.equal(shelfChannel("Swiggy"), "quick");
  assert.equal(shelfChannel("BigBasket"), "quick");
  assert.equal(shelfChannel("Amazon"), "ecom");
  assert.equal(shelfChannel("Flipkart"), "ecom");
});
