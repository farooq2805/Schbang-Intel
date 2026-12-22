/**
 * Good-fit influencers view (Dashboard.goodFit): creators surfaced by the
 * client's discovery hashtags who have not tagged any tracked brand, with
 * engagement from their recent posts and a traceable fit score.
 * Pure: reads only the dataset (no clock; dates come from the rows / ds.asOf).
 *
 * Nothing here names a brand: the client, its competitors and the category
 * vocabulary all come from the dataset (brands, client.seo_keywords,
 * client.ai_questions, client.category, tagged posts).
 *
 * Fit score (0-100), the sum of seven parts, minus competitor ties:
 *   Category overlap   20  share of recent posts that use the client's category words (full at 60%)
 *   Niche performance  15  the niche's median plays on tagged category reels / the best niche's
 *   Local relevance    15  distinct local signals in bio and captions (full at 4)
 *   Engagement         20  ER / reference ER for the tier (full at 2x the reference)
 *   Reach              10  plays / followers, log scale (full at 10x)
 *   Follower band      10  micro 10, mid 8, nano 5, macro 3 (cost per reach)
 *   Recency            10  last post within 7 days 10, 30 days 6, 90 days 2
 *   Competitor ties   -15  per tracked competitor in recent posts (max -30)
 * Creators who mention the client are excluded (not untapped). Creators under
 * 40, or outside the client's country, go to the collapsed "Also seen" list.
 */
import type { GoodFitView, Insight, ProspectThumb, ProspectTier, ProspectView, StatTile } from "@/lib/model/dashboard";
import { PROSPECT_TIERS } from "@/lib/model/dashboard";
import type { BrandRow, Dataset, ProspectPost } from "@/lib/model/rows";
import { dayMonYear, daysBetween, kfmt, median, pyFixed } from "./format";

/** Tier for a follower count (nano <10K, micro 10-100K, mid 100K-1M, macro 1M+). */
export function prospectTier(followers: number): ProspectTier {
  let t: ProspectTier = "nano";
  for (const x of PROSPECT_TIERS) if (followers >= x.min) t = x.k;
  return t;
}

// ---------------------------------------------------------------------------
// Vocabularies (generic: no brand names)
// ---------------------------------------------------------------------------

export const NICHES = ["Food & recipe", "Fitness & gym", "Nutrition & health", "Lifestyle & other"] as const;
export type Niche = (typeof NICHES)[number];
export const NICHE_DOT: Record<Niche, string> = {
  "Food & recipe": "#F8E800",
  "Fitness & gym": "#F80060",
  "Nutrition & health": "#43EF18",
  "Lifestyle & other": "#BDBDBD",
};
const OTHER: Niche = "Lifestyle & other";
const NICHE_WORDS: [Niche, string][] = [
  ["Food & recipe", "recipes?|cook|cooks|cooking|kitchen|meals?|bake|baking|baked|chef|breakfast|oats|dish|dishes|homemade|ingredients|foodie|food|snacks?|tasty|delicious|lunch|dinner|salad|smoothie|dessert|masterchef|cuisine"],
  ["Fitness & gym", "gym|workouts?|fitness|trainer|muscles?|lifting|lifts?|deadlifts?|hyrox|athletes?|yoga|pilates|running|runner|marathon|physique|fat ?loss|bodybuilding|squats?|cardio|training"],
  ["Nutrition & health", "nutrition|nutritionist|dietitian|dietician|doctor|dr|mbbs|physician|dermatologist|label|labels|literate|insulin|cholesterol|pcos|gut|myths?|diabetes|hormones?"],
  ["Lifestyle & other", "beauty|skin|skincare|makeup|travel|fashion|lifestyle|comedy|funny|vlogs?|ugc|careers?|mba|events|cafes?|girly|actor|theatre"],
];
const NICHE_RE = NICHE_WORDS.map(([k, v]) => [k, new RegExp(`(?<![\\p{L}\\p{N}])(?:${v})(?![\\p{L}\\p{N}])`, "giu")] as const);

