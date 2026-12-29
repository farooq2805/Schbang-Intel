/**
 * Influencer tracker: creators who tagged the client or a competitor on
 * Instagram (tagged-posts scraper) joined with each creator's profile.
 * Port of gen/infl.py. Pure: reads only the Dataset.
 */
import type { BrandRow, CreatorRow, Dataset, TaggedPostRow } from "@/lib/model/rows";
import type { CreatorView, InflRow, InflStats, Insight, Leg, Seg } from "@/lib/model/dashboard";
import { median } from "./format";

/**
 * Python f"{v:.{dp}f}": correctly rounded on the exact binary value, half to even
 * only on true ties. (format.ts pyFixed treats 2.45 as a tie because 2.45 * 10
 * rounds to 24.5 in floating point; Python prints "2.5".) JS toFixed is exact
 * but sends true ties up, so only those need fixing.
 */
function pyFixed(v: number, dp: number): string {
  if (!Number.isFinite(v)) return String(v);
  const exact = Math.abs(v).toFixed(Math.min(100, dp + 30));
  const tail = exact.slice(exact.indexOf(".") + 1 + dp);
  if (tail[0] === "5" && /^5(0*)$/.test(tail)) {
    const down = (Math.sign(v) * Number(exact.slice(0, exact.length - tail.length))).toFixed(dp);
    const lastDigit = +down.replace(/\D/g, "").slice(-1);
    if (lastDigit % 2 === 0) return down;
  }
  return v.toFixed(dp);
}

/** kfmt from gen/app.py, with Python rounding. */
function kfmt(v: number): string {
  if (v >= 1e6) return `${pyFixed(v / 1e6, 1)}M`;
  if (v >= 1e3) return `${pyFixed(v / 1e3, 0)}K`;
  return Number(pyFixed(v, 0)).toLocaleString("en-US");
}

export const CATC: Record<string, string> = {
  "Food & recipe": "#F8E800",
  "Fitness & gym": "#F80060",
  "Running & sport": "#01D5F2",
  "Lifestyle & other": "#BDBDBD",
};
export const TIERC: Record<string, string> = {
  "Nano · under 10K": "#0B0A0B",
  "Micro · 10K–100K": "#FF6428",
  "Macro · 100K–1M": "#F80060",
  "Mega · 1M+": "#7C3AED",
};
const OTHER = "Lifestyle & other";
const W = "[\\p{L}\\p{N}_]"; // Python's unicode \w
const CAT_WORDS: [string, string][] = [
  ["Food & recipe", "recipes?|kitchen|cooking|cook|food|foodie|meals?|oats|overnight|bake|baking|chef|diner|cafe|café|ladoo|kheer|breakfast|snacks?|nutrition|halim|paneer|pancakes?|chocolate|coffee"],
  ["Fitness & gym", `gym${W}*|fitness${W}*|workout|natty|bodybuild${W}*|lifts?|lifting|trainer|muscle|physique|gains|deadlift|chest|arm ?day|biceps|triceps|pushups?|push-up`],
  ["Running & sport", "marathon|runner|running|run|volleyball|padel|athletes?|race|km"],
];
const CAT_RE = CAT_WORDS.map(([k, v]) => [k, new RegExp(`(?<![a-z])(?:${v})(?![a-z])`, "gu")] as const);
/** Copy used in the insight cards, per category. */
const CAT_CREATORS: Record<string, string> = {
  "Food & recipe": "food and recipe creators",
  "Fitness & gym": "gym creators",
  "Running & sport": "running and sport creators",
  "Lifestyle & other": "lifestyle creators",
};
const CAT_NOUN: Record<string, string> = {
  "Food & recipe": "recipe",
  "Fitness & gym": "gym",
  "Running & sport": "sport",
  "Lifestyle & other": "lifestyle",
};
const NUM_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const AV = ["#F8E800", "#F80060", "#FF6428", "#01D5F2", "#43EF18"];
const PAID_RE = /(?<![a-z])#(ad|sponsored|collab|paidpartnership)(?![a-z])/;

function cat(c: CreatorRow | undefined, caption: string | null | undefined): string {
  const t = [c?.biography || "", c?.business_category || "", caption || ""].join(" ").toLowerCase();
  let best = "";
  let bestN = -1;
  for (const [k, re] of CAT_RE) {
    const n = [...t.matchAll(re)].length;
    if (n > bestN) { best = k; bestN = n; }
  }
  return bestN > 0 ? best : OTHER;
}

