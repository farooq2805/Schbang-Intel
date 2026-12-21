import type { AiAnswerRow, BrandRow } from "@/lib/model/rows";
import { escapeRegExp, findMentions } from "@/lib/scoring";
import type { ActorSource } from "../types";
import { bool, isObj, isoOrNull, list, normDomain, numOrNull, obj, sameOrSubdomain, shortHash, str, strList, uniq } from "../util";

/**
 * hyperbach~ai-search-answers -> AiAnswerRow (one per question x engine).
 *
 * Tolerant of flattened exports: list/object fields may be JSON or Python-repr
 * strings and booleans may be "True"/"False" (see lib/ingest/util.ts `loose`).
 * Tracked brands are found in the answer text by name, short name and aliases
 * (whole-word, lib/scoring.ts), ordered by first appearance; the actor's own
 * `brands_named` adds any it found that the text match missed.
 */

export const ENGINE_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  gemini: "Gemini",
  claude: "Claude",
  copilot: "Copilot",
  google_ai_overview: "Google AI Overview",
  ai_overview: "Google AI Overview",
  google_ai_mode: "Google AI Mode",
  grok: "Grok",
};

export const engineLabel = (engine: string) =>
  ENGINE_LABELS[engine] ?? engine.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Name, short name and aliases of a brand (non-empty, unique). */
export const brandTerms = (b: BrandRow) => uniq([b.name, b.short, ...(b.aliases ?? [])].map((t) => str(t).trim()).filter(Boolean), (t) => t.toLowerCase());

/** Index of the first whole-word match of any term, or -1. */
function firstIndex(text: string, terms: string[]): number {
  let best = -1;
  for (const t of findMentions(text, terms)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])${t.trim().split(/\s+/).map(escapeRegExp).join("\\s+")}(?![\\p{L}\\p{N}_])`, "iu");
    const m = re.exec(text);
    if (m && (best < 0 || m.index < best)) best = m.index;
  }
  return best;
}

/** Tracked brands named in `text` (brand names), in order of first appearance; `extra` (actor-reported names) appended. */
export function trackedBrandsNamed(text: string, brands: BrandRow[], extra: string[] = []): string[] {
  const hits = brands
    .map((b) => ({ b, at: firstIndex(text, brandTerms(b)) }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at || a.b.sort - b.b.sort)
    .map((h) => h.b.name);
  for (const e of extra) {
    const b = matchBrand(e, brands);
    if (b && !hits.includes(b.name)) hits.push(b.name);
  }
  return hits;
}

/** Tracked brand that a reported name is exactly (name / short / alias, case-insensitive). */
export function matchBrand(name: string, brands: BrandRow[]): BrandRow | undefined {
  const n = name.trim().toLowerCase();
  return brands.find((b) => brandTerms(b).some((t) => t.toLowerCase() === n));
}

function citedDomains(it: Record<string, unknown>): string[] {
  const direct = strList(it.cited_domains);
  const fromSources = list(it.sources).map((s) => {
    const o = obj(s);
    return str(o.domain) || str(o.url) || (typeof s === "string" ? s : "");
  });
  return uniq([...direct, ...(direct.length ? [] : fromSources)].map(normDomain).filter(Boolean));
}

export const aiAnswers: ActorSource<AiAnswerRow> = {
  source: "ai_answers",
  actorId: "hyperbach~ai-search-answers",
  table: "ai_answers",
  onConflict: "id",
  timeoutSecs: 285,
  memoryMbytes: 512,

  buildInput(client, brands) {
    const me = brands.find((b) => b.is_client);
    if (!me || !client.ai_questions?.length || !client.ai_engines?.length) return null;
    const others = brands.filter((b) => !b.is_client);
    return {
      queries: client.ai_questions,
      engines: client.ai_engines,
      country: client.country,
      language: "en",
      readMode: "auto",
      repeats: 1,
      brand: me.name,
      brandAliases: me.aliases ?? [],
      brandDomain: me.domain ? normDomain(me.domain) : undefined,
      competitors: others.map((b) => b.name),
      competitorDomains: others.map((b) => (b.domain ? normDomain(b.domain) : "")).filter(Boolean),
      maxItems: client.ai_questions.length * client.ai_engines.length + 6,
    };
  },

  normalise(items, ctx) {
    const me = ctx.brands.find((b) => b.is_client);
    const rows: AiAnswerRow[] = [];
    const seen = new Set<string>();
    for (const raw of items) {
      if (!isObj(raw)) continue;
      const it = raw;
      const rowType = str(it.row_type);
      if (rowType && rowType !== "answer") continue;
      const status = str(it.status).toLowerCase();
      const answer = str(it.answer_markdown ?? it.answer ?? it.answer_text);
      if (status && status !== "answered" && !answer) continue;
      const question = str(it.query ?? it.question).trim();
      const engine = str(it.engine).trim().toLowerCase();
      if (!question || !engine || !answer.trim()) continue;
      const id = `ai-${shortHash(`${ctx.client.id}|${question}`)}-${engine}`;
      if (seen.has(id)) continue; // repeats: keep the first answer
      seen.add(id);

      const reported = strList(it.brands_named);
      const named = trackedBrandsNamed(answer, ctx.brands, reported);
      const others = uniq(reported.map((s) => s.trim()).filter((s) => s && !matchBrand(s, ctx.brands)), (s) => s.toLowerCase());
      const domains = citedDomains(it);
      const actorIsForClient = !it.brand || (me && matchBrand(str(it.brand), [me]));
      const mentioned = Boolean(me && (named.includes(me.name) || (actorIsForClient && bool(it.brand_mentioned))));
      const actorPos = actorIsForClient ? numOrNull(it.brand_position) : null;
      const textPos = me && named.includes(me.name) ? named.indexOf(me.name) + 1 : null;
      const position = mentioned ? (actorPos && actorPos > 0 ? Math.round(actorPos) : textPos) : null;
      const cited = Boolean(
        me && ((actorIsForClient && bool(it.brand_cited)) || (me.domain && domains.some((d) => sameOrSubdomain(d, me.domain!)))),
      );
      rows.push({
        id,
        client_id: ctx.client.id,
        question,
        engine,
        engine_label: engineLabel(engine),
        answer_md: answer,
        client_mentioned: mentioned,
        client_position: position,
        client_cited: cited,
        brands_named: named,
        others_named: others,
        cited_domains: domains,
        captured_at: isoOrNull(it.scraped_at ?? it.answered_at) ?? ctx.capturedAt,
      });
    }
    return { rows, media: [] };
  },
};