/** Local signals by client country. Countries without a list are not scored for relevance. */
const LOCAL: Record<string, { name: string; terms: string[]; script?: RegExp; flag?: string }> = {
  IN: {
    name: "India",
    terms: [
      // places
      "india", "indian", "bharat", "desi", "mumbai", "delhi", "bangalore", "bengaluru", "hyderabad", "chennai", "kolkata", "pune",
      "ahmedabad", "surat", "jaipur", "lucknow", "gurgaon", "gurugram", "noida", "chandigarh", "mohali", "indore", "kochi", "goa",
      "punjab", "kerala", "bihar", "gujarat",
      // dishes and ingredients
      "paneer", "dal", "roti", "paratha", "poha", "upma", "idli", "dosa", "chai", "ladoo", "laddu", "khichdi", "chana", "rajma",
      "sabzi", "sabji", "makhana", "lassi", "besan", "chilla", "cheela", "biryani", "halwa", "kheer", "ragi", "jowar", "bajra",
      "sattu", "thepla", "dhokla", "ghee", "jaggery", "masala", "tadka", "chutney", "pulao",
      // Hinglish
      "hai", "nahi", "kya", "bhai", "yaar", "aur", "mein",
    ],
    script: /[\u0900-\u097F]/u, // Devanagari
    flag: "\u{1F1EE}\u{1F1F3}",
  },
};
const LOCAL_CURRENCY: Record<string, string> = { IN: "₹" };
/** Markers of a creator based abroad (bio only). */
const ABROAD = /(?<![\p{L}])(uk|usa|us|london|leeds|manchester|toronto|canada|australia|sydney|melbourne|new york|nyc|california|dubai|singapore)(?![\p{L}])|\u{1F1EC}\u{1F1E7}|\u{1F1FA}\u{1F1F8}|\u{1F1E8}\u{1F1E6}|\u{1F1E6}\u{1F1FA}/iu;

const STOP = new Set(
  "best which what should with without brand brands from that this have your into than more most near online price buy good top free india indian ready drink office clean label labels does make made about over under very just high health food viral instagram explore explorepage reel reels trending foryou instagood love".split(" "),
);

/** Reference engagement rate (%) per tier: a planning rule of thumb for Instagram, not a measurement. */
export const ER_REFERENCE: Record<ProspectTier, number> = { nano: 4, micro: 2.5, mid: 1.5, macro: 1 };
const BAND_PTS: Record<ProspectTier, number> = { micro: 10, mid: 8, nano: 5, macro: 3 };
const W = { overlap: 20, niche: 15, local: 15, er: 20, reach: 10, band: 10, recency: 10, tie: 15 } as const;
const MIN_FIT = 40;
const MIN_REELS = 10;

const KIND: Record<ProspectPost["type"], string> = { Video: "Reel", Sidecar: "Carousel", Image: "Image" };
const cut = (s: string, n: number) => {
  const a = Array.from(s.replace(/\s+/g, " ").trim());
  return a.length > n ? a.slice(0, n - 1).join("").trimEnd() + "…" : a.join("");
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (terms: string[]) =>
  terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "giu") : null;

function nicheCounts(text: string): Map<Niche, number> {
  const m = new Map<Niche, number>();
  for (const [k, re] of NICHE_RE) m.set(k, [...text.matchAll(re)].length);
  return m;
}
/** Niche for weighted texts: [text, weight][]; "Lifestyle & other" when nothing matches. */
export function classifyNiche(parts: [string, number][]): Niche {
  const tot = new Map<Niche, number>();
  for (const [t, w] of parts) for (const [k, n] of nicheCounts(lc(t))) tot.set(k, (tot.get(k) ?? 0) + n * w);
  let best: Niche = OTHER;
  let bestN = 0;
  for (const k of NICHES) if ((tot.get(k) ?? 0) > bestN) { best = k; bestN = tot.get(k)!; }
  return best;
}

const postText = (p: ProspectPost) => `${p.caption} ${p.hashtags.join(" ")}`;