function tier(f: number): string {
  return f < 10_000 ? "Nano · under 10K" : f < 100_000 ? "Micro · 10K–100K" : f < 1_000_000 ? "Macro · 100K–1M" : "Mega · 1M+";
}
const ts = (x: TaggedPostRow) => Date.parse(x.posted_at);
const paidPost = (x: TaggedPostRow) => !!x.paid_partnership || PAID_RE.test((x.caption || "").toLowerCase());
const span = (h: number) => (h < 48 ? `${pyFixed(h, 0)} hours` : `${pyFixed(h / 24, 0)} days`);
/** Python str[:n] (code points, not UTF-16 units). */
const poss = (s: string) => (s.endsWith("s") ? `${s}’` : `${s}’s`);
const cut = (s: string, n: number) => Array.from(s).slice(0, n).join("");

/** Counter in first-seen order, with Python's most_common(1) tie-breaking. */
function counter(keys: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}
function mostCommon(m: Map<string, number>): [string, number] {
  let top: [string, number] = ["", 0];
  for (const [k, v] of m) if (v > top[1]) top = [k, v];
  return top;
}

interface CreatorAcc {
  u: string;
  name: string;
  fol: number;
  brands: string[];
  plays: number;
  posts: number;
  cat: string;
  verified: boolean;
  paid: boolean;
  best: [number, string, string] | null;
}

export interface InfluencerSections {
  inflRows: InflRow[];
  inflIns: Insight[];
  inflStats: InflStats;
  creators: CreatorView[];
  shared: CreatorView[];
  recruit: CreatorView[];
  legCat: Leg[];
  legTier: Leg[];
}

