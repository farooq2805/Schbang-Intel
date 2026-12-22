/**
 * Reddit consumer-pulse rules, shared by the demo builder
 * (scripts/build-demo-reddit.ts) and ingestion. Transparent keyword rules,
 * no model: every theme and the sentiment of a post or comment comes from the
 * regular expressions below, so an analyst can read exactly why an item was
 * tagged. Pure; no brand names (rules are about the category and the
 * shopping experience, never about one brand).
 *
 * Themes (an item can carry several; posts are classified on title + body):
 *   protein_claim     protein / sugar / ingredient claims and label trust
 *                     ("label", "nutrition", "sugar", "polyols", "mislabel",
 *                     "heavy metals", "gimmick", "fake", "shady", ...)
 *   listing_accuracy  what an app or site shows vs what arrives: a shop or
 *                     app word (quick-commerce apps, marketplaces, "website",
 *                     "listing") AND a mismatch word ("label", "different",
 *                     "switched", "received", "said", "show", "ingredients")
 *   freshness         expiry, use-by, shelf life, stale, worms, batch quality
 *   price_value       price, cost, discount, deals, codes, "waste of money"
 *   taste             taste, flavour, texture, mixability
 *   hostility         community hostility: "hate", "garbage", "gone downhill",
 *                     "deceitful", "don't trust", "bot reviews", ...
 *   listing_accuracy needs the shop word and the mismatch word in ONE sentence.
 *   product_love      a positive item (sentiment "pos", or "mixed" with more
 *                     positive than negative hits) about the product or its use
 * A comment that matches no rule but is negative or mixed inherits its thread's
 * lead theme (the post's first theme): "Similar issues with their bars too"
 * under a label thread is about labels. See inheritTheme().
 * Sentiment (lexicon): count positive (p) and negative (n) words, skipping
 * sentences that end in "?" (a question asks for an opinion); none ->
 * "neutral"; n >= 2p -> "neg"; p >= 2n -> "pos"; otherwise "mixed". A post
 * whose title alone is clearly pos or neg takes the title's sentiment. Negations are not
 * modelled (stated in the UI notes). A hostility phrase counts as one
 * negative hit.
 */
import type { RedditSentiment, RedditTheme } from "@/lib/model/rows";

export const THEME_RULES: Record<Exclude<RedditTheme, "listing_accuracy" | "product_love">, RegExp> = {
  protein_claim:
    /\b(labels?|labell?ing|mislabel\w*|nutrition\w*|nutrients?|ingredients?|sugars?|polyols?|date syrup|soy granules|heavy metals?|gimmic\w*|discrepanc\w*|inconsistent|deceit\w*|fake|shady|isolate|concentrate|protein blend|trustified|certified)\b/i,
  freshness: /\b(expir\w*|use-?by|best before|shelf life|near(?:ly)?[- ]expir\w*|stale|worms?|fresh stock|contaminat\w*|each batch|every batch|quality was dropping)\b/i,
  price_value:
    /(₹\s?\d|\brs\.?\s?\d|\b\d+\s?(?:rs|rupees)\b|\brupees\b|\bprices?\b|\bpricing\b|\bcosts?\b|\bcostly\b|\bexpensive\b|\bcheap(?:er|est)?\b|\bdiscounts?\b|\bdeals?\b|\bafford\w*|\bwaste of money\b|\beconomical\b|\buse codes\b|\bpaise\b|\bper gram\b|\bprice hike\b)/i,
  taste: /\b(tastes?|tasted|tasty|tasting|flavou?rs?|flavou?red|delicious|chalky|grainy|mixability|bland|sweetness|texture|thick)\b/i,
  hostility:
    /\b(hated?|hate every|garbage|gone to the dogs|gone downhill|downhill|culprit|\w*shittification|deceitful|what a joke|vomit|bot reviews?|don.?t trust|need an? \S+ sub ?reddit)\b/i,
};

/** Shops and apps where a listing is shown. */
const SHOP = /\b(zepto|blinkit|swiggy|instamart|jiomart|bigbasket|amazon|flipkart|website|listing|on (?:the )?apps?|apps like)\b/i;
/** Words that say the shown listing and the delivered pack differ. */
const MISMATCH = /\b(labels?|different|switched|received|recieved|said|shows?|only to receive|ingredients|nutrients?|nutrition)\b/i;
/** Product or usage words for product_love. */
const PRODUCT = /\b(protein|bars?|oats|shakes?|muesli|smoothies?|powder|flavou?rs?|tastes?|snacks?|scoops?|milk|review)\b/i;

