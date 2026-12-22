import type {
  Action,
  BrandSeries,
  Dashboard,
  DeepLink,
  Insight,
  Level,
  SourceTag,
  VersusCell,
  VersusChannel,
  VersusChannelKey,
  VersusEdge,
  VersusHero,
  VersusView,
} from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { sortedBrands } from "./competitors";
import { commas, kfmt, pyFixed } from "./format";
import { brandColorMap } from "./palette";

/**
 * Brand-vs-brand scoreboard for the competitor-first Overview: one row per
 * channel (Instagram this week, Meta ads, Google ads, organic search, branded
 * search demand, AI answers, website speed, share of attention), what each
 * competitor does better than the client, and this week's winner.
 * Built from the other computed views (no recomputation). Pure: no I/O, no clock.
 * Brand names come from the dataset only.
 */

/** The already-built views buildVersus reads. */
export type VersusInputs = Pick<
  Dashboard,
  "week" | "kw" | "attention" | "gads" | "site" | "seo" | "metaRows" | "brandBars" | "sov" | "items" | "overview" | "brands"
>;

const GOOD = "#0B5A23";
const BAD = "#B42318";
const WATCH = "#E0A43A";

/** Channels that count towards the win / loss record (share of attention is the blend of the others). */
const RECORD_EXCLUDES: VersusChannelKey[] = ["attention"];

type Ser = BrandSeries;

interface Spec {
  k: VersusChannelKey;
  label: string;
  basis: string;
  source: SourceTag;
  screen: DeepLink;
  /** brand name -> [raw value, display] ; missing = no data. */
  vals: Map<string, { v: number; label: string; note?: string }>;
  note?: string;
}

function seriesOf(ds: Dataset): Ser[] {
  const brands = sortedBrands(ds);
  const colors = brandColorMap(ds, brands);
  return brands.map((b) => ({ brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color: colors.get(b.id)! }));
}

const plural = (n: number, one: string, many = `${one}s`) => `${commas(n)} ${n === 1 ? one : many}`;

/** "3.2×" (1 dp under 10, whole above). */
export function times(a: number, b: number): string {
  const r = a / b;
  return `${r >= 10 ? pyFixed(r, 0) : pyFixed(r, 1)}×`;
}

/** A #1 counts as a win only with a clear margin over the next brand: 10%+ relative and 2+ units. */
export const WIN_MARGIN = { rel: 0.1, abs: 2 };

/** "win" | "tie" | null for one brand's cell on a channel (null = not #1). */
export function winState(c: VersusChannel, brand: string): "win" | "tie" | null {
  const cell = c.cells.find((x) => x.brand === brand);
  if (!cell || cell.rank !== 1 || cell.v == null) return null;
  const next = c.cells
    .filter((x) => x.brand !== brand && x.v != null)
    .map((x) => x.v!)
    .sort((a, b) => b - a)[0];
  if (next == null) return "win";
  const gap = cell.v - next;
  return gap >= WIN_MARGIN.abs && gap >= Math.abs(next) * WIN_MARGIN.rel ? "win" : "tie";
}

/** 349 -> "349", 2140 -> "2.1K", 24300 -> "24K". */
export function compact(n: number): string {
  if (n >= 1e3 && n < 1e4) return `${pyFixed(n / 1e3, 1)}K`;
  return kfmt(n);
}

/** "Acme's", "Foo Elements'". */
const poss = (s: string) => (/s$/i.test(s) ? `${s}'` : `${s}'s`);

/** Meta count is a keyword-search lower bound for this brand (retailer ads included). */
function metaLower(p: VersusInputs, short: string): boolean {
  const note = p.attention?.channels.find((c) => c.k === "meta")?.note ?? "";
  const m = note.match(/^(.*?): keyword-search count/);
  return !!m && new RegExp(`(^|, | and )${short.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,| and |$)`).test(m[1]);
}

/** Google ads live in the last 7 days, from the Google ads view (null without it). */
function liveOf(p: VersusInputs, brand: string): number | null {
  const g = p.gads;
  if (!g || g.empty) return null;
  return g.brands.find((x) => x.brand === brand)?.live ?? null;
}

