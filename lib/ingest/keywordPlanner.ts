/**
 * Google Keyword Planner export -> KeywordVolumeRow[].
 *
 * Keyword Planner's "Download keyword ideas" CSV is UTF-16LE (with a BOM),
 * tab-separated, and starts with two title lines ("Keyword Stats …" and the
 * date range) before the header. Columns used:
 *   Keyword, Currency, Avg. monthly searches, Three month change, YoY change,
 *   Competition, Competition (indexed value), Top of page bid (low range),
 *   Top of page bid (high range), Searches: Mon YYYY (one per month).
 * The parser also accepts UTF-8 and comma-separated files (Google Sheets
 * re-exports), and finds the header row wherever it is.
 *
 * Honesty rules:
 * - Nothing is estimated. An empty or "--" cell is null.
 * - Without active ad spend Keyword Planner shows a range ("1K – 10K") instead
 *   of a number: `volume` stays null and the range is kept in `volume_range`.
 * - Bids are stored in the *_usd fields only when the export's currency is
 *   USD; other currencies are reported as a warning and left null (no FX
 *   conversion is invented).
 */
import type { BrandRow, KeywordGroup, KeywordTier, KeywordVolumeRow } from "@/lib/model/rows";

export interface PlannerParseOptions {
  clientId: string;
  country: string; // "IN"
  language?: string; // "en"
  capturedAt: string; // ISO timestamp for captured_at
  /** Keywords the client tracks as seeds (group "seed"). */
  seeds?: string[];
  /** Tracked brands: a keyword naming one is group "brand" with its brand_id. */
  brands?: Pick<BrandRow, "id" | "name" | "short" | "aliases">[];
  /** Label for `source`. */
  sourceLabel?: string;
  /** Tier of every row in this export (the Keyword Planner round it came from); omitted = left for insights to derive. */
  tier?: KeywordTier | null;
}

export interface PlannerParseResult {
  rows: KeywordVolumeRow[];
  warnings: string[];
  dateRange: string | null; // the export's second title line, when present
}

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** Decodes a Keyword Planner file: UTF-16LE/BE with BOM, UTF-16LE without BOM (detected by NUL bytes), else UTF-8. */
export function decodePlannerBuffer(buf: Uint8Array): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf.subarray(2));
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder("utf-16be").decode(buf.subarray(2));
  if (buf.length >= 4 && buf[1] === 0 && buf[3] === 0) return new TextDecoder("utf-16le").decode(buf);
  const s = new TextDecoder("utf-8").decode(buf);
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** Splits one delimited line, honouring double quotes ("a, b" and "" escapes). */
export function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

const isBlank = (v: string | undefined): boolean => v === undefined || v === "" || v === "--" || v === "-" || v === "—";

