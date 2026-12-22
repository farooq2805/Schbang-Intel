import type { SerpQueryRow, SerpResultRow } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { isObj, list, normDomain, num, numOrNull, obj, str } from "../util";

/**
 * apify/google-search-scraper for the client's category keywords
 * (client.seo_keywords) -> one SerpQueryRow per keyword (People also ask,
 * related searches, AI Overview) plus one SerpResultRow per organic result
 * (extra table serp_results). Page one only, desktop, English, Google in the
 * client's country. Paid results and shopping units are not stored.
 */

export const MAX_SEO_KEYWORDS = 30;
export const SNIPPET_MAX = 300;
export const AI_OVERVIEW_MAX = 1500;

/** Keywords as searched: trimmed, lower-case, de-duplicated, capped. */
export function seoKeywords(keywords: string[] | undefined, max = MAX_SEO_KEYWORDS): string[] {
  const out: string[] = [];
  for (const k of keywords ?? []) {
    const s = str(k).trim().replace(/\s+/g, " ").toLowerCase();
    if (s && !out.includes(s)) out.push(s);
  }
  return out.slice(0, max);
}

/** Google AI Overview text without the scraper's highlight markers. */
export function aiOverviewText(v: unknown): string | null {
  const o = obj(v);
  const raw = str(o.content) || str(o.text);
  if (!raw) return null;
  const t = raw
    .replace(/\[Highlight (?:start|end)\]/gi, "")
    .replace(/[ \t]+/g, " ")
    .trim();
  return t ? t.slice(0, AI_OVERVIEW_MAX) : null;
}

export const googleSearch: ActorSource<SerpQueryRow> = {
  source: "serp",
  actorId: "apify~google-search-scraper",
  table: "serp_queries",
  onConflict: "client_id,keyword,fetched_at",
  timeoutSecs: 300,
  memoryMbytes: 1024,
  maxTotalChargeUsd: 1,
  maxItems: MAX_SEO_KEYWORDS,

  buildInput(client) {
    const queries = seoKeywords(client.seo_keywords);
    if (!queries.length) return null;
    return {
      queries: queries.join("\n"),
      maxPagesPerQuery: 1,
      countryCode: (client.country || "in").toLowerCase(),
      languageCode: "en",
      searchLanguage: "en",
      mobileResults: false,
      includeUnfilteredResults: false,
      saveHtml: false,
      saveHtmlToKeyValueStore: false,
      focusOnPaidAds: false,
    };
  },

  normalise(items, ctx) {
    const rows: SerpQueryRow[] = [];
    const results: SerpResultRow[] = [];
    const seen = new Set<string>();
    const fetched_at = ctx.capturedAt;
    for (const it of items) {
      if (!isObj(it) || it["#error"] === true || it.error) continue;
      const q = obj(it.searchQuery);
      const keyword = str(q.term).trim().replace(/\s+/g, " ").toLowerCase();
      if (!keyword || seen.has(keyword)) continue;
      if (num(q.page, 1) > 1) continue; // page one only
      seen.add(keyword);
      rows.push({
        client_id: ctx.client.id,
        keyword,
        country: str(q.countryCode, ctx.client.country).toUpperCase(),
        people_also_ask: list(it.peopleAlsoAsk)
          .filter(isObj)
          .map((p) => str(p.question).trim())
          .filter(Boolean),
        related_searches: list(it.relatedQueries)
          .filter(isObj)
          .map((r) => str(r.title).trim())
          .filter(Boolean),
        total_results: numOrNull(it.resultsTotal),
        ai_overview: aiOverviewText(it.aiOverview),
        fetched_at,
      });
      const positions = new Set<number>();
      list(it.organicResults)
        .filter(isObj)
        .forEach((r, i) => {
          const url = str(r.url).trim();
          if (!/^https?:\/\//i.test(url)) return;
          const position = num(r.position, i + 1) || i + 1;
          if (positions.has(position)) return;
          positions.add(position);
          results.push({
            client_id: ctx.client.id,
            keyword,
            position,
            url,
            domain: normDomain(url),
            title: str(r.title).trim(),
            snippet: str(r.description).trim().slice(0, SNIPPET_MAX),
            fetched_at,
          });
        });
    }
    return {
      rows,
      media: [],
      extra: [{ table: "serp_results", onConflict: "client_id,keyword,position,fetched_at", rows: results }],
    };
  },
};