/** Handle / name terms for a brand, lowercased. */
function brandTerms(b: BrandRow): { handles: string[]; names: string[] } {
  const handles = [b.ig_handle, ...(b.aliases ?? []).filter((a) => !/\s/.test(a))].filter((x): x is string => !!x && x.length >= 4).map(lc);
  const names = [b.name, b.short, ...(b.aliases ?? [])].filter((x) => x && x.length >= 4).map(lc);
  // compact form of multi-word names, as used in hashtags ("thewholetruth")
  for (const n of [...names]) if (/\s/.test(n)) handles.push(n.replace(/\s+/g, ""));
  return { handles: [...new Set(handles)], names: [...new Set(names)] };
}

/** True when the post mentions, tags or names the brand. */
export function postMentionsBrand(p: ProspectPost, b: BrandRow): boolean {
  const { handles, names } = brandTerms(b);
  if (p.mentions.some((m) => handles.some((h) => lc(m) === h || lc(m).startsWith(h)))) return true;
  const text = lc(`${p.caption} ${p.hashtags.join(" ")}`);
  const tokens = text.split(/[^\p{L}\p{N}._]+/u).filter(Boolean).map((t) => t.replace(/^[@#]/, ""));
  if (tokens.some((t) => handles.some((h) => t === h || t.startsWith(h)))) return true;
  const re = wordRe(names);
  return !!re && re.test(text);
}

/** Category words for the client, from its category, SEO keywords, AI questions and frequent hashtags on its tagged posts. */
export function categoryVocabulary(ds: Dataset): string[] {
  const brandWords = new Set(ds.brands.flatMap((b) => [b.short, b.ig_handle ?? "", ...(b.aliases ?? [])]).flatMap((s) => lc(s).split(/[^\p{L}\p{N}]+/u)));
  const src = [ds.client.category ?? "", ...(ds.client.seo_keywords ?? []), ...(ds.client.ai_questions ?? [])].join(" ");
  const words = lc(src).split(/[^\p{L}\p{N}]+/u);
  const client = ds.brands.find((b) => b.is_client);
  if (client) {
    const tags = new Map<string, number>();
    for (const t of ds.taggedPosts) {
      if (t.brand_id !== client.id) continue;
      for (const m of lc(t.caption).matchAll(/#([\p{L}\p{N}_]+)/gu)) tags.set(m[1], (tags.get(m[1]) ?? 0) + 1);
    }
    for (const [k, n] of tags) if (n >= 3) words.push(k);
  }
  const out = new Set<string>();
  for (let w of words) {
    if (w.length < 4 || STOP.has(w) || brandWords.has(w) || /^\d+$/.test(w)) continue;
    if (w.endsWith("es") && w.length > 5 && !w.endsWith("ies")) w = w.endsWith("shes") || w.endsWith("ches") ? w.slice(0, -2) : w.slice(0, -1);
    if (w.endsWith("s") && !w.endsWith("ss") && w.length > 4) w = w.slice(0, -1);
    out.add(w);
  }
  return [...out];
}

/**
 * Reel category of a tagged post. Mirrors cat() in influencers.ts (same words,
 * same tie-break) so the plays quoted here match the tracker insight on the
 * same screen; prospects.test.ts checks the two agree.
 */
const W_ = "[\\p{L}\\p{N}_]";
const PERF_WORDS: [Niche | "Running & sport", string][] = [
  ["Food & recipe", "recipes?|kitchen|cooking|cook|food|foodie|meals?|oats|overnight|bake|baking|chef|diner|cafe|café|ladoo|kheer|breakfast|snacks?|nutrition|halim|paneer|pancakes?|chocolate|coffee"],
  ["Fitness & gym", `gym${W_}*|fitness${W_}*|workout|natty|bodybuild${W_}*|lifts?|lifting|trainer|muscle|physique|gains|deadlift|chest|arm ?day|biceps|triceps|pushups?|push-up`],
  ["Running & sport", "marathon|runner|running|run|volleyball|padel|athletes?|race|km"],
];
const PERF_RE = PERF_WORDS.map(([k, v]) => [k, new RegExp(`(?<![a-z])(?:${v})(?![a-z])`, "gu")] as const);
function perfCat(text: string): string {
  const t = text.toLowerCase();
  let best = "";
  let bestN = -1;
  for (const [k, re] of PERF_RE) {
    const n = [...t.matchAll(re)].length;
    if (n > bestN) { best = k; bestN = n; }
  }
  return bestN > 0 ? best : OTHER;
}

/** Median plays of tagged reels per reel category (categories with at least MIN_REELS reels, so a handful of posts cannot set the bar). */
export function nichePlays(ds: Dataset): { med: Map<string, number>; n: Map<string, number>; reels: number } {
  const ids = new Set(ds.brands.map((b) => b.id));
  const C = new Map(ds.creators.map((c) => [c.username, c]));
  const by = new Map<string, number[]>();
  let reels = 0;
  for (const t of ds.taggedPosts) {
    if (t.product_type !== "clips" || !ids.has(t.brand_id)) continue;
    reels++;
    const c = C.get(t.owner_username);
    const k = perfCat([c?.biography || "", c?.business_category || "", t.caption || ""].join(" "));
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(t.plays || 0);
  }
  const med = new Map<string, number>();
  const n = new Map<string, number>();
  for (const [k, xs] of by) if (xs.length >= MIN_REELS) { med.set(k, median(xs)); n.set(k, xs.length); }
  return { med, n, reels };
}

const nicheNoun = (n: string) => n.toLowerCase();
function initials(name: string, u: string): string {
  const ws = (name || u).replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const s = ws.length > 1 ? ws[0][0] + ws[1][0] : Array.from(ws[0] ?? u).slice(0, 2).join("");
  return s.toUpperCase();
}
const shortOf = (b: BrandRow) => b.short || b.name;

// ---------------------------------------------------------------------------

interface Scored {
  v: ProspectView;
  fitRaw: number;
  localSignals: number;
  ties: BrandRow[];
}

export function buildProspects(ds: Dataset): GoodFitView {
  const rows = ds.prospects ?? [];
  const brands = [...ds.brands].sort((a, b) => a.sort - b.sort);
  const client = brands.find((b) => b.is_client);
  const rivals = brands.filter((b) => !b.is_client);
  const known = new Set([...ds.creators.map((c) => lc(c.username)), ...brands.map((b) => lc(b.ig_handle))]);
  const country = (ds.client.country || "").toUpperCase();
  const local = LOCAL[country];
  const localRe = local ? wordRe(local.terms) : null;
  const currency = LOCAL_CURRENCY[country];
  const vocab = categoryVocabulary(ds);
  const vocabRe = vocab.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(${vocab.map(esc).join("|")})(?:s|es)?(?![\\p{L}\\p{N}])`, "giu")
    : null;
  const np = nichePlays(ds);
  let bestNiche: string | null = null;
  for (const [k, m] of np.med) if (bestNiche === null || m > np.med.get(bestNiche)!) bestNiche = k;
  const bestMed = bestNiche ? np.med.get(bestNiche)! : 0;

  let excludedClient = 0;
  let excludedKnown = 0;
  const scored: Scored[] = [];

  for (const p of rows) {
    if (known.has(lc(p.username))) { excludedKnown++; continue; }
    const posts = p.recent_posts ?? [];
    if (client && posts.some((x) => postMentionsBrand(x, client))) { excludedClient++; continue; }

    const tier = prospectTier(p.followers);
    const tierDef = PROSPECT_TIERS.find((t) => t.k === tier)!;
    const N = posts.length;
    const reasons: { t: string; pts: number }[] = [];
    const flags: ProspectView["flags"] = [];

    // niche
    const niche = classifyNiche([[p.bio, 5], [p.category ?? "", 10], ...posts.map((x) => [postText(x), 1] as [string, number])]);
    const inNiche = posts.filter((x) => classifyNiche([[postText(x), 1]]) === niche).length;

    // category overlap
    const hits = new Map<string, number>();
    let overlapN = 0;
    if (vocabRe) {
      for (const x of posts) {
        const ms = [...lc(postText(x)).matchAll(vocabRe)].map((m) => m[1]);
        if (ms.length) overlapN++;
        for (const m of new Set(ms)) hits.set(m, (hits.get(m) ?? 0) + 1);
      }
    }
    const share = N ? overlapN / N : 0;
    const overlapPts = W.overlap * Math.min(1, share / 0.6);
    const topWords = [...hits].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    reasons.push({
      t: N
        ? overlapN
          ? `${overlapN} of ${N} recent posts use category words (${topWords.join(", ")})`
          : `None of ${N} recent posts use the category words`
        : "No recent posts to read",
      pts: overlapPts,
    });

    // niche performance on tagged reels
    let nichePts = W.niche / 3;
    const nm = np.med.get(niche);
    if (bestNiche && nm !== undefined) {
      nichePts = W.niche * (bestMed ? nm / bestMed : 0);
      reasons.push({
        t:
          niche === bestNiche
            ? `${niche} creator (${inNiche} of ${N} posts); ${nicheNoun(niche)} reels that tag tracked brands get the most plays (median ${kfmt(nm)})`
            : `${niche} creator (${inNiche} of ${N} posts); ${nicheNoun(niche)} reels that tag tracked brands get a median ${kfmt(nm)} plays vs ${kfmt(bestMed)} for ${nicheNoun(bestNiche)}`,
        pts: nichePts,
      });
    } else {
      reasons.push({ t: `${niche} creator (${inNiche} of ${N} posts); too few tagged reels in this niche to compare plays`, pts: nichePts });
    }

    // local relevance
    let localSignals = 0;
    let localPts = W.local / 2;
    let abroad = false;
    let abroadWhy = "";
    if (local && localRe) {
      const found = new Set<string>();
      const scan = (t: string) => {
        for (const m of lc(t).matchAll(localRe)) found.add(m[1].toLowerCase());
        if (local.script?.test(t)) found.add("script");
        if (local.flag && t.includes(local.flag)) found.add("flag");
        if (currency && t.includes(currency)) found.add("currency");
      };
      scan(`${p.full_name} ${p.bio}`);
      for (const x of posts) scan(x.caption);
      localSignals = found.size;
      const bioLocal = (() => {
        const f = new Set<string>();
        const t = `${p.full_name} ${p.bio}`;
        for (const m of lc(t).matchAll(localRe)) f.add(m[1]);
        return f.size > 0 || !!(local.flag && t.includes(local.flag)) || !!local.script?.test(t);
      })();
      const bioAbroad = ABROAD.test(p.bio) && !bioLocal;
      abroad = bioAbroad || localSignals < 2;
      abroadWhy = bioAbroad ? `Bio points outside ${local.name}` : `Few ${local.name} signals (${localSignals})`;
      localPts = W.local * Math.min(1, localSignals / 4);
      const ex = [...found].filter((x) => !["script", "flag", "currency"].includes(x)).slice(0, 3);
      const extra = [found.has("script") ? "Devanagari text" : "", found.has("currency") ? currency : ""].filter(Boolean);
      reasons.push({
        t: localSignals
          ? `${localSignals} ${local.name} signal${localSignals === 1 ? "" : "s"} in bio and captions (${[...ex, ...extra].slice(0, 4).join(", ")})`
          : `0 ${local.name} signals in bio and captions`,
        pts: localPts,
      });
      if (abroad) flags.push({ t: abroadWhy, tone: "bad" });
    } else {
      reasons.push({ t: `Local relevance not scored for ${country || "this country"}`, pts: localPts });
    }

    // engagement
    const usable = posts.filter((x) => x.likes >= 0);
    const ers = p.followers > 0 ? usable.map((x) => ((x.likes + Math.max(0, x.comments)) / p.followers) * 100) : [];
    const er = ers.length >= 3 ? median(ers) : null;
    const ref = ER_REFERENCE[tier];
    const erPts = er === null ? 0 : W.er * Math.min(1, er / ref / 2);
    reasons.push({
      t:
        er === null
          ? `Engagement not scored: likes visible on ${ers.length} of ${N} posts`
          : `Median engagement ${pyFixed(er, 1)}% over ${ers.length} posts, ${pyFixed(er / ref, 1)}× the ${ref}% reference for ${tier} creators`,
      pts: erPts,
    });
    const hidden = posts.length - usable.length;
    if (hidden) flags.push({ t: `Likes hidden on ${hidden} of ${N} posts`, tone: "neutral" });

    // plays and reach
    const vids = posts.filter((x) => x.type === "Video" && x.plays !== null).map((x) => x.plays as number);
    const medPlays = vids.length >= 3 ? median(vids) : null;
    const sp = p.surfaced_post;
    let reachPts = 0;
    if (p.followers > 0 && medPlays !== null) {
      const r = medPlays / p.followers;
      reachPts = W.reach * Math.min(1, Math.log10(1 + r) / Math.log10(11));
      reasons.push({ t: `Median reel gets ${kfmt(medPlays)} plays, ${pyFixed(r, 1)}× their followers`, pts: reachPts });
    } else if (p.followers > 0 && sp && sp.plays) {
      const r = sp.plays / p.followers;
      reachPts = W.reach * Math.min(1, Math.log10(1 + r) / Math.log10(11));
      reasons.push({ t: `Their #${sp.hashtag} reel got ${kfmt(sp.plays)} plays, ${pyFixed(r, 1)}× their followers`, pts: reachPts });
    } else {
      reasons.push({ t: "No play counts in the data", pts: 0 });
    }

    // follower band
    const bandPts = BAND_PTS[tier];
    reasons.push({ t: `${tierDef.label.replace(/ .*/, "")} creator, ${kfmt(p.followers)} followers`, pts: bandPts });

    // recency and cadence
    const dates = posts.map((x) => x.timestamp.slice(0, 10)).sort();
    const latest = dates[dates.length - 1];
    const ago = latest ? Math.max(0, daysBetween(latest, ds.asOf)) : null;
    const recPts = ago === null ? 0 : ago <= 7 ? W.recency : ago <= 30 ? 6 : ago <= 90 ? 2 : 0;
    reasons.push({ t: ago === null ? "No recent posts" : ago === 0 ? `Last post on ${dayMonYear(latest)}` : `Last post ${dayMonYear(latest)}, ${ago} day${ago === 1 ? "" : "s"} before ${dayMonYear(ds.asOf)}`, pts: recPts });
    if (ago !== null && ago > 30) flags.push({ t: `No post in ${ago} days`, tone: "bad" });
    const span = dates.length >= 2 ? Math.max(1, daysBetween(dates[0], latest)) : 0;
    const ppw = span ? ((dates.length - 1) / span) * 7 : null;

    // competitor ties
    const ties: BrandRow[] = [];
    for (const b of rivals) {
      const n = posts.filter((x) => postMentionsBrand(x, b)).length;
      if (n) {
        ties.push(b);
        flags.unshift({ t: `Already posts about ${shortOf(b)} (${n} of ${N} recent posts)`, tone: "bad" });
      }
    }
    const tiePts = -W.tie * Math.min(2, ties.length);
    if (ties.length) reasons.push({ t: `Posts about ${ties.map(shortOf).join(" and ")}: −${W.tie} per competitor`, pts: tiePts });
    else if (rivals.length) flags.push({ t: "No competitor in recent posts", tone: "good" });

    const paid = posts.filter((x) => x.paid_partnership).length;
    if (paid) flags.push({ t: `${paid} paid partnership${paid === 1 ? "" : "s"} disclosed`, tone: "neutral" });
    if (p.verified) flags.push({ t: "Verified", tone: "neutral" });
    if (p.is_business) flags.push({ t: "Business account", tone: "neutral" });

    const raw = overlapPts + nichePts + localPts + erPts + reachPts + bandPts + recPts + tiePts;
    const fit = Math.max(0, Math.min(100, Math.round(raw)));
    const thumbs: ProspectThumb[] = posts
      .filter((x) => x.thumb_path)
      .slice(0, 3)
      .map((x) => ({
        src: x.thumb_path!,
        url: x.url,
        kind: KIND[x.type] ?? "Post",
        plays: x.plays !== null ? kfmt(x.plays) : null,
        likes: x.likes < 0 ? "Hidden" : kfmt(x.likes),
        caption: cut(x.caption, 120),
      }));

    const v: ProspectView = {
      u: p.username,
      name: cut(p.full_name || p.username, 40),
      ini: initials(p.full_name, p.username),
      link: p.profile_url || `https://www.instagram.com/${p.username}/`,
      pic: p.pic_path,
      thumbs,
      bio: p.bio,
      category: p.category,
      verified: p.verified,
      isBusiness: p.is_business,
      followers: p.followers,
      followersLabel: kfmt(p.followers),
      tier,
      tierLabel: tierDef.label,
      niche,
      nicheDot: NICHE_DOT[niche],
      er: er === null ? null : r1(er),
      erLabel: er === null ? "–" : `${pyFixed(er, 1)}%`,
      medPlays,
      medPlaysLabel: medPlays === null ? "–" : kfmt(medPlays),
      postsPerWeek: ppw === null ? null : r1(ppw),
      postsPerWeekLabel: ppw === null ? "–" : `${pyFixed(ppw, 1)} / week`,
      sampleN: er === null ? 0 : ers.length,
      fit,
      fitLabel: fit >= 70 ? "Strong fit" : fit >= 55 ? "Good fit" : "Worth a look",
      fitReasons: reasons.map((r) => ({ t: r.t, pts: Math.round(r.pts) })).sort((a, b) => b.pts - a.pts),
      flags,
      discoveredVia: p.discovered_via,
      surfaced: sp
        ? {
            url: sp.url,
            thumb: sp.thumb_path,
            hashtag: sp.hashtag,
            plays: sp.plays !== null ? kfmt(sp.plays) : null,
            likes: sp.likes < 0 ? "Hidden" : kfmt(sp.likes),
            caption: cut(sp.caption, 160),
            dateLabel: dayMonYear(sp.timestamp.slice(0, 10)),
          }
        : null,
    };
    const why: string[] = [];
    if (abroad) why.push(abroadWhy);
    if (fit < MIN_FIT) why.push(`fit ${fit}, below ${MIN_FIT}`);
    if (why.length) v.alsoSeen = why.join("; ").replace(/^./, (c) => c.toUpperCase());
    scored.push({ v, fitRaw: raw, localSignals, ties });
  }

  const byFit = (a: Scored, b: Scored) => b.fitRaw - a.fitRaw || b.v.followers - a.v.followers || a.v.u.localeCompare(b.v.u);
  const main = scored.filter((s) => !s.v.alsoSeen).sort(byFit);
  const aside = scored.filter((s) => s.v.alsoSeen).sort(byFit);
  const prospects = [...main, ...aside].map((s) => s.v);
  const mv = main.map((s) => s.v);

  // filters (counts over the main list)
  const tiers = PROSPECT_TIERS.map((t) => ({ k: t.k, label: t.label, n: mv.filter((v) => v.tier === t.k).length })).filter((t) => t.n);
  const niches = NICHES.map((k) => ({ k, label: k, n: mv.filter((v) => v.niche === k).length, dot: NICHE_DOT[k] })).filter((x) => x.n);
  const hashtagList = (ds.client.discovery_hashtags ?? []).length
    ? ds.client.discovery_hashtags!
    : [...new Set(rows.flatMap((p) => p.discovered_via))];
  const hashtags = hashtagList
    .map((h) => ({ k: h, label: `#${h}`, n: mv.filter((v) => v.discoveredVia.includes(h)).length }))
    .filter((h) => h.n);

  // stats
  const ersMain = mv.map((v) => v.er).filter((x): x is number => x !== null);
  const strong = mv.filter((v) => v.fit >= 55).length;
  const clean = main.filter((s) => !s.ties.length).length;
  const stats: StatTile[] = rows.length
    ? [
        { l: "Creators to review", v: String(mv.length), s: `${scored.length} profiles scored, ${aside.length} set aside`, tone: "neutral" },
        { l: "Strong or good fit", v: String(strong), s: "Fit score 55 or more", tone: "accent" },
        { l: "No competitor ties", v: String(clean), s: "No tracked competitor in recent posts", tone: "good" },
        {
          l: "Median engagement",
          v: ersMain.length ? `${pyFixed(median(ersMain), 1)}%` : "–",
          s: "Of the creators to review",
          tone: "neutral",
        },
      ]
    : [];

  // insights
  const accent = ds.client.brand_colors?.accent || "#F80060";
  const insights: Insight[] = [];
  const top = mv[0];
  if (top) {
    const rs = top.fitReasons.filter((r) => r.pts > 0).slice(0, 2).map((r) => r.t);
    insights.push({ h: `@${top.u} is the strongest fit (${top.fit})`, p: `${rs.join(". ")}.`, c: accent });
  }
  if (bestNiche && np.med.size > 1) {
    const second = [...np.med].filter(([k]) => k !== bestNiche).sort((a, b) => b[1] - a[1])[0];
    const nBest = mv.filter((v) => v.niche === bestNiche).length;
    insights.push({
      h: `${bestNiche} reels earn the most plays`,
      p: `Across ${np.reels} reels that tagged the ${brands.length} tracked brands, a ${nicheNoun(bestNiche)} reel gets a median ${kfmt(bestMed)} plays vs ${kfmt(second[1])} for ${nicheNoun(second[0])}. ${nBest} of the ${mv.length} creators to review are ${nicheNoun(bestNiche)} creators.`,
      c: "#FF6428",
    });
  }
  const tied = scored.filter((s) => s.ties.length);
  if (tied.length) {
    insights.push({
      h: `${tied.length} creator${tied.length === 1 ? "" : "s"} already post${tied.length === 1 ? "s" : ""} about a competitor`,
      p: `${tied.map((s) => `@${s.v.u} (${s.ties.map(shortOf).join(", ")})`).join(", ")}. Their fit score is cut by ${W.tie} points per competitor.`,
      c: "#01D5F2",
    });
  }

  const fetched = rows.map((p) => p.fetched_at).sort().pop();
  const tagList = hashtagList.slice(0, 6).map((h) => `#${h}`).join(", ");
  return {
    empty: !rows.length,
    prospects,
    filters: {
      tiers,
      niches,
      hashtags,
      sorts: [
        { k: "fit", label: "Best fit" },
        { k: "er", label: "Engagement" },
        { k: "followers", label: "Followers" },
        { k: "plays", label: "Plays" },
      ],
    },
    stats,
    insights,
    method: {
      er: "Engagement rate: median of (likes + comments) ÷ followers over each creator’s recent posts (up to 12). Posts with hidden likes are left out.",
      fit:
        `Fit score out of 100: category words in recent posts ${W.overlap}, niche plays on tagged category reels ${W.niche}, ` +
        `${local ? `${local.name} signals` : "local relevance"} ${W.local}, engagement vs a tier reference ${W.er}, plays vs followers ${W.reach}, ` +
        `follower band ${W.band} (micro and mid score highest), recency ${W.recency}; minus ${W.tie} per competitor the creator already posts about. ` +
        `Reference engagement (a planning rule of thumb, not a measurement): nano ${ER_REFERENCE.nano}%, micro ${ER_REFERENCE.micro}%, mid ${ER_REFERENCE.mid}%, macro ${ER_REFERENCE.macro}%.`,
      tiers: PROSPECT_TIERS.map((t) => t.label).join(", "),
      excluded:
        `Left out: brands, cafes, stores, magazines and accounts under 5K followers (at collection)` +
        `${excludedClient ? `, ${excludedClient} already posting about ${client ? shortOf(client) : "the client"}` : ""}` +
        `${excludedKnown ? `, ${excludedKnown} already in the tracker` : ""}. ` +
        `Creators scoring under ${MIN_FIT}${local ? ` or with few ${local.name} signals` : ""} are listed under “Also seen”.`,
    },
    source: rows.length
      ? `Instagram reels for ${hashtagList.length} hashtag${hashtagList.length === 1 ? "" : "s"} (${tagList}) and their owners’ profiles${fetched ? `, pulled ${dayMonYear(fetched.slice(0, 10))}` : ""}`
      : "",
  };
}
