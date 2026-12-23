import {
  SCREEN_TITLES,
  type ActionView,
  type Dashboard,
  type EvidenceView,
  type KpiView,
  type LeverageLevel,
  type Move,
  type SchbangTeam,
  type ScoreboardRow,
  type ScreenId,
  type ScreenView,
  type ShareProxy,
  type SourceTag,
  type StageKey,
  type StageView,
  type StandState,
  type SystemView,
  type VersusChannel,
  type VersusChannelKey,
} from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { byPriority, dedupeMoves, finish } from "./moves";
import { lostQuestionMove, possessive, slug, tabCandidates, times } from "./tabs";

/**
 * The system view: every stage screen opens with its answer, a KPI row and at
 * most 3 actions next to the evidence they rest on; the Overview shows the
 * shopper journey (discover, search, consider, buy), the biggest leak and the
 * first 3 actions, one per stage. docs/redesign/system-spec.md is the spec.
 *
 * Built only from the other computed views: no new numbers. Pure: no I/O, no
 * clock; brand names come from the views, which come from the dataset. The
 * tables below are keyed by screen, topic family or team, never by brand.
 */

export type ScreensInputs = Pick<
  Dashboard,
  | "board"
  | "versus"
  | "tabs"
  | "shelf"
  | "week"
  | "gads"
  | "kw"
  | "seo"
  | "site"
  | "eng"
  | "lost"
  | "aiN"
  | "aiDeep"
  | "inflRows"
  | "inflStats"
  | "goodFit"
  | "shared"
  | "reddit"
  | "client"
  | "attention"
  | "items"
> &
  Partial<Pick<Dashboard, "niches" | "kwTiers">>;

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

/** Journey stage of each screen: who creates the presence decides it (spec 2.2). */
export const STAGE_OF: Record<ScreenId, StageKey> = {
  content: "discover",
  ads: "discover",
  infl: "discover",
  seo: "search",
  ai: "search",
  web: "consider",
  comp: "consider",
  shelf: "buy",
};

export const STAGES: { key: StageKey; label: string; question: string; screens: ScreenId[] }[] = [
  { key: "discover", label: "Discover", question: "Have I seen this brand?", screens: ["content", "ads", "infl"] },
  { key: "search", label: "Search", question: "When I look, is it there?", screens: ["seo", "ai"] },
  { key: "consider", label: "Consider", question: "Why this one over that one?", screens: ["web", "comp"] },
  { key: "buy", label: "Buy", question: "Can I buy it here, now?", screens: ["shelf"] },
];

/** Which screen's primary KPI stands for the stage when states tie (the stage's own proxy first). */
const STAGE_KPI_ORDER: Record<StageKey, ScreenId[]> = {
  discover: ["ads", "content", "infl"],
  search: ["seo", "ai"],
  consider: ["comp", "web"],
  buy: ["shelf"],
};

/** One action, one home. First match wins: exact id, then the longest topic prefix, then Move.screen. */
export const HOME_BY_TOPIC: [prefix: string, screen: ScreenId][] = [
  ["proof:", "comp"],
  ["reddit:", "comp"],
  ["stock", "shelf"],
  ["shelf:", "shelf"],
  ["gads:", "ads"],
  ["meta:", "ads"],
  ["ig:", "content"],
  ["stories:", "content"],
  ["infl:", "infl"],
  ["kw:", "seo"],
  ["branded", "seo"],
  ["serp:", "seo"],
  ["ai:", "ai"],
  ["speed", "web"],
  ["web:", "web"],
];

/** The mechanism behind an action, one line, no numbers. Two-part family first, then the first part. */
export const WHY_BY_FAMILY: Record<string, string> = {
  stock: "A ranked listing nobody can buy sends the order to the next slot.",
  "gads:reenable": "Your longest-running ads are your proven ones; while they are off, rivals' ads fill those searches.",
  "gads:always-on": "Ads that keep running keep the brand in front of searchers between bursts.",
  "gads:hook": "The line a rival repeats in its ads is the claim searchers compare you on.",
  "ig:rival": "A rival's winning post shows what your shared audience responds to this week.",
  "ig:outlier": "One post far above its brand's median shows a creative worth testing, not a trend.",
  "infl:shared": "Creators who already post for you and a rival can be signed before the rival does.",
  "infl-paid-programme": "A disclosed programme gives you creator posts on a schedule you set.",
  meta: "Live ad variants are the voice we can count; fewer variants means fewer places you are seen.",
  gads: "Searches where rivals' ads show and yours don't go to them by default.",
  ig: "Formats that earn the most per post this week are the cheapest reach to copy.",
  stories: "Daily stories keep you in followers' first row between posts.",
  infl: "Plays follow the creator's audience; the category of creator decides who sees you.",
  kw: "A search with no brand page in the first results goes to retailers and publishers.",
  branded: "Searches for your name are the demand your other channels build.",
  ai: "Answer engines name the brands on the pages they cite.",
  proof: "A claim shoppers doubt and a rival proves pushes the choice to the rival.",
  reddit: "Threads are what shoppers read when they check a brand before buying.",
  shelf: "Shoppers buy from the first slots; a lower slot is seen by fewer of them.",
  speed: "A slow first screen loses shoppers before the product shows.",
  web: "Whatever blocks the first screen stands between the shopper and the product.",
};

/** Website fixes map by audit area. */
const WHY_BY_AREA: Record<string, string> = {
  schema: "Ratings, prices and FAQs in page code are what Google and AI read first.",
  ux: WHY_BY_FAMILY.web,
  onpage: WHY_BY_FAMILY.web,
  speed: WHY_BY_FAMILY.speed,
  tech: "Clean titles and headings tell Google what a page sells.",
};

/** Where the action happens, by the Schbang team that runs it. */
export const CHANNEL_BY_TEAM: Record<SchbangTeam, string> = {
  "Quick-commerce/Marketplace": "Marketplace and quick-commerce listings",
  "Performance marketing": "Google and Meta ads",
  SEO: "Google search pages",
  Social: "Instagram",
  "Tech/Web": "Your website",
  Influencer: "Creators",
  "AI search/GEO": "Pages AI assistants cite",
  Community: "Pack, product pages and Reddit",
};

/** Leverage by topic: exact topic or id, then two-part family, then first part. Default 12 (more of the same). */
export const LEVERAGE_BY_FAMILY: Record<string, LeverageLevel> = {
  "gads:reenable": 5,
  "gads:always-on": 5,
  "infl:shared": 5,
  "infl-paid-programme": 5,
  "reddit:freshness": 5,
  stock: 6,
  proof: 6,
  "reddit:response": 6,
  "reddit:listing-accuracy": 6,
  ai: 6,
  kw: 6,
  serp: 6,
  "shelf:ratings": 7,
  speed: 10,
};

const LEVERAGE_BY_AREA: Record<string, LeverageLevel> = { schema: 6, ux: 10, onpage: 10, tech: 10, speed: 10, offpage: 6 };

const LEVERAGE_LABEL: Record<LeverageLevel, ActionView["leverageLabel"]> = {
  5: "Rule",
  6: "Information",
  7: "Loop",
  10: "Structure",
  11: "Buffer",
  12: "More of the same",
};

/** How the measure is re-checked, by family. */
const CADENCE_BY_FAMILY: Record<string, string> = {
  stock: "Re-checked on the next shelf capture.",
  shelf: "Re-checked on the next shelf capture.",
  gads: "Re-counted on next week's refresh.",
  meta: "Re-counted on next week's refresh.",
  ig: "Compared on next week's refresh.",
  stories: "Compared on next week's refresh.",
  kw: "Re-checked on the next page-one capture.",
  branded: "Re-checked on the next page-one capture.",
  serp: "Re-checked on the next page-one capture.",
  ai: "Re-asked on the same questions next refresh.",
  proof: "Re-read monthly.",
  reddit: "Re-read monthly.",
  web: "Re-audited on the next site capture.",
  speed: "Re-audited on the next site capture.",
  infl: "Re-counted monthly.",
};

/** The family of a move without a topic, by its home screen. */
const FAMILY_BY_SCREEN: Record<ScreenId, string> = {
  content: "ig",
  ads: "gads",
  infl: "infl",
  seo: "kw",
  ai: "ai",
  web: "web",
  comp: "proof",
  shelf: "shelf",
};

/** The evidence block an action rests on, by topic prefix (first match wins). */
const EVIDENCE_BY_TOPIC: [prefix: string, id: string][] = [
  ["stock", "shelf.stock"],
  ["shelf:", "shelf.by-search"],
  ["gads:reenable", "ads.always-on"],
  ["gads:always-on", "ads.always-on"],
  ["meta:", "ads.meta-volume"],
  ["gads:hook", "ads.hooks"],
  ["gads:", "ads.sov"],
  ["ig:format:", "content.formats"],
  ["ig:", "content.winner"],
  ["stories:", "content.stories"],
  ["infl:shared", "infl.shared"],
  ["infl", "infl.categories"],
  ["kw:white-space", "seo.open"],
  ["kw:", "seo.missed"],
  ["branded", "seo.trend"],
  ["ai:engine", "ai.engines"],
  ["ai:", "ai.lost"],
  ["proof:", "comp.proof"],
  ["reddit:", "comp.reddit"],
  ["speed", "web.h2h"],
  ["web:schema", "web.schema"],
  ["web:", "web.first-screen"],
];

const MAX_ACTIONS = 3;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** An AI answer that names no brand at all (still open, but not lost to a rival). */
const NO_BRAND = /^no brand/i;
const MAX_KPIS = 4;
const MAX_EVIDENCE = 4;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function famOf(topic: string): { two: string; one: string } {
  const parts = topic.split(":");
  return { two: parts.slice(0, 2).join(":"), one: parts[0] };
}

function byFamily<T>(table: Record<string, T>, topic: string): T | undefined {
  const f = famOf(topic);
  return table[topic] ?? table[f.two] ?? table[f.one];
}

