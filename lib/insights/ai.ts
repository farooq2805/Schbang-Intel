/**
 * AI visibility: how often ChatGPT, Perplexity and Gemini name the client for
 * its buyer questions, who they name instead, and which sources they cite.
 * Port of the "AI visibility" and "AI deeper" blocks of gen/app.py and
 * gen/enrich.py. Numbers come from the stored ai_answers flags
 * (client_mentioned, client_position, brands_named, others_named,
 * cited_domains); nothing is re-parsed except to normalise untracked
 * product names to brand names.
 */
import type { AiAnswerRow, BrandRow, Dataset } from "@/lib/model/rows";
import type { AiAnswerView, Dashboard, EngineScore, Insight, Lost, Qrow, Sov } from "@/lib/model/dashboard";
import { mean, pyFixed } from "./format";
import { escapeRegExp } from "@/lib/scoring";

export type AiSection = Pick<
  Dashboard,
  "qrows" | "eng" | "sov" | "domains" | "aiTotal" | "aiN" | "hidden" | "lost" | "aiIns"
>;

const GREY_CELL = "background: #F2F2F2; color: #5E5E5E";
const MISSING_CELL = "background: #EFEFEF; color: #5E5E5E";
const MISSING_TAG = "background: #FDE7EF; color: #A1003E";
const OTHER_FILL = "#BDBDBD";
const DEFAULT_FIX = "Publish answer-style content for this question and earn citations on the sources above.";

/** Product descriptor words: a name containing one (or a token with a digit) is a product, not a brand. */
const DESCRIPTORS = new Set([
  "protein", "high", "unsweetened", "no", "zero", "added", "sugar", "sugar-free", "low", "shake", "shakes",
  "milkshake", "oats", "muesli", "bar", "bars", "powder", "super", "plant", "whey", "chocolate", "vanilla",
  "granola", "cereal", "drink", "bites", "cookies", "spread", "butter",
]);
/** Words that say nothing about the category when picking it from the question. */
const QUESTION_STOP = new Set([
  "which", "what", "are", "the", "best", "brand", "brands", "should", "buy", "in", "for", "with", "and", "a",
  "an", "of", "to", "is", "i", "my", "top", "good", "healthy", "high", "protein", "low", "no", "india",
]);
const ARTICLES = new Set(["the", "a", "an"]);

const W_BEFORE = "(?<![\\p{L}\\p{N}_])";
const W_AFTER = "(?![\\p{L}\\p{N}_])";

/** Counter.most_common: count desc, ties in first-seen order. */
function mostCommon(counter: Map<string, number>, n?: number): [string, number][] {
  const out = [...counter.entries()].sort((a, b) => b[1] - a[1]); // stable
  return n === undefined ? out : out.slice(0, n);
}
function bump(counter: Map<string, number>, k: string): void {
  counter.set(k, (counter.get(k) ?? 0) + 1);
}

function pctLabel(n: number, of: number): string {
  return of ? `${pyFixed((n / of) * 100, 0)}%` : "0%";
}

/** Python-style slice on code points. */
function cpSlice(s: string, n: number): { text: string; cut: boolean } {
  const cps = Array.from(s);
  return { text: cps.slice(0, n).join(""), cut: cps.length > n };
}

function excerpt(answer: string): string {
  const clean = answer.replace(/\[\d+\]/g, "").replaceAll("**", "").replaceAll("#", "").trim();
  const { text, cut } = cpSlice(clean, 360);
  return text + (cut ? "…" : "");
}

interface Ctx {
  client: BrandRow;
  brands: BrandRow[]; // client first, then competitors in sort order
  engines: { key: string; label: string }[];
  questions: string[];
  cell: Map<string, AiAnswerRow>;
  rows: AiAnswerRow[];
}

const cellKey = (q: string, e: string) => `${q}\u0000${e}`;

function context(ds: Dataset): Ctx {
  const sorted = [...ds.brands].sort((a, b) => a.sort - b.sort);
  const client = sorted.find((b) => b.is_client);
  if (!client) throw new Error("dataset has no client brand");
  const brands = [client, ...sorted.filter((b) => !b.is_client)];
  const rows = ds.aiAnswers;

  const engineKeys = [...ds.client.ai_engines];
  for (const r of rows) if (!engineKeys.includes(r.engine)) engineKeys.push(r.engine);
  const engines = engineKeys
    .filter((k) => rows.some((r) => r.engine === k))
    .map((k) => ({ key: k, label: rows.find((r) => r.engine === k)?.engine_label ?? k }));

  const questions = [...ds.client.ai_questions];
  for (const r of rows) if (!questions.includes(r.question)) questions.push(r.question);
  const qs = questions.filter((q) => rows.some((r) => r.question === q));

  const cell = new Map<string, AiAnswerRow>();
  for (const r of rows) cell.set(cellKey(r.question, r.engine), r);
  return { client, brands, engines, questions: qs, cell, rows };
}

function clientIn(r: AiAnswerRow, client: BrandRow): boolean {
  return r.client_mentioned || r.brands_named.includes(client.name);
}