export function buildInfluencers(ds: Dataset): InfluencerSections {
  const brands = [...ds.brands].sort((a, b) => a.sort - b.sort);
  const client = brands.find((b) => b.is_client) ?? brands[0];
  const byId = new Map(brands.map((b) => [b.id, b]));
  const short = new Map(brands.map((b) => [b.name, b.short]));
  const C = new Map<string, CreatorRow>();
  for (const c of ds.creators) C.set(c.username, c);
  const followers = new Map(ds.igProfiles.map((p) => [p.brand_id, p.followers]));
  const T = ds.taggedPosts.filter((x) => byId.has(x.brand_id));

  const inflRows: InflRow[] = [];
  const creators = new Map<string, CreatorAcc>();
  for (const b of brands) {
    const xs = T.filter((x) => x.brand_id === b.id).sort((a, c) => ts(c) - ts(a));
    if (!xs.length) continue;
    const n20 = Math.min(20, xs.length);
    const hrs = (ts(xs[0]) - ts(xs[n20 - 1])) / 1000 / 3600;
    const us = [...new Set(xs.map((x) => x.owner_username))];
    const fol = us.map((u) => C.get(u)?.followers || 0);
    const cats = counter(xs.map((x) => cat(C.get(x.owner_username), x.caption)));
    const tiers = counter(fol.map(tier));
    const pl = xs.filter((x) => x.product_type === "clips").map((x) => x.plays || 0);
    const tot = xs.reduce((s, x) => s + (x.plays || 0), 0);
    const paid = xs.filter(paidPost).length;
    const bf = followers.get(b.id) || 0;
    const [topCat, topCatN] = mostCommon(cats);
    const seg = (src: Record<string, string>, m: Map<string, number>, of: number): Seg[] =>
      Object.keys(src)
        .filter((k) => m.get(k))
        .map((k) => ({ k, p: `${m.get(k)}`, w: `${pyFixed((m.get(k)! / of) * 100, 1)}%`, c: "background: " + src[k] }));
    inflRows.push({
      brand: b.name,
      short: b.short,
      logo: b.logo_path ?? "",
      n: xs.length,
      creators: us.length,
      speed: span(hrs),
      speedH: hrs,
      plays: kfmt(tot),
      playsN: tot,
      med: pl.length ? kfmt(median(pl)) : "–",
      medN: pl.length ? median(pl) : 0,
      medF: kfmt(median(fol)),
      paid,
      paidLabel: paid ? `${paid} disclosed` : "None disclosed",
      reach: bf ? `${pyFixed((tot / bf) * 100, 0)}%` : "–",
      reachN: bf ? tot / bf : 0,
      cats: seg(CATC, cats, xs.length),
      tiers: seg(TIERC, tiers, us.length),
      row: b.is_client ? "background: #FFFBD6" : "",
      topCat,
      topCatN,
    });
    for (const x of xs) {
      const u = x.owner_username;
      const c = C.get(u);
      let r = creators.get(u);
      if (!r) {
        r = { u, name: cut(c?.full_name || u, 40), fol: c?.followers || 0, brands: [], plays: 0, posts: 0, cat: cat(c, x.caption), verified: !!c?.verified, paid: false, best: null };
        creators.set(u, r);
      }
      if (!r.brands.includes(b.name)) r.brands.push(b.name);
      const p = x.plays || 0;
      r.plays += p;
      r.posts += 1;
      r.paid = r.paid || paidPost(x);
      if (!r.best || p > r.best[0]) {
        r.best = [p, x.url || `https://www.instagram.com/p/${x.short_code}/`, cut((x.caption || "").trim().replaceAll("\n", " "), 140)];
      }
    }
  }
  const R = new Map(inflRows.map((r) => [r.brand, r]));

  const view = (r: CreatorAcc): CreatorView => {
    const ratio = r.fol ? r.plays / r.fol : 0;
    const ws = r.u.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const ini = (ws.length > 1 ? ws[0][0] + ws[1][0] : cut(r.u.replace(/^[._]+|[._]+$/g, ""), 2)).toUpperCase();
    const hue = Array.from(r.u).reduce((s, ch) => s + ch.codePointAt(0)!, 0) % 5;
    const t = tier(r.fol).split(" ·")[0];
    return {
      u: "@" + r.u,
      name: r.name,
      ini,
      av: "background: " + AV[hue] + (hue === 1 || hue === 2 ? "; color: #FFFFFF" : "; color: #0B0A0B"),
      fol: r.fol ? kfmt(r.fol) : "–",
      folN: r.fol,
      tier: t,
      cat: r.cat,
      catDot: "background: " + CATC[r.cat],
      brands: r.brands.map((b) => short.get(b) ?? b).join(", "),
      brandList: r.brands,
      plays: r.plays ? kfmt(r.plays) : "–",
      playsN: r.plays,
      ratio: ratio ? `${pyFixed(ratio, 1)}×` : "–",
      ratioN: ratio,
      paid: r.paid ? "Paid" : "Organic",
      paidStyle: r.paid ? "background: #FDE7EF; color: #A1003E" : "background: #E8F7EE; color: #0B5A23",
      link: "https://www.instagram.com/" + r.u + "/",
      post: r.best ? r.best[1] : "",
      cap: (r.best && r.best[2]) || "(no caption)",
      tagsClient: r.brands.includes(client.name),
      // Only when a picture was stored, so rows without one keep the initials (and the frozen fixture's shape).
      ...(C.get(r.u)?.pic_path ? { pic: C.get(r.u)!.pic_path! } : {}),
    };
  };
  const crs = [...creators.values()].map(view).sort((a, b) => b.playsN - a.playsN);
  const shared = crs.filter((c) => c.brandList.length > 1);
  const recruit = crs
    .filter((c) => !c.tagsClient && c.playsN >= 3000 && c.folN >= 1000)
    .sort((a, b) => (b.ratioN * 0.5 + b.playsN / 20000) - (a.ratioN * 0.5 + a.playsN / 20000))
    .slice(0, 6);
  // as in the prototype, the recruit entries are the same objects as in creators, so `why` shows in both
  for (const c of recruit) c.why = why(c);

  // --- insights ---
  const yb = R.get(client.name);
  const comps = inflRows.filter((r) => r.brand !== client.name);
  const leader = comps.reduce<InflRow | undefined>((m, r) => (!m || r.playsN > m.playsN ? r : m), undefined);
  const paidTotal = inflRows.reduce((s, r) => s + r.paid, 0);
  const nBrands = inflRows.length;
  const nWord = NUM_WORDS[nBrands] ?? String(nBrands);
  const inflIns: Insight[] = [];
  const x = (a: number, b: number, dp: number) => (b ? `${pyFixed(a / b, dp)}×` : "–");

  if (yb && leader) {
    const fast = [...inflRows].sort((a, b) => a.speedH - b.speedH);
    const rank = fast.findIndex((r) => r.brand === client.name) + 1;
    inflIns.push({
      h: "Tagged often, seen little",
      p: `${poss(yb.short)} last 20 tags came in ${yb.speed} (#${rank} of ${nBrands} for speed). Those posts earned ${yb.plays} plays in total; ${poss(leader.short)} earned ${leader.plays}, ${x(leader.playsN, yb.playsN, 0)} more.`,
      c: "#F80060",
    });

    const cm = new Map<string, number[]>();
    for (const t of T) {
      if (t.product_type !== "clips") continue;
      const k = cat(C.get(t.owner_username), t.caption);
      if (!cm.has(k)) cm.set(k, []);
      cm.get(k)!.push(t.plays || 0);
    }
    const leadCat = leader.topCat;
    let ownCat = yb.topCat;
    if (ownCat === leadCat) {
      ownCat = Object.keys(CATC).filter((k) => k !== leadCat && cm.get(k)?.length).sort((a, b) => median(cm.get(b)!) - median(cm.get(a)!))[0] ?? ownCat;
    }
    inflIns.push({
      h: `${yb.topCatN} of ${yb.n} tags come from ${CAT_CREATORS[yb.topCat]}`,
      p: `${leader.short} is tagged mostly by ${CAT_CREATORS[leadCat]} (${leader.topCatN} of ${leader.n}). Across all ${T.length} tagged posts, a ${CAT_NOUN[leadCat]} reel gets a median ${kfmt(median(cm.get(leadCat) ?? []))} plays vs ${kfmt(median(cm.get(ownCat) ?? []))} for a ${CAT_NOUN[ownCat]} reel.`,
      c: "#FF6428",
    });

    const top = crs.find((c) => c.brandList.includes(leader.brand));
    if (top) {
      const noun = CAT_NOUN[top.cat];
      inflIns.push({
        h: `${top.u} did ${top.ratio} their followers`,
        p: `A ${top.fol}-follower ${noun} account earned ${top.plays} plays for ${leader.short}. Small creators with ${noun} content travel far beyond their base.`,
        c: "#006C10",
      });
    }
  }

  const paidBrands = inflRows.filter((r) => r.paid);
  const clientPaid = yb?.paid ?? 0;
  let whoPaid = "";
  if (paidBrands.length === 1) whoPaid = `, all for ${paidBrands[0].short}`;
  else if (paidBrands.length > 1) whoPaid = `, most for ${[...paidBrands].sort((a, b) => b.paid - a.paid)[0].short}`;
  inflIns.push({
    h: clientPaid ? "Paid creator posts are rare" : "No creator programme on show",
    p: `Only ${paidTotal} of ${T.length} tagged posts across the ${nWord} brands are disclosed as paid${whoPaid}. ${client.short} ${clientPaid ? `has ${clientPaid}, so there is room to build a programme.` : "has none, so the space is open."}`,
    c: "#01D5F2",
  });

  const ybShared = shared.filter((c) => c.tagsClient);
  if (ybShared.length) {
    const commons = brands.filter((b) => !b.is_client && ybShared.every((c) => c.brandList.includes(b.name)));
    const common = commons[0];
    // One creator: name every rival they tag ("1 of your creators also tags Whole Truth and True Elements").
    const h =
      ybShared.length === 1 && commons.length
        ? `1 of your creators also tags ${andList(commons.map((b) => b.short))}`
        : common
          ? `${ybShared.length} of your creators also tag ${common.short}`
          : `${ybShared.length} of your creators also tag a competitor`;
    inflIns.push({
      h,
      p: ybShared.map((c) => c.u).join(", ") + ` posted about ${sharedBrandsPhrase(ybShared, brands, client)}. A light ambassador deal would lock them in.`,
      c: "#DC3C3D",
    });
  }

  const all = [...creators.values()];
  const inflStats: InflStats = {
    creators: all.length,
    posts: T.length,
    nano: all.length ? `${pyFixed((all.filter((r) => r.fol < 10000).length / all.length) * 100, 0)}%` : "–",
    paid: paidTotal,
    clientPlays: yb?.plays ?? "–",
    leaderX: yb && leader ? x(leader.playsN, yb.playsN, 1) : "–",
    leader: leader?.short ?? "",
    shared: shared.length,
    clientSpeed: yb?.speed ?? "–",
  };

  return {
    inflRows,
    inflIns,
    inflStats,
    creators: crs,
    shared,
    recruit,
    legCat: Object.entries(CATC).map(([k, v]) => ({ k, c: "background: " + v })),
    legTier: Object.entries(TIERC).map(([k, v]) => ({ k, c: "background: " + v })),
  };
}

function why(c: CreatorView): string {
  if (c.ratioN >= 3) return `Their post for ${c.brands} reached ${c.ratio} their follower count: the content travels beyond their base.`;
  if (c.folN >= 100_000) return `${c.tier} creator (${c.fol} followers) already in the category through ${c.brands}.`;
  return `${c.plays} plays for ${c.brands} from a ${c.tier.toLowerCase()} account: strong fit for ${c.cat.toLowerCase()} content.`;
}

/**
 * "both brands" when every shared creator tags the client and one rival; otherwise the brands named,
 * e.g. "Yoga Bar, Whole Truth and True Elements" (short names, client first, then display order).
 */
function sharedBrandsPhrase(xs: { brandList: string[] }[], brands: BrandRow[], client: BrandRow): string {
  if (xs.every((c) => c.brandList.length === 2)) return "both brands";
  const named = new Set(xs.flatMap((c) => c.brandList));
  const shorts = [client, ...brands.filter((b) => !b.is_client && named.has(b.name))].map((b) => b.short);
  return andList(shorts);
}

/** "A", "A and B", "A, B and C". */
function andList(xs: string[]): string {
  return xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : (xs[0] ?? "");
}