export const POSITIVE =
  /\b(love[sd]?|loving|great|good|delicious|favou?rites?|decent|perfect|tasty|recommend(?:ed)?|crave|awesome|kudos|thank you|cool review|plus|liked|enjoy\w*)\b/gi;
export const NEGATIVE =
  /\b(shady|garbage|shit\w*|worst|disappointed|waste|fake|deceit\w*|mislabel\w*|hated?|expensive|costly|bloated|vomit|unacceptable|expir\w*|bland|downhill|culprit|worms?|joke|inconsistent|discrepanc\w*|confusing|irritating|gimmic\w*|dogs|issues|contaminated|stomach issues|chalky|non-existent|had to stop|dropping|hate the taste)\b/gi;

function hits(re: RegExp, text: string): number {
  re.lastIndex = 0;
  return (text.match(re) ?? []).length;
}

/** Positive and negative lexicon hits; a hostility phrase counts as one negative hit. */
export function lexicon(text: string): { p: number; n: number } {
  // Questions ("is it any good?") ask for an opinion rather than give one: their words are not counted.
  const said = text.split(/(?<=[.!?\n])\s+/).filter((x) => !/\?\s*$/.test(x)).join(" ");
  return { p: hits(POSITIVE, said), n: hits(NEGATIVE, said) + (THEME_RULES.hostility.test(said) ? 1 : 0) };
}

export function sentimentOf(text: string): RedditSentiment {
  const { p, n } = lexicon(text);
  if (!p && !n) return "neutral";
  if (n >= 2 * p) return "neg";
  if (p >= 2 * n) return "pos";
  return "mixed";
}

export function themesOf(text: string, sentiment: RedditSentiment = sentimentOf(text)): RedditTheme[] {
  const out: RedditTheme[] = [];
  for (const [k, re] of Object.entries(THEME_RULES) as [RedditTheme, RegExp][]) if (re.test(text)) out.push(k);
  // Shop and mismatch words must sit in the same sentence.
  if (text.split(/(?<=[.!?\n])\s+/).some((x) => SHOP.test(x) && MISMATCH.test(x))) out.push("listing_accuracy");
  const { p, n } = lexicon(text);
  if ((sentiment === "pos" || (sentiment === "mixed" && p > n)) && PRODUCT.test(text)) out.push("product_love");
  const order: RedditTheme[] = ["protein_claim", "listing_accuracy", "freshness", "price_value", "taste", "hostility", "product_love"];
  return order.filter((k) => out.includes(k));
}

/** Removes "u/name" mentions so no username is ever stored or shown. */
export function stripUsernames(text: string): string {
  return text.replace(/(^|[^\w/])\/?u\/[A-Za-z0-9_-]{2,}/g, "$1a user");
}

/**
 * Themes and sentiment of one item. For a post, pass its title: when the
 * title alone reads clearly positive or negative it decides the sentiment
 * (the headline is the poster's own verdict: "...shady protein bar").
 */
export function classify(text: string, title = ""): { themes: RedditTheme[]; sentiment: RedditSentiment } {
  const head = title ? sentimentOf(title) : "neutral";
  const sentiment = head === "pos" || head === "neg" ? head : sentimentOf(text);
  return { themes: themesOf(text, sentiment), sentiment };
}

/** Negative or mixed reply with no theme of its own: takes the thread's lead theme (praise for the post itself does not). */
export function inheritTheme(own: RedditTheme[], sentiment: RedditSentiment, threadThemes: RedditTheme[]): RedditTheme[] {
  if (own.length || (sentiment !== "neg" && sentiment !== "mixed") || !threadThemes.length) return own;
  return [threadThemes[0]];
}

/** Does one sentence carry theme k? Same rules as themesOf, per sentence (used to pick quote excerpts). */
export function matchesTheme(k: RedditTheme, sentence: string): boolean {
  if (k === "listing_accuracy") return SHOP.test(sentence) && MISMATCH.test(sentence);
  if (k === "product_love") return PRODUCT.test(sentence) && lexicon(sentence).p > 0;
  return THEME_RULES[k].test(sentence);
}