/** The prototype's tracked-brand test for untracked names: a tracked brand's first word appears in the name. */
function isTrackedName(name: string, brands: BrandRow[]): boolean {
  return brands.some((b) => {
    const terms = [b.name.split(/\s+/)[0], b.name, b.short, ...b.aliases].filter(
      (t) => t && !ARTICLES.has(t.toLowerCase()),
    );
    return terms.some((t) => name.includes(t));
  });
}

/**
 * Untracked product name -> brand name ("Pintola 26g High Protein Chocolate Oats" -> "Pintola").
 * Cut before the first descriptor or digit token; then, if the answer itself uses a shorter prefix on its own
 * ("Epigamia" in "Epigamia Chocolate Turbo"), use that.
 */
function brandOf(name: string, answer: string): string {
  const toks = name.trim().split(/\s+/);
  let cut = toks.findIndex((t, i) => i > 0 && (/\d/.test(t) || DESCRIPTORS.has(t.toLowerCase())));
  if (cut < 0) return name;
  for (let k = 1; k < cut; k++) {
    const prefix = toks.slice(0, k).map(escapeRegExp).join("\\s+");
    const next = escapeRegExp(toks[k]);
    const re = new RegExp(`${W_BEFORE}${prefix}${W_AFTER}(?!\\s+${next}${W_AFTER})`, "u");
    if (re.test(answer)) {
      cut = k;
      break;
    }
  }
  return toks.slice(0, cut).join(" ");
}

function normOther(name: string, r: AiAnswerRow, ctx: Ctx): string {
  return isTrackedName(name, ctx.brands) ? name : brandOf(name, r.answer_md);
}

function buildQrows(ctx: Ctx, colors: { primary: string; accent: string }): Qrow[] {
  const { client } = ctx;
  return ctx.questions.map((q, i) => {
    const cells: Qrow["cells"] = [];
    const answers: AiAnswerView[] = [];
    let hits = 0;
    for (const e of ctx.engines) {
      const r = ctx.cell.get(cellKey(q, e.key));
      if (!r) {
        cells.push({ label: "–", style: GREY_CELL });
        continue;
      }
      const named = clientIn(r, client);
      if (named) {
        hits++;
        const pos = r.client_position;
        if (pos === 1) cells.push({ label: "#1", style: `background: ${colors.accent}; color: #FFFFFF` });
        else cells.push({ label: pos ? `#${pos}` : "Named", style: `background: ${colors.primary}; color: #0B0A0B` });
      } else {
        cells.push({ label: "Missing", style: MISSING_CELL });
      }
      answers.push({
        engine: e.label,
        named: [...r.brands_named, ...r.others_named.slice(0, 3)].join(", ") || "No tracked brands",
        client: `${client.name} ${named ? "named" : "missing"}`,
        clientStyle: named ? `background: ${colors.primary}; color: #0B0A0B` : MISSING_TAG,
        excerpt: excerpt(r.answer_md),
        sources: r.cited_domains.slice(0, 5).join(", ") || "none listed",
      });
    }
    return { i, q, cells, hits: `${hits}/${ctx.engines.length}`, answers };
  });
}

function buildEng(ctx: Ctx): EngineScore[] {
  return ctx.engines.map((e) => {
    const rs = ctx.rows.filter((r) => r.engine === e.key);
    const h = rs.filter((r) => clientIn(r, ctx.client)).length;
    const first = rs.filter((r) => clientIn(r, ctx.client) && r.client_position === 1).length;
    const pct = rs.length ? Number(pyFixed((h / rs.length) * 100, 0)) : 0;
    return { name: e.label, hits: h, of: rs.length, pct, first, w: pctLabel(h, rs.length) };
  });
}

function buildSov(ctx: Ctx, aiTotal: number, accent: string): Sov[] {
  const n0 = ctx.rows.length;
  return ctx.brands.map((b) => {
    const me = b.is_client;
    const n = me ? aiTotal : ctx.rows.filter((r) => r.brands_named.includes(b.name)).length;
    return {
      brand: b.name,
      short: b.short,
      logo: b.logo_path ?? "",
      n,
      pct: pctLabel(n, n0),
      w: pctLabel(n, n0),
      fill: me ? accent : OTHER_FILL,
      bold: me ? "font-weight: 700" : "color: #5E5E5E",
    };
  });
}

/** Category word for a product pick, taken from the question it was named for ("oats", "shakes"). */
function categoryFrom(question: string, product: string): string | null {
  const p = product.toLowerCase();
  for (const raw of question.toLowerCase().split(/[^\p{L}\p{N}-]+/u)) {
    if (!raw || QUESTION_STOP.has(raw)) continue;
    const stem = raw.endsWith("s") ? raw.slice(0, -1) : raw;
    if (stem.length >= 3 && p.includes(stem)) return raw;
  }
  return null;
}

