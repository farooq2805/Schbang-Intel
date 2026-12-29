/**
 * Outliers: the items that break their own brand's pattern, on every channel
 * that has items. One rule, stated on screen:
 *
 *   Outlier = at least 3× the brand's usual (median) result and in the top
 *   quarter of all brands' items, among brands with 5 or more items.
 *
 * The second half is a floor on the absolute value (OUTLIER_FLOOR_Q of every
 * brand's items, pooled): a brand whose usual is tiny cannot turn a result
 * that is ordinary across the brands into an outlier.
 *
 * A robust z-score on log values (z >= 3) marks a "strong" outlier; it sorts
 * ties and never filters. Channels without a per-brand base (AI answers,
 * search, shelf) use their own stated rule (RULE_BY_SCREEN).
 *
 * Each outlier is tagged Copy (a rival's), Double down (yours, good) or Fix
 * (yours, a bad pattern-break), and carries a "Likely why" line built only
 * from traits the item visibly has (format; creator, size and followers;
 * collab partner; paid flag; the caption's opening words; offer and price
 * words; topic words). No two outliers share a line. Pure: no I/O, no clock
 * (ds.asOf); no brand names in code.
 *
 * week.ts keeps its own outlier rule (it feeds Dashboard.week); this module
 * imports `isUnusual` from it and adds its views alongside.
 */
import type { CreativeGroupView, Exemplar, OutlierChannel, OutliersView, OutlierView, ScreenId } from "@/lib/model/dashboard";
import type { BrandRow, Dataset, IgWeekPostRow, ShelfRow, TaggedPostRow } from "@/lib/model/rows";
import { HOOK_RULES } from "./adintel";
import { commas, dayMonYear, median } from "./format";
import { isUnusual } from "./week";

export const OUTLIER_MULTIPLE = 3;
export const OUTLIER_MIN_N = 5;
/** The floor: an outlier's value is at least this quantile of every brand's items (pooled). */
export const OUTLIER_FLOOR_Q = 0.75;
/** 5 to 7 items: an outlier is shown with "small sample". */
const SMALL_N = 8;
export const OUTLIER_RULE = "Outlier = at least 3× the brand's usual (median) result and in the top quarter of all brands' items, among brands with 5 or more items.";
export const LEARN_NOTE = "Public data shows what ran and how long, not why; these are the traits it has.";
/** Said in place of a "Likely why" line when likes run far above comments. */
export const UNUSUAL_NOTE = "Likes far above comments: reach may be paid, and public data can't show why.";

/** The rule line per screen; channels without a per-brand base say their own. */
export const RULE_BY_SCREEN: Partial<Record<ScreenId, string>> = {
  content: OUTLIER_RULE,
  ads: OUTLIER_RULE,
  infl: OUTLIER_RULE,
  ai: "Outlier = a question every engine answers without you, though you are named in most answers overall.",
  seo: "Outlier = a search at least 3× the typical keyword's volume that no tracked brand owns, or a rival holds #1.",
  shelf: "Outlier = a top-3 listing of yours that could not be bought, or a listing with 3× its search's usual ratings.",
};

/** Screen of each channel. */
const SCREEN_OF: Record<OutlierChannel, ScreenId> = { posts: "content", reels: "content", meta: "ads", google: "ads", tagged: "infl", ai: "ai", search: "seo", shelf: "shelf" };
/** Channel order inside a screen's strip (the first channel's outliers come first). */
const CHANNEL_RANK: Record<OutlierChannel, number> = { posts: 0, reels: 1, meta: 0, google: 1, tagged: 0, ai: 0, search: 0, shelf: 0 };
const MAX_PER_SCREEN = 3;

// ---------------------------------------------------------------- generic

export interface OutlierHit<T> {
  item: T;
  brandId: string;
  value: number;
  usual: number;
  multiple: number;
  n: number;
  z: number;
  strong: boolean;
  /** The pooled floor the value cleared (0 when none applies). */
  floor: number;
}

export interface OutlierOpts<T> {
  groupOf: (t: T) => string | null; // brand id; null = skip
  valueOf: (t: T) => number | null; // null / negative = skip
  baseOf?: (t: T) => boolean; // items that form the median (default all); collabs are not in the base
  idOf?: (t: T) => string; // tie-break, for a deterministic order
  minN?: number;
  multiple?: number;
  /** Quantile of every group's base values that a hit must reach (default OUTLIER_FLOOR_Q; 0 = no floor). */
  floorQ?: number;
}

/** The pooled floor: `floorQ` quantile of the base values across every group; 0 when off or empty. */
export function outlierFloor<T>(items: T[], o: OutlierOpts<T>): number {
  const q = o.floorQ ?? OUTLIER_FLOOR_Q;
  if (!(q > 0)) return 0;
  const vs: number[] = [];
  for (const t of items) {
    const v = o.valueOf(t);
    if (o.groupOf(t) == null || v == null || !(v >= 0) || (o.baseOf && !o.baseOf(t))) continue;
    vs.push(v);
  }
  return vs.length ? quantile(vs, q) : 0;
}

