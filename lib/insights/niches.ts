/**
 * Creator niches to tap (Influencers screen). Every creator we hold, the ones
 * who tagged a tracked brand (`creators` + `taggedPosts`) and the ones found
 * through the client's category hashtags (`prospects`), is put into niches by
 * transparent keyword rules on bio, Instagram category and captions. Each
 * niche is then scored on relevance to the client's category, engagement and
 * reach, and discounted by how many of its creators already work with a rival.
 * Pure: no I/O, no clock. No brand names in code.
 */
import type { BrandRow, Dataset } from "@/lib/model/rows";
import type { BrandSeries } from "@/lib/model/dashboard";
import type { NicheCreator, NicheFinder, NicheView } from "@/lib/model/social-intel";
import { kfmt, median } from "./format";
import { brandColorMap } from "./palette";
import { categoryVocabulary, postMentionsBrand } from "./prospects";

/** A creator joins a niche when (bio + category hits) x 3 + caption posts that hit >= this. */
export const JOIN_SCORE = 3;
/** Niches with fewer creators than this are not shown. */
export const MIN_CREATORS = 3;
/** A creator counts as category-relevant when their bio and posts use this many distinct category words. */
export const RELEVANT_WORDS = 2;
/** Niches are discounted until they hold this many creators (sample confidence). */
export const FULL_CONFIDENCE = 6;
/** Example creators below this follower count are shown only when nothing bigger exists. */
const MIN_EXAMPLE_FOLLOWERS = 1000;

type Rule = { k: string; label: string; words: string; idea: (short: string) => string };

/** Niche rules. `words` is a regex alternation matched as whole words on lower-cased text. */
export const NICHE_RULES: Rule[] = [
  {
    k: "recipes",
    label: "Recipe and home-cooking creators",
    words: "recipes?|cook|cooking|cooks|kitchen|meal ?prep|meals?|chef|homemade|home cooked|bake|baking|masterchef",
    idea: (s) => `A 60-second recipe reel that uses ${s} as the protein base, with grams per serving on screen.`,
  },
  {
    k: "experts",
    label: "Doctors, dietitians and nutritionists",
    words: "doctor|dr|mbbs|md|dietitian|dietician|nutritionist|nutrition coach|holistic nutrition|physician|dermatologist|health influencer|health literate",
    idea: (s) => `An expert explainer on daily protein needs, with ${s} shown as one way to hit them, label on screen.`,
  },
  {
    k: "label",
    label: "Label readers and myth-busters",
    words: "label|labels|ingredients?|myth|myths|myth-buster|health literate|read the label|food facts",
    idea: (s) => `A label-read video that puts the ${s} pack next to a typical snack, line by line.`,
  },
  {
    k: "gym",
    label: "Gym and strength creators",
    words: "gym|gymlife|bodybuilding|bodybuilder|lifting|lifter|powerlifting|physique|muscle|fitness model|fitness trainer|personal trainer|workout|natty|gains|strength",
    idea: (s) => `A post-workout routine shot in the gym, with ${s} as the recovery snack and the protein count called out.`,
  },
  {
    k: "endurance",
    label: "Runners and endurance athletes",
    words: "marathon|marathoner|runner|running|hyrox|cycling|cyclist|triathlon|triathlete|ultra|endurance|athlete|athletes",
    idea: (s) => `A long-run fuel check: what the creator eats before and after, with ${s} in the kit bag.`,
  },
  {
    k: "yoga",
    label: "Yoga and mindful-movement creators",
    words: "yoga|yogi|pilates|meditation|mindful|mindfulness|breathwork",
    idea: (s) => `A morning routine reel: the practice first, then a ${s} breakfast.`,
  },
  {
    k: "parents",
    label: "Parent and family creators",
    words: "mom|mum|mother|mommy|momlife|parenting|parent|kids|toddler|baby|family",
    idea: (s) => `A school-tiffin or family-breakfast reel built around ${s}.`,
  },
  {
    k: "foodies",
    label: "Food reviewers and foodies",
    words: "foodie|foodies|food blogger|food review|food reviews|review|reviews|cafes?|restaurants?|street food|food lover",
    idea: (s) => `An honest taste test of the ${s} range against two rival products, scored on camera.`,
  },
  {
    k: "comedy",
    label: "Comedy and relatable creators",
    words: "comedy|comedian|funny|memes?|relatable|skits?|humou?r|storyteller",
    idea: (s) => `A relatable skit about missing the day's protein goal, with ${s} as the easy fix.`,
  },
  {
    k: "students",
    label: "Students and young professionals",
    words: "student|students|college|career|careers|upskilling|corporate|office|exam|exams|hostel|graduate|grad",
    idea: (s) => `A desk-drawer or hostel snack reel: quick, affordable protein with ${s}.`,
  },
  {
    k: "beauty",
    label: "Beauty and skincare creators",
    words: "skin|skincare|beauty|makeup|glow",
    idea: (s) => `A "what I eat for skin and energy" day-in-the-life reel with ${s} in it.`,
  },
  {
    k: "travel",
    label: "Travel and lifestyle creators",
    words: "travel|traveller|traveler|wanderlust|lifestyle|vlog|vlogger|ugc",
    idea: (s) => `A "what's in my travel bag" reel with ${s} as the on-the-go snack.`,
  },
];