function listShort(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

// ---------------------------------------------------------------------------
// channel inputs (each from an already-built view)
// ---------------------------------------------------------------------------

function instagramSpec(p: VersusInputs): Spec {
  const vals: Spec["vals"] = new Map();
  const w = p.week;
  if (w && !w.empty && w.brands.length) {
    for (const b of w.brands) {
      const v = b.thisWeek.engClean ?? b.thisWeek.eng;
      // Same window and posts as the Social screen (week.ts): say what was left out, so a 0 is never a mystery.
      const mine = w.posts.filter((x) => x.brand === b.brand && x.thisWeek);
      const odd = mine.filter((x) => x.unusual);
      const collabs = mine.filter((x) => x.collab);
      const bits: string[] = [];
      if (odd.length) bits.push(`${plural(odd.length, "unusual own post")} left out (${odd.map((x) => `${compact(x.likes ?? 0)} likes, ${commas(x.comments ?? 0)} comments`).join("; ")})`);
      if (collabs.length) bits.push(`${plural(collabs.length, "collab post")} not counted (${compact(collabs.reduce((a, x) => a + x.eng, 0))} likes + comments)`);
      // Only flag a value the reader would question: an unusual post left out, or a 0 while collabs ran.
      const flag = odd.length > 0 || (v === 0 && collabs.length > 0);
      vals.set(b.brand, { v, label: `${compact(v)} likes + comments`, note: flag && bits.length ? `${bits.join("; ")}.` : undefined });
    }
    const odd = w.brands.filter((b) => (b.thisWeek.unusual ?? 0) > 0).map((b) => b.short);
    return {
      k: "instagram",
      label: "Instagram this week",
      basis: `Visible likes + comments on own posts, ${w.thisWeek.label}${odd.length ? "; unusual posts left out" : ""}`,
      source: "measured",
      screen: "content",
      vals,
      note: `Instagram: own posts ${w.thisWeek.label}; collabs and hidden likes are not counted.${odd.length ? ` Left out: ${odd.length === 1 ? "one post" : "posts"} from ${listShort(odd)} with likes far above comments (20× the brand's median or more).` : ""}`,
    };
  }
  // No weekly pull: fall back to the estimated weekly engagement in Share of attention.
  const ch = p.attention?.channels.find((c) => c.k === "instagram");
  if (ch && !ch.empty) for (const s of ch.shares) vals.set(s.brand, { v: s.n, label: `${compact(s.n)} likes + comments` });
  return {
    k: "instagram",
    label: "Instagram engagement",
    basis: ch?.basis ?? "Estimated weekly likes + comments",
    source: "estimate",
    screen: "content",
    vals,
    note: ch && !ch.empty ? "Instagram: estimated weekly engagement from recent posts (no weekly pull)." : undefined,
  };
}

function shareSpec(p: VersusInputs, k: "meta" | "ai", label: string, screen: DeepLink): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const ch = p.attention?.channels.find((c) => c.k === k);
  if (ch && !ch.empty) for (const s of ch.shares) vals.set(s.brand, { v: s.n, label: s.v });
  return { k, label, basis: ch?.basis ?? "", source: ch?.source ?? "measured", screen, vals, note: ch && !ch.empty && ch.note ? `${label}: ${ch.note}` : undefined };
}

function gadsSpec(p: VersusInputs): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const g = p.gads;
  if (g && !g.empty) for (const b of g.brands) vals.set(b.brand, { v: b.n, label: `${b.display} ${b.n === 1 ? "ad" : "ads"}` });
  return {
    k: "gads",
    label: "Google ads",
    basis: "Unique creatives in the Google Ads Transparency Center sample (Search, YouTube, Shopping)",
    source: "measured",
    screen: "ads",
    vals,
    note: vals.size ? "Google ads: a sample of the latest up to 30 per platform per brand, not totals (\"+\" = hit the cap)." : undefined,
  };
}

