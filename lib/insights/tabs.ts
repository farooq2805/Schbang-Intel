import type {
  Action,
  Dashboard,
  DeepLink,
  Fix,
  Level,
  Lost,
  Move,
  SchbangTeam,
  TabKey,
  TabVerdict,
  VersusChannel,
  VersusChannelKey,
  VersusEdge,
} from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { byPriority, dedupeMoves, finish, levelsFor, timeForTopic } from "./moves";

/**
 * The consulting pattern on every tab: a dark "So what" verdict at the top
 * (one headline: how the client stands vs the leader, with the proof number
 * and the client's rank) and two or three "Moves from this tab" at the bottom
 * (gap -> do -> outcome, effort / impact, the Schbang team that runs it).
 *
 * Built only from the other computed views (versus, week, gads, kw, site,
 * AI, influencers): no recomputation, no new numbers. Pure: no I/O, no clock;
 * brand names come from the views, which come from the dataset. Outcomes are
 * searches, rank, share or load time; never rupees.
 */

/** The already-built views buildTabs reads. */
export type TabsInputs = Pick<
  Dashboard,
  | "board"
  | "versus"
  | "shelf"
  | "kw"
  | "week"
  | "seo"
  | "gads"
  | "site"
  | "attention"
  | "eng"
  | "lost"
  | "aiN"
  | "inflRows"
  | "inflStats"
  | "goodFit"
  | "shared"
> &
  Partial<Pick<Dashboard, "reddit">>;

const MAX_MOVES = 3;

/** Every candidate move a tab considered, before the pick (read by lib/insights/screens.ts). */
type Sink = Partial<Record<DeepLink, Move[]>>;

type Tone = TabVerdict["tone"];

const TEAM_BY_CHANNEL: Record<VersusChannelKey, SchbangTeam> = {
  instagram: "Social",
  meta: "Performance marketing",
  gads: "Performance marketing",
  organic: "SEO",
  branded: "SEO",
  ai: "AI search/GEO",
  speed: "Tech/Web",
  attention: "Social",
};

/** Time to impact per channel for rival-edge moves; matches the Overview's moves on the same channel. */
const TIME_BY_CHANNEL: Record<VersusChannelKey, string> = {
  instagram: "1-2 weeks",
  meta: "2-4 weeks",
  gads: "2-4 weeks",
  organic: "2-3 months",
  branded: "2-3 months",
  ai: "4-8 weeks",
  speed: "2-4 weeks",
  attention: "4-8 weeks",
};

/** How long a move takes to show, from its effort (a planning convention, not a forecast). */
export function timeFor(effort: Level): string {
  return effort === "low" ? "2-4 weeks" : effort === "medium" ? "4-8 weeks" : "1 quarter";
}

/** "True Elements'" / "RiteBite's". */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** "7.3×" when a is clearly bigger than b, else "". */
export function times(a: number | null | undefined, b: number | null | undefined): string {
  if (a == null || b == null || !(a > 0) || !(b > 0) || a <= b) return "";
  const x = a / b;
  if (x < 1.1) return "";
  return `${x >= 10 ? Math.round(x) : Math.round(x * 10) / 10}×`;
}

/** Good when #1, warn in the top half, bad below; neutral without a rank. */
export function toneFor(rank: number | null | undefined, n: number, gapX?: number | null): Tone {
  if (rank == null || !n) return "neutral";
  if (rank === 1) return "good";
  // A leader at 2x or more of the client is "Behind", whatever the rank.
  if (gapX != null && gapX >= 2) return "bad";
  return rank <= Math.ceil(n / 2) ? "warn" : "bad";
}

/** Leader value over the client's on a higher-is-better channel (null when not comparable). */
function gapOf(c: VersusChannel | null): number | null {
  if (!c || !c.higherIsBetter) return null;
  const lead = leaderCell(c);
  const me = clientCell(c);
  if (!lead || !me || lead.v == null || me.v == null || me.v <= 0) return null;
  return lead.v / me.v;
}

/** The client's brand name, from any view that marks it. */
function clientName(parts: TabsInputs): string {
  return parts.versus.channels.flatMap((c) => c.cells).find((x) => x.me)?.brand ?? parts.week.brands.find((b) => b.me)?.brand ?? "";
}

