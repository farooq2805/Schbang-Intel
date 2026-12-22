import type {
  Level,
  Move,
  RedditQuote,
  RedditSentimentKey,
  RedditSentSlice,
  RedditThemeKey,
  RedditThemeView,
  RedditThreadView,
  RedditView,
} from "@/lib/model/dashboard";
import type { Dataset, RedditRow } from "@/lib/model/rows";
import { lexicon, matchesTheme } from "@/lib/shared/reddit-classify";
import { commas, dayMonYear } from "./format";

/**
 * What shoppers say on Reddit (consumer pulse) for the client: themes from
 * the transparent keyword rules in lib/shared/reddit-classify.ts (applied at
 * ingest), upvote-weighted shares and sentiment, short excerpts that link to
 * the thread, the most upvoted threads, a reputation-risk read for the
 * Overview, and moves stated as sentiment / trust metrics.
 *
 * Public consumer opinion and allegations, never verified fact. No usernames
 * (none are stored). Pure: no I/O, no clock; brand names come from the
 * dataset only. Weight of an item = max(1, upvotes).
 */

export const THEME_LABEL: Record<RedditThemeKey, string> = {
  protein_claim: "Protein & label claims",
  listing_accuracy: "App listing vs pack",
  freshness: "Expiry & freshness",
  price_value: "Price & value",
  taste: "Taste & texture",
  hostility: "Anti-brand comments",
  product_love: "Product love",
};

const SENT_LABEL: Record<RedditSentimentKey, string> = { neg: "Negative", mixed: "Mixed", neutral: "No opinion", pos: "Positive" };
const SENT_COLOR: Record<RedditSentimentKey, string> = { neg: "#B42318", mixed: "#E0A43A", neutral: "#C9C9C9", pos: "#0B5A23" };
const SENT_ORDER: RedditSentimentKey[] = ["neg", "mixed", "neutral", "pos"];

export const QUOTE_MAX = 160;
const MIN_QUOTE = 40;

const weight = (r: RedditRow) => Math.max(1, r.upvotes);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Integer percentages that sum to 100 (largest remainder). */
function lr(vals: number[]): number[] {
  const t = sum(vals);
  if (!t) return vals.map(() => 0);
  const raw = vals.map((v) => (v / t) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - sum(out);
  const order = raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const o of order) {
    if (left <= 0) break;
    out[o.i]++;
    left--;
  }
  return out;
}

export function sentimentMix(rows: RedditRow[]): RedditSentSlice[] {
  const w = SENT_ORDER.map((k) => sum(rows.filter((r) => r.sentiment === k).map(weight)));
  const p = lr(w);
  return SENT_ORDER.map((k, i) => ({ k, label: SENT_LABEL[k], pct: p[i], w: `${p[i]}%`, c: SENT_COLOR[k] }));
}

/** Positive minus negative upvotes, as a share of upvotes on items with an opinion (pos, neg, mixed). -100..100. */
export function netSentiment(rows: RedditRow[]): number {
  const by = (k: RedditSentimentKey) => sum(rows.filter((r) => r.sentiment === k).map(weight));
  const opinion = by("pos") + by("neg") + by("mixed");
  return opinion ? Math.round(((by("pos") - by("neg")) / opinion) * 100) : 0;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : String(n));

/** Masks profanity in an excerpt (editorial convention, meaning kept). */
export function mask(s: string): string {
  return s.replace(/\bf[u*]+c?k/gi, (m) => `${m[0]}**k`).replace(/\bshit/gi, (m) => `${m[0]}${m[1]}*t`);
}