function organicSpec(p: VersusInputs): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const rows = p.seo?.sov ?? [];
  const of = rows[0]?.of ?? 0;
  if (!p.seo?.empty && of > 0) for (const r of rows) vals.set(r.brand, { v: r.top3, label: `${r.top3}/${of} top 3` });
  return {
    k: "organic",
    label: "Google organic top 3",
    basis: `Keywords where the brand's site ranks in Google's top 3, of ${plural(of, "keyword")} tracked`,
    source: "measured",
    screen: "seo",
    vals,
  };
}

function brandedSpec(p: VersusInputs): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const kw = p.kw;
  if (kw && !kw.empty) for (const b of kw.brandDemand) vals.set(b.brand, { v: b.volume, label: `${b.volumeLabel}/mo` });
  return {
    k: "branded",
    label: "Branded search",
    basis: "Avg monthly Google searches for the brand's name and product terms",
    source: "measured",
    screen: "seo",
    vals,
    note: vals.size ? "Branded search: Google Keyword Planner average monthly searches, India." : undefined,
  };
}

function speedSpec(p: VersusInputs): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const s = p.site;
  if (s && !s.empty) for (const c of s.scorecards) if (c.mobile.perf != null) vals.set(c.brand, { v: c.mobile.perf, label: `${c.mobile.perf}/100` });
  return {
    k: "speed",
    label: "Mobile site speed",
    basis: "Google PageSpeed performance score, mobile home page (lab test)",
    source: "measured",
    screen: "web",
    vals,
    note: vals.size ? "Site speed: one lab run of the mobile home page, not real-user speed." : undefined,
  };
}

function attentionSpec(p: VersusInputs): Spec {
  const vals = new Map<string, { v: number; label: string }>();
  const a = p.attention;
  if (a && !a.empty) for (const b of a.blended) vals.set(b.brand, { v: b.pct, label: b.label });
  return {
    k: "attention",
    label: "Share of attention",
    basis: "Equal-weight blend of every channel's share",
    source: "estimate",
    screen: "comp",
    vals,
    note: vals.size ? a.blendedNote : undefined,
  };
}

// ---------------------------------------------------------------------------
// ranking
// ---------------------------------------------------------------------------

function channelOf(spec: Spec, ser: Ser[]): VersusChannel {
  const raw = ser.map((s) => spec.vals.get(s.brand) ?? null);
  const nums = raw.filter((x): x is { v: number; label: string; note?: string } => !!x).map((x) => x.v);
  const max = nums.length ? Math.max(...nums) : 0;
  const empty = !(max > 0);
  const cells: VersusCell[] = ser.map((s, i) => {
    const x = raw[i];
    const rank = empty || !x ? null : 1 + nums.filter((n) => n > x.v).length;
    return {
      ...s,
      v: x ? x.v : null,
      label: x ? x.label : "n/a",
      ...(x?.note ? { note: x.note } : {}),
      rank,
      winner: rank === 1,
      w: x && max > 0 ? `${Math.round((x.v / max) * 100)}%` : "0%",
    };
  });
  const me = cells.find((c) => c.me);
  const leaders = cells.filter((c) => c.winner);
  const lead = leaders.find((c) => !c.me) ?? leaders[0];
  let gapLabel = "";
  if (!empty && me && me.rank != null && lead) {
    if (me.rank === 1) gapLabel = leaders.length > 1 ? `Tied #1 with ${leaders.length - 1} ${leaders.length - 1 === 1 ? "rival" : "rivals"}` : "You lead";
    else if (spec.k === "speed" && me.v != null && lead.v != null) gapLabel = `${lead.short} +${lead.v - me.v} pts`;
    else if (spec.k === "attention" && me.v != null && lead.v != null) gapLabel = `${lead.short} +${lead.v - me.v} pts`;
    else if (me.v && me.v > 0 && lead.v != null) gapLabel = `${lead.short} ${times(lead.v, me.v)} you`;
    else gapLabel = `${lead.short} leads, you have none`;
  } else if (!empty && me && me.rank == null) gapLabel = "No data for you";
  return {
    k: spec.k,
    label: spec.label,
    basis: spec.basis,
    source: spec.source,
    higherIsBetter: true,
    cells,
    winner: empty ? "" : leaders.length === 1 ? leaders[0].short : leaders.find((c) => c.me)?.short ?? leaders[0].short,
    clientRank: me?.rank ?? null,
    clientLabel: me?.label ?? "n/a",
    gapLabel,
    screen: spec.screen,
    empty,
  };
}