/** The display value at the head of a versus cell label: "754 active ads" -> "754", "367K/mo" -> "367K". */
function head(label: string): string {
  const m = /^\S+/.exec(label.trim());
  return (m ? m[0] : label).replace(/\/mo$/, "");
}

/** The first sentence of a line, ending with a full stop. */
export function firstSentence(s: string): string {
  const t = s.trim();
  const m = /^(.+?[.!?])(?=\s+[A-Z“"'(]|$)/.exec(t);
  const out = (m ? m[1] : t).trim();
  return /[.!?]$/.test(out) ? out : `${out}.`;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * The finding on an action card: the first sentence of the move's gap; two when
 * the first is a bare number, and cut at the first semicolon when it runs long.
 */
export function findingOf(gap: string): string {
  const one = firstSentence(gap);
  if (words(one) < 6) {
    const rest = gap.trim().slice(one.length).trim();
    return rest ? `${one} ${firstSentence(rest)}` : one;
  }
  if (words(one) > 25 && one.includes("; ")) return `${one.slice(0, one.indexOf("; "))}.`;
  return one;
}

function withoutParens(s: string): string {
  return s.replace(/\s*\([^)]*\)/g, "").trim();
}

function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

function joinAnd(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Ratio state on a higher-is-better measure: you lead at #1, close at 75%+ of the benchmark, else behind. */
function ratioState(you: number | null, them: number | null, higherIsBetter: boolean, youFirst: boolean): StandState {
  if (you == null || them == null) return "none";
  if (youFirst) return "lead";
  const r = higherIsBetter ? (them > 0 ? you / them : 1) : you > 0 ? them / you : 1;
  return r >= 0.75 ? "close" : "behind";
}

function isTied(k: KpiView): boolean {
  return k.themLabel === "Level with";
}

const STATE_SCORE: Record<StandState, number | null> = { lead: 1, close: 0, behind: -1, none: null };

function kpiScore(k: KpiView): number | null {
  return isTied(k) ? 1 : STATE_SCORE[k.state];
}

function ratioOf(k: KpiView): number {
  const y = k.youN ?? null;
  const t = k.themN ?? null;
  if (y == null || t == null) return 1;
  if (k.higherIsBetter) return t > 0 ? y / t : 1;
  return y > 0 ? t / y : 1;
}

function toneOf(s: StandState | undefined): ScreenView["tone"] {
  return s === "lead" ? "good" : s === "close" ? "warn" : s === "behind" ? "bad" : "neutral";
}

function channel(parts: ScreensInputs, k: VersusChannelKey): VersusChannel | null {
  const c = parts.versus.channels.find((x) => x.k === k);
  return c && !c.empty ? c : null;
}

/** A KPI from a versus channel: you vs the leader, or vs the next best when you lead. */
function kpiFromChannel(c: VersusChannel, id: string, label: string, opts: { gloss?: string; note?: string; fmt?: (label: string) => string } = {}): KpiView | null {
  const me = c.cells.find((x) => x.me);
  if (!me || me.v == null) return null;
  const fmt = opts.fmt ?? head;
  const rivals = c.cells.filter((x) => !x.me && x.v != null && x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  let them = rivals[0] ?? null;
  let themLabel: KpiView["themLabel"] = c.higherIsBetter ? "Leader" : "Best rival";
  let state: StandState;
  if (c.clientRank === 1) {
    const tied = rivals.filter((x) => x.rank === 1);
    if (tied.length) {
      them = tied[0];
      themLabel = "Level with";
      state = "close";
    } else {
      themLabel = "Next best";
      state = "lead";
    }
  } else {
    state = c.clientStatus === "close" || c.clientStatus === "tied" ? "close" : c.clientStatus === "lead" ? "lead" : c.clientStatus === "none" ? "none" : "behind";
  }
  const note = opts.note ?? (c.cells.find((x) => x.note)?.note ? "Unusual posts left out" : undefined);
  return {
    id,
    label,
    ...(opts.gloss ? { gloss: opts.gloss } : {}),
    you: fmt(me.label),
    them: them ? fmt(them.label) : null,
    themName: them?.short ?? null,
    themLabel: them ? themLabel : null,
    state: them ? state : "none",
    higherIsBetter: c.higherIsBetter,
    source: c.source,
    ...(note ? { note } : {}),
    youN: me.v,
    themN: them?.v ?? null,
  };
}

/** A KPI from a share proxy (share of search, of AI mentions, of shelf). */
function kpiFromShare(p: ShareProxy, id: string, label: string, opts: { gloss?: string; note?: string } = {}): KpiView | null {
  if (p.empty) return null;
  const me = p.cells.find((c) => c.me);
  if (!me) return null;
  const rivals = p.cells.filter((c) => !c.me).sort((a, b) => b.share - a.share);
  const top = rivals[0] ?? null;
  const lead = me.rank === 1 && (!top || top.share < me.share);
  const tied = me.rank === 1 && !!top && top.share === me.share;
  return {
    id,
    label,
    ...(opts.gloss ? { gloss: opts.gloss } : {}),
    you: me.label,
    them: top?.label ?? null,
    themName: top?.short ?? null,
    themLabel: top ? (tied ? "Level with" : lead ? "Next best" : "Leader") : null,
    state: !top ? "none" : tied ? "close" : ratioState(me.share, top.share, true, lead),
    higherIsBetter: true,
    source: p.source,
    ...(opts.note ? { note: opts.note } : {}),
    youN: me.share,
    themN: top?.share ?? null,
  };
}

/** A KPI from two raw numbers (higher is better unless told). */
function kpiPair(
  id: string,
  label: string,
  you: { n: number | null; s: string },
  them: { n: number | null; s: string; name: string } | null,
  opts: { higherIsBetter?: boolean; gloss?: string; note?: string; source?: SourceTag } = {},
): KpiView {
  const hib = opts.higherIsBetter ?? true;
  const youFirst = them?.n != null && you.n != null && (hib ? you.n > them.n : you.n < them.n);
  const tied = them?.n != null && you.n != null && you.n === them.n;
  return {
    id,
    label,
    ...(opts.gloss ? { gloss: opts.gloss } : {}),
    you: you.s,
    them: them ? them.s : null,
    themName: them ? them.name : null,
    themLabel: them ? (tied ? "Level with" : youFirst ? "Next best" : hib ? "Leader" : "Best rival") : null,
    state: them ? (tied ? "close" : ratioState(you.n, them.n, hib, youFirst)) : "none",
    higherIsBetter: hib,
    source: opts.source ?? "measured",
    ...(opts.note ? { note: opts.note } : {}),
    youN: you.n,
    themN: them?.n ?? null,
  };
}

/** A KPI with no rival benchmark (grey state unless told). */
function kpiSolo(id: string, label: string, you: string, opts: { state?: StandState; note?: string; gloss?: string; youN?: number | null; higherIsBetter?: boolean; source?: SourceTag } = {}): KpiView {
  return {
    id,
    label,
    ...(opts.gloss ? { gloss: opts.gloss } : {}),
    you,
    them: null,
    themName: null,
    themLabel: null,
    state: opts.state ?? "none",
    higherIsBetter: opts.higherIsBetter ?? true,
    source: opts.source ?? "measured",
    ...(opts.note ? { note: opts.note } : {}),
    youN: opts.youN ?? null,
    themN: null,
  };
}

/** "Name: 37" -> { name, v }. */
function splitNamed(s: string): { name: string; v: string } | null {
  const m = /^(.+?):\s*(.+)$/.exec(s.trim());
  return m ? { name: m[1].trim(), v: m[2].trim() } : null;
}

function numOf(s: string): number | null {
  const m = /-?[\d.,]+/.exec(s.replace(/−/g, "-"));
  if (!m) return null;
  let v = parseFloat(m[0].replace(/,/g, ""));
  const tail = s.slice(m.index + m[0].length).trim().charAt(0).toUpperCase();
  if (tail === "K") v *= 1e3;
  else if (tail === "M") v *= 1e6;
  return Number.isFinite(v) ? v : null;
}

/** Evidence block, dropped when its claim is empty. */
function ev(id: string, claim: string, source: string): EvidenceView | null {
  return claim ? { id, claim, source } : null;
}

// ---------------------------------------------------------------------------
// Per screen: answer, KPIs, evidence, More detail
// ---------------------------------------------------------------------------

interface ScreenDraft {
  answer: string;
  kpis: (KpiView | null)[];
  evidence: (EvidenceView | null)[];
  more: string[];
  source: string;
  /** Actions that overlap a stronger one on the same screen: kept, but ranked after the rest. */
  demote?: (a: ActionView) => boolean;
  /** A wording pass over this screen's actions: same numbers, clearer words. */
  refine?: (a: ActionView) => ActionView;
}

function contentDraft(parts: ScreensInputs): ScreenDraft | null {
  const w = parts.week;
  const ig = channel(parts, "instagram");
  if (w.empty && !ig) return null;
  const me = w.brands.find((b) => b.me);
  const engOf = (b: (typeof w.brands)[number]) => b.thisWeek.engClean ?? b.thisWeek.eng;
  const total = w.brands.reduce((s, b) => s + engOf(b), 0);
  const shareOf = (eng: number) => (total > 0 ? Math.round((eng / total) * 100) : 0);
  const ranked = [...w.brands].sort((a, b) => engOf(b) - engOf(a));
  const top = ranked[0];
  const myShare = me ? shareOf(engOf(me)) : null;
  const topShare = top ? shareOf(engOf(top)) : null;
  const posts = (n: number) => `${n} ${n === 1 ? "post" : "posts"}`;
  let answer = ig ? `${ig.label}: you have ${head(ig.cells.find((x) => x.me)?.label ?? "")} likes + comments.` : w.headline.title;
  if (me && top && total > 0) {
    answer =
      top === me
        ? `You took ${myShare}% of Instagram engagement this week with ${posts(me.thisWeek.posts)}, #1 of ${w.brands.length}.`
        : `${top.short} took ${topShare}% of Instagram engagement this week with ${posts(top.thisWeek.posts)}; you took ${myShare}% with ${me.thisWeek.posts}, #${me.rank} of ${w.brands.length}.`;
  }
  const fmtAct = w.actions.find((a) => a.topic?.startsWith("ig:format:") && a.proof);
  const kpis: (KpiView | null)[] = [
    ig ? kpiFromChannel(ig, "content.eng", "Likes + comments this week") : null,
    me && top && total > 0
      ? kpiPair(
          "content.share",
          "Share of engagement",
          { n: myShare, s: `${myShare}%` },
          top === me ? (ranked[1] ? { n: shareOf(engOf(ranked[1])), s: `${shareOf(engOf(ranked[1]))}%`, name: ranked[1].short } : null) : { n: topShare, s: `${topShare}%`, name: top.short },
          { gloss: "Your share of the likes + comments on the 5 brands' own posts this week" },
        )
      : null,
    fmtAct?.proof
      ? kpiPair(
          "content.format",
          withoutParens(fmtAct.proof.label).replace(/\s+\d.*$/, "") + " this week",
          { n: numOf(fmtAct.proof.us), s: fmtAct.proof.us },
          { n: numOf(fmtAct.proof.them), s: fmtAct.proof.them, name: fmtAct.proof.leader },
        )
      : null,
    me ? kpiSolo("content.wow", "Engagement vs last week", me.wowLabel.eng, { note: `Your likes + comments, ${w.thisWeek.label} vs ${w.lastWeek.label}` }) : null,
  ];
  const dom = w.dominant;
  const domShare = dom?.stats.find((x) => /share/i.test(x.l))?.v;
  const domPosts = dom?.stats.find((x) => /own posts/i.test(x.l))?.v;
  const lead = w.formats.find((f) => !f.me && f.winner);
  const leadCell = lead?.cells.find((x) => x.k === lead.winner);
  // The format the action names (its topic ends in the format key), so the claim and the action agree.
  const fmtLabel = w.formatTotals.find((f) => fmtAct?.topic === `ig:format:${f.k}`)?.label;
  const st = w.stories.empty ? null : w.stories;
  const stMe = st?.brands.find((b) => b.me);
  const stTop = st ? [...st.brands].sort((a, b) => b.n - a.n)[0] : undefined;
  const evidence = [
    dom && domShare
      ? ev(
          "content.winner",
          dom.me
            ? `You took ${domShare} of the week's engagement${domPosts ? ` with ${domPosts === "1" ? "one post" : `${domPosts} posts`}` : ""}.`
            : `${dom.short} took ${domShare} of the week's engagement${domPosts ? ` with ${domPosts === "1" ? "one post" : `${domPosts} posts`}` : ""}.`,
          w.source,
        )
      : null,
    fmtAct?.proof && (fmtLabel ?? leadCell?.label)
      ? ev(
          "content.formats",
          `${fmtLabel ?? leadCell?.label} earned the most per typical post this week; you posted ${fmtAct.proof.us}, ${fmtAct.proof.leader} ${fmtAct.proof.them}.`,
          w.source,
        )
      : null,
    stMe && stTop && stTop !== stMe
      ? ev("content.stories", `${stTop.short} had ${stTop.n} stories live at capture; you had ${stMe.n}.`, st!.capturedLabel)
      : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: [
      "Every post this week, brand by brand",
      "Median reel plays by brand",
      "What content works, comment pulse and posting days",
      "Every post, with filters",
      "Your top posts vs your median",
    ],
    source: w.source,
    // Studying one outlier post overlaps the reply to the week's winning post (same lever: copy one rival
    // post), so it ranks after the format and stories actions and shows only when they are missing.
    demote: (a) => !!a.topic?.startsWith("ig:outlier:"),
  };
}

function adsDraft(parts: ScreensInputs): ScreenDraft | null {
  const meta = channel(parts, "meta");
  const gch = channel(parts, "gads");
  if (!meta && !gch && parts.gads.empty) return null;
  const sv = parts.board.marketShare.sovVsSos;
  const svMe = sv.find((x) => x.me);
  const svTop = [...sv].filter((x) => !x.me).sort((a, b) => b.sov - a.sov)[0];
  const stat = (re: RegExp) => (parts.gads.empty ? undefined : parts.gads.stats.find((x) => re.test(x.l)));
  const live = stat(/^live/i);
  const always = stat(/always-on/i);
  const liveRival = live ? splitNamed(live.s) : null;
  const alwaysRival = always ? splitNamed(always.s) : null;
  const metaMe = meta?.cells.find((x) => x.me);
  const metaTop = meta && meta.clientRank !== 1 ? meta.cells.find((x) => x.rank === 1 && !x.me) : undefined;
  const x = metaTop && metaMe ? times(metaTop.v, metaMe.v) : "";
  const reenable = parts.board.moves.find((m) => m.topic === "gads:reenable");
  // "10 ads that ran 90+ days stopped (last on 2 Dec 2026); ..." -> 10 and "2 Dec 2026", read from the move.
  const reGap = reenable ? firstSentence(reenable.gap) : "";
  const stoppedN = /^(\d[\d,]*)\s/.exec(reGap)?.[1] ?? "";
  const lastStop = /\(last on ([^)]+)\)/.exec(reGap)?.[1] ?? "";
  const parts1: string[] = [];
  if (metaTop && metaMe) parts1.push(`${possessive(metaTop.short)} name is on ${x || "more than"} your active Meta ads (${head(metaTop.label)} vs ${head(metaMe.label)})`);
  else if (metaMe) parts1.push(`You lead active Meta ads with ${head(metaMe.label)}`);
  if (live && liveRival)
    parts1.push(
      stoppedN
        ? `${stoppedN} proven Google ads are off: ${live.v} live vs ${possessive(liveRival.name)} ${liveRival.v}`
        : `you have ${live.v} Google ads live vs ${possessive(liveRival.name)} ${liveRival.v}`,
    );
  const answer = parts1.length ? `${parts1.join(", and ")}.` : parts.gads.headline.title;
  const kpis: (KpiView | null)[] = [
    svMe && svTop
      ? kpiPair("ads.sov", "Share of voice", { n: svMe.sov, s: `${svMe.sov}%` }, { n: svTop.sov, s: `${svTop.sov}%`, name: svTop.short }, {
          gloss: "Your share of the ads and posts counted this week; counts, not spend",
          note: "Counts, not spend",
        })
      : null,
    meta ? kpiFromChannel(meta, "ads.meta", "Active Meta ads", { note: "Rivals counted by keyword search, retailer ads included" }) : null,
    live
      ? kpiPair(
          "ads.google-live",
          "Google ads live, last 7 days",
          { n: numOf(live.v), s: live.v },
          liveRival ? { n: numOf(liveRival.v), s: liveRival.v, name: liveRival.name } : null,
        )
      : null,
    always
      ? kpiPair(
          "ads.always-on",
          "Always-on Google ads",
          { n: numOf(always.v), s: always.v },
          alwaysRival ? { n: numOf(alwaysRival.v), s: alwaysRival.v, name: alwaysRival.name } : null,
          { gloss: "Ads that have run 90 days or more", note: "Sample capped at 30 per platform" },
        )
      : null,
  ];
  const ownAds = parts.items.filter((i) => i.src === "meta" && i.brand === parts.client.name && (i.days ?? 0) > 0).sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
  // The hook the client trails on in Google copy (the "Add <hook>" action), if any.
  const hookAct = parts.gads.empty ? undefined : parts.gads.actions.find((a) => a.topic?.startsWith("gads:hook:") && !!a.proof && Number.parseFloat(a.proof.them) > Number.parseFloat(a.proof.us));
  const hook = hookAct ? parts.gads.themes.find((t) => `gads:hook:${t.k}` === hookAct.topic) : undefined;
  const hookMe = hook?.byBrand.find((b) => b.me);
  const hookTop = hook?.byBrand.filter((b) => !b.me).sort((a, b) => b.pct - a.pct)[0];
  const evidence = [
    svMe && svTop
      ? ev(
          "ads.sov",
          `You hold ${svMe.sos}% of brand searches on ${svMe.sov}% of the voice; ${svTop.short} has ${svTop.sov}% of the voice on ${svTop.sos}%.`,
          `${firstSentence(parts.board.marketShare.sovBasis)} Counts, not spend.`,
        )
      : null,
    reenable && stoppedN && alwaysRival
      ? ev("ads.always-on", `${alwaysRival.name} keeps ${alwaysRival.v} Google ads running 90+ days; your ${stoppedN} proven ads stopped${lastStop ? `, the last on ${lastStop}` : ""}.`, parts.gads.source)
      : reenable
        ? ev("ads.always-on", firstSentence(reenable.gap), parts.gads.source)
        : always
          ? ev("ads.always-on", `You have ${always.v} always-on Google ads; ${always.s}.`, parts.gads.source)
          : null,
    metaTop && metaMe && x
      ? ev("ads.meta-volume", `${possessive(metaTop.short)} name is on ${x} your active Meta ads: ${head(metaTop.label)} vs ${head(metaMe.label)}.`, "Meta Ad Library; rivals counted by keyword search, retailer ads included")
      : null,
    hook && hookMe && hookTop
      ? ev("ads.hooks", `${hookTop.short} puts “${hook.label}” in ${hookTop.pct}% of its Google ads; you use it in ${hookMe.pct}%.`, `${parts.gads.source}; share of ads with copy`)
      : null,
    ownAds.length ? ev("ads.proven", `Your oldest ads are your proof: the longest has run ${ownAds[0].days} days.`, "Meta Ad Library") : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: [
      "How each brand advertises on Meta",
      "What each brand runs, hook by hook",
      "Every Meta ad, longest running first",
      "Where Meta ads send people",
      "Google ads by platform, format and age",
      "Offers and hooks in Google ad copy",
      "Google creatives",
    ],
    source: [parts.gads.empty ? "" : parts.gads.source, "Meta Ad Library"].filter(Boolean).join("; "),
  };
}

function inflDraft(parts: ScreensInputs): ScreenDraft | null {
  const rows = parts.inflRows;
  if (!rows.length) return null;
  const me = rows.find((r) => r.brand === parts.client.name) ?? null;
  const byPlays = [...rows].sort((a, b) => b.playsN - a.playsN);
  const top = byPlays.find((r) => r !== me) ?? null;
  const lead = me && byPlays[0] === me;
  const x = me && top && !lead ? times(top.playsN, me.playsN) : "";
  const answer =
    me && top && !lead
      ? `${possessive(top.short)} creator tags earn ${x || "more than"} your plays (${top.plays} vs ${me.plays})${top.topCat && top.topCat !== me.topCat ? `, mostly from ${top.topCat.toLowerCase()} creators; yours come from ${me.topCat.toLowerCase()}` : ""}.`
      : me
        ? `Your creator tags earn the most plays: ${me.plays}, #1 of ${rows.length}.`
        : `${parts.inflStats.creators} creators tagged the brands tracked.`;
  const paidTop = [...rows].filter((r) => r !== me).sort((a, b) => b.paid - a.paid)[0];
  const mineShared = parts.shared.filter((c) => c.tagsClient);
  const fit = parts.goodFit.empty ? 0 : parts.goodFit.prospects.filter((p) => !p.alsoSeen).length;
  const niche = parts.niches && !parts.niches.empty ? parts.niches.niches[0] : undefined;
  const perBrand = Math.round(parts.inflStats.posts / rows.length);
  const sample = perBrand > 0 ? `latest ~${perBrand} tagged posts per brand` : "latest tagged posts per brand";
  const shortOf = new Map(rows.map((r) => [r.brand, r.short]));
  const sharedRivals = [...new Set(mineShared.flatMap((c) => c.brandList.filter((b) => b !== parts.client.name)))].map((b) => shortOf.get(b) ?? b);
  const kpis: (KpiView | null)[] = [
    me && top
      ? kpiPair("infl.plays", "Plays on tagged posts", { n: me.playsN, s: me.plays }, { n: top.playsN, s: top.plays, name: top.short }, { note: sample.charAt(0).toUpperCase() + sample.slice(1) })
      : null,
    me && paidTop ? kpiPair("infl.paid", "Tagged posts disclosed as paid", { n: me.paid, s: String(me.paid) }, { n: paidTop.paid, s: String(paidTop.paid), name: paidTop.short }) : null,
    kpiSolo("infl.shared", "Creators shared with a rival", String(mineShared.length), { note: "Creators who tag you and a rival", youN: mineShared.length }),
  ];
  const evidence = [
    me && top && top.topCat
      ? ev(
          "infl.categories",
          `${possessive(top.short)} tags come from ${top.topCat.toLowerCase()} creators (${top.topCatN} of ${top.n}); yours from ${me.topCat.toLowerCase()} (${me.topCatN} of ${me.n}).`,
          `Instagram tagged posts, ${sample}`,
        )
      : null,
    mineShared.length && sharedRivals.length
      ? ev(
          "infl.shared",
          `${mineShared.length} ${mineShared.length === 1 ? "creator already posts" : "creators already post"} for you and ${joinAnd(sharedRivals)}.`,
          `Instagram tagged posts, ${sample}`,
        )
      : null,
    fit ? ev("infl.goodfit", `${fit} good-fit creators post in your category but not for you.`, parts.goodFit.source) : null,
    niche
      ? ev(
          "infl.niches",
          `${niche.label} rank first by opportunity: ${niche.creators} creators, ${niche.clientN === 0 ? "none tag you yet" : `${niche.clientN} tag you`}.`,
          parts.niches?.pool ? `Creator profiles and tagged posts, ${parts.niches.pool} creators` : "Creator profiles and tagged posts",
        )
      : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: [
      "Every creator, with filters",
      "Every brand's creator numbers",
      "Creators who post for a rival, not you",
      "Every good-fit creator, with filters and a shortlist",
      "The other niches and how they are scored",
      "What the creator data says",
    ],
    source: `Instagram tagged posts and creator profiles, ${sample}`,
  };
}

function seoDraft(parts: ScreensInputs): ScreenDraft | null {
  const sos = parts.board.marketShare.shareOfSearch;
  const branded = channel(parts, "branded");
  const organic = channel(parts, "organic");
  if (sos.empty && !branded && !organic && parts.kw.empty) return null;
  const kSos = kpiFromShare(sos, "seo.sos", "Share of search", { gloss: "Your share of Google searches for the 5 tracked brands' names" });
  const tr = parts.board.marketShare.sosTrend;
  const slipped = tr.peak != null && tr.latest != null && tr.latest < tr.peak && tr.peakMonth;
  const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;
  let answer = parts.tabs.seo?.headline ?? "";
  if (kSos && kSos.themName) {
    const trend = [
      tr.clientChange != null && tr.clientChange > 0 ? `you gained ${tr.clientChangeLabel.replace(/^\+/, "")} in a year` : tr.clientChange != null && tr.clientChange < 0 ? `you lost ${tr.clientChangeLabel.replace(/^[−-]/, "")} in a year` : "",
      slipped ? `slipped from ${tr.peak}% to ${tr.latest}% since ${monthName(tr.peakMonth!)}` : "",
    ].filter(Boolean);
    const lead = kSos.state === "lead" ? `You lead share of search at ${kSos.you} vs ${possessive(kSos.themName)} ${kSos.them}` : `${kSos.themName} leads share of search at ${kSos.them} vs your ${kSos.you}`;
    answer = `${lead}${trend.length ? `; ${trend.join(" but ")}` : ""}.`;
  }
  const dc = parts.board.demandCapture;
  const kpis: (KpiView | null)[] = [
    kSos,
    branded ? kpiFromChannel(branded, "seo.branded", "Brand searches a month") : null,
    !dc.empty && dc.best
      ? kpiPair(
          "seo.reach",
          "Category searches reached",
          { n: dc.clientReachShare, s: `${dc.clientReachShare}%` },
          { n: dc.best.share, s: `${dc.best.share}%`, name: dc.best.short },
          { source: "estimate", note: "Estimate: benchmark click-through" },
        )
      : null,
    organic
      ? kpiFromChannel(organic, "seo.top3", "Main keywords in Google's top 3", {
          fmt: (l) => {
            const m = /^(\d+)\/(\d+)/.exec(l);
            return m ? `${m[1]} of ${m[2]}` : head(l);
          },
          gloss: "Top 3: the first three results, the ones a shopper sees without scrolling",
        })
      : null,
  ];
  const ws = parts.board.whiteSpace;
  const defend = (parts.board.strengths ?? []).filter((f) => f.screen === "seo");
  // The keyword universe in five tiers. It lists the searches you are not on page one for, tier by tier, so it
  // replaces the missed-searches block and carries the keyword and branded actions.
  const kt = parts.kwTiers && !parts.kwTiers.empty ? parts.kwTiers : null;
  const tiersClaim = kt
    ? kt.client.measured && kt.rivals.measured
      ? `Your brand gets ${kt.client.volumeLabel} searches a month; the ${kt.rivals.n} rivals' brands get ${kt.rivals.volumeLabel}.`
      : kt.client.measured
        ? `Your brand gets ${kt.client.volumeLabel} searches a month; rivals' brand searches are not measured yet.`
        : `${kt.measured} of ${kt.total} keywords are measured; your brand searches are not measured yet.`
    : "";
  const evidence = [
    kt ? ev("seo.tiers", tiersClaim, kt.source) : null,
    !sos.empty && tr.months.length
      ? ev(
          "seo.trend",
          slipped
            ? `Your share of search ${tr.clientChange != null && tr.clientChange >= 0 ? `rose ${tr.clientChangeLabel.replace(/^\+/, "")}` : `fell ${tr.clientChangeLabel.replace(/^[−-]/, "")}`} in a year, then slipped from ${tr.peak}% to ${tr.latest}% since ${monthName(tr.peakMonth!)}.`
            : `Your share of search changed ${tr.clientChangeLabel} in a year.`,
          parts.kw.source,
        )
      : null,
    !kt && !dc.empty && dc.missed.length
      ? ev(
          "seo.missed",
          `${dc.missed.length} big searches land on page-one spots you don't hold; “${dc.missed[0].keyword}” alone is ${dc.missed[0].volumeLabel} a month.`,
          "Google page one and Keyword Planner",
        )
      : null,
    ws && ws.keywords.length ? ev("seo.open", `${ws.keywords.length} searches (${ws.volumeLabel} a month) have no brand in Google's top 3.`, ws.rule) : null,
    defend.length
      ? ev(
          "seo.defend",
          defend.slice(0, 2).map((f) => f.h).join("; ") + ".",
          [...new Set(defend.slice(0, 2).map((f) => f.source))].join("; "),
        )
      : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: seoMore(parts),
    source: parts.kw.empty ? "Google page one" : parts.kw.source,
    // A rising-demand idea proves growth, not a rival's lead: it ranks after the actions that answer a rival.
    demote: (a) => !!a.topic?.startsWith("kw:") && /^[+−-]\d/.test(a.proof.themName),
    refine: (a) => (kt && (a.evidenceId === "seo.missed" || a.topic === "branded") ? { ...a, evidenceId: "seo.tiers" } : a),
  };
}

/** What sits in the SEO screen's More detail, in display order; a part with no data is left out. */
function seoMore(parts: ScreensInputs): string[] {
  const s = parts.seo;
  const live = !!s && !s.empty;
  const rk = live ? s.ranking : undefined;
  return [
    !parts.kw.empty ? "Search demand, keyword by keyword" : "",
    rk && rk.queries.length ? "Who ranks for your category, and why" : "",
    rk && rk.leaders.length ? "How the tracked brands rank" : "",
    rk && rk.sites.length ? "Sites that hold page one" : "",
    live && s.keywords.length ? "Where each brand shows up" : "",
    rk && rk.clusters.length ? "How to break in" : "",
    live && s.breakouts.length ? "Breakout and rising searches" : "",
    live && s.trends.length ? "Where search is hottest" : "",
    live && s.brandInterest ? "Brand search interest" : "",
    live && s.paa.length ? "Content ideas" : "",
    !parts.kw.empty || live ? "How these numbers are made" : "",
  ].filter(Boolean);
}

function aiDraft(parts: ScreensInputs): ScreenDraft | null {
  const c = channel(parts, "ai");
  if (!c) return null;
  const n = parts.aiN;
  const kAns = kpiFromChannel(c, "ai.answers", "AI answers naming you", { fmt: (l) => (n ? `${head(l)} of ${n}` : head(l)) });
  // The rival's count alone ("12"): the tile reads "15 of 24", next best "Whole Truth 12".
  if (kAns && kAns.them && n) kAns.them = head(kAns.them.replace(/ of \d+$/, ""));
  const engines = parts.eng.filter((e) => e.of > 0);
  const weak = [...engines].sort((a, b) => a.pct - b.pct || a.first - b.first)[0];
  const tied = weak ? engines.filter((e) => e.pct === weak.pct) : [];
  const roster = parts.client.roster ?? [];
  const shortOf = (id: string) => roster.find((r) => r.id === id)?.short ?? "";
  const deep = weak ? parts.aiDeep.engines.find((e) => e.label === weak.name) : undefined;
  const clientId = roster.find((r) => r.isClient)?.id;
  const deepTop = deep?.board.filter((b) => b.brandId !== clientId).sort((a, b) => b.n - a.n)[0];
  let answer = parts.tabs.ai?.headline ?? "";
  if (kAns) {
    const themBare = kAns.them ?? "";
    const weakBit = weak && tied.length && weak.pct < 100 ? `${joinAnd(tied.map((e) => e.name))} ${tied.length > 1 ? "name" : "names"} you in only ${weak.hits} of ${weak.of}${tied.length > 1 ? " each" : ""}` : "";
    answer =
      kAns.state === "lead" && kAns.themName
        ? `You lead AI answers, ${kAns.you} vs ${possessive(kAns.themName)} ${themBare}${weakBit ? `, but ${weakBit}` : ""}.`
        : kAns.themName
          ? `${kAns.themName} leads AI answers with ${themBare} vs your ${kAns.you}${weakBit ? `; ${weakBit}` : ""}.`
          : `AI names you in ${kAns.you} answers.`;
  }
  const kpis: (KpiView | null)[] = [
    kAns ? { ...kAns, gloss: "Answers that name you, out of every answer we captured" } : null,
    kpiFromShare(parts.board.marketShare.shareOfAI, "ai.share", "Share of AI mentions", { gloss: "Your share of the brand mentions in AI answers" }),
    weak
      ? kpiPair(
          "ai.weakest",
          `${weak.name} answers naming you`,
          { n: weak.hits, s: `${weak.hits} of ${weak.of}` },
          deepTop ? { n: deepTop.n, s: String(deepTop.n), name: shortOf(deepTop.brandId) } : null,
          { gloss: "Your weakest engine, against the brand it names most" },
        )
      : null,
    kpiSolo("ai.lost", "Questions AI answers without you", String(parts.lost.length), { state: parts.lost.length > 0 ? "behind" : "lead", gloss: "Shopper questions where at least one engine leaves you out", youN: parts.lost.length, higherIsBetter: false }),
  ];
  const strong = [...engines].sort((a, b) => b.pct - a.pct)[0];
  const lostSorted = [...parts.lost].sort((a, b) => Number(b.n) - Number(a.n));
  const missedByAll = engines.length ? lostSorted.filter((l) => Number(l.n) === engines.length).length : 0;
  const deepEngines = parts.aiDeep.engines.filter((e) => e.of > 0);
  const ownCited = deepEngines.reduce((s, e) => s + e.cited, 0);
  const ownOf = deepEngines.reduce((s, e) => s + e.of, 0);
  const domains = deepEngines.flatMap((e) => e.domains).length;
  const evidence = [
    strong && weak && strong !== weak
      ? ev(
          "ai.engines",
          `${strong.name} names you in ${strong.hits} of ${strong.of} answers; ${joinAnd(tied.map((e) => e.name))} in ${weak.hits} of ${weak.of}.`,
          "AI answers to the same shopper questions on each engine",
        )
      : null,
    lostSorted.length
      ? ev(
          "ai.lost",
          missedByAll
            ? `AI answers ${lostSorted.length} shopper questions without you; ${missedByAll === 1 ? "1 is" : `${missedByAll} are`} missed by all ${engines.length} engines.`
            : `AI answers ${lostSorted.length} shopper questions without you; the worst is missed by ${lostSorted[0].n} of ${engines.length} engines.`,
          "AI answers to shopper questions, with the brands named instead",
        )
      : null,
    domains
      ? ev(
          "ai.sources",
          ownOf ? `AI cites your own site in ${ownCited} of ${ownOf} answers; win mentions on the sites it cites most.` : "Win mentions on the sites AI cites most in your category.",
          "Links cited in the captured AI answers",
        )
      : null,
  ];
  const nEngines = engines.length;
  // A lost-question move counts answers that miss you; say it in those words, with the engines asked.
  const ofWords = (x: string) => x.replace(/^(\d+)\/(\d+)$/, "$1 of $2");
  const refine = (a: ActionView): ActionView => {
    if (a.topic?.startsWith("ai:engine:")) {
      const name = a.topic.slice("ai:engine:".length);
      if (!a.proof.you) return a;
      return {
        ...a,
        proof: { ...a.proof, label: "Answers naming you, by engine", you: ofWords(a.proof.you), them: ofWords(a.proof.them) },
        measure: `${name} answers naming you: ${ofWords(a.proof.you)} today. ${CADENCE_BY_FAMILY.ai}`,
      };
    }
    if (!a.topic?.startsWith("ai:lost:")) return a;
    const missed = a.proof.them;
    const m = Number(missed);
    if (!missed || !Number.isFinite(m) || !nEngines) return a;
    return {
      ...a,
      proof: { label: `This question, on the ${nEngines} engines asked`, youLabel: "Name you", you: `${Math.max(nEngines - m, 0)} of ${nEngines}`, themName: "Leave you out", them: `${m} of ${nEngines}` },
      measure: `Engines that leave you out on this question: ${missed} today. ${CADENCE_BY_FAMILY.ai}`,
    };
  };
  return {
    answer,
    kpis,
    evidence,
    more: [
      "Question by question",
      ...(parts.aiDeep.answers.length ? ["See the answers"] : []),
      "Answers naming each brand",
      "Brands AI recommends that you don't track",
      ...(parts.aiDeep.platforms ? [`Which AI chatbots send people to websites in ${parts.aiDeep.platforms.region}`] : []),
    ],
    source: `${joinAnd(engines.map((e) => e.name))} answers to shopper questions${n ? `, ${n} in all` : ""}`,
    refine,
  };
}

function webDraft(parts: ScreensInputs): ScreenDraft | null {
  const site = parts.site;
  const speed = channel(parts, "speed");
  if (site.empty && !speed) return null;
  const schemaFix = site.empty ? undefined : site.fixes.find((f) => f.area === "schema" && f.proof);
  const meChecks = site.empty ? undefined : site.checks.rows.find((r) => r.me);
  const bestChecks = site.empty ? undefined : site.checks.rows.filter((r) => !r.me && r.of > 0).sort((a, b) => b.pass - a.pass)[0];
  const behind = site.empty ? [] : site.h2h.filter((h) => h.verdict === "behind");
  const level = site.empty ? [] : site.h2h.filter((h) => h.verdict === "level");
  const fronts = site.empty ? 0 : site.h2h.filter((h) => h.verdict !== "na").length;
  const kSpeed = speed
    ? kpiFromChannel(speed, "web.speed", "Mobile speed score, home page", { fmt: (l) => head(l), gloss: "Google's lab test of the mobile home page alone, out of 100" })
    : null;
  const speedBit = kSpeed && kSpeed.themName ? `${kSpeed.you} vs ${possessive(kSpeed.themName)} ${kSpeed.them} on mobile` : "";
  // The level front's own scores (the same numbers as the head-to-head table), so
  // the answer never mixes the front score with the mobile Lighthouse score.
  const levelBest = level.length === 1 ? level[0].rows.filter((r) => !r.me && r.score != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0] : undefined;
  const levelBit =
    levelBest && level[0].clientScore != null ? ` (${level[0].clientScore} vs ${possessive(levelBest.short)} ${levelBest.score}${level[0].measures ? `, ${level[0].measures}` : ""})` : "";
  const answer = fronts
    ? `Your website trails the best rival on ${behind.length} of ${fronts} fronts${level.length ? ` and is close only on ${joinAnd(level.map((h) => h.label.toLowerCase()))}${levelBit}` : ""}.`
    : speed
      ? `${kSpeed?.themName ?? "The leader"} is fastest on mobile${speedBit ? `: ${speedBit}` : ""}.`
      : site.headline.title;
  const kpis: (KpiView | null)[] = [
    schemaFix?.proof
      ? kpiPair(
          "web.schema",
          "Schema score, like for like",
          { n: numOf(schemaFix.proof.us), s: schemaFix.proof.us },
          { n: numOf(schemaFix.proof.them), s: schemaFix.proof.them, name: schemaFix.proof.leader },
          { gloss: "Code that tells Google and AI what a page sells: ratings, prices, FAQs" },
        )
      : null,
    kSpeed,
    meChecks
      ? kpiPair(
          "web.checks",
          "Technical checks passed",
          { n: meChecks.pass, s: `${meChecks.pass} of ${meChecks.of}` },
          bestChecks ? { n: bestChecks.pass, s: `${bestChecks.pass} of ${bestChecks.of}`, name: bestChecks.short } : null,
        )
      : null,
    fronts ? kpiSolo("web.fronts", "Fronts behind rivals", `${behind.length} of ${fronts}`, { state: behind.length * 2 > fronts ? "behind" : behind.length ? "close" : "lead", youN: behind.length, higherIsBetter: false }) : null,
  ];
  const ux = site.empty ? undefined : site.fixes.find((f) => f.area === "ux" && f.proof);
  const evidence = [
    ux?.proof
      ? ev(
          "web.first-screen",
          `${ux.proof.them} rivals pass the ${withoutParens(ux.proof.label)
            .replace(/, expert review$/, "")
            .replace(/^"(\w)/, (_, c: string) => `"${c.toLowerCase()}`)} check; your site does not yet.`,
          "Expert review of captured screenshots, estimate",
        )
      : null,
    fronts ? ev("web.h2h", `You trail the best rival on ${behind.length} of ${fronts} fronts${level.length ? ` and are close on ${joinAnd(level.map((h) => h.label.toLowerCase()))}` : ""}.`, site.source) : null,
    schemaFix?.proof ? ev("web.schema", `${schemaFix.proof.leader} scores ${schemaFix.proof.them} on schema like for like; you score ${schemaFix.proof.us}.`, site.source) : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: webMore(parts),
    source: site.empty ? "Google PageSpeed Insights" : site.source,
  };
}

/** What sits in the Website screen's More detail, in display order; the screen drops a part it has no data for. */
function webMore(parts: ScreensInputs): string[] {
  const site = parts.site;
  if (site.empty) return ["Catalogue", "Tools detected on the site"];
  const deep = !!site.deep && !site.deep.empty && site.deep.areas.length > 0;
  return [
    site.h2h.length ? "Head to head, front by front" : "",
    site.fixes.length > 3 ? "The other website fixes" : "",
    deep ? "SEO audit in four parts: schema, technical, on-page, off-page" : "",
    !deep && site.checks.rows.length ? "Technical SEO checks" : "",
    site.scorecards.length ? "Loading speed and Core Web Vitals" : "",
    "Catalogue",
    "Tools detected on the site",
    "How the scores are made",
  ].filter(Boolean);
}

function compDraft(parts: ScreensInputs): ScreenDraft | null {
  const proof = parts.gads.empty ? undefined : parts.gads.themes.find((t) => t.k === "proof");
  const pMe = proof?.byBrand.find((b) => b.me);
  const pTop = proof?.byBrand.filter((b) => !b.me).sort((a, b) => b.pct - a.pct)[0];
  const r = parts.reddit;
  const loud = r.empty ? undefined : [...r.themes].filter((t) => t.net < 0).sort((a, b) => b.upvotes - a.upvotes)[0];
  if (!proof && r.empty && !parts.board.threat) return null;
  const bits: string[] = [];
  if (pMe && pTop) bits.push(`${pTop.short} proves its claims in ${pTop.pct}% of its Google ads, you in ${pMe.pct}%`);
  if (loud) bits.push(`Reddit's loudest complaint about you is ${lowerFirst(loud.label)} (net ${signed(loud.net)})`);
  const answer = bits.length ? `${bits.join(", and ")}.` : (parts.board.threat?.h ?? "");
  const opinion = "Public opinion, not verified";
  const kpis: (KpiView | null)[] = [
    pMe && pTop
      ? kpiPair("comp.proof", "Google ads with proof lines", { n: pMe.pct, s: `${pMe.pct}%` }, { n: pTop.pct, s: `${pTop.pct}%`, name: pTop.short }, { gloss: "Share of text ads with a “tested / certified” line" })
      : null,
    loud ? kpiSolo("comp.reddit-claim", `Reddit, ${lowerFirst(loud.label)}`, `net ${signed(loud.net)}`, { state: "none", note: `${opinion}; rivals not measured`, youN: loud.net }) : null,
    !r.empty ? kpiSolo("comp.reddit", "Reddit, overall", `net ${r.netLabel}`, { state: "none", note: `${r.posts} threads; ${lowerFirst(opinion)}`, youN: r.netSentiment }) : null,
  ];
  const evidence = [
    pTop && pMe
      ? ev(
          "comp.proof",
          `${pTop.short} leads with proof: “tested / certified” in ${pTop.pct}% of its Google ads, you in ${pMe.pct}%.`,
          parts.gads.source,
        )
      : null,
    loud ? ev("comp.reddit", `Reddit doubts your ${lowerFirst(loud.label)}: ${loud.shareLabel} of upvotes, net ${signed(loud.net)}.`, `${r.source}; ${lowerFirst(opinion)}`) : null,
    parts.board.threat ? ev("comp.threat", `${parts.board.threat.h}.`, parts.board.threat.rule) : null,
  ];
  const nBrands = parts.versus.empty ? 0 : parts.versus.overall.length;
  const more = [nBrands ? `All ${nBrands} brands side by side` : "All brands side by side", "Rival profiles", "Head to head with the rival you pick", "The rival's best creatives", r.empty ? "" : "Every Reddit thread"].filter(Boolean);
  // A title that lists communities runs long; the communities move to "Where".
  const refine = (a: ActionView): ActionView => {
    const subs = a.title.match(/r\/[\w-]+/g);
    if (!subs || subs.length < 2) return a;
    return { ...a, title: a.title.replace(/ on r\/[\w-]+(?:(?:,| and) r\/[\w-]+)+/, " on Reddit"), channel: `Reddit: ${subs.join(", ")}` };
  };
  return { answer, kpis, evidence, more, refine, source: [parts.gads.empty ? "" : parts.gads.source, r.empty ? "" : r.source].filter(Boolean).join("; ") };
}

function signed(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : n > 0 ? `+${n}` : "0";
}

function shelfDraft(parts: ScreensInputs): ScreenDraft | null {
  const s = parts.shelf;
  if (s.empty) return null;
  const me = s.brands.find((b) => b.me);
  // "HSR Layout, Bengaluru, 22 Dec: top 15 results per search, captured once" -> "HSR Layout, Bengaluru, 22 Dec".
  const place = s.capturedLabel.split(":")[0].trim();
  const kShare = kpiFromShare(parts.board.marketShare.shareOfShelf, "shelf.share", "Share of shelf", {
    gloss: `Your share of the first ${s.topN} results on the apps we checked`,
    note: `Top ${s.topN} results on ${s.platforms.length} apps, ${place}`,
  });
  const rivals = s.brands.filter((b) => !b.me && b.listings > 0);
  const fewestOut = [...rivals].sort((a, b) => a.outOfStock - b.outOfStock || b.listings - a.listings)[0];
  const slotsMe = s.first3.reduce((n, r) => n + r.clientSlots, 0);
  const slotsAll = s.first3.reduce((n, r) => n + r.slots, 0);
  const holder = new Map<string, { n: number; tracked: boolean }>();
  for (const r of s.first3)
    for (const c of r.cells)
      for (const sl of c.slots.filter((x) => !x.me)) {
        const h = holder.get(sl.name) ?? { n: 0, tracked: sl.tracked };
        h.n += 1;
        holder.set(sl.name, h);
      }
  const topHolder = [...holder.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  const proof = [...s.socialProof].sort((a, b) => b.reviews - a.reviews);
  const proofMe = proof.find((p) => p.me);
  const proofNext = proof.find((p) => !p.me);
  const weakQuery = s.byQuery.find((q) => q.clientShare === 0);
  const stockMe = s.stock.filter((x) => x.me);
  const bits = [
    kShare ? `You hold ${kShare.you} of the shelf${me ? `, #${me.rank} of ${s.brands.length} tracked` : ""}` : "",
    stockMe.length ? `${stockMe.length} ranked listings were out of stock` : "",
    weakQuery ? `you are not in the top ${s.topN} for ${weakQuery.label.toLowerCase()}` : "",
  ].filter(Boolean);
  const answer = bits.length ? `${bits[0]}${bits.length > 1 ? `, but ${joinAnd(bits.slice(1))}` : ""}.` : s.headline.title;
  const kpis: (KpiView | null)[] = [
    kShare,
    me && fewestOut
      ? kpiPair("shelf.stock", "Ranked listings out of stock", { n: me.outOfStock, s: String(me.outOfStock) }, { n: fewestOut.outOfStock, s: String(fewestOut.outOfStock), name: fewestOut.short }, { higherIsBetter: false })
      : null,
    slotsAll
      ? kpiPair(
          "shelf.top3",
          "Top-3 slots held",
          { n: slotsMe, s: `${slotsMe} of ${slotsAll}` },
          topHolder ? { n: topHolder[1].n, s: `${topHolder[1].n} of ${slotsAll}`, name: topHolder[0] } : null,
          { gloss: "Top 3: the first three results, the ones a shopper sees without scrolling", ...(topHolder && !topHolder[1].tracked ? { note: `${topHolder[0]} is not tracked` } : {}) },
        )
      : null,
    proofMe && proofNext ? kpiPair("shelf.ratings", "Shopper ratings on the shelf", { n: proofMe.reviews, s: proofMe.reviewsLabel }, { n: proofNext.reviews, s: proofNext.reviewsLabel, name: proofNext.short }) : null,
  ];
  const best = stockMe.length ? [...stockMe].sort((a, b) => a.rank - b.rank)[0] : undefined;
  const strongQ = [...s.byQuery].sort((a, b) => b.clientShare - a.clientShare)[0];
  const notOwned = s.first3.filter((r) => me && r.owner !== me.short && r.query !== strongQ?.k).map((r) => r.query.toLowerCase());
  const outRanked = s.insights.find((i) => /out-ranked/i.test(i.h));
  const priceIns = s.insights.find((i) => /discount/i.test(i.h));
  const src = `Shelf capture, ${place}`;
  // Where a rival listing holds #1 above yours: how often it also has more ratings (same rule as the shelf insight).
  const beaten = (s.versus ?? []).filter((v) => v.us && !v.clientIsFirst);
  const ratingEdge = (v: (typeof beaten)[number]) => v.metrics.find((m) => m.k === "Ratings")?.edge;
  const rated = beaten.filter((v) => ratingEdge(v) && ratingEdge(v) !== "na").length;
  const moreRated = beaten.filter((v) => ratingEdge(v) === "them").length;
  const ratingsClaim =
    rated && moreRated * 2 > rated
      ? `Where a rival out-ranks you, the #1 listing has more ratings in ${moreRated} of ${rated} app searches.`
      : outRanked
        ? `${outRanked.h}.`
        : "";
  // "RiteBite ranks at 1% off; you discount 29%" + "Protein bar: RiteBite holds 7 top-3 slots ..." -> one claim with the slots.
  const priceClaim = (i: { h: string; p: string }) => {
    const h = /^(.+?) ranks at (.+?) off; you discount (.+)$/.exec(i.h);
    const p = /^(.+?): (.+?) holds (\d+) top-3 slots/.exec(i.p);
    return h && p && p[2] === h[1]
      ? `${h[1]} holds ${p[3]} ${p[1].toLowerCase()} top-3 slots at ${h[2]} off; you discount ${h[3]} (median listing, ${p[1].toLowerCase()} searches).`
      : `${i.h}.`;
  };
  const orJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
  const evidence = [
    best ? ev("shelf.stock", `${stockMe.length} ranked listings could not be bought, including #${best.rank} for “${best.query}” on ${best.platform}.`, src) : null,
    strongQ ? ev("shelf.by-search", `You own the ${strongQ.label.toLowerCase()} shelf (${strongQ.clientShare}%) but not ${notOwned.length ? orJoin(notOwned) : "every search"}.`, src) : null,
    ratingsClaim ? ev("shelf.ratings", ratingsClaim, `${src}. Your best-ranked listing on each app against the #1 listing`) : null,
    priceIns ? ev("shelf.price", priceClaim(priceIns), `${src}. Median price per 100 g and discount off MRP`) : null,
  ];
  return {
    answer,
    kpis,
    evidence,
    more: [
      ...(s.seeFirst?.length ? ["What shoppers see first"] : []),
      ...(s.first3.length ? ["Who owns the top 3 slots"] : []),
      "Most-rated listings and ratings by brand",
      ...(s.versus?.length ? ["Your listing vs the #1 listing, every app"] : []),
      "Presence by platform",
      "Quick commerce vs e-commerce",
      ...(s.rivals.length ? ["The shelf rivals you don't track"] : []),
      "How to read the shelf data",
    ],
    source: s.source,
    // The restock action compares you with the same rival as the stock KPI tile, so the screen shows one benchmark.
    refine: (a) =>
      a.evidenceId === "shelf.stock" && me && fewestOut && a.proof.you === String(me.outOfStock)
        ? { ...a, proof: { ...a.proof, them: String(fewestOut.outOfStock), themName: fewestOut.short } }
        : a,
  };
}

const DRAFTS: Record<ScreenId, (p: ScreensInputs) => ScreenDraft | null> = {
  content: contentDraft,
  ads: adsDraft,
  infl: inflDraft,
  seo: seoDraft,
  ai: aiDraft,
  web: webDraft,
  comp: compDraft,
  shelf: shelfDraft,
};

// ---------------------------------------------------------------------------
// Actions: one pool, one home per action, one wording per idea
// ---------------------------------------------------------------------------

/** The home screen of a move: exact id, then the longest matching topic prefix, then Move.screen. */
export function homeOf(m: Pick<Move, "id" | "topic" | "screen">): ScreenId {
  const t = m.topic ?? "";
  let best: [string, ScreenId] | null = null;
  for (const [p, s] of HOME_BY_TOPIC) if (t.startsWith(p) && (!best || p.length > best[0].length)) best = [p, s];
  return best ? best[1] : m.screen;
}

/** Every candidate move on the dashboard, re-homed, one per idea, board wording first. */
function pool(parts: ScreensInputs): Move[] {
  const cands = tabCandidates(parts);
  const lost = [...parts.lost]
    .map((l, i) => ({ l, i }))
    .sort((a, b) => Number(b.l.n) - Number(a.l.n) || Number(NO_BRAND.test(a.l.win)) - Number(NO_BRAND.test(b.l.win)) || a.i - b.i)
    .slice(0, 2)
    .map((x, i) => finish(lostQuestionMove(x.l, i)));
  const own = [
    ...(Object.entries(cands) as [ScreenId, Move[]][]).flatMap(([k, ms]) => (k === "ai" ? ms.filter((m) => !m.topic?.startsWith("ai:lost:")) : ms)),
    ...lost,
    ...(parts.shelf.empty ? [] : parts.shelf.moves),
    ...(parts.reddit.empty ? [] : parts.reddit.moves),
  ];
  const byTopic = new Map(parts.board.moves.filter((m) => m.topic).map((m) => [m.topic!, m]));
  const mine = own.map((m) => (m.topic && byTopic.get(m.topic)) || m);
  return dedupeMoves([...parts.board.moves, ...mine]).filter((m) => m.topic !== "attention");
}

interface MoveMeta {
  area?: string;
}

function leverageOf(m: Move, meta: MoveMeta): LeverageLevel {
  if (LEVERAGE_BY_FAMILY[m.id]) return LEVERAGE_BY_FAMILY[m.id];
  if (meta.area && m.topic?.startsWith("web:")) return LEVERAGE_BY_AREA[meta.area] ?? 10;
  return (m.topic ? byFamily(LEVERAGE_BY_FAMILY, m.topic) : undefined) ?? 12;
}

function familyOf(m: Move, home: ScreenId): string {
  return m.topic ?? FAMILY_BY_SCREEN[home];
}

function measureOf(m: Move, fam: string): string {
  const cadence = byFamily(CADENCE_BY_FAMILY, fam) ?? "Re-checked on the next refresh.";
  const label = withoutParens(m.proof.label).split(":")[0].trim();
  const who = m.proof.usLabel ? lowerFirst(m.proof.usLabel) : "you";
  const us = m.proof.us;
  // A state rather than a number: "not on page one", "not yet" (an expert-review check not passed).
  const now = !us ? m.proof.them : !/\d/.test(us) && /^not\b/i.test(us) ? (/^not yet$/i.test(us) ? `${who} do not pass yet` : `${who} are ${us}`) : `${who} ${us}`;
  if (!label || !now) return `${m.outcome.replace(/\.?$/, ".")} ${cadence}`;
  return `${label}: ${now} today. ${cadence}`;
}

function toAction(m: Move, home: ScreenId, meta: MoveMeta): ActionView {
  const fam = familyOf(m, home);
  const lev = leverageOf(m, meta);
  const why = meta.area && fam.startsWith("web:") ? (WHY_BY_AREA[meta.area] ?? WHY_BY_FAMILY.web) : (WHY_BY_FAMILY[m.id] ?? byFamily(WHY_BY_FAMILY, fam) ?? "");
  const evKey = meta.area === "schema" ? "web:schema" : meta.area === "speed" ? "speed" : fam;
  const evidenceId = EVIDENCE_BY_TOPIC.find(([p]) => evKey.startsWith(p))?.[1];
  return {
    id: m.id,
    ...(m.topic ? { topic: m.topic } : {}),
    stage: STAGE_OF[home],
    screen: home,
    title: m.title,
    finding: findingOf(m.gap),
    proof: { label: m.proof.label, you: m.proof.us, them: m.proof.them, themName: m.proof.leader, ...(m.proof.usLabel ? { youLabel: m.proof.usLabel } : {}) },
    why,
    how: m.do,
    channel: CHANNEL_BY_TEAM[m.team],
    measure: measureOf(m, fam),
    effort: m.effort,
    impact: m.impact,
    timeToImpact: m.timeToImpact,
    leverage: lev,
    leverageLabel: LEVERAGE_LABEL[lev],
    ...(evidenceId ? { evidenceId } : {}),
  };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

const EMPTY_KPI: KpiView = { id: "none", label: "Not measured yet", you: "Not measured yet", them: null, themName: null, themLabel: null, state: "none", higherIsBetter: true, source: "measured" };

export function buildScreens(ds: Dataset, parts: ScreensInputs): { screens: Dashboard["screens"]; system: SystemView } {
  void ds;
  const all = pool(parts);
  const areaById = new Map<string, string>();
  if (!parts.site.empty) for (const f of parts.site.fixes) if (f.area) areaById.set(`web-${slug(f.title)}`, f.area);
  const actions = all.map((m) => {
    const home = homeOf(m);
    return { m, a: toAction(m, home, { area: areaById.get(m.id) }) };
  });

  // Overview top 3: the board's order, one per stage.
  const topIds: string[] = [];
  const covered = new Set<StageKey>();
  for (const m of parts.board.moves) {
    const x = actions.find((y) => y.m.id === m.id);
    if (!x || covered.has(x.a.stage) || topIds.length >= MAX_ACTIONS) continue;
    covered.add(x.a.stage);
    topIds.push(m.id);
  }

  const drafts = new Map<ScreenId, ScreenDraft>();
  for (const k of Object.keys(DRAFTS) as ScreenId[]) {
    const dr = DRAFTS[k](parts);
    if (dr) drafts.set(k, dr);
  }

  const screens: Dashboard["screens"] = {};
  const sortActions = (xs: ActionView[]) =>
    xs
      .map((a, i) => ({ a, i }))
      .sort(
        (x, y) =>
          Number(topIds.includes(y.a.id)) - Number(topIds.includes(x.a.id)) || byPriority(x.a, y.a) || x.a.leverage - y.a.leverage || x.i - y.i,
      )
      .map((x) => x.a);

  for (const st of STAGES) {
    for (const k of st.screens) {
      const dr = drafts.get(k);
      const sorted = sortActions(actions.filter((x) => x.a.screen === k).map((x) => x.a));
      // A draft may push overlapping actions behind the rest (never an Overview top-3 action).
      const late = (a: ActionView) => !topIds.includes(a.id) && !!dr?.demote?.(a);
      const mine = [...sorted.filter((a) => !late(a)), ...sorted.filter(late)].slice(0, MAX_ACTIONS).map((a) => dr?.refine?.(a) ?? a);
      if (!dr) {
        if (mine.length) {
          screens[k] = { key: k, stage: st.key, title: SCREEN_TITLES[k], answer: "", tone: "neutral", kpis: [], actions: mine, evidence: [], more: [], source: "", empty: true };
        }
        continue;
      }
      const kpis = dr.kpis.filter((x): x is KpiView => !!x).slice(0, MAX_KPIS);
      const evidence = dr.evidence.filter((x): x is EvidenceView => !!x);
      // Evidence order: the blocks the actions rest on first (in action order), then the rest.
      const used = mine.map((a) => a.evidenceId).filter((x): x is string => !!x);
      const ordered = [...used.map((id) => evidence.find((e) => e.id === id)).filter((e): e is EvidenceView => !!e), ...evidence.filter((e) => !used.includes(e.id))]
        .filter((e, i, arr) => arr.indexOf(e) === i)
        .slice(0, MAX_EVIDENCE);
      const ids = new Set(ordered.map((e) => e.id));
      screens[k] = {
        key: k,
        stage: st.key,
        title: SCREEN_TITLES[k],
        answer: dr.answer,
        tone: toneOf(kpis[0]?.state),
        kpis,
        actions: mine.map((a) => (a.evidenceId && !ids.has(a.evidenceId) ? { ...a, evidenceId: undefined } : a)).map(({ evidenceId, ...rest }) => (evidenceId ? { ...rest, evidenceId } : rest)),
        evidence: ordered,
        more: dr.more,
        source: dr.source,
        empty: !kpis.length && !mine.length,
      };
    }
  }

  // Overview top 3, filled from uncovered stages' first screen action when the board has fewer.
  for (const st of STAGES) {
    if (topIds.length >= MAX_ACTIONS || covered.has(st.key)) continue;
    const first = st.screens.map((k) => screens[k]?.actions[0]).find((a) => !!a);
    if (first) {
      covered.add(st.key);
      topIds.push(first.id);
    }
  }
  const top: ActionView[] = [];
  topIds.forEach((id, i) => {
    const rank = (i + 1) as 1 | 2 | 3;
    for (const v of Object.values(screens)) {
      if (!v) continue;
      const j = v.actions.findIndex((a) => a.id === id);
      if (j < 0) continue;
      const a = { ...v.actions[j], overviewRank: rank };
      // A filled action is moved to the head of its home screen so the Overview and the screen agree.
      v.actions = [a, ...v.actions.filter((_, n) => n !== j)];
      top.push(a);
    }
  });

  const system = buildSystem(parts, screens, top);
  return { screens, system };
}

// ---------------------------------------------------------------------------
// The system: stages, the leak, the answer, the scoreboard
// ---------------------------------------------------------------------------

/** How the leak stage reads in the Overview answer. */
const LEAK_VERB: Record<StageKey, string> = {
  discover: "reach few who aren't",
  search: "lose them when they search",
  consider: "lose them when they compare",
  buy: "lose them at the shelf",
};

/** Short phrase for a leading KPI in the Overview answer ("#1 in AI answers"). */
const LEAD_PHRASE: Record<string, string> = {
  "ai.answers": "in AI answers",
  "ai.share": "share of AI mentions",
  "seo.sos": "share of search",
  "seo.top3": "on Google's top 3",
  "shelf.share": "share of shelf",
};

/** How a stage KPI reads after its number in the Overview answer ("8% of the voice"). */
const UNIT_PHRASE: Record<string, string> = {
  "ads.sov": "of the voice",
  "seo.sos": "of search",
  "shelf.share": "of the shelf",
};

function buildSystem(parts: ScreensInputs, screens: Dashboard["screens"], top: ActionView[]): SystemView {
  const stages: StageView[] = STAGES.map((st) => {
    const prim = STAGE_KPI_ORDER[st.key].map((k) => ({ k, kpi: screens[k]?.kpis[0] })).filter((x): x is { k: ScreenId; kpi: KpiView } => !!x.kpi);
    const scores = prim.map((x) => kpiScore(x.kpi)).filter((n): n is number => n != null);
    const score = scores.reduce((a, b) => a + b, 0);
    const worst = [...prim].sort((a, b) => (kpiScore(a.kpi) ?? 2) - (kpiScore(b.kpi) ?? 2))[0];
    const clientOut = st.key === "buy" && !parts.shelf.empty ? parts.shelf.stock.filter((x) => x.me).length : 0;
    const blocker = clientOut > 0 ? `${clientOut} ranked ${clientOut === 1 ? "listing" : "listings"} out of stock` : null;
    let state: StandState = !scores.length ? "none" : score > 0 ? "lead" : score === 0 ? "close" : "behind";
    if (blocker && state === "lead") state = "close";
    const inOrder = st.screens.map((k) => prim.find((x) => x.k === k)).filter((x): x is { k: ScreenId; kpi: KpiView } => !!x);
    const behind = inOrder.filter((x) => x.kpi.state === "behind").map((x) => SCREEN_TITLES[x.k]);
    const ahead = inOrder.filter((x) => kpiScore(x.kpi) === 1).map((x) => SCREEN_TITLES[x.k]);
    // The links under the line name the screens, so the line names them only when they differ.
    const every = (n: number) => (n === 2 ? "both screens" : `all ${n} screens`);
    const line = blocker
      ? `${score > 0 ? "Ahead, but" : "Also"} ${blocker}`
      : state === "none"
        ? "Not measured yet"
        : behind.length && ahead.length
          ? `Ahead on ${joinAnd(ahead)}, behind on ${joinAnd(behind)}`
          : behind.length
            ? behind.length === inOrder.length && inOrder.length > 1
              ? `Behind the leader on ${every(inOrder.length)} in this stage`
              : `Behind on ${joinAnd(behind)}`
            : ahead.length
              ? ahead.length === inOrder.length && inOrder.length > 1
                ? `Ahead on ${every(inOrder.length)} in this stage`
                : `Ahead on ${joinAnd(ahead)}`
              : "Close to the leader";
    return { key: st.key, label: st.label, question: st.question, screens: st.screens.filter((k) => !!screens[k]), kpi: worst?.kpi ?? EMPTY_KPI, score, state, blocker, leak: false, line };
  });

  const red = stages.filter((s) => s.state === "behind").sort((a, b) => a.score - b.score || ratioOf(a.kpi) - ratioOf(b.kpi));
  const leak = red[0] ?? null;
  if (leak) leak.leak = true;

  const lead = stages
    .filter((s) => s.key === "search" || s.key === "buy")
    .flatMap((s) => s.screens.map((k) => screens[k]?.kpis[0]))
    .filter((k): k is KpiView => !!k && k.state === "lead" && !!LEAD_PHRASE[k.id])
    .slice(0, 2)
    .map((k) => `#1 ${LEAD_PHRASE[k.id]}`);
  const leakNum = (k: KpiView) =>
    k.themName && k.them ? `${k.you}${UNIT_PHRASE[k.id] ? ` ${UNIT_PHRASE[k.id]}` : ` on ${lowerFirst(k.label)}`} vs ${possessive(k.themName)} ${k.them}` : `${k.label}: ${k.you}`;
  const trailing = stages.filter((s) => s.state === "behind").length;
  const answer = leak
    ? lead.length
      ? `You win shoppers who are already looking (${lead.join(", ")}) but ${LEAK_VERB[leak.key]}: ${leakNum(leak.kpi)}.`
      : `You trail on ${trailing} of ${stages.length} stages; the biggest leak is ${leak.label.toLowerCase()}: ${leakNum(leak.kpi)}.`
    : stages.some((s) => s.state !== "none")
      ? `You hold level or lead on every stage measured${lead.length ? ` (${lead.join(", ")})` : ""}.`
      : "";
  const leakBehind = leak ? leak.screens.filter((k) => screens[k]?.kpis[0]?.state === "behind").map((k) => SCREEN_TITLES[k]) : [];
  const leakLine = leak
    ? `Biggest leak: ${leak.label}. ${leak.kpi.themName && leak.kpi.them ? `${leak.kpi.themName} leads ${lowerFirst(leak.kpi.label)}, ${leak.kpi.them} to your ${leak.kpi.you}` : leak.line}${leakBehind.length ? `; you are behind on ${joinAnd(leakBehind)}` : ""}.`
    : "";

  // One row per screen, its primary KPI: every screen once (no channel twice,
  // none missing), and each row shows the same number as the screen it opens.
  const scoreboard: ScoreboardRow[] = [];
  for (const st of STAGES) {
    for (const scr of st.screens) {
      const k = screens[scr]?.kpis[0];
      if (!k || screens[scr]?.empty) continue;
      scoreboard.push({ k: scr, label: k.label, stage: st.key, screen: scr, you: k.you, them: k.them ?? "", themName: k.themName ?? "", themLabel: k.themLabel, state: k.state, source: k.source });
    }
  }

  const empty = parts.board.empty && !Object.keys(screens).length;
  return {
    empty,
    answer,
    stages,
    leak: leak?.key ?? null,
    leakLine,
    top,
    scoreboard,
    source: parts.board.source,
  };
}