/** "1,000" -> 1000, "1.2K" -> null (not a number Keyword Planner writes), "" -> null. */
export function parseNumber(v: string | undefined): number | null {
  if (isBlank(v)) return null;
  const s = (v as string).replace(/[,\s\u00a0]/g, "").replace(/^[^\d.-]+/, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** "+900%", "-50%", "0%" -> 900, -50, 0; blank -> null. */
export function parsePct(v: string | undefined): number | null {
  if (isBlank(v)) return null;
  const s = (v as string).replace(/[%\s,+]/g, "").replace(/[−–]/g, "-");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** "1K – 10K" style ranges (Keyword Planner without spend). */
const RANGE = /^\s*[\d.,]+\s*[KMB]?\s*[–—-]\s*[\d.,]+\s*[KMB]?\s*$/i;

/** "Searches: Dec 2025" -> "2025-12". */
export function monthOfHeader(h: string): string | null {
  const m = h.match(/^searches:\s*([a-z]{3})[a-z]*\s+(\d{4})$/i);
  if (!m) return null;
  const mm = MONTHS[m[1].toLowerCase()];
  return mm ? `${m[2]}-${mm}` : null;
}

function groupOf(keyword: string, seeds: Set<string>, brands: PlannerParseOptions["brands"]): { group: KeywordGroup; brand_id: string | null } {
  const k = keyword.toLowerCase();
  for (const b of brands ?? []) {
    const names = [b.name, b.short, ...(b.aliases ?? [])].filter((n) => n && n.length >= 3).map((n) => n.toLowerCase());
    if (names.some((n) => k.includes(n) || k.replace(/\s+/g, "").includes(n.replace(/\s+/g, "")))) return { group: "brand", brand_id: b.id };
  }
  return { group: seeds.has(k) ? "seed" : "category", brand_id: null };
}

export function parseKeywordPlanner(text: string, opts: PlannerParseOptions): PlannerParseResult {
  const lines = text.split(/\r?\n/);
  const warnings: string[] = [];
  const hi = lines.findIndex((l) => /^\s*"?keyword"?\s*[\t,]/i.test(l));
  if (hi < 0) return { rows: [], warnings: ["No header row starting with “Keyword” found."], dateRange: null };
  const sep = lines[hi].includes("\t") ? "\t" : ",";
  const header = splitLine(lines[hi], sep);
  const col = (name: RegExp): number => header.findIndex((h) => name.test(h));
  const iKw = col(/^keyword$/i);
  const iCur = col(/^currency$/i);
  const iAvg = col(/^avg\.? monthly searches$/i);
  const i3m = col(/^three month change$/i);
  const iYoy = col(/^yoy change$/i);
  const iComp = col(/^competition$/i);
  const iCompIx = col(/^competition \(indexed value\)$/i);
  const iLow = col(/^top of page bid \(low range\)$/i);
  const iHigh = col(/^top of page bid \(high range\)$/i);
  const monthCols = header.map((h, i) => ({ i, month: monthOfHeader(h) })).filter((x): x is { i: number; month: string } => !!x.month);
  for (const [name, i] of [
    ["Avg. monthly searches", iAvg],
    ["Competition", iComp],
  ] as const) {
    if (i < 0) warnings.push(`Column “${name}” is missing; its values are left empty.`);
  }
  const dateRange = hi >= 2 ? lines[1].replace(/^\uFEFF/, "").split(sep)[0].trim() || null : null;
  const seeds = new Set((opts.seeds ?? []).map((s) => s.toLowerCase().trim()));
  const rows: KeywordVolumeRow[] = [];
  const seen = new Set<string>();
  const nonUsd = new Set<string>();
  let ranges = 0;

  for (const line of lines.slice(hi + 1)) {
    if (!line.trim()) continue;
    const c = splitLine(line, sep);
    const keyword = (c[iKw] ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!keyword || seen.has(keyword)) continue;
    seen.add(keyword);
    const currency = iCur >= 0 ? (c[iCur] ?? "").toUpperCase() : "";
    const avgRaw = iAvg >= 0 ? c[iAvg] : undefined;
    const range = avgRaw && RANGE.test(avgRaw) ? avgRaw.replace(/\s*[–—-]\s*/, " – ") : null;
    if (range) ranges++;
    const monthly = monthCols
      .map(({ i, month }) => ({ month, volume: parseNumber(c[i]) }))
      .filter((m): m is { month: string; volume: number } => m.volume !== null)
      .sort((a, b) => a.month.localeCompare(b.month));
    const last = monthly[monthly.length - 1]?.volume ?? null;
    const prev = monthly[monthly.length - 2]?.volume ?? null;
    const usd = currency === "USD";
    if (!usd && currency && (parseNumber(c[iLow]) !== null || parseNumber(c[iHigh]) !== null)) nonUsd.add(currency);
    const compRaw = iComp >= 0 ? (c[iComp] ?? "").toUpperCase() : "";
    const competition = compRaw === "LOW" || compRaw === "MEDIUM" || compRaw === "HIGH" ? compRaw : null;
    const { group, brand_id } = groupOf(keyword, seeds, opts.brands);
    rows.push({
      client_id: opts.clientId,
      keyword,
      country: opts.country.toUpperCase(),
      language: opts.language ?? "en",
      volume: range ? null : parseNumber(avgRaw),
      monthly,
      cpc_usd: null, // Keyword Planner exports bids, not a CPC
      bid_low_usd: usd ? parseNumber(c[iLow]) : null,
      bid_high_usd: usd ? parseNumber(c[iHigh]) : null,
      competition,
      competition_index: iCompIx >= 0 ? parseNumber(c[iCompIx]) : null,
      difficulty: null, // not a Keyword Planner metric
      intent: null, // not a Keyword Planner metric
      trend: null, // provider label; Keyword Planner has none
      mom_change_pct: last !== null && prev ? Math.round(((last - prev) / prev) * 1000) / 10 : null,
      qoq_change_pct: i3m >= 0 ? parsePct(c[i3m]) : null,
      yoy_change_pct: iYoy >= 0 ? parsePct(c[iYoy]) : null,
      group,
      brand_id,
      captured_at: opts.capturedAt,
      volume_range: range,
      source: opts.sourceLabel ?? "Google Keyword Planner export",
      ...(opts.tier ? { tier: opts.tier } : {}),
    });
  }
  if (nonUsd.size) warnings.push(`Bids are in ${[...nonUsd].join(", ")}, not USD: left empty (the *_usd fields are never converted).`);
  if (ranges) warnings.push(`${ranges} keyword(s) show a range (no active ad spend on the account): volume left empty, range kept in volume_range.`);
  return { rows, warnings, dateRange };
}

/**
 * Replaces rows with the same keyword (case-insensitive) and keeps the rest in their order; new keywords are appended.
 * A replaced row keeps its list membership (seed/brand/trend) and its tier when it had one (the tiered seed list is
 * the analyst's call; a later round that also returns the keyword does not move it). An import is a measurement, so
 * `not_measured` is dropped.
 */
export function mergeKeywordRows(existing: KeywordVolumeRow[], incoming: KeywordVolumeRow[]): { rows: KeywordVolumeRow[]; replaced: number; added: number } {
  const inc = new Map(incoming.map((r) => [r.keyword.toLowerCase(), r]));
  let replaced = 0;
  const rows = existing.map((r) => {
    const n = inc.get(r.keyword.toLowerCase());
    if (!n) return r;
    replaced++;
    inc.delete(r.keyword.toLowerCase());
    const out: KeywordVolumeRow = { ...n, group: r.group, brand_id: r.brand_id ?? n.brand_id };
    const tier = r.tier ?? n.tier;
    if (tier) out.tier = tier;
    else delete out.tier;
    delete out.not_measured;
    return out;
  });
  return { rows: [...rows, ...inc.values()], replaced, added: inc.size };
}

// ---------------------------------------------------------------------------
// Tiers: the five keyword tiers of docs/keyword-planner (brand, generic,
// product, competitor, shelf rival), from a tier label, a round number or a
// Keyword Planner file name.
// ---------------------------------------------------------------------------

/** Round order of the tiers, as docs/keyword-planner/EXTENSION_PROMPT.md runs them (round 1 = brand ... round 5 = shelf rivals). */
export const TIER_ROUNDS: readonly KeywordTier[] = ["brand", "generic", "product", "competitor", "shelf-rival"];

/** "1-brand", "brand", "1", "round-5", "shelf", "shelf-rival", "competitors" -> the tier; anything else -> null. */
export function parseTier(v: string | null | undefined): KeywordTier | null {
  const s = (v ?? "").toLowerCase().trim();
  if (!s) return null;
  const n = /^(?:round[-_ ]?)?([1-5])(?:\b|[-_ ]|$)/.exec(s);
  if (n) return TIER_ROUNDS[Number(n[1]) - 1];
  const word = s.replace(/^[1-5][-_ ]*/, "");
  if (/^brand/.test(word)) return "brand";
  if (/^generic/.test(word)) return "generic";
  if (/^product/.test(word)) return "product";
  if (/^competitor/.test(word)) return "competitor";
  if (/^shelf/.test(word)) return "shelf-rival";
  return null;
}

/** The tier of a Keyword Planner round file: "round-4-muscleblaze.csv" -> "competitor", "round_2_generic (1).csv" -> "generic"; no round number -> null. */
export function tierFromFileName(name: string): KeywordTier | null {
  const base = name.split(/[\\/]/).pop() ?? "";
  const m = /round[-_ ]?([1-5])(?!\d)/i.exec(base);
  return m ? TIER_ROUNDS[Number(m[1]) - 1] : null;
}

/** One line of the tiered seed list (docs/keyword-planner/keywords-tiered.csv: tier,line,keyword). */
export interface TieredSeed {
  tier: KeywordTier;
  line: string; // the product line or brand the seed belongs to ("protein bar", "all", a rival's name)
  keyword: string; // lower-case
}

/** Parses the tiered seed list; rows with an unknown tier or no keyword are skipped and reported. */
export function parseTieredSeeds(text: string): { seeds: TieredSeed[]; warnings: string[] } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const warnings: string[] = [];
  const header = splitLine(lines[0] ?? "", ",").map((h) => h.toLowerCase());
  const iT = header.indexOf("tier");
  const iL = header.indexOf("line");
  const iK = header.indexOf("keyword");
  if (iT < 0 || iK < 0) return { seeds: [], warnings: ["Header must have tier and keyword columns (tier,line,keyword)."] };
  const seen = new Set<string>();
  const seeds: TieredSeed[] = [];
  lines.slice(1).forEach((l, i) => {
    const c = splitLine(l, ",");
    const keyword = (c[iK] ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    const tier = parseTier(c[iT]);
    if (!keyword || !tier) {
      warnings.push(`Line ${i + 2} skipped: ${!keyword ? "no keyword" : `unknown tier "${c[iT]}"`}.`);
      return;
    }
    if (seen.has(keyword)) return;
    seen.add(keyword);
    seeds.push({ tier, line: iL >= 0 ? (c[iL] ?? "").trim() : "", keyword });
  });
  return { seeds, warnings };
}

export interface SeedTierOptions {
  clientId: string;
  country: string;
  language?: string;
  /** ISO timestamp put on the not-measured rows (the day the seed list was added; not a measurement). */
  addedAt: string;
  /** Tracked brand a keyword names (lib/shared/brand-terms brandTermMatcher), for brand and competitor seeds. */
  brandOf: (keyword: string) => string | null;
  sourceLabel?: string;
}

/**
 * Puts the seed list's tier on the keyword rows it names and appends one row per seed that has no row yet, with
 * `volume: null` and `not_measured: true`: nothing is estimated, the row only says the keyword is planned and not
 * measured. Existing rows keep every measured value.
 */
export function applySeedTiers(existing: KeywordVolumeRow[], seeds: TieredSeed[], opts: SeedTierOptions): { rows: KeywordVolumeRow[]; tagged: number; added: number } {
  const byKw = new Map(seeds.map((s) => [s.keyword, s]));
  let tagged = 0;
  const have = new Set<string>();
  const rows = existing.map((r) => {
    const k = r.keyword.toLowerCase().trim();
    have.add(k);
    const s = byKw.get(k);
    if (!s) return r;
    tagged++;
    return { ...r, tier: s.tier };
  });
  const added: KeywordVolumeRow[] = seeds
    .filter((s) => !have.has(s.keyword))
    .map((s) => {
      const id = s.tier === "brand" || s.tier === "competitor" ? opts.brandOf(s.keyword) : null;
      return {
        client_id: opts.clientId,
        keyword: s.keyword,
        country: opts.country.toUpperCase(),
        language: opts.language ?? "en",
        volume: null,
        monthly: [],
        cpc_usd: null,
        bid_low_usd: null,
        bid_high_usd: null,
        competition: null,
        competition_index: null,
        difficulty: null,
        intent: null,
        trend: null,
        mom_change_pct: null,
        qoq_change_pct: null,
        yoy_change_pct: null,
        group: id ? "brand" : "category",
        brand_id: id,
        captured_at: opts.addedAt,
        source: opts.sourceLabel ?? "Tiered seed list; not measured yet",
        tier: s.tier,
        not_measured: true,
      };
    });
  return { rows: [...rows, ...added], tagged, added: added.length };
}