// ---------------------------------------------------------------------------
// edges: one per competitor
// ---------------------------------------------------------------------------

const EDGE_SCREEN_LABEL: Record<DeepLink, string> = {
  content: "See their posts",
  ads: "See their ads",
  shelf: "See the shelf",
  ai: "See the AI answers",
  seo: "See the search data",
  comp: "See the comparison",
  infl: "See the creators",
  web: "See their site",
  plan: "See the plan",
};

const EDGE_LEVEL: Record<VersusChannelKey, { effort: Level; impact: Level }> = {
  instagram: { effort: "low", impact: "medium" },
  meta: { effort: "medium", impact: "high" },
  gads: { effort: "medium", impact: "medium" },
  organic: { effort: "high", impact: "high" },
  branded: { effort: "high", impact: "high" },
  ai: { effort: "medium", impact: "high" },
  speed: { effort: "medium", impact: "medium" },
  attention: { effort: "high", impact: "high" },
};

interface Pic {
  img: string | null;
  kind: VersusEdge["imgKind"];
  text: string;
}

function pictureFor(p: VersusInputs, s: Ser, k: VersusChannelKey, skip: string | null = null): Pic {
  const post = (): Pic | null => {
    const wkAll = (p.week?.posts ?? []).filter((x) => x.brand === s.brand && x.img && !x.collab).sort((a, b) => b.eng - a.eng);
    // the Instagram edge is a this-week claim: never show an older post under it (fall through to a labelled ad)
    const wk = wkAll.find((x) => x.img !== skip);
    if (wk) return { img: wk.img, kind: "post", text: wk.text };
    if (k === "instagram" && p.week && !p.week.empty) return null;
    const it = (p.items ?? []).filter((x) => x.src === "ig" && x.brand === s.brand && x.image).sort((a, b) => b.eng - a.eng)[0];
    return it ? { img: it.image, kind: "post", text: it.text || it.title } : null;
  };
  const ad = (): Pic | null => {
    const gal = (p.gads?.gallery ?? []).filter((g) => g.brand === s.brand && g.image).sort((a, b) => b.days - a.days)[0];
    const meta = (p.items ?? []).filter((x) => x.src === "meta" && x.brand === s.brand && x.image).sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];
    if (k === "gads" && gal) return { img: gal.image, kind: "ad", text: gal.title || gal.text };
    if (meta) return { img: meta.image, kind: "ad", text: meta.text || meta.title };
    return gal ? { img: gal.image, kind: "ad", text: gal.title || gal.text } : null;
  };
  const site = (): Pic | null => {
    const shots = (p.site?.shots ?? []).filter((x) => x.brand === s.brand && x.page === "home" && x.fold);
    const shot = shots.find((x) => x.device === "mob") ?? shots[0];
    return shot ? { img: shot.fold, kind: "site", text: "" } : null;
  };
  const order: (() => Pic | null)[] =
    k === "instagram" ? [post, ad, site] : k === "meta" || k === "gads" ? [ad, post, site] : k === "speed" ? [site, post, ad] : [site, post, ad];
  for (const f of order) {
    const r = f();
    if (r) return r;
  }
  return { img: null, kind: "none", text: "" };
}