/** Per group: items in the base and their median. */
export function groupBases<T>(items: T[], o: OutlierOpts<T>): Map<string, { n: number; usual: number; logMed: number; mad: number }> {
  const by = new Map<string, number[]>();
  for (const t of items) {
    const g = o.groupOf(t);
    const v = o.valueOf(t);
    if (g == null || v == null || !(v >= 0) || (o.baseOf && !o.baseOf(t))) continue;
    by.set(g, [...(by.get(g) ?? []), v]);
  }
  const out = new Map<string, { n: number; usual: number; logMed: number; mad: number }>();
  for (const [g, vs] of by) {
    const logs = vs.map((v) => Math.log1p(v));
    const logMed = median(logs);
    out.set(g, { n: vs.length, usual: median(vs), logMed, mad: median(logs.map((x) => Math.abs(x - logMed))) });
  }
  return out;
}

/** Per-group outliers by the 3× median rule, at or above the pooled floor. Pure, generic, sorted by multiple (desc), then id. */
export function findOutliers<T>(items: T[], o: OutlierOpts<T>): OutlierHit<T>[] {
  const minN = o.minN ?? OUTLIER_MIN_N;
  const k = o.multiple ?? OUTLIER_MULTIPLE;
  const bases = groupBases(items, o);
  const floor = outlierFloor(items, o);
  const hits: OutlierHit<T>[] = [];
  for (const t of items) {
    const g = o.groupOf(t);
    const v = o.valueOf(t);
    if (g == null || v == null || !(v >= 0)) continue;
    const b = bases.get(g);
    if (!b || b.n < minN || !(b.usual > 0)) continue;
    const multiple = v / b.usual;
    if (multiple < k || v < floor) continue;
    const z = b.mad > 0 ? (Math.log1p(v) - b.logMed) / (1.4826 * b.mad) : 0;
    hits.push({ item: t, brandId: g, value: v, usual: b.usual, multiple, n: b.n, z: Math.round(z * 10) / 10, strong: b.mad > 0 && z >= 3, floor });
  }
  const id = o.idOf ?? (() => "");
  return hits.sort((a, b) => b.multiple - a.multiple || Number(b.strong) - Number(a.strong) || (id(a.item) < id(b.item) ? -1 : id(a.item) > id(b.item) ? 1 : 0));
}

// ---------------------------------------------------------------- formatting

/** "71.9K", "1.75M", "9,761". */
export function compact(v: number): string {
  if (v >= 1e6) return `${(Math.round(v / 1e4) / 100).toString()}M`;
  if (v >= 1e5) return `${Math.round(v / 1e3)}K`;
  if (v >= 1e4) return `${Math.round(v / 100) / 10}K`;
  return commas(Math.round(v));
}

/** "28× usual", "4.9× usual". */
export function multipleLabel(m: number): string {
  return `${m >= 10 ? Math.round(m) : Math.round(m * 10) / 10}× usual`;
}

/** "Likely why: a, b, c." from at most 3 traits (joined with "; "); "No clear trait in public data." when none. */
export function learnLine(traits: (string | null | undefined | false)[], max = 3): string {
  const t = [...new Set(traits.filter((x): x is string => !!x))].slice(0, max);
  return t.length ? `Likely why: ${t.join("; ")}.` : "No clear trait in public data.";
}

/** Creator size band, on the influencer screen's thresholds: "nano" (under 10K), "micro", "macro" (100K-1M), "mega". */
export function sizeBand(followers: number): string {
  return followers < 10_000 ? "nano" : followers < 100_000 ? "micro" : followers < 1_000_000 ? "macro" : "mega";
}

/** Lower-case letters and digits only, for brand-name checks ("Yoga Bar" -> "yogabar"). */
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Every tracked brand's name, short name, aliases, handle and domain stem, squashed: quotes that name one are left out. */
export function brandNeedles(brands: BrandRow[]): string[] {
  const out = new Set<string>();
  for (const b of brands)
    for (const n of [b.name, b.short, ...(b.aliases ?? []), b.ig_handle ?? "", (b.domain ?? "").replace(/^www\./, "").split(".")[0]]) {
      const q = squash(n ?? "");
      if (q.length >= 4) out.add(q);
    }
  return [...out];
}
const namesBrand = (s: string, needles: string[]) => needles.some((n) => squash(s).includes(n));

const PICTO = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu;

/**
 * The caption's opening words, quoted: the first sentence when it is 8 words or fewer, else its first 6 words
 * and "…". Hashtags, mentions and emoji are left out; null when nothing readable is left or it names a brand.
 */