function ch(parts: TabsInputs, k: VersusChannelKey): VersusChannel | null {
  const c = parts.versus.channels.find((x) => x.k === k);
  return c && !c.empty ? c : null;
}

function ranked(c: VersusChannel): number {
  return c.cells.filter((x) => x.rank != null).length;
}

/** The leader's cell (first rank-1 cell that is not the client), or null. */
function leaderCell(c: VersusChannel) {
  return c.cells.find((x) => x.winner && !x.me) ?? c.cells.find((x) => x.rank === 1 && !x.me) ?? null;
}

function clientCell(c: VersusChannel) {
  return c.cells.find((x) => x.me) ?? null;
}

/**
 * One-line verdict for a versus channel:
 * "Whole Truth leads Meta ads: 754 active ads vs your 103 (7.3x). You rank #4 of 5."
 * or "You lead AI answers: 15 answers, #1 of 5. Next: Whole Truth, 12 answers."
 */
export function channelLine(c: VersusChannel): string {
  const me = clientCell(c);
  const n = ranked(c);
  if (!me) return "";
  if (c.clientRank === 1) {
    const next = c.cells.filter((x) => !x.me && x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0];
    const tie = next && next.rank === 1 ? ` (tied with ${c.cells.filter((x) => !x.me && x.rank === 1).map((x) => x.short).join(", ")})` : "";
    return `You lead ${c.label}: ${me.label}, #1 of ${n}${tie}.${next && !tie ? ` Next: ${next.short}, ${next.label}.` : ""}`;
  }
  const lead = leaderCell(c);
  if (!lead) return `${c.label}: you have ${me.label}.`;
  const x = c.higherIsBetter ? times(lead.v, me.v) : times(me.v, lead.v);
  return `${lead.short} leads ${c.label}: ${lead.label} vs your ${me.label}${x ? ` (${x} yours)` : ""}. You rank #${c.clientRank ?? "-"} of ${n}.`;
}

function proofOf(c: VersusChannel | null): Move["proof"] {
  if (!c) return { label: "", them: "", us: "", leader: "" };
  const lead = c.clientRank === 1 ? c.cells.filter((x) => !x.me && x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0] : leaderCell(c);
  return { label: c.label, them: lead?.label ?? "", us: clientCell(c)?.label ?? "", leader: lead?.short ?? "" };
}

/** An empty proof: the UI shows "no number yet" rather than borrowing the tab's headline metric. */
const NO_PROOF: Move["proof"] = { label: "", them: "", us: "", leader: "" };

function fromAction(a: Action, screen: DeepLink, team: SchbangTeam, fallback: Move["proof"] = NO_PROOF): Move {
  return {
    id: `${screen}-${slug(a.title)}`,
    title: a.title,
    gap: a.why,
    proof: a.proof ?? fallback,
    do: a.do,
    outcome: a.outcome,
    timeToImpact: a.topic ? timeForTopic(a.topic, timeFor(a.effort)) : timeFor(a.effort),
    effort: a.effort,
    impact: a.impact,
    team,
    screen,
    ...(a.topic ? { topic: a.topic } : {}),
  };
}

const SPEED_FIX = /speed|lcp|render|script|\binp\b|\bcls\b|load|image|layout shift|blocking/i;

function fromFix(f: Fix, speedProof: Move["proof"]): Move {
  return {
    id: `web-${slug(f.title)}`,
    title: f.title,
    gap: f.evidence,
    proof: f.proof ?? (SPEED_FIX.test(`${f.title} ${f.evidence}`) ? speedProof : NO_PROOF),
    do: f.do,
    outcome: f.outcome,
    timeToImpact: timeForTopic("web"),
    effort: f.effort,
    impact: f.impact,
    team: "Tech/Web",
    screen: "web",
    topic: `web:${slug(f.title)}`,
  };
}