function edgeCopy(
  k: VersusChannelKey,
  them: VersusCell,
  us: VersusCell,
  p: VersusInputs,
): Pick<VersusEdge, "title" | "why" | "do" | "outcome"> & { proofLabel: string; proofThem?: string; proofUs?: string } {
  const x = us.v && us.v > 0 && them.v != null ? times(them.v, us.v) : "";
  const s = them.short;
  switch (k) {
    case "instagram": {
      const wb = p.week?.brands.find((b) => b.brand === them.brand);
      const fmt = wb?.bestFormat;
      const fmtWord = fmt === "reel" ? "reels" : fmt === "carousel" ? "carousels" : fmt === "image" ? "image posts" : "posts";
      return {
        title: x ? `${s} gets ${x} your Instagram likes + comments` : `${s} out-engages you on Instagram`,
        proofLabel: p.week && !p.week.empty ? `Likes + comments, ${p.week.thisWeek.label}` : "Est. weekly likes + comments",
        why: `${s}: ${them.label} vs your ${us.label}${wb ? ` from ${plural(wb.thisWeek.posts, "post")} (you: ${p.week.brands.find((b) => b.me)?.thisWeek.posts ?? 0})` : ""}.`,
        do: `Reverse-engineer ${poss(s)} top ${fmtWord} this week and brief two of yours in that format.`,
        outcome: "Your likes + comments per post on this screen next week, against your own median.",
      };
    }
    case "meta":
      return {
        title: x ? (metaLower(p, them.short) ? `${poss(s)} name is on ${x} your active Meta ads` : `${s} runs ${x} your active Meta ads`) : `${s} runs Meta ads, you run none`,
        proofLabel: metaLower(p, them.short) ? `Active Meta ads (${s}: keyword-search count, retailer ads included)` : "Active Meta ads",
        why: `${s}: ${them.label} vs your ${us.label}${metaLower(p, them.short) ? ", counted by keyword search, so retailer ads that name it are included" : ""}.`,
        do: `Open ${poss(s)} longest-running ads and test the two angles that run longest.`,
        outcome: "Your active Meta ad count on this screen next week, against theirs.",
      };
    case "gads": {
      const live = liveOf(p, them.brand);
      const mine = liveOf(p, us.brand);
      if (live != null && mine != null && live > mine)
        return {
          title: `${s} keeps ${live} Google ads live; you have ${mine}`,
          proofLabel: "Google ads live in the last 7 days",
          proofThem: String(live),
          proofUs: String(mine),
          why: `${s}: ${live} live in the last 7 days vs your ${mine} (Transparency Center sample). Ad counts in the sample: ${them.label} vs your ${us.label}.`,
          do: `Cover the Search and YouTube placements where ${s} shows up and you don't, and keep proven ads always on.`,
          outcome: "Live Google ads re-counted weekly in the Transparency Center.",
        };
      return {
        title: x ? `${s} shows ${x} your Google ads` : `${s} advertises on Google, you don't`,
        proofLabel: "Google ad creatives in sample",
        why: `${s}: ${them.label} vs your ${us.label} in the Transparency Center.`,
        do: `Cover the Search and YouTube placements where ${s} shows up and you don't.`,
        outcome: "Live Google ads re-counted weekly in the Transparency Center.",
      };
    }
    case "organic":
      return {
        title: `${s} holds more Google top-3 spots`,
        proofLabel: "Keywords in Google's top 3",
        why: `${s}: ${them.label} vs your ${us.label}.`,
        do: `Build or refresh a landing page for each keyword where ${s} ranks and you don't.`,
        outcome: "Top-3 ranks on the next page-one capture.",
      };
    case "branded":
      return {
        title: x ? `${x} more people search for ${s} by name` : `People search for ${s} by name, not you`,
        proofLabel: "Monthly branded searches",
        why: `${s}: ${them.label} vs your ${us.label} (Google Keyword Planner).`,
        do: `Pair always-on awareness with your product names so they become search terms, the way ${poss(s)} are.`,
        outcome: "Branded searches, re-checked monthly in Keyword Planner.",
      };
    case "ai":
      return {
        title: `AI assistants name ${s} more often`,
        proofLabel: "AI answers naming the brand",
        why: `${s}: ${them.label} vs your ${us.label}.`,
        do: `Publish clear, citable product facts on the questions where ${s} is named and you are not.`,
        outcome: "Answers naming you on the same questions, re-checked weekly.",
      };
    case "speed":
      return {
        title: `${poss(s)} site is faster on mobile`,
        proofLabel: "Mobile speed score",
        why: `${s} scores ${them.label} vs your ${us.label} on Google PageSpeed (mobile, lab).`,
        do: "Fix the top speed opportunities on your mobile home page first.",
        outcome: "A higher mobile speed score on the next lab run.",
      };
    default:
      return {
        title: `${s} has a bigger share of attention`,
        proofLabel: "Share of attention",
        why: `${s}: ${them.label} vs your ${us.label}.`,
        do: `Close the biggest channel gap with ${s} first.`,
        outcome: "A bigger share of the category's attention.",
      };
  }
}