export function hookOf(text: string, needles: string[] = []): string | null {
  const lines = (text ?? "")
    .split(/\n/)
    .map((l) => l.replace(/[#@][\p{L}\p{N}_.]+/gu, " ").replace(PICTO, " ").replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}]+/u, "").trim())
    .filter((l) => /\p{L}{2}/u.test(l));
  const line = lines[0];
  if (!line) return null;
  const sentence = line.split(/(?<=[.!?])\s+/)[0].trim();
  const words = sentence.split(" ").filter(Boolean);
  const quote = words.length <= 8 ? sentence : `${words.slice(0, 6).join(" ").replace(/[\s,;:–—-]+$/, "")}…`;
  if (namesBrand(quote, needles)) return null;
  return quote.replace(/[\s,;:–—-]+$/, "");
}

/** Offer or price words found in the copy, quoted as written: "code MAX20", "20% off", "₹199". */
export function offerOf(text: string, needles: string[] = []): string | null {
  const t = text ?? "";
  const bits: string[] = [];
  const code = /(?:[Uu]se|[Cc]ode|CODE)\s*:?\s+(?:(?:my\s+)?[Cc]ode\s+)?([A-Z][A-Z0-9]{3,})(?![A-Za-z0-9])/.exec(t);
  if (code && !namesBrand(code[1], needles)) bits.push(`code ${code[1]}`);
  else if (code) bits.push("a discount code");
  const off = /(?:up\s?to\s*)?\d{1,2}\s?%\s?off(?![a-z])/i.exec(t) ?? /flat\s+\S{1,8}\s+off(?![a-z])/i.exec(t);
  if (off) bits.push(`“${off[0].replace(/\s+/g, " ").trim()}”`);
  const price = /(?:₹|(?<![a-z])rs\.?)\s?\d[\d,]*/i.exec(t);
  if (price) bits.push(`the price ${price[0].replace(/\s+/g, "")}`);
  if (bits.length) return `an offer in the copy (${bits.join(", ")})`;
  const word = /(?<![a-z])(discount|sale|coupon|deals?|offers?)(?![a-z])/i.exec(t);
  return word ? `the word “${word[1].toLowerCase()}” in the copy` : null;
}

/** Hashtags that say nothing about the topic. */
const GENERIC_TAG = /^(?:fy+p+|foryou|foryoupage|ad|ads|sponsored|collab|paidpartnership|love|like|likes|follow|instagood|instadaily|instagram|photooftheday|reels?|reelsinstagram|explore|explorepage|trending|trendingreels|viral|viralreels|viralvideo)$|fyp|trending|viral|explore|reel|insta/;

/** Topic words the hook rules find in the copy ("31g protein", "gym"), else in its hashtags ("#GymBro"), plus its first topical hashtag. */
export function topicsOf(text: string, needles: string[] = []): string | null {
  const tags = [...(text ?? "").matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]);
  const low = (text ?? "").replace(/#[\p{L}\p{N}_]+/gu, " ").toLowerCase();
  const words: string[] = [];
  for (const r of HOOK_RULES) {
    if (r.k === "offer" || r.k === "price") continue;
    const m = r.re.exec(low);
    if (m) {
      // Widen a part-word match to the whole word ("chocolat" -> "chocolate").
      let a = m.index;
      let z = m.index + m[0].length;
      while (a > 0 && /\p{L}/u.test(low[a - 1])) a--;
      while (z < low.length && /\p{L}/u.test(low[z])) z++;
      words.push(low.slice(a, z).replace(/\s+/g, " ").trim());
      continue;
    }
    const tag = tags.find((x) => r.re.test(x.toLowerCase()));
    if (tag) words.push(`#${tag}`);
  }
  const kept = [...new Set(words.filter((w) => !namesBrand(w, needles)))].slice(0, 3);
  const tag = tags.find(
    (x) => !/\d/.test(x) && !GENERIC_TAG.test(x.toLowerCase()) && !namesBrand(x, needles) && !kept.some((w) => w.replace(/^#/, "").toLowerCase() === x.toLowerCase() || x.toLowerCase() === w.split(" ").at(-1)),
  );
  if (tag && kept.length < 3) kept.push(`#${tag}`);
  return kept.length ? `topic words: ${kept.join(", ")}` : null;
}

export interface WhyInput {
  /** Plain format noun: "reel", "carousel", "single image", "video", "static image", "auto-mixed ad", "post". */
  format: string;
  creator?: { handle: string; followers: number | null } | null;
  /** The item's plays, to say how far past the creator's own followers it reached. */
  plays?: number | null;
  partner?: string | null;
  paid?: boolean;
  ads?: number;
  text: string;
}

const an = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

/**
 * The traits an outlier visibly has, most specific first: who made it and in what format (creator size,
 * followers, how far past them it reached; collab partner; paid flag; ad count), the caption's opening words,
 * offer or price words, and topic words. Each is read from the row; nothing is inferred beyond it.
 */
export function whyTraits(x: WhyInput, needles: string[] = []): { lead: string; rest: string[] } {
  const fmt = x.paid ? `${x.creator ? "disclosed paid" : "paid-partnership"} ${x.format}` : x.format;
  let lead = an(fmt);
  if (x.creator) {
    const f = x.creator.followers;
    lead += ` by @${x.creator.handle}`;
    if (f && f > 0) {
      lead += `, ${an(sizeBand(f))} creator with ${commas(f)} followers`;
      const r = x.plays ? x.plays / f : 0;
      if (r >= 2) lead += ` (plays ${r >= 10 ? Math.round(r) : Math.round(r * 10) / 10}× their followers)`;
    } else lead += " (profile not captured)";
  }
  if (x.partner) lead += ` with @${x.partner}`;
  if (x.ads && x.ads > 1) lead += ` run as ${x.ads} ads`;
  const hook = hookOf(x.text, needles);
  return { lead, rest: [hook ? `opens “${hook}”` : null, offerOf(x.text, needles), topicsOf(x.text, needles)].filter((t): t is string => !!t) };
}

/** The why-line from whyTraits: lead and up to `max - 1` more; with nothing past the lead, it says the lead is all. */
export function whyLine(t: { lead: string; rest: string[] }, max = 3): string {
  return t.rest.length ? learnLine([t.lead, ...t.rest], max) : `Likely why: ${t.lead}; no other clear trait in public data.`;
}

/** Linear-interpolated quantile (q in 0..1) of a non-empty list. */
export function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

const firstLine = (s: string, max = 70) => {
  const l = (s ?? "").split(/\n/).map((x) => x.trim()).find(Boolean) ?? "";
  const one = l.replace(/\s+/g, " ");
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
};

// ---------------------------------------------------------------- channels

type Brands = Map<string, BrandRow>;

function view(
  brands: Brands,
  channel: OutlierChannel,
  hit: Pick<OutlierHit<unknown>, "brandId" | "multiple" | "n" | "strong">,
  item: Omit<Exemplar, "brand" | "me">,
  extra: { metric: string; value: string; usual: string; learn: string; flags?: OutlierView["flags"]; kind?: OutlierView["kind"]; label?: string },
): OutlierView {
  const b = brands.get(hit.brandId);
  const me = !!b?.is_client;
  const flags = [...(extra.flags ?? [])];
  if (hit.n >= OUTLIER_MIN_N && hit.n < SMALL_N && !flags.includes("small-sample")) flags.push("small-sample");
  return {
    id: `${channel}:${item.id}`,
    channel,
    screen: SCREEN_OF[channel],
    kind: extra.kind ?? (me ? "double-down" : "copy"),
    isClient: me,
    item: { ...item, brand: b?.short ?? "", me },
    metric: extra.metric,
    value: extra.value,
    usual: extra.usual,
    multiple: Math.round(hit.multiple * 10) / 10,
    multipleLabel: extra.label ?? multipleLabel(hit.multiple),
    n: hit.n,
    strong: hit.strong,
    flags,
    learn: extra.learn,
  };
}

const postEng = (p: IgWeekPostRow) => (p.likes ?? 0) + p.comments;
const FORMAT_WORD: Record<string, string> = { reel: "reel", carousel: "carousel", image: "single image" };

/** The traits behind each view's line, by view id: used to tell two same-line outliers apart. */
const TRAITS = new Map<string, { lead: string; rest: string[]; tail: string }>();
function withWhy(v: OutlierView, t: { lead: string; rest: string[] }): OutlierView {
  TRAITS.set(v.id, { ...t, tail: `${v.value}${/\d$/.test(v.value) ? ` ${v.metric}` : ""} against a usual ${v.usual}` });
  return v;
}

function postOutliers(ds: Dataset, brands: Brands): { views: OutlierView[]; notes: string[] } {
  const rows = ds.igWeekPosts ?? [];
  const base = (p: IgWeekPostRow) => !p.is_collab;
  const eng = findOutliers(rows, { groupOf: (p) => p.brand_id, valueOf: postEng, baseOf: base, idOf: (p) => p.shortcode });
  const reels = rows.filter((p) => p.format === "reel" && p.plays != null);
  const plays = findOutliers(reels, { groupOf: (p) => p.brand_id, valueOf: (p) => p.plays, baseOf: base, idOf: (p) => p.shortcode });
  const medEng = groupBases(rows, { groupOf: (p) => p.brand_id, valueOf: postEng, baseOf: base });
  const needles = brandNeedles(ds.brands);
  // The same post appears once, under its higher multiple.
  const best = new Map<string, { h: OutlierHit<IgWeekPostRow>; ch: OutlierChannel }>();
  for (const [ch, hs] of [["posts", eng], ["reels", plays]] as const)
    for (const h of hs) {
      const cur = best.get(h.item.shortcode);
      if (!cur || h.multiple > cur.h.multiple) best.set(h.item.shortcode, { h, ch });
    }
  const views = [...best.values()].map(({ h, ch }) => {
    const p = h.item;
    const unusual = isUnusual(p, medEng.get(p.brand_id)?.usual ?? 0);
    // The collab partner is whichever account on the post is not the brand's own.
    const own = (brands.get(p.brand_id)?.ig_handle ?? "").toLowerCase();
    const partner = p.is_collab ? ([p.owner_username, ...p.coauthors].find((c) => c && c.toLowerCase() !== own) ?? null) : null;
    const flags: OutlierView["flags"] = [...(p.is_collab ? (["collab"] as const) : []), ...(unusual ? (["unusual"] as const) : [])];
    const metric = ch === "reels" ? "plays" : "likes + comments";
    const why = whyTraits({ format: FORMAT_WORD[p.format] ?? "post", partner, paid: !!p.paid_partnership, text: p.caption }, needles);
    return withWhy(view(
      brands,
      ch,
      h,
      {
        kind: "ig-post",
        id: p.shortcode,
        img: p.image_path,
        hash: p.image_hash ?? null,
        title: firstLine(p.caption) || "Instagram post",
        num: ch === "reels" ? `${compact(h.value)} plays` : `${commas(h.value)} likes + comments`,
        date: `posted ${dayMonYear(p.posted_at.slice(0, 10))}`,
        link: p.url || null,
        format: p.format === "reel" ? "Reel" : p.format === "carousel" ? "Carousel" : "Image",
      },
      {
        metric,
        value: ch === "reels" ? compact(h.value) : commas(h.value),
        usual: compact(h.usual),
        flags,
        learn: whyLine(why),
      },
    ), why);
  });
  return { views, notes: tooFew(ds, medEng, "post") };
}

/** "MuscleBlaze: 1 post, too few to call" for every brand under the minimum. */
function tooFew(ds: Dataset, bases: Map<string, { n: number }>, unit: string): string[] {
  return ds.brands
    .filter((b) => (bases.get(b.id)?.n ?? 0) < OUTLIER_MIN_N)
    .map((b) => {
      const n = bases.get(b.id)?.n ?? 0;
      return `${b.short}: ${n} ${n === 1 ? unit : `${unit}s`}, too few to call`;
    });
}

function groupOutliers(ds: Dataset, brands: Brands, groups: CreativeGroupView[], src: "meta" | "google"): { views: OutlierView[]; notes: string[] } {
  const xs = groups.filter((g) => g.src === src && !g.catalogue && g.active && g.days != null);
  const opts = { groupOf: (g: CreativeGroupView) => g.brandId, valueOf: (g: CreativeGroupView) => g.days, idOf: (g: CreativeGroupView) => g.key };
  const hits = findOutliers(xs, opts);
  const bases = groupBases(xs, opts);
  const needles = brandNeedles(ds.brands);
  const views = hits.map((h) => {
    const g = h.item;
    const fmt = g.format.toLowerCase().replace(/^auto-mixed$/, "auto-mixed ad");
    const why = whyTraits({ format: fmt, ads: g.ads, text: g.text }, needles);
    return withWhy(view(
      brands,
      src,
      h,
      {
        kind: src === "meta" ? "meta-ad" : "google-ad",
        id: g.ids[0],
        img: g.img,
        hash: g.hash,
        title: g.t,
        num: `${h.value} days`,
        date: g.start ? `since ${dayMonYear(g.start)}` : "",
        link: g.link,
        ...(g.ads > 1 ? { variants: g.ads } : {}),
        format: g.format,
      },
      {
        metric: src === "meta" ? "days live" : "days served",
        value: `${h.value} days`,
        usual: `${Math.round(h.usual)} days`,
        learn: whyLine(why),
      },
    ), why);
  });
  // A brand with enough creatives and no outlier: its consistency is the pattern, said in one line.
  const quiet = ds.brands
    .filter((b) => (bases.get(b.id)?.n ?? 0) >= OUTLIER_MIN_N && !hits.some((h) => h.brandId === b.id))
    .map((b) => `${b.short} has no outlier: its ${src === "meta" ? "Meta" : "Google"} ads usually run ${Math.round(bases.get(b.id)!.usual)} days`);
  return { views, notes: [...quiet, ...tooFew(ds, bases, `${src === "meta" ? "Meta" : "Google"} creative`)] };
}

function taggedOutliers(ds: Dataset, brands: Brands): { views: OutlierView[]; notes: string[] } {
  const rows = (ds.taggedPosts ?? []).filter((t) => t.plays > 0);
  const opts = { groupOf: (t: TaggedPostRow) => t.brand_id, valueOf: (t: TaggedPostRow) => t.plays, idOf: (t: TaggedPostRow) => `${t.id}:${t.brand_id}` };
  const hits = findOutliers(rows, opts);
  const followers = new Map((ds.creators ?? []).map((c) => [c.username.toLowerCase(), c.followers]));
  // A creator post that is also a brand's own (collab) post: its stored post image stands in when the tagged row has none.
  const postImg = new Map((ds.igWeekPosts ?? []).filter((p) => p.image_path).map((p) => [p.shortcode, p.image_path]));
  const needles = brandNeedles(ds.brands);
  const views = hits.map((h) => {
    const t = h.item;
    const f = followers.get(t.owner_username.toLowerCase());
    const fmt = t.product_type === "clips" ? "reel" : t.product_type === "carousel_container" ? "carousel" : "post";
    const why = whyTraits({ format: fmt, creator: { handle: t.owner_username, followers: f ?? null }, plays: t.plays, paid: t.paid_partnership, text: t.caption }, needles);
    return withWhy(view(
      brands,
      "tagged",
      h,
      {
        kind: "tagged-post",
        id: `${t.short_code || t.id}`,
        img: t.image_path ?? (t.short_code ? postImg.get(t.short_code) : undefined) ?? null,
        title: firstLine(t.caption) || `@${t.owner_username}`,
        num: `${compact(h.value)} plays`,
        date: `posted ${dayMonYear(t.posted_at.slice(0, 10))}`,
        link: t.url || null,
        format: t.product_type === "clips" ? "Reel" : "Post",
      },
      {
        metric: "plays",
        value: compact(h.value),
        usual: compact(h.usual),
        learn: whyLine(why),
      },
    ), why);
  });
  return { views, notes: tooFew(ds, groupBases(rows, opts), "tagged video") };
}

function aiOutliers(ds: Dataset, brands: Brands): OutlierView[] {
  const rows = ds.aiAnswers ?? [];
  const client = ds.brands.find((b) => b.is_client);
  if (!rows.length || !client) return [];
  const rate = rows.filter((r) => r.client_mentioned).length / rows.length;
  if (rate < 0.5) return [];
  const byQ = new Map<string, typeof rows>();
  for (const r of rows) byQ.set(r.question, [...(byQ.get(r.question) ?? []), r]);
  const byName = new Map(ds.brands.map((b) => [b.name, b]));
  const out: OutlierView[] = [];
  for (const [q, rs] of byQ) {
    if (rs.some((r) => r.client_mentioned)) continue;
    const engines = new Set(rs.map((r) => r.engine)).size;
    const named = new Map<string, number>();
    for (const r of rs) for (const n of new Set(r.brands_named)) if (byName.get(n) && !byName.get(n)!.is_client) named.set(n, (named.get(n) ?? 0) + 1);
    const every = [...named.entries()].filter(([, n]) => n === engines).map(([n]) => byName.get(n)!);
    const rival = every[0];
    const cited = [...new Set(rs.flatMap((r) => r.cited_domains))].slice(0, 2);
    const captured = rs.map((r) => r.captured_at.slice(0, 10)).sort()[0];
    const ex: Omit<Exemplar, "brand" | "me"> = {
      kind: "ai-answer",
      id: `${q}`,
      img: null,
      title: q,
      num: `0 of ${engines} engines name you`,
      date: `captured ${dayMonYear(captured)}`,
      link: null,
    };
    out.push(
      view(brands, "ai", { brandId: rival ? rival.id : client.id, multiple: engines, n: rows.length, strong: false }, ex, {
        kind: rival ? "copy" : "fix",
        metric: "engines that name the brand",
        value: `${engines} of ${engines}`,
        usual: `${Math.round(rate * 100)}% of answers name you`,
        label: rival ? "every engine, you in none" : "no engine names you",
        learn: rival ? learnLine([`every engine names ${every.map((b) => b.short).join(" and ")}`, cited.length ? `answers cite ${cited.join(" and ")}` : null]) : learnLine([cited.length ? `answers cite ${cited.join(" and ")}` : null]),
      }),
    );
  }
  // Fix items are the client's; a rival named by every engine is something to copy.
  return out.map((v) => (v.kind === "fix" ? { ...v, isClient: true, item: { ...v.item, me: true } } : v)).sort((a, b) => Number(b.kind === "copy") - Number(a.kind === "copy") || (a.id < b.id ? -1 : 1));
}

function searchOutliers(ds: Dataset, brands: Brands): OutlierView[] {
  const kws = (ds.keywordVolumes ?? []).filter((k) => k.volume != null && k.volume > 0 && k.group !== "brand" && !k.brand_id && !k.not_measured);
  if (kws.length < OUTLIER_MIN_N) return [];
  const usual = median(kws.map((k) => k.volume!));
  const client = ds.brands.find((b) => b.is_client);
  if (!(usual > 0) || !client) return [];
  const domOf = new Map<string, BrandRow>();
  for (const b of ds.brands) if (b.domain) domOf.set(b.domain.replace(/^www\./, ""), b);
  const brandAt = (domain: string) => domOf.get(domain.replace(/^www\./, "")) ?? [...domOf.entries()].find(([d]) => domain.endsWith(`.${d}`))?.[1];
  const out: OutlierView[] = [];
  for (const k of kws) {
    const v = k.volume!;
    if (v < OUTLIER_MULTIPLE * usual) continue;
    const res = (ds.serpResults ?? []).filter((r) => r.keyword === k.keyword).sort((a, b) => a.position - b.position);
    if (!res.length) continue;
    const top3 = res.filter((r) => r.position <= 3);
    const owners = top3.map((r) => brandAt(r.domain)).filter((b): b is BrandRow => !!b);
    const first = brandAt(res[0].domain);
    const kind: OutlierView["kind"] | null = !owners.length ? "fix" : first && !first.is_client ? "copy" : null;
    if (!kind) continue;
    const who = kind === "copy" ? first! : client;
    const fetched = res[0].fetched_at.slice(0, 10);
    out.push(
      view(
        brands,
        "search",
        { brandId: who.id, multiple: v / usual, n: kws.length, strong: false },
        {
          kind: "serp-result",
          id: k.keyword,
          img: null,
          title: k.keyword,
          num: `${compact(v)} searches a month`,
          date: `captured ${dayMonYear(fetched)}`,
          link: null,
        },
        {
          kind,
          metric: "searches a month",
          value: compact(v),
          usual: compact(usual),
          learn: kind === "fix" ? `Top 3 today: ${[...new Set(top3.map((r) => r.domain))].join(", ")}; no tracked brand.` : learnLine([`${first!.short} holds #1 with "${firstLine(res[0].title, 50)}"`]),
        },
      ),
    );
  }
  return out.sort((a, b) => b.multiple - a.multiple || (a.id < b.id ? -1 : 1));
}

function shelfOutliers(ds: Dataset, brands: Brands): OutlierView[] {
  const rows = ds.shelf ?? [];
  const out: OutlierView[] = [];
  const client = ds.brands.find((b) => b.is_client);
  const ex = (r: ShelfRow, num: string): Omit<Exemplar, "brand" | "me"> => ({
    kind: "listing",
    id: r.url || `${r.platform}:${r.query}:${r.rank}`,
    img: r.image_path ?? null,
    title: firstLine(r.name),
    num,
    date: `${r.platform}, "${r.query}", captured ${dayMonYear(r.captured_at.slice(0, 10))}`,
    link: r.url || null,
  });
  // (a) Your top-3 listing that could not be bought.
  for (const r of rows) {
    if (!client || r.brand_id !== client.id || r.rank > 3 || r.available) continue;
    out.push(
      view(brands, "shelf", { brandId: client.id, multiple: OUTLIER_MULTIPLE, n: rows.length, strong: false }, ex(r, `#${r.rank}, out of stock`), {
        kind: "fix",
        metric: "rank, in stock",
        value: `#${r.rank}`,
        usual: "in stock",
        label: `#${r.rank} and out of stock`,
        learn: `Out of stock on ${r.platform} when captured, for “${r.query}”; public data can't show why.`,
      }),
    );
  }
  // (c) Listings with 3× their search's usual ratings (tracked brands only).
  const byQ = (r: ShelfRow) => r.query;
  // Grouped by search, not brand: the per-brand floor does not apply (its rule says so on screen).
  const opts = { groupOf: byQ, valueOf: (r: ShelfRow) => r.rating_count, idOf: (r: ShelfRow) => `${r.platform}:${r.query}:${r.rank}`, floorQ: 0 };
  for (const h of findOutliers(rows, opts)) {
    const r = h.item;
    if (!r.brand_id || !brands.has(r.brand_id)) continue;
    out.push(
      view(brands, "shelf", { ...h, brandId: r.brand_id }, ex(r, `${compact(h.value)} ratings`), {
        metric: "ratings",
        value: compact(h.value),
        usual: compact(h.usual),
        learn: learnLine([r.rating ? `rated ${r.rating} of 5` : null, r.rank <= 3 ? `ranked #${r.rank} on ${r.platform}` : null]),
      }),
    );
  }
  return out.sort((a, b) => Number(b.kind === "fix") - Number(a.kind === "fix") || b.multiple - a.multiple || (a.id < b.id ? -1 : 1));
}

// ---------------------------------------------------------------- assembly

/**
 * A screen's strip: the client's top outlier (if any), then rivals' top ones by multiple, 1 per brand,
 * first channel first; at most 3. Rule-based Fix items (AI, search, shelf) keep their own order.
 */
export function pickForScreen(xs: OutlierView[], max = MAX_PER_SCREEN): OutlierView[] {
  const sorted = [...xs].sort((a, b) => CHANNEL_RANK[a.channel] - CHANNEL_RANK[b.channel] || b.multiple - a.multiple || (a.id < b.id ? -1 : 1));
  const out: OutlierView[] = [];
  const mine = sorted.find((v) => v.isClient);
  if (mine) out.push(mine);
  const used = new Set(out.map((v) => v.item.brand));
  for (const v of sorted) {
    if (out.length >= max) break;
    if (v.isClient || used.has(v.item.brand)) continue;
    used.add(v.item.brand);
    out.push(v);
  }
  return out;
}

/**
 * The Overview's top 3: highest multiples across screens, at most 1 per screen, never `unusual`, with at
 * least one rival item (Copy) and one of the client's (Double down or Fix) when both exist.
 */
export function pickTop(all: OutlierView[], max = 3): OutlierView[] {
  const ok = all.filter((v) => !v.flags.includes("unusual") && (v.channel === "posts" || v.channel === "reels" || v.channel === "meta" || v.channel === "google" || v.channel === "tagged"));
  const sorted = [...ok].sort((a, b) => b.multiple - a.multiple || (a.id < b.id ? -1 : 1));
  const out: OutlierView[] = [];
  const screens = new Set<ScreenId>();
  for (const v of sorted) {
    if (out.length >= max || screens.has(v.screen)) continue;
    out.push(v);
    screens.add(v.screen);
  }
  const need = (pred: (v: OutlierView) => boolean) => {
    if (out.some(pred)) return;
    const alt = sorted.find((v) => pred(v) && !out.includes(v));
    if (!alt) return;
    // Replace the lowest item from another screen than the alternative's own pick, keeping 1 per screen.
    const same = out.findIndex((v) => v.screen === alt.screen);
    const at = same >= 0 ? same : out.length >= max ? out.length - 1 : -1;
    if (at >= 0) out[at] = alt;
    else out.push(alt);
  };
  need((v) => !v.isClient);
  need((v) => v.isClient);
  return out.sort((a, b) => b.multiple - a.multiple);
}

/**
 * No two outliers share a why-line. Lines are settled biggest multiple first; a repeat takes its next
 * trait, else names its own number. Order is kept.
 */
export function distinctLearn(xs: OutlierView[]): OutlierView[] {
  const order = xs.map((v, i) => i).sort((a, b) => xs[b].multiple - xs[a].multiple || a - b);
  const seen = new Set<string>();
  const out = [...xs];
  for (const i of order) {
    const v = xs[i];
    const t = TRAITS.get(v.id);
    const cut = v.learn.replace(/\.$/, "");
    const cands = [
      v.learn,
      ...(t && t.rest.length > 2 ? [learnLine([t.lead, ...t.rest], 4), learnLine([t.lead, ...t.rest], 5)] : []),
      `${cut}; ${t?.tail ?? `${v.value} ${v.metric}`}.`,
      `${cut}; ${t?.tail ?? `${v.value} ${v.metric}`}, ${v.item.date}.`,
    ];
    const learn = cands.find((c) => !seen.has(c)) ?? `${cut} (${v.id}).`;
    seen.add(learn);
    if (learn !== v.learn) out[i] = { ...v, learn };
  }
  return out;
}

/** One view per item and screen: the same listing found by two rules (or twice in one search) shows once, the first kept. */
export function uniqueByItem(xs: OutlierView[]): OutlierView[] {
  const seen = new Set<string>();
  return xs.filter((v) => {
    const k = `${v.screen}|${v.item.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Rule-based screens keep their own order; the per-brand screens pick the client's top item, then 1 per rival. */
function pickFor(k: ScreenId, xs: OutlierView[]): OutlierView[] {
  if (k === "ai" || k === "seo") return xs.slice(0, MAX_PER_SCREEN);
  // Shelf: the rule-based Fix items first, then the ratings outliers picked like a creative strip (yours, then 1 per
  // rival), so one product listed on several apps does not fill the strip.
  if (k === "shelf") {
    const fix = xs.filter((v) => v.kind === "fix");
    return [...fix, ...pickForScreen(xs.filter((v) => v.kind !== "fix"))].slice(0, MAX_PER_SCREEN);
  }
  return pickForScreen(xs);
}

/** The items a screen's findings already show, by id and by image. */
export interface ShownItems {
  ids: Set<string>;
  imgs: Set<string>;
}

const isShown = (v: OutlierView, shown: ShownItems) => shown.ids.has(v.item.id) || (!!v.item.img && shown.imgs.has(v.item.img));

/**
 * A screen's outlier strip without the items its findings already show, so no item appears twice on a screen
 * (the finding's thumbnail carries the outlier's multiple instead). Backfills from the screen's other outliers.
 */
export function stripWithout(all: OutlierView[], k: ScreenId, shown: ShownItems): OutlierView[] {
  return pickFor(
    k,
    all.filter((v) => v.screen === k && !isShown(v, shown)),
  );
}

/** The outlier an exemplar is, if any: matched by id, else by image, on the same screen. */
export function outlierOf(all: OutlierView[], k: ScreenId, e: Pick<Exemplar, "id" | "img">): OutlierView | undefined {
  return all.find((v) => v.screen === k && v.item.id === e.id) ?? (e.img ? all.find((v) => v.screen === k && v.item.img === e.img) : undefined);
}

export function buildOutliers(ds: Dataset, groups: CreativeGroupView[]): OutliersView {
  const brands: Brands = new Map(ds.brands.map((b) => [b.id, b]));
  TRAITS.clear();
  const posts = postOutliers(ds, brands);
  const meta = groupOutliers(ds, brands, groups, "meta");
  const google = groupOutliers(ds, brands, groups, "google");
  const tagged = taggedOutliers(ds, brands);
  const ai = aiOutliers(ds, brands);
  const search = searchOutliers(ds, brands);
  const shelf = shelfOutliers(ds, brands);
  const all = distinctLearn(uniqueByItem([...posts.views, ...meta.views, ...google.views, ...tagged.views, ...ai, ...search, ...shelf]));
  TRAITS.clear();
  const byScreen: OutliersView["byScreen"] = {};
  for (const k of Object.keys(RULE_BY_SCREEN) as ScreenId[]) {
    // Rule-based screens (AI, search, shelf) keep their own order: Fix and Copy items, then by size.
    const picked = pickFor(
      k,
      all.filter((v) => v.screen === k),
    );
    if (picked.length) byScreen[k] = picked;
  }
  return {
    rule: OUTLIER_RULE,
    byScreen,
    all,
    top: pickTop(all),
    tooFew: { content: posts.notes, ads: [...meta.notes], infl: tagged.notes },
    rules: RULE_BY_SCREEN,
  };
}