function joinAnd(xs: string[]): string {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

export function buildAi(ds: Dataset): AiSection {
  const ctx = context(ds);
  const { client, rows } = ctx;
  const colors = ds.client.brand_colors;

  const qrows = buildQrows(ctx, colors);
  const eng = buildEng(ctx);
  const aiTotal = rows.filter((r) => clientIn(r, client)).length;
  const aiN = rows.length;
  const sov = buildSov(ctx, aiTotal, colors.accent);

  const domc = new Map<string, number>();
  for (const r of rows) for (const d of r.cited_domains) bump(domc, d);
  const domains = mostCommon(domc, 8).map(([d, n]) => ({ d, n }));

  // Untracked brands the engines recommend. Product names are normalised to their brand.
  const hiddenC = new Map<string, number>();
  const picks = new Map<string, { engine: string; question: string; product: string }>(); // product-level picks
  for (const r of rows) {
    for (const o of r.others_named) {
      if (isTrackedName(o, ctx.brands)) continue;
      const name = brandOf(o, r.answer_md);
      bump(hiddenC, name);
      if (name !== o && !picks.has(name)) picks.set(name, { engine: r.engine, question: r.question, product: o });
    }
  }
  const hiddenRanked = mostCommon(hiddenC);
  const hidden = hiddenRanked.slice(0, 12).map(([b, n]) => ({ b, n }));

  // Questions where at least one engine leaves the client out, and who is named instead.
  const fixes = ds.notes?.aiFixes ?? {};
  const fixFor = (q: string): string => {
    if (fixes[q]) return fixes[q];
    const ql = q.toLowerCase();
    const k = Object.keys(fixes).find(
      (key) => ql.includes(key.slice(0, 30).toLowerCase()) || key.toLowerCase().includes(ql.slice(0, 30)),
    );
    return k ? fixes[k] : DEFAULT_FIX;
  };
  const lost: Lost[] = [];
  for (const q of ctx.questions) {
    const miss = ctx.engines
      .map((e) => ({ e, r: ctx.cell.get(cellKey(q, e.key)) }))
      .filter((x): x is { e: { key: string; label: string }; r: AiAnswerRow } => !!x.r && !clientIn(x.r, client));
    if (!miss.length) continue;
    const winners = new Map<string, number>();
    for (const { r } of miss) {
      for (const n of r.brands_named) bump(winners, n);
      for (const o of r.others_named.slice(0, 3)) bump(winners, normOther(o, r, ctx));
    }
    lost.push({
      q,
      eng: miss.map((m) => m.e.label).join(", "),
      n: String(miss.length),
      win: mostCommon(winners, 4).map(([k]) => k).join(", ") || "No brand named: a generic answer, still open",
      fix: fixFor(q),
    });
  }

  // Insights
  const ranks = rows.filter((r) => clientIn(r, client) && r.client_position).map((r) => r.client_position as number);
  const firsts = ranks.filter((x) => x === 1).length;
  const aiIns: Insight[] = [];
  aiIns.push({
    h: ranks.length ? `Average rank when named: #${pyFixed(mean(ranks), 1)}` : `${client.name} is not ranked yet`,
    p: `${client.name} is ranked first in ${firsts} of ${ranks.length} answers that name it. When AI knows you, it recommends you.`,
    c: "#006C10",
  });

  const label = (k: string) => ctx.engines.find((e) => e.key === k)?.label ?? k;
  const pickEngineCount = new Map<string, number>();
  for (const p of picks.values()) bump(pickEngineCount, p.engine);
  const productEngine = mostCommon(pickEngineCount, 1)[0]?.[0];
  const pickList = hiddenRanked
    .map(([b]) => ({ b, p: picks.get(b) }))
    .filter((x) => x.p && x.p.engine === productEngine)
    .slice(0, 2)
    .map((x) => {
      const cat = categoryFrom(x.p!.question, x.p!.product);
      return cat ? `${x.b} ${cat}` : x.b;
    });
  aiIns.push({
    h: `${hiddenC.size} brands you don’t track are being recommended`,
    p: pickList.length
      ? `${label(productEngine!)} names product-level picks like ${joinAnd(pickList)}. These are the challengers to watch.`
      : "AI engines name these brands alongside yours. These are the challengers to watch.",
    c: "#FF6428",
  });

  if (eng.length) {
    const worst = eng.reduce((a, b) => (b.first < a.first ? b : a));
    const best = eng.reduce((a, b) => (b.hits > a.hits ? b : a));
    const rest = eng.filter((e) => e !== best);
    const sameHits = rest.length > 0 && rest.every((e) => e.hits === rest[0].hits);
    const restText = sameHits
      ? `${joinAnd(rest.map((e) => e.name))} in ${rest[0].hits}`
      : rest.map((e) => `${e.name} in ${e.hits}`).join(", ");
    const tail =
      productEngine && label(productEngine) === worst.name
        ? `${worst.name} also picks products over brands, so it needs product pages and reviews written for answer engines.`
        : `${worst.name} needs product pages and reviews written for answer engines.`;
    aiIns.push({
      h: `${worst.name} ranks you first least often`,
      p: `${best.name} names ${client.name} in ${best.hits} of ${best.of} answers${rest.length ? `; ${restText}` : ""}. ${tail}`,
      c: "#DC3C3D",
    });
  }

  return { qrows, eng, sov, domains, aiTotal, aiN, hidden, lost, aiIns };
}
