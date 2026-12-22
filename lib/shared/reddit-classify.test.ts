import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, inheritTheme, matchesTheme, sentimentOf, stripUsernames, themesOf } from "./reddit-classify";

test("sentiment lexicon: pos, neg, mixed, neutral, and the 2x rule", () => {
  assert.equal(sentimentOf("Has anyone used it? Is it any good?"), "neutral"); // questions give no opinion
  assert.equal(sentimentOf("Love these, the coffee flavour is great"), "pos");
  assert.equal(sentimentOf("Absolutely garbage and fake labels"), "neg");
  assert.equal(sentimentOf("Good taste but the label is inconsistent"), "mixed");
  assert.equal(sentimentOf("Can you share a pic of the oats you use"), "neutral");
  assert.equal(sentimentOf("We need a hate sub reddit now"), "neg"); // hostility phrase counts as negative
});

test("post title decides sentiment when it is clearly pos or neg", () => {
  const body = "I really liked the taste. Looked good. But the label was inconsistent and fake.";
  assert.equal(classify(body).sentiment, "mixed");
  assert.equal(classify(`A shady protein bar\n\n${body}`, "A shady protein bar").sentiment, "neg");
  assert.equal(classify(body, "Review of all flavours").sentiment, "mixed");
});

test("themes: keyword rules", () => {
  assert.deepEqual(themesOf("The shakes arrived and expire in 4 days"), ["freshness"]);
  assert.ok(themesOf("Too expensive at this price").includes("price_value"));
  assert.ok(themesOf("Tastes chalky").includes("taste"));
  assert.ok(themesOf("This brand has gone downhill").includes("hostility"));
  assert.ok(themesOf("Love these bars, my favourite snack", "pos").includes("product_love"));
  assert.ok(!themesOf("Love this thread", "pos").includes("product_love"));
});

test("listing accuracy needs a shop word and a mismatch word in one sentence", () => {
  assert.ok(themesOf("The app listing on Zepto shows 20g protein but I received a different pack.").includes("listing_accuracy"));
  assert.ok(!themesOf("Ordered from their website. The bottles were different colours.").includes("listing_accuracy"));
  assert.ok(matchesTheme("listing_accuracy", "On the website it said 4.8g sugar"));
  // "listed" is a verb, not a shop: a box-vs-wrapper label mismatch is a label claim, not an app listing.
  assert.ok(!themesOf("The nutrition label listed on the outer box and on the packet were inconsistent.").includes("listing_accuracy"));
});

test("theme-less negative replies inherit the thread's lead theme; praise does not", () => {
  assert.deepEqual(inheritTheme([], "neg", ["protein_claim", "taste"]), ["protein_claim"]);
  assert.deepEqual(inheritTheme([], "pos", ["protein_claim"]), []);
  assert.deepEqual(inheritTheme(["taste"], "neg", ["protein_claim"]), ["taste"]);
});

test("usernames are stripped from text", () => {
  assert.equal(stripUsernames("thanks u/some_body and /u/Other-1!"), "thanks a user and a user!");
  assert.equal(stripUsernames("visit r/Fitness_India"), "visit r/Fitness_India");
});