/** Cuts at a word boundary to at most `max` chars, adding an ellipsis when cut. */
export function clip(s: string, max = QUOTE_MAX): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.\-–]+$/, "")}…`;
}

const sentences = (s: string) =>
  s
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * The sentence(s) of an item that carry the theme. Each sentence scores +2 if
 * it carries the theme, +2 if it has a word of the wanted polarity
 * (`want`: the theme's direction; "any" = either), +1 for two or more such
 * words, +1 if 40+ chars or it is
 * the post's title (the poster's own headline);
 * the best (earliest on ties) is extended with the next sentences while it fits.
 */
export function excerpt(r: RedditRow, theme: RedditThemeKey | null, want: "neg" | "pos" | "any" = "any"): string {
  const parts = sentences(r.text);
  const head = r.kind === "post" && r.thread_title ? sentences(r.thread_title).length : 0; // the title's sentences lead a post's text
  const score = (p: string, j: number) => {
    const { p: pos, n } = lexicon(p);
    const tone = want === "neg" ? n > 0 : want === "pos" ? pos > 0 : pos + n > 0;
    const strong = (want === "neg" ? n : want === "pos" ? pos : pos + n) >= 2;
    return (theme && matchesTheme(theme, p) ? 2 : 0) + (tone ? 2 : 0) + (strong ? 1 : 0) + (p.length >= 40 || j < head ? 1 : 0);
  };
  let i = 0;
  parts.forEach((p, j) => {
    if (score(p, j) > score(parts[i], i)) i = j;
  });
  let out = parts[i] ?? "";
  for (let j = i + 1; j < parts.length && out.length < 90 && out.length + 1 + parts[j].length <= QUOTE_MAX; j++) out = `${out} ${parts[j]}`;
  return clip(mask(out));
}

function quoteOf(r: RedditRow, theme: RedditThemeKey | null, want: "neg" | "pos" | "any" = "any"): RedditQuote {
  return {
    text: excerpt(r, theme, want),
    upvotes: r.upvotes,
    upvotesLabel: commas(r.upvotes),
    sentiment: r.sentiment,
    kind: r.kind,
    community: r.community,
    date: r.created_at ? dayMonYear(r.created_at.slice(0, 10)) : "",
    url: r.url,
  };
}

/** 1-2 excerpts: most upvoted items whose sentiment fits the theme's direction, different threads first. */
function pickQuotes(rows: RedditRow[], k: RedditThemeKey, net: number, n = 2): RedditQuote[] {
  const want: RedditSentimentKey[] = k === "product_love" || net > 20 ? ["pos", "mixed"] : net < -20 ? ["neg", "mixed"] : ["neg", "mixed", "pos"];
  const cands = rows
    .filter((r) => want.includes(r.sentiment))
    .map((r) => ({ r, q: quoteOf(r, k, want[0] === "pos" ? "pos" : net < -20 ? "neg" : "any") }))
    .filter((x) => x.q.text.length >= MIN_QUOTE)
    .sort((a, b) => b.r.upvotes - a.r.upvotes || a.r.id.localeCompare(b.r.id));
  const out: typeof cands = [];
  // Different threads first (among items with 5+ upvotes), then by upvotes; never the same excerpt twice.
  for (const c of cands) if (out.length < n && c.r.upvotes >= 5 && !out.some((o) => o.r.thread_id === c.r.thread_id)) out.push(c);
  for (const c of cands) if (out.length < n && !out.includes(c) && !out.some((o) => o.q.text === c.q.text)) out.push(c);
  return out.map((x) => x.q);
}

function threadSentiment(net: number): RedditSentimentKey {
  return net <= -15 ? "neg" : net >= 15 ? "pos" : "mixed";
}

export function emptyReddit(): RedditView {
  return {
    empty: true,
    brand: "",
    posts: 0,
    comments: 0,
    communities: [],
    upvotes: 0,
    netSentiment: 0,
    netLabel: "0",
    mix: [],
    themes: [],
    threads: [],
    verdict: "",
    risk: { level: "low", label: "Low", line: "", top: [], quote: null },
    moves: [],
    capturedLabel: "",
    notes: [],
    source: "",
  };
}

const PRODUCT_NOUN = /\b(shakes?|bars?|oats|muesli|powders?|bottles?|bites?|cereal)\b/gi;

/** Most named product noun in these rows, plural: "shakes". */
function productNoun(rows: RedditRow[]): string {
  const n = new Map<string, number>();
  for (const r of rows)
    for (const m of r.text.match(PRODUCT_NOUN) ?? []) {
      let k = m.toLowerCase();
      if (k === "bottle" || k === "bottles") k = "shakes";
      else if (!/s$/.test(k)) k = `${k}s`;
      n.set(k, (n.get(k) ?? 0) + weight(r));
    }
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "orders";
}

function buildMoves(rows: RedditRow[], themes: RedditThemeView[], byTheme: Map<RedditThemeKey, RedditRow[]>): Move[] {
  const t = (k: RedditThemeKey) => themes.find((x) => x.k === k);
  const loud = (k: RedditThemeKey, minShare = 8, maxNet = -20) => {
    const x = t(k);
    return x && x.share >= minShare && x.net <= maxNet ? x : null;
  };
  const proof = (x: RedditThemeView): Move["proof"] => ({ label: `“${x.label}” talk on Reddit, ${x.count} posts and comments (public opinion, not verified)`, them: commas(x.upvotes), us: signed(x.net), leader: "Upvotes", usLabel: "Net sentiment" });
  const stat = (x: RedditThemeView) => `${x.count} posts and comments, ${commas(x.upvotes)} upvotes, net ${signed(x.net)}`;
  const out: Move[] = [];

  const list = loud("listing_accuracy", 5);
  if (list) {
    out.push({
      id: "reddit-listing-accuracy",
      title: "Match every app listing to the current pack",
      gap: `Shoppers allege the app or site listing and the pack they received differ on protein, sugar or ingredients (${stat(list)}).`,
      proof: proof(list),
      do: "Audit every live listing on the quick-commerce apps, marketplaces and your site against the current pack (nutrition panel, ingredients, pack size), fix mismatches through the seller portals and add the back-of-pack image.",
      outcome: "Fewer listing-mismatch complaints and a better net sentiment on Reddit, re-read monthly.",
      timeToImpact: "4-6 weeks",
      effort: "medium",
      impact: "high",
      team: "Quick-commerce/Marketplace",
      screen: "content",
      topic: "reddit:listing-accuracy",
    });
  }
  const claim = loud("protein_claim");
  if (claim) {
    out.push({
      id: "reddit-lab-tests",
      title: "Publish batch lab reports on every pack",
      gap: `Threads question protein, sugar and ingredient claims (${stat(claim)}).`,
      proof: proof(claim),
      do: "Publish batch-wise third-party lab reports (protein, sugar, heavy metals) behind a QR on the pack and on each product page, and link them when replying in threads.",
      outcome: "Fewer claim-doubt comments and a better net sentiment on label talk, tracked monthly.",
      timeToImpact: "4-8 weeks",
      effort: "high",
      impact: "high",
      team: "Community",
      alsoTeams: ["Tech/Web"],
      screen: "content",
      topic: "proof:lab-tests",
    });
  }
  const fresh = loud("freshness", 5);
  if (fresh) {
    const top = [...(byTheme.get("freshness") ?? [])].sort((a, b) => b.upvotes - a.upvotes)[0];
    out.push({
      id: "reddit-freshness-sla",
      title: `Guarantee shelf life on ${productNoun(byTheme.get("freshness") ?? [])} deliveries`,
      gap: `Posts allege short-dated or spoiled deliveries (${stat(fresh)}${top ? `; the top one has ${commas(top.upvotes)} upvotes` : ""}).`,
      proof: proof(fresh),
      do: "Set a minimum remaining shelf life for direct and bulk orders, show the use-by window before checkout, and replace short-dated deliveries without a ticket.",
      outcome: "No new near-expiry threads and a better net sentiment on freshness, re-read monthly.",
      timeToImpact: "4-8 weeks",
      effort: "medium",
      impact: "medium",
      team: "Quick-commerce/Marketplace",
      screen: "content",
      topic: "reddit:freshness",
    });
  }
  const host = t("hostility");
  if (host && host.net < 0 && host.count >= 3) {
    const neg = new Map<string, number>();
    for (const r of rows) if (r.sentiment === "neg" || r.sentiment === "mixed") neg.set(r.community, (neg.get(r.community) ?? 0) + weight(r));
    const subs = [...neg].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([c]) => c).filter(Boolean);
    out.push({
      id: "reddit-community-response",
      title: `Answer threads on ${subs.join(" and ") || "Reddit"} with a named brand account`,
      gap: `Anti-brand comments are upvoted and no brand reply was seen in the threads captured (${stat(host)}).`,
      proof: proof(host),
      do: "Stand up a named brand account that answers threads within 24 hours with facts (lab reports, batch dates, replacement offers), follows each sub's self-promotion rules and never argues.",
      outcome: "More threads with a brand reply and a better net sentiment in those subs, re-read monthly.",
      timeToImpact: "4-8 weeks",
      effort: "medium",
      impact: "medium",
      team: "Community",
      screen: "content",
      topic: "reddit:response",
    });
  }
  const n = { low: 1, medium: 2, high: 3 } as const;
  return out.map((m, i) => ({ m, i })).sort((a, b) => n[b.m.impact] - n[a.m.impact] || n[a.m.effort] - n[b.m.effort] || a.i - b.i).map((x) => x.m);
}

export function buildReddit(ds: Dataset): RedditView {
  const client = ds.brands.find((b) => b.is_client);
  const all = ds.reddit ?? [];
  const rows = client ? all.filter((r) => r.brand_id === client.id && r.text.trim()) : [];
  if (!client || !rows.length) return emptyReddit();

  const posts = rows.filter((r) => r.kind === "post");
  const total = sum(rows.map(weight));
  const net = netSentiment(rows);

  // themes
  const byTheme = new Map<RedditThemeKey, RedditRow[]>();
  for (const r of rows) for (const k of r.themes) byTheme.set(k, [...(byTheme.get(k) ?? []), r]);
  const raw = [...byTheme].map(([k, rs]) => ({ k, rs, w: sum(rs.map(weight)) }));
  const maxW = Math.max(1, ...raw.map((x) => x.w));
  const themes: RedditThemeView[] = raw
    .map(({ k, rs, w }) => {
      const tn = netSentiment(rs);
      const share = Math.round((w / total) * 100);
      return {
        k,
        label: THEME_LABEL[k],
        count: rs.length,
        upvotes: sum(rs.map((r) => r.upvotes)),
        share,
        shareLabel: `${share}%`,
        w: `${Math.max(2, Math.round((w / maxW) * 100))}%`,
        net: tn,
        mix: sentimentMix(rs),
        quotes: pickQuotes(rs, k, tn),
      };
    })
    .sort((a, b) => b.share - a.share || b.count - a.count || a.k.localeCompare(b.k));

  // threads
  const threads: RedditThreadView[] = posts
    .map((p) => {
      const inThread = rows.filter((r) => r.thread_id === p.thread_id);
      const tw = new Map<RedditThemeKey, number>();
      for (const r of inThread) for (const k of r.themes) tw.set(k, (tw.get(k) ?? 0) + weight(r));
      return {
        id: p.thread_id,
        title: p.thread_title,
        community: p.community,
        upvotes: p.upvotes,
        upvotesLabel: commas(p.upvotes),
        comments: p.comments,
        date: p.created_at ? dayMonYear(p.created_at.slice(0, 10)) : "",
        url: p.url,
        sentiment: threadSentiment(netSentiment(inThread)),
        themes: [...tw].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => THEME_LABEL[k]),
      };
    })
    .sort((a, b) => b.upvotes - a.upvotes || a.id.localeCompare(b.id));

  const cw = new Map<string, number>();
  for (const r of rows) if (r.community) cw.set(r.community, (cw.get(r.community) ?? 0) + weight(r));
  const communities = [...cw].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);

  // risk
  const negThemes = themes.filter((x) => x.k !== "product_love" && x.net < 0).sort((a, b) => b.share * -b.net - a.share * -a.net);
  const worst = negThemes[0];
  const level: Level = net <= -25 && worst && worst.share >= 15 ? "high" : net < 0 ? "medium" : "low";
  const topNeg = rows
    .filter((r) => r.sentiment === "neg")
    .map((r) => ({ r, q: quoteOf(r, r.themes[0] ?? null, "neg") }))
    .filter((x) => x.q.text.length >= MIN_QUOTE)
    .sort((a, b) => b.r.upvotes - a.r.upvotes)[0];
  const two = negThemes.slice(0, 2);
  // recency and concentration: one old thread can carry a theme
  const dated = rows.map((r) => r.created_at.slice(0, 10)).filter(Boolean).sort();
  const range = dated.length ? `${dayMonYear(dated[0])} to ${dayMonYear(dated[dated.length - 1])}` : "";
  const topOf = (k: RedditThemeKey) => {
    const rs = byTheme.get(k) ?? [];
    const tot = sum(rs.map((r) => r.upvotes));
    const top = [...rs].sort((a, b) => b.upvotes - a.upvotes)[0];
    return top && tot > 0 ? { pct: Math.round((top.upvotes / tot) * 100), date: dayMonYear(top.created_at.slice(0, 10)) } : null;
  };
  const conc = worst ? topOf(worst.k) : null;
  const riskLine = two.length
    ? `${two.map((x) => x.label).join(" and ")} carry the most-upvoted complaints (net ${two.map((x) => signed(x.net)).join(" and ")}).${conc && conc.pct >= 40 ? ` One thread from ${conc.date} holds ${conc.pct}% of the ${worst!.label.toLowerCase()} upvotes.` : ""}${range ? ` Posts dated ${range}.` : ""}`
    : "No theme leans negative.";

  const brand = client.short || client.name;
  const lead = themes.filter((x) => x.k !== "product_love")[0];
  const verdict =
    net < 0
      ? `Reddit leans negative on ${brand}: net sentiment ${signed(net)} across ${posts.length} threads and ${commas(sum(rows.map((r) => r.upvotes)))} upvotes.${worst ? ` Loudest complaint: ${worst.label.toLowerCase()} (${worst.shareLabel} of upvotes, net ${signed(worst.net)}).` : ""}`
      : `Reddit leans positive on ${brand}: net sentiment ${signed(net)} across ${posts.length} threads.${lead ? ` Most talked about: ${lead.label.toLowerCase()} (${lead.shareLabel} of upvotes).` : ""}`;

  const rivalsCaptured = all.some((r) => r.brand_id !== client.id);
  const bots = rows.filter((r) => /\b(bot|paid|fake) reviews?\b/i.test(r.text)).length;
  const captured = rows.map((r) => r.captured_at).sort().pop() ?? "";
  const notes = [
    "Public consumer opinion and allegations on Reddit, not verified fact. Excerpts are trimmed to 160 characters, profanity is masked and usernames are never shown; each quote links to its thread.",
    rivalsCaptured ? "" : `Only threads about ${brand} were captured in this run, so Reddit gives no rival comparison yet.`,
    "Themes come from keyword rules and sentiment from a word list (no sarcasm or negation handling). An item can carry several themes, so theme shares do not add up to 100%.",
    "Shares and net sentiment are upvote-weighted (an item counts max(1, upvotes)). Net = positive minus negative upvotes, as a share of upvotes on items with an opinion.",
    bots ? `${bots} ${bots === 1 ? "comment alleges" : "comments allege"} that positive reviews in a thread are bots: read the positive quotes with that in mind.` : "",
  ].filter(Boolean);

  return {
    empty: false,
    brand,
    posts: posts.length,
    comments: rows.length - posts.length,
    communities,
    upvotes: sum(rows.map((r) => r.upvotes)),
    netSentiment: net,
    netLabel: signed(net),
    mix: sentimentMix(rows),
    themes,
    threads,
    verdict,
    risk: {
      level,
      label: level === "high" ? "High" : level === "medium" ? "Medium" : "Low",
      line: riskLine,
      top: negThemes.slice(0, 3).map((x) => ({ k: x.k, label: x.label, shareLabel: x.shareLabel, net: x.net })),
      quote: topNeg?.q ?? null,
    },
    moves: buildMoves(rows, themes, byTheme),
    capturedLabel: `${posts.length} threads, ${rows.length - posts.length} comments in ${communities.length} ${communities.length === 1 ? "community" : "communities"}${captured ? `, captured ${dayMonYear(captured.slice(0, 10))}` : ""}`,
    notes,
    source: `Reddit public search${captured ? `, ${dayMonYear(captured.slice(0, 10))}` : ""}`,
  };
}