const ruleRe = (words: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, "giu");
const RULE_RE = NICHE_RULES.map((r) => ({ ...r, re: ruleRe(r.words) }));
const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();
const hits = (re: RegExp, t: string) => [...t.matchAll(re)].length;

interface Candidate {
  handle: string;
  name: string;
  pic: string | null;
  followers: number;
  er: number | null; // %
  profile: string; // bio + category
  posts: string[]; // captions (+ hashtags)
  source: "tagged" | "discovered";
  rivals: Set<string>; // brand ids (competitors) tagged / mentioned
  rivalPosts: Map<string, number>; // brand id -> posts
  clientPosts: number;
}

function brandsInOrder(ds: Dataset): BrandRow[] {
  return [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
}

/** Every creator we hold, merged by handle (a creator can be both tagged and discovered). */
export function candidates(ds: Dataset): Candidate[] {
  const client = ds.brands.find((b) => b.is_client);
  const out = new Map<string, Candidate>();
  const byUser = new Map<string, typeof ds.taggedPosts>();
  for (const t of ds.taggedPosts) {
    const u = lc(t.owner_username);
    if (!byUser.has(u)) byUser.set(u, []);
    byUser.get(u)!.push(t);
  }
  for (const c of ds.creators) {
    const u = lc(c.username);
    const posts = byUser.get(u) ?? [];
    const likes = posts.map((p) => p.likes).filter((l) => l >= 0);
    const cand: Candidate = {
      handle: c.username,
      name: c.full_name,
      pic: null,
      followers: c.followers,
      er: c.followers > 0 && likes.length ? (median(likes) / c.followers) * 100 : null,
      profile: `${c.biography} ${c.business_category ?? ""}`,
      posts: posts.map((p) => p.caption),
      source: "tagged",
      rivals: new Set(),
      rivalPosts: new Map(),
      clientPosts: 0,
    };
    for (const p of posts) {
      if (client && p.brand_id === client.id) cand.clientPosts++;
      else {
        cand.rivals.add(p.brand_id);
        cand.rivalPosts.set(p.brand_id, (cand.rivalPosts.get(p.brand_id) ?? 0) + 1);
      }
    }
    out.set(u, cand);
  }
  for (const p of ds.prospects ?? []) {
    const u = lc(p.username);
    const likes = p.recent_posts.map((x) => x.likes).filter((l) => l >= 0);
    const prev = out.get(u);
    const cand: Candidate = prev ?? {
      handle: p.username,
      name: p.full_name,
      pic: null,
      followers: p.followers,
      er: null,
      profile: "",
      posts: [],
      source: "discovered",
      rivals: new Set(),
      rivalPosts: new Map(),
      clientPosts: 0,
    };
    cand.pic = p.pic_path && p.pic_path.startsWith("/demo/") ? p.pic_path : cand.pic;
    cand.followers = Math.max(cand.followers, p.followers);
    if (!prev) {
      cand.er = p.followers > 0 && likes.length ? (median(likes) / p.followers) * 100 : null;
      cand.profile = `${p.bio} ${p.category ?? ""} ${p.discovered_via.join(" ")}`;
    }
    cand.posts.push(...p.recent_posts.map((x) => `${x.caption} ${x.hashtags.join(" ")}`));
    for (const x of p.recent_posts) {
      for (const b of ds.brands) {
        if (!postMentionsBrand(x, b)) continue;
        if (b.is_client) cand.clientPosts++;
        else {
          cand.rivals.add(b.id);
          cand.rivalPosts.set(b.id, (cand.rivalPosts.get(b.id) ?? 0) + 1);
        }
      }
    }
    out.set(u, cand);
  }
  return [...out.values()];
}

/** Niche keys a creator belongs to (can be several). */
export function nichesOf(c: Pick<Candidate, "profile" | "posts">): string[] {
  const prof = lc(c.profile);
  const posts = c.posts.map(lc);
  return RULE_RE.filter((r) => hits(r.re, prof) * 3 + posts.filter((p) => hits(r.re, p) > 0).length >= JOIN_SCORE).map((r) => r.k);
}

function relevant(c: Candidate, vocab: RegExp[]): boolean {
  const t = lc(`${c.profile} ${c.posts.join(" ")}`);
  return vocab.filter((re) => re.test(t)).length >= RELEVANT_WORDS;
}

const pct1 = (v: number) => (v >= 10 ? v.toFixed(0) : v < 0.1 ? "<0.1" : v.toFixed(1));

export function buildNiches(ds: Dataset): NicheFinder {
  const order = brandsInOrder(ds);
  const client = order.find((b) => b.is_client);
  const col = brandColorMap(ds, order);
  const series = new Map<string, BrandSeries>(order.map((b) => [b.id, { brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color: col.get(b.id) ?? "#9AA5B1" }]));
  const vocab = categoryVocabulary(ds).map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu"));
  const pool = candidates(ds);
  const assigned = new Map<string, Candidate[]>();
  let unclassified = 0;
  for (const c of pool) {
    const ks = nichesOf(c);
    if (!ks.length) unclassified++;
    for (const k of ks) {
      if (!assigned.has(k)) assigned.set(k, []);
      assigned.get(k)!.push(c);
    }
  }
  const short = client?.short ?? ds.client.name;
  const raw = RULE_RE.filter((r) => (assigned.get(r.k)?.length ?? 0) >= MIN_CREATORS).map((r) => {
    const cs = assigned.get(r.k)!;
    const ers = cs.map((c) => c.er).filter((e): e is number => e !== null);
    const rivalN = new Map<string, number>();
    for (const c of cs) for (const [b, n] of c.rivalPosts) rivalN.set(b, (rivalN.get(b) ?? 0) + n);
    return {
      r,
      cs,
      medF: median(cs.map((c) => c.followers)),
      medEr: ers.length ? median(ers) : null,
      rel: Math.round((cs.filter((c) => relevant(c, vocab)).length / cs.length) * 100),
      sat: Math.round((cs.filter((c) => c.rivals.size > 0).length / cs.length) * 100),
      clientN: cs.reduce((a, c) => a + c.clientPosts, 0),
      rivalN,
    };
  });
  const maxEr = Math.max(0, ...raw.map((x) => x.medEr ?? 0));
  const maxF = Math.max(1, ...raw.map((x) => x.medF));
  const niches: NicheView[] = raw.map((x) => {
    const erNorm = maxEr > 0 && x.medEr !== null ? x.medEr / maxEr : 0;
    const reachNorm = x.medF > 1 ? Math.log10(x.medF) / Math.log10(Math.max(10, maxF)) : 0;
    const fit = Math.round(50 * (x.rel / 100) + 30 * erNorm + 20 * reachNorm);
    const opportunity = Math.round(fit * (1 - x.sat / 200) * Math.min(1, x.cs.length / FULL_CONFIDENCE));
    const examples: NicheCreator[] = [...x.cs]
      .sort(
        (a, b) =>
          Number(a.followers < MIN_EXAMPLE_FOLLOWERS) - Number(b.followers < MIN_EXAMPLE_FOLLOWERS) ||
          Number(a.rivals.size > 0) - Number(b.rivals.size > 0) ||
          Number(!!b.pic) - Number(!!a.pic) ||
          (b.er ?? 0) * Math.log10(Math.max(10, b.followers)) - (a.er ?? 0) * Math.log10(Math.max(10, a.followers)),
      )
      .slice(0, 3)
      .map((c) => ({
        t: c.handle,
        title: c.name,
        pic: c.pic,
        followers: c.followers,
        followersLabel: kfmt(c.followers),
        er: c.er === null ? null : Math.round(c.er * 10) / 10,
        erLabel: c.er === null ? "not measured" : `${pct1(c.er)}%`,
        source: c.source,
        link: `https://www.instagram.com/${c.handle}/`,
        rivalTags: [...c.rivals].map((id) => series.get(id)?.short ?? "").filter(Boolean),
        clientTag: c.clientPosts > 0,
      }));
    const rivals = [...x.rivalN.entries()]
      .filter(([id]) => series.has(id))
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => ({ ...series.get(id)!, n }));
    return {
      k: x.r.k,
      label: x.r.label,
      rule: x.r.words.split("|").slice(0, 8).join(", ").replace(/\?|\\/g, "").replace(/ \?/g, " "),
      creators: x.cs.length,
      medianFollowers: x.medF,
      medianFollowersLabel: kfmt(x.medF),
      medianEr: x.medEr === null ? null : Math.round(x.medEr * 10) / 10,
      medianErLabel: x.medEr === null ? "not measured" : `${pct1(x.medEr)}%`,
      relevance: x.rel,
      rivals,
      clientN: x.clientN,
      saturation: x.sat,
      fit,
      opportunity,
      examples,
      idea: x.r.idea(short),
      verdict: "test" as NicheView["verdict"],
    };
  });
  niches.sort((a, b) => b.opportunity - a.opportunity || b.creators - a.creators);
  niches.forEach((n, i) => (n.verdict = n.saturation >= 50 ? "crowded" : i < 3 ? "tap" : "test"));
  return {
    empty: niches.length === 0,
    niches,
    pool: pool.length,
    unclassified,
    formula:
      `Fit (0–100) = 50 × share of the niche’s creators who use 2+ of your category words + 30 × the niche’s median engagement vs the best niche + 20 × its median reach (log scale) vs the biggest niche. Opportunity = fit × (1 − half the share of its creators already tagging or mentioning a competitor) × sample confidence (creators found ÷ ${FULL_CONFIDENCE}, capped at 1).`,
    method: `Each creator’s bio and Instagram category count 3 points per keyword hit, each post caption that hits counts 1; ${JOIN_SCORE}+ points puts them in the niche. A creator can sit in more than one niche. Niches with fewer than ${MIN_CREATORS} creators are left out.`,
    notes: [
      `Pool: ${pool.length} creators, those who tagged a tracked brand plus those found through your category hashtags. ${unclassified} matched no niche.`,
      "Engagement rate (ER) = median likes per post as a share of followers (comments are not captured for tagged posts). Posts with hidden likes are skipped.",
      "“Works it” = creators in the niche whose tagged posts or recent captions tag or name that competitor.",
    ],
  };
}