function buildEdges(channels: VersusChannel[], ser: Ser[], p: VersusInputs, heroImg: string | null): VersusEdge[] {
  const live = channels.filter((c) => !c.empty && !RECORD_EXCLUDES.includes(c.k));
  const rivals = ser.filter((s) => !s.me);
  // Each rival's candidate edges: channels where it ranks above the client, scored by the gap as a share of the channel's best.
  const cands = rivals.map((s) => {
    const list = live
      .map((c) => {
        const them = c.cells.find((x) => x.brand === s.brand)!;
        const us = c.cells.find((x) => x.me)!;
        const max = Math.max(...c.cells.map((x) => x.v ?? 0));
        const better = them.rank != null && (us.rank == null || them.rank < us.rank);
        const score = better && max > 0 ? ((them.v ?? 0) - (us.v ?? 0)) / max : -1;
        return { c, them, us, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    return { s, list };
  });
  // Greedy: strongest rival first; a channel already used by another card counts half, so the cards cover different channels.
  const used = new Map<VersusChannelKey, number>();
  const pick = new Map<string, (typeof cands)[number]["list"][number] | null>();
  const order = [...cands].sort((a, b) => (b.list[0]?.score ?? 0) - (a.list[0]?.score ?? 0));
  for (const { s, list } of order) {
    let best: (typeof list)[number] | null = null;
    let bestScore = -1;
    for (const x of list) {
      const sc = x.score / 2 ** (used.get(x.c.k) ?? 0);
      if (sc > bestScore) {
        best = x;
        bestScore = sc;
      }
    }
    if (best) used.set(best.c.k, (used.get(best.c.k) ?? 0) + 1);
    pick.set(s.brand, best);
  }
  return rivals.map((s) => {
    const x = pick.get(s.brand) ?? null;
    if (!x) {
      const pic = pictureFor(p, s, "instagram", heroImg);
      return {
        ...s,
        channel: "attention" as const,
        title: `${s.short} is not ahead of you on the ${plural(live.length, "channel")} compared`,
        proof: { label: "Channels where they beat you", them: "0", us: `${live.length}` },
        img: pic.img,
        imgKind: pic.kind,
        text: pic.text,
        why: `${s.short} does not rank above you on any of the ${plural(live.length, "channel")} compared.`,
        do: `Keep watching ${poss(s.short)} new posts and ads each week.`,
        outcome: "A weekly check of their posts and ads on this screen.",
        screen: "comp" as const,
        screenLabel: EDGE_SCREEN_LABEL.comp,
      };
    }
    const copy = edgeCopy(x.c.k, x.them, x.us, p);
    const pic = pictureFor(p, s, x.c.k, heroImg);
    return {
      ...s,
      channel: x.c.k,
      title: copy.title,
      proof: { label: copy.proofLabel, them: copy.proofThem ?? x.them.label, us: copy.proofUs ?? x.us.label },
      img: pic.img,
      imgKind: pic.kind,
      text: pic.text,
      why: copy.why,
      do: copy.do,
      outcome: copy.outcome,
      screen: x.c.screen,
      screenLabel: EDGE_SCREEN_LABEL[x.c.screen],
    };
  });
}

// ---------------------------------------------------------------------------
// hero: this week's winner
// ---------------------------------------------------------------------------

function buildHero(p: VersusInputs, ser: Ser[]): VersusHero | null {
  const dom = p.week && !p.week.empty ? p.week.dominant : null;
  if (dom) {
    const s = ser.find((x) => x.brand === dom.brand);
    return {
      ...(s ?? dom),
      title: dom.title,
      body: dom.reason,
      stat: dom.stats[0] ?? { l: "Engagement", v: "" },
      img: dom.post?.img ?? null,
      text: dom.post?.text ?? "",
      screen: "content",
    };
  }
  const lead = p.attention && !p.attention.empty ? [...p.attention.blended].sort((a, b) => a.rank - b.rank)[0] : undefined;
  if (!lead) return null;
  const s = ser.find((x) => x.brand === lead.brand) ?? lead;
  const pic = pictureFor(p, s, "instagram");
  return {
    ...s,
    title: `${s.short} leads share of attention`,
    body: `${lead.label} of the category's attention across ads, search, Instagram and AI answers.`,
    stat: { l: "Share of attention", v: lead.label },
    img: pic.img,
    text: pic.text,
    screen: "comp",
  };
}

// ---------------------------------------------------------------------------

/** Share of the leader's value at or above which the client counts as close. */
export const CLOSE_SHARE = 0.75;

/** Adds who leads and where the client stands (lead / tied / close / behind) to a channel. */
function withStanding(c: VersusChannel, clientBrand: string): VersusChannel {
  if (c.empty) return { ...c, leaders: [], clientStatus: "none" };
  const leaders = c.cells.filter((x) => x.winner).map((x) => x.short);
  const me = c.cells.find((x) => x.brand === clientBrand);
  const top = c.cells.find((x) => x.winner);
  let clientStatus: NonNullable<VersusChannel["clientStatus"]> = "none";
  if (me && me.v != null && me.rank != null) {
    const st = winState(c, clientBrand);
    if (st === "win") clientStatus = "lead";
    else if (st === "tie") clientStatus = "tied";
    else clientStatus = top?.v != null && top.v > 0 && me.v >= top.v * CLOSE_SHARE ? "close" : "behind";
  }
  return { ...c, leaders, clientStatus };
}

export function buildVersus(ds: Dataset, parts: VersusInputs): VersusView {
  const ser = seriesOf(ds);
  const specs = [
    instagramSpec(parts),
    shareSpec(parts, "meta", "Meta ads", "ads"),
    gadsSpec(parts),
    organicSpec(parts),
    brandedSpec(parts),
    shareSpec(parts, "ai", "AI answers", "ai"),
    speedSpec(parts),
    attentionSpec(parts),
  ];
  const channels = specs.map((s) => channelOf(s, ser)).map((c) => withStanding(c, ser.find((s) => s.me)?.brand ?? ""));
  const counted = channels.filter((c) => !c.empty && !RECORD_EXCLUDES.includes(c.k));
  if (!counted.length) {
    return {
      empty: true,
      headline: { title: "", body: "" },
      channels,
      record: { wins: 0, losses: 0, channels: 0, winLabels: [], lossLabels: [] },
      overall: [],
      edges: [],
      hero: null,
      insights: [],
      actions: [],
      notes: [],
      source: "",
    };
  }

  const clientBrand = ser.find((s) => s.me)?.brand ?? "";
  const winC = counted.filter((c) => winState(c, clientBrand) === "win");
  const tieC = counted.filter((c) => winState(c, clientBrand) === "tie");
  const lossC = counted.filter((c) => c.clientRank !== 1);
  const record = {
    wins: winC.length,
    losses: lossC.length,
    channels: counted.length,
    winLabels: winC.map((c) => c.label),
    lossLabels: lossC.map((c) => c.label),
    ties: tieC.length,
    tieLabels: tieC.map((c) => c.label),
  };

  const stats = ser.map((s) => {
    const ranks = counted.map((c) => c.cells.find((x) => x.brand === s.brand)?.rank ?? null).filter((r): r is number => r != null);
    return {
      ...s,
      wins: counted.filter((c) => winState(c, s.brand) === "win").length,
      avgRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null,
    };
  });
  const sorted = [...stats].sort((a, b) => b.wins - a.wins || (a.avgRank ?? 99) - (b.avgRank ?? 99));
  const overall = sorted.map((s) => ({
    ...s,
    rank: 1 + sorted.filter((o) => o.wins > s.wins || (o.wins === s.wins && (o.avgRank ?? 99) < (s.avgRank ?? 99))).length,
  }));

  const hero = buildHero(parts, ser);
  const edges = buildEdges(channels, ser, parts, hero?.img ?? null);
  const att = channels.find((c) => c.k === "attention")!;
  const attLead = att.empty ? null : att.cells.filter((c) => c.winner).find((c) => !c.me) ?? att.cells.find((c) => c.winner) ?? null;
  const top = overall[0];
  const me = overall.find((o) => o.me)!;

  // Headline: who leads, and the client's record.
  const leadShort = attLead?.short ?? top.short;
  const heroShort = hero?.short ?? leadShort;
  const title =
    heroShort === leadShort || !hero
      ? `This week, ${leadShort} is winning attention.`
      : `${leadShort} leads attention. ${heroShort} won the week.`;
  const tieBit = record.ties ? ` Tied or within a thin margin on ${record.ties}${record.tieLabels.length ? ` (${listShort(record.tieLabels)})` : ""}.` : "";
  const body = `You win ${record.wins} of ${record.channels} channels by a clear margin${record.winLabels.length ? ` (${listShort(record.winLabels)})` : ""}.${tieBit} ${
    top.me ? "Most channels won." : `${top.short} wins the most: ${top.wins}.`
  }`;

  const insights: Insight[] = [];
  if (!top.me) insights.push({ h: `${top.short} wins ${plural(top.wins, "channel")}`, p: `Average rank ${top.avgRank ?? "n/a"} across ${plural(record.channels, "channel")}, vs your ${me.avgRank ?? "n/a"}.`, c: BAD });
  if (winC.length || tieC.length) {
    // a shared #1 or a thin margin is a tie, not a lead
    const sole = winC;
    const ties = tieC;
    const h = [sole.length ? `You lead on ${listShort(sole.map((c) => c.label))}` : "", ties.length ? `${sole.length ? "level" : "You are level"} on ${listShort(ties.map((c) => c.label))}` : ""].filter(Boolean).join("; ");
    insights.push({ h, p: "Protect these: they are where rivals have to catch up with you.", c: GOOD });
  }
  const worst = lossC
    .map((c) => {
      const lead = c.cells.find((x) => x.winner && !x.me);
      const mine = c.cells.find((x) => x.me);
      return { c, lead, ratio: lead?.v != null && mine?.v ? lead.v / mine.v : Infinity };
    })
    .filter((x) => x.lead)
    .sort((a, b) => b.ratio - a.ratio)[0];
  if (worst?.lead) insights.push({ h: `Biggest gap: ${worst.c.label}`, p: `${worst.lead.short} ${worst.lead.label} vs your ${worst.c.clientLabel}.`, c: WATCH });

  const actions: Action[] = edges
    .filter((e) => e.channel !== "attention")
    .slice(0, 3)
    .map((e) => ({ title: e.do, why: e.why, do: e.do, outcome: e.outcome, ...EDGE_LEVEL[e.channel] }));

  const notes = [
    ...specs.filter((s) => channels.find((c) => c.k === s.k && !c.empty)).map((s) => s.note).filter((x): x is string => !!x),
    `Ties share a rank. A #1 counts as a win only with a margin of ${Math.round(WIN_MARGIN.rel * 100)}%+ and ${WIN_MARGIN.abs}+ units over the next brand; otherwise it is a tie. Share of attention is not counted in the record because it blends the other channels.`,
  ];

  return {
    empty: false,
    headline: { title, body },
    channels,
    record,
    overall,
    edges,
    hero,
    insights,
    actions,
    notes,
    source: "Built from the Instagram, ads, search, AI and website views on this dashboard.",
  };
}