/** The topic of a rival-edge move: the same idea as the Overview move on that channel. */
export function edgeTopic(e: Pick<VersusEdge, "channel" | "short">): string {
  switch (e.channel) {
    case "meta":
      return "meta:volume";
    case "gads":
      return "gads:coverage";
    case "instagram":
      return `ig:rival:${e.short}`;
    case "ai":
      return "ai:share";
    case "organic":
      return "kw:organic";
    default:
      return e.channel;
  }
}

function edgeTitle(e: VersusEdge): string {
  const p = possessive(e.short);
  switch (e.channel) {
    case "meta":
      return `Match ${p} creative volume on Meta`;
    case "gads":
      return "Widen Google Search and Shopping coverage";
    case "instagram":
      return `Brief a reply to ${p} best posts`;
    case "organic":
      return `Take Google top-3 spots from ${e.short}`;
    case "branded":
      return `Grow branded search against ${e.short}`;
    case "ai":
      return `Get named ahead of ${e.short} in AI answers`;
    case "speed":
      return "Make the mobile site fast";
    default:
      return `Close the biggest channel gap with ${e.short}`;
  }
}

function fromEdge(e: VersusEdge, screen: DeepLink): Move {
  const topic = edgeTopic(e);
  const lv = levelsFor(topic) ?? { effort: "medium" as Level, impact: "medium" as Level };
  return {
    id: `${screen}-${slug(e.short)}-${e.channel}`,
    title: edgeTitle(e),
    gap: e.why || e.title,
    proof: { label: e.proof.label, them: e.proof.them, us: e.proof.us, leader: e.short },
    do: e.do,
    outcome: e.outcome,
    timeToImpact: timeForTopic(topic, TIME_BY_CHANNEL[e.channel]),
    effort: lv.effort,
    impact: lv.impact,
    team: TEAM_BY_CHANNEL[e.channel],
    screen,
    topic,
  };
}

/**
 * Board moves for this screen first, then the tab's own; one move per idea
 * (topic, else id or title) across the whole dashboard, so a tab never repeats
 * an Overview move under another name. Highest impact, lowest effort first; max 3.
 */
function pickMoves(sink: Sink, parts: TabsInputs, screen: DeepLink, own: Move[]): Move[] {
  sink[screen] = own.map(finish);
  const fromBoard = parts.board.moves.filter((m) => m.screen === screen);
  // An Overview move on another screen with the same topic replaces the tab's
  // version, so one idea keeps one title, one scoring and one proof everywhere.
  const byTopic = new Map(parts.board.moves.filter((m) => m.topic).map((m) => [m.topic!, m]));
  const mine = own.map((m) => (m.topic && byTopic.get(m.topic)) || m);
  const all = dedupeMoves([...fromBoard, ...mine]);
  const board = all.filter((m) => fromBoard.includes(m));
  const rest = all
    .filter((m) => !fromBoard.includes(m))
    .map((m, i) => ({ m, i }))
    .sort((a, b) => byPriority(a.m, b.m) || a.i - b.i)
    .map((x) => x.m);
  return [...board, ...rest].slice(0, MAX_MOVES).map(finish);
}

// ---------------------------------------------------------------------------
// Per tab
// ---------------------------------------------------------------------------

function contentTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const w = parts.week;
  const c = ch(parts, "instagram");
  if (w.empty && !c) return null;
  const me = w.brands.find((b) => b.me);
  const n = w.brands.length;
  const dom = w.dominant;
  let headline = c ? channelLine(c) : w.headline.title;
  if (!c && dom && !dom.me && me) {
    const share = dom.stats.find((x) => /share/i.test(x.l))?.v;
    headline = `${dom.short} owned the week on Instagram${share ? ` with ${share} of engagement` : ""}. You rank #${me.rank} of ${n}.`;
  }
  const lead = w.formats.find((f) => !f.me && f.winner);
  const sub = [
    me ? `You: ${me.thisWeek.posts} posts, ${new Intl.NumberFormat("en-IN").format(Math.round(me.thisWeek.eng))} likes + comments (${me.wowLabel.eng} vs last week).` : "",
    dom && !dom.me ? `${dom.short} did it with ${dom.stats.find((x) => /own posts/i.test(x.l))?.v ?? "few"} own ${dom.stats.find((x) => /own posts/i.test(x.l))?.v === "1" ? "post" : "posts"}.` : "",
    lead ? `Rivals' best format: ${lead.cells.find((x) => x.k === lead.winner)?.label.toLowerCase() ?? lead.winner}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const proof = proofOf(c);
  const own = w.actions.map((a) => fromAction(a, "content", "Social", proof));
  const edge = parts.versus.edges.find((e) => e.channel === "instagram");
  if (edge) own.push(fromEdge(edge, "content"));
  // What shoppers say on Reddit: its strongest move competes with the Instagram ones.
  const rep = parts.reddit && !parts.reddit.empty ? parts.reddit.moves[0] : undefined;
  if (rep) own.push(rep);
  return { headline, sub, tone: toneFor(me?.rank ?? c?.clientRank, n, gapOf(c)), moves: pickMoves(sink, parts, "content", own) };
}

function adsTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const meta = ch(parts, "meta");
  const gads = ch(parts, "gads");
  if (!meta && !gads) return null;
  const main = meta ?? gads!;
  const other = meta && gads ? gads : null;
  const live = parts.gads.empty ? null : parts.gads.stats[0];
  const sub = [other ? channelLine(other) : "", live ? `${live.l}: you ${live.v}, ${live.s}.` : ""].filter(Boolean).join(" ");
  const own: Move[] = [];
  for (const e of parts.versus.edges.filter((x) => x.channel === "meta" || x.channel === "gads")) own.push(fromEdge(e, "ads"));
  for (const a of parts.gads.actions) own.push(fromAction(a, "ads", "Performance marketing"));
  const worst = [meta?.clientRank, gads?.clientRank].filter((r): r is number => r != null);
  return {
    headline: channelLine(main),
    sub,
    tone: toneFor(worst.length ? Math.max(...worst) : null, ranked(main)),
    moves: pickMoves(sink, parts, "ads", own),
  };
}

function aiTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const c = ch(parts, "ai");
  if (!c) return null;
  const engines = parts.eng.filter((e) => e.of > 0);
  const weak = [...engines].sort((a, b) => a.pct - b.pct || a.first - b.first)[0];
  const strong = [...engines].sort((a, b) => b.pct - a.pct)[0];
  const meAi = clientCell(c);
  const nextAi = c.cells.filter((x) => !x.me && x.v != null).sort((a, b) => (b.v ?? 0) - (a.v ?? 0))[0];
  const lead = c.clientRank === 1 && meAi?.v != null && nextAi?.v != null ? meAi.v - nextAi.v : null;
  const sub = [
    parts.aiN ? `Of ${parts.aiN} answers across ${engines.length} engines${lead != null && lead <= 3 ? `; a ${lead}-answer lead, so one re-check can move it` : ""}.` : "",
    weak && strong && weak.name !== strong.name
      ? (() => {
          const tied = engines.filter((e) => e.pct === weak.pct).map((e) => e.name);
          return tied.length > 1
            ? `Weakest engines: ${tied.join(" and ")}, named in ${weak.hits} of ${weak.of} each (vs ${strong.hits} of ${strong.of} on ${strong.name}).`
            : `Weakest engine: ${weak.name}, named in ${weak.hits} of ${weak.of} (vs ${strong.hits} of ${strong.of} on ${strong.name}).`;
        })()
      : "",
    parts.lost.length ? `${parts.lost.length} questions where AI names others and not you.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const own: Move[] = [];
  if (weak && strong && weak.pct < strong.pct) {
    own.push({
      id: `ai-engine-${slug(weak.name)}`,
      topic: `ai:engine:${weak.name}`,
      title: `Get named in more ${weak.name} answers`,
      gap: `${weak.name} names you in ${weak.hits} of ${weak.of} answers and puts you first in ${weak.first}; ${strong.name} names you in ${strong.hits} of ${strong.of}.`,
      proof: { label: `Answers naming you: on ${strong.name} vs on ${weak.name}`, them: `${strong.hits}/${strong.of}`, us: `${weak.hits}/${weak.of}`, leader: `On ${strong.name}`, usLabel: `You on ${weak.name}` },
      do: `Publish product pages, comparison tables and review roundups written for answer engines, and get them onto the pages ${weak.name} cites.`,
      outcome: `More ${weak.name} answers that name you, re-checked on the same questions each week.`,
      timeToImpact: timeForTopic("ai"),
      effort: "medium",
      impact: "medium",
      team: "AI search/GEO",
      screen: "ai",
    });
  }
  parts.lost.slice(0, 2).forEach((l, i) => own.push(lostQuestionMove(l, i)));
  return { headline: channelLine(c), sub, tone: toneFor(c.clientRank, ranked(c)), moves: pickMoves(sink, parts, "ai", own) };
}

/** The move for one AI question that names rivals and not the client. */
export function lostQuestionMove(l: Lost, i: number): Move {
  return {
    id: `ai-lost-${i + 1}`,
    topic: `ai:lost:${slug(l.q)}`,
    title: `Win the answer: “${l.q}”`,
    gap: `${l.eng} ${l.eng.includes(",") ? "answer" : "answers"} this without you (${l.n} ${l.n === "1" ? "answer" : "answers"}).`,
    proof: { label: "Answers that miss you", them: l.n, us: "0", leader: "" },
    do: "Publish a page that answers this question directly (nutrition table, comparison, FAQ) and pitch it to the roundups the engine cites.",
    outcome: "Named in this answer on the next weekly re-check.",
    timeToImpact: timeForTopic("ai"),
    effort: "low",
    impact: "medium",
    team: "AI search/GEO",
    screen: "ai",
  };
}

function seoTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const kw = parts.kw;
  const branded = ch(parts, "branded");
  const organic = ch(parts, "organic");
  if (kw.empty && !branded && !organic) return null;
  const bd = kw.brandDemand;
  const me = bd.find((b) => b.me);
  const top = bd.find((b) => !b.me && b.rank === 1) ?? bd.find((b) => !b.me);
  let headline = branded ? channelLine(branded) : organic ? channelLine(organic) : kw.headline.title;
  if (me && top && bd.length > 1) {
    headline =
      me.rank === 1
        ? `You lead share of search at ${me.share}%, #1 of ${bd.length}. Next: ${top.short} at ${top.share}%.`
        : `${top.short} leads share of search at ${top.share}% vs your ${me.share}%. You rank #${me.rank} of ${bd.length}.`;
  }
  const sub = [
    !kw.empty ? `${kw.total.volumeLabel} category searches a month.` : "",
    organic && clientCell(organic)?.v != null ? `You are top 3 on ${clientCell(organic)!.v} of ${parts.seo.sov[0]?.of ?? "the"} main keywords.` : "",
    kw.opportunities[0] ? `Biggest open keyword: “${kw.opportunities[0].keyword}”, ${kw.opportunities[0].volumeLabel}/mo.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const own = kw.actions.map((a) => fromAction(a, "seo", "SEO"));
  return { headline, sub, tone: toneFor(me?.rank ?? branded?.clientRank, bd.length || (branded ? ranked(branded) : 0)), moves: pickMoves(sink, parts, "seo", own) };
}

function compTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const v = parts.versus;
  if (v.empty) return null;
  const att = ch(parts, "attention");
  const r = v.record;
  const lead = att ? leaderCell(att) : null;
  const me = att ? clientCell(att) : null;
  const n = att ? ranked(att) : v.overall.length;
  const topB = v.overall[0];
  const mine = r.winLabels.length ? ` (${r.winLabels.join(", ")})` : "";
  const meO = v.overall.find((o) => o.me);
  const rankBit = meO ? ` You rank #${meO.rank} of ${v.overall.length}.` : "";
  const headline =
    topB && !topB.me
      ? `${topB.short} wins ${topB.wins} of ${r.channels} channels; you win ${r.wins}${mine}.${rankBit}`
      : `You win the most channels: ${r.wins} of ${r.channels}${mine}.${rankBit}`;
  const sub = [
    r.tieLabels?.length ? `Level on: ${r.tieLabels.join(", ")}.` : "",
    r.lossLabels.length ? `Behind on: ${r.lossLabels.join(", ")}.` : "",
    att && me && lead && att.clientRank !== 1 ? `Share of attention (an equal-weight blend): ${lead.short} ${lead.label}, you ${me.label}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const clientRank = (k: VersusChannelKey) => v.channels.find((c) => c.k === k)?.clientRank ?? null;
  const rankOf = (k: VersusChannelKey, brand: string) => v.channels.find((c) => c.k === k)?.cells.find((x) => x.brand === brand)?.rank ?? null;
  const own = v.edges
    .filter((e) => {
      const cr = clientRank(e.channel);
      const br = rankOf(e.channel, e.brand);
      return cr != null && br != null && br < cr;
    })
    .map((e) => fromEdge(e, "comp"));
  return { headline, sub, tone: r.lossLabels.length * 2 > r.channels ? "bad" : toneFor(att?.clientRank ?? null, n), moves: pickMoves(sink, parts, "comp", own) };
}

function inflTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const rows = parts.inflRows;
  if (!rows.length) return null;
  const byPlays = [...rows].sort((a, b) => b.playsN - a.playsN);
  const s = parts.inflStats;
  const client = clientName(parts);
  const meRow = byPlays.find((r) => r.brand === client) ?? null;
  const top = byPlays[0];
  const rank = meRow ? byPlays.indexOf(meRow) + 1 : null;
  const x = meRow ? times(top.playsN, meRow.playsN) : "";
  const headline =
    meRow && top && top !== meRow
      ? `${possessive(top.short)} creator tags earn ${x || "more than"} your plays: ${top.plays} vs ${meRow.plays}. You rank #${rank} of ${rows.length}.`
      : meRow
        ? `Your creator tags earn the most plays: ${meRow.plays}, #1 of ${rows.length}.`
        : `${s.creators} creators tagged the brands tracked.`;
  const mineShared = parts.shared.filter((x) => x.tagsClient);
  const sharedWith = [...new Set(mineShared.flatMap((x) => x.brandList).filter((b) => b !== client))];
  const shortOf = (b: string) => rows.find((r) => r.brand === b)?.short ?? b;
  const sharedBit = mineShared.length ? ` ${mineShared.length} ${mineShared.length === 1 ? "creator tags" : "creators tag"} you and ${sharedWith.length === 1 ? shortOf(sharedWith[0]) : "a rival"}.` : "";
  const sub = `${s.creators} creators, ${s.posts} tagged posts; ${s.paid} disclosed as paid.${sharedBit}`;
  const proof: Move["proof"] = { label: "Plays on tagged posts", them: top?.plays ?? "", us: meRow?.plays ?? "", leader: top?.short ?? "" };
  const own: Move[] = [];
  if (top && meRow && top !== meRow && top.topCat) {
    const fit = parts.goodFit.empty ? 0 : parts.goodFit.prospects.filter((p) => !p.alsoSeen).length;
    own.push({
      id: `infl-${slug(top.topCat)}-creators`,
      title: `Brief ${top.topCat.toLowerCase()} creators the way ${top.short} does`,
      gap: `${possessive(top.short)} tags come mostly from ${top.topCat.toLowerCase()} creators (${top.topCatN} of ${top.n}); your top category is ${meRow.topCat.toLowerCase()} (${meRow.topCatN} of ${meRow.n}).`,
      proof,
      do: `Shortlist${fit ? ` from the ${fit} good-fit creators` : ""} and brief 5 ${top.topCat.toLowerCase()} creators for one product each this month.`,
      outcome: `Plays on your tagged posts, tracked weekly against ${possessive(top.short)} ${top.plays}.`,
      timeToImpact: timeFor("medium"),
      effort: "medium",
      impact: "high",
      team: "Influencer",
      screen: "infl",
    });
  }
  if (mineShared.length > 0) {
    own.push({
      id: "infl-lock-shared",
      topic: "infl:shared",
      title: "Sign the creators who post for you and a rival",
      gap: `${mineShared.length} ${mineShared.length === 1 ? "creator tags" : "creators tag"} you${sharedRivalsPhrase(mineShared, sharedWith, shortOf)}.`,
      proof: { label: "Creators tagging you and a rival", them: String(mineShared.length), us: "", leader: "" },
      do: "Offer light ambassador terms (product, early access, a monthly brief) to the creators who already post about you and a rival.",
      outcome: "Tagged posts from these creators, counted here monthly, and whether they still tag rivals.",
      timeToImpact: timeFor("low"),
      effort: "low",
      impact: "medium",
      team: "Influencer",
      screen: "infl",
    });
  }
  if (meRow && meRow.paid === 0) {
    own.push({
      id: "infl-paid-programme",
      title: "Start a small disclosed creator programme",
      gap: `${s.paid} of ${s.posts} tagged posts across the brands are disclosed as paid; none are yours.`,
      proof: { label: "Tagged posts disclosed as paid", them: String(s.paid), us: "0", leader: rows.filter((r) => r.paid > 0 && r !== meRow).map((r) => r.short).join(", ") || "Rivals" },
      do: "Run a monthly cohort of nano creators on a fixed brief, with paid-partnership labels and one format per product.",
      outcome: "A steady base of creator posts you control, measured in plays per post.",
      timeToImpact: timeFor("medium"),
      effort: "medium",
      impact: "medium",
      team: "Influencer",
      screen: "infl",
    });
  }
  return { headline, sub, tone: toneFor(rank, rows.length), moves: pickMoves(sink, parts, "infl", own) };
}

function webTab(parts: TabsInputs, sink: Sink = {}): TabVerdict | null {
  const site = parts.site;
  const speed = ch(parts, "speed");
  if (site.empty && !speed) return null;
  const headline = site.empty ? channelLine(speed!) : site.headline.title;
  const sub = [speed ? channelLine(speed) : "", ...(site.empty ? [] : site.stats.slice(2, 4).map((t) => `${t.l}: ${t.v} (${t.s}).`))].filter(Boolean).join(" ");
  const proof = proofOf(speed);
  const own = site.empty ? [] : site.fixes.map((f) => fromFix(f, proof));
  // tone follows the headline: behind on most dimensions reads as behind, whatever the speed rank
  const behind = site.empty ? null : site.stats.find((t) => /^Dimensions behind/i.test(t.l))?.v.match(/^(\d+) of (\d+)$/);
  const tone: Tone = behind && Number(behind[1]) * 2 > Number(behind[2]) ? "bad" : toneFor(speed?.clientRank ?? null, speed ? ranked(speed) : 0);
  return { headline, sub, tone, moves: pickMoves(sink, parts, "web", own) };
}

/**
 * Every candidate move each tab considered, before its pick of 3 (finished:
 * time to impact and next step filled). lib/insights/screens.ts re-homes and
 * re-picks them per stage screen.
 */
export function tabCandidates(parts: TabsInputs): Sink {
  const sink: Sink = {};
  contentTab(parts, sink);
  adsTab(parts, sink);
  aiTab(parts, sink);
  seoTab(parts, sink);
  compTab(parts, sink);
  inflTab(parts, sink);
  webTab(parts, sink);
  return sink;
}

export function buildTabs(ds: Dataset, parts: TabsInputs): Partial<Record<TabKey, TabVerdict>> {
  void ds;
  const out: Partial<Record<TabKey, TabVerdict>> = {};
  const add = (k: TabKey, v: TabVerdict | null) => {
    if (v && v.headline) out[k] = v;
  };
  add("content", contentTab(parts));
  add("ads", adsTab(parts));
  add("ai", aiTab(parts));
  add("seo", seoTab(parts));
  add("comp", compTab(parts));
  add("infl", inflTab(parts));
  add("web", webTab(parts));
  return out;
}

/**
 * The rivals shared creators also tag, after "you": ", A and B" when every creator tags them all,
 * " and A or B" when the creators split between them, " and a competitor" when none is named.
 */
function sharedRivalsPhrase(creators: { brandList: string[] }[], rivals: string[], shortOf: (b: string) => string): string {
  if (!rivals.length) return " and a competitor";
  const shorts = rivals.map(shortOf);
  if (shorts.length === 1) return ` and ${shorts[0]}`;
  const all = creators.every((c) => rivals.every((r) => c.brandList.includes(r)));
  return all ? `, ${shorts.slice(0, -1).join(", ")} and ${shorts.at(-1)}` : ` and ${shorts.join(" or ")}`;
}
