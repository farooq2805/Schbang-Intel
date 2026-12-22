/**
 * AI screen, deeper views (Dashboard.aiDeep, not in GOLDEN_KEYS):
 *  - which AI chatbots send visits in the client's country (StatCounter
 *    referral share, `aiPlatformShare` rows), with a stability check;
 *  - a per-engine scorecard built from the stored ai_answers flags
 *    (client_mentioned, client_position, brands_named, others_named,
 *    client_cited, cited_domains);
 *  - the captured answers as structured blocks for transcript cards, with
 *    tracked brand names marked by brand id.
 * Pure: no I/O, no clock. Brand names come only from the dataset.
 */
import type { AiAnswerRow, AiPlatformShareRow, BrandRow, Dataset } from "@/lib/model/rows";
import type {
  AiAnswerBlock,
  AiAnswerCard,
  AiAnswerPart,
  AiDeepView,
  AiEngineBrandCount,
  AiEngineCard,
  AiPlatformPanel,
  AiPlatformRow,
  AiWeighted,
} from "@/lib/model/dashboard";
import { dayMonYear, mean, pyFixed } from "./format";
import { escapeRegExp } from "@/lib/scoring";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" -> "Nov 2026". */
export function monthLabel(ym: string): string {
  return `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
}

/** One-month move (in points) at or above this reads as a tracking artefact, not a market shift. */
export const UNSTABLE_PTS = 25;
/** Months of history the platform panel averages over. */
const WINDOW = 12;

const W_BEFORE = "(?<![\\p{L}\\p{N}_])";
const W_AFTER = "(?![\\p{L}\\p{N}_])";
/** Brand-name edges: also skip names inside domains and handles ("www.brand.com", "@brand"). */
const NAME_BEFORE = "(?<![\\p{L}\\p{N}_./@])";
const NAME_AFTER = "(?!\\.?[\\p{L}\\p{N}_])";
const STAR = "\u0001"; // stands in for an escaped "\\*" until bold is split

interface Engine {
  key: string;
  label: string;
}

/** Brand-name matcher over name, short name and aliases (longest first, case-insensitive). */
export function brandMatcher(brands: BrandRow[]): { re: RegExp | null; idOf: (hit: string) => string | null } {
  const terms: { t: string; id: string }[] = [];
  for (const b of brands) {
    for (const t of new Set([b.name, b.short, ...b.aliases])) {
      if (t && t.trim().length >= 3) terms.push({ t: t.trim(), id: b.id });
    }
  }
  terms.sort((a, b) => b.t.length - a.t.length);
  const map = new Map(terms.map((x) => [x.t.toLowerCase(), x.id]));
  const re = terms.length ? new RegExp(`${NAME_BEFORE}(${terms.map((x) => escapeRegExp(x.t)).join("|")})${NAME_AFTER}`, "giu") : null;
  return { re, idOf: (hit) => map.get(hit.toLowerCase()) ?? null };
}

/** Tracked brand ids an answer names, in answer order: the client flag, brands_named, then products in others_named. */
function namedIds(r: AiAnswerRow, client: BrandRow, brands: BrandRow[], m: ReturnType<typeof brandMatcher>): string[] {
  const out: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && !out.includes(id)) out.push(id);
  };
  for (const n of r.brands_named) add(brands.find((b) => b.name === n)?.id);
  for (const o of r.others_named) {
    if (!m.re) break;
    m.re.lastIndex = 0;
    const hit = m.re.exec(o);
    if (hit) add(m.idOf(hit[1]));
  }
  if (r.client_mentioned && !out.includes(client.id)) out.unshift(client.id);
  return out;
}

// ---------- markdown -> blocks ----------

function inlineParts(line: string, m: ReturnType<typeof brandMatcher>): AiAnswerPart[] {
  const parts: AiAnswerPart[] = [];
  const segs = line.split("**").map((x) => x.split(STAR).join("*"));
  segs.forEach((seg, i) => {
    if (!seg) return;
    const bold = i % 2 === 1 && i < segs.length - 1;
    const push = (t: string, b?: string) => {
      if (!t) return;
      const p: AiAnswerPart = { t };
      if (b) p.b = b;
      if (bold) p.s = true;
      const prev = parts[parts.length - 1];
      if (prev && !prev.b && !b && !!prev.s === bold) prev.t += t;
      else parts.push(p);
    };
    if (!m.re) return push(seg);
    m.re.lastIndex = 0;
    let at = 0;
    for (let hit = m.re.exec(seg); hit; hit = m.re.exec(seg)) {
      push(seg.slice(at, hit.index));
      push(hit[0], m.idOf(hit[1]) ?? undefined);
      at = hit.index + hit[0].length;
    }
    push(seg.slice(at));
  });
  return parts;
}

/** Light markdown reader: headings, list items, rules and paragraphs; links keep their text, [n] markers go. */
export function answerBlocks(md: string, m: ReturnType<typeof brandMatcher>): AiAnswerBlock[] {
  const blocks: AiAnswerBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ k: "p", parts: inlineParts(para.join("\n"), m) });
    para = [];
  };
  const clean = md
    .replace(/\r/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1")
    .replace(/\[\d+(?:,\s*\d+)*\]/g, "")
    .replace(/\*{4,}/g, "")
    .replace(/\\\*/g, STAR)
    .replace(/\\([\\`_{}[\]()#+\-.!|>~])/g, "$1")
    // Gemini glues its citation link text onto the sentence ("tolerance.www.site.in"); the
    // cited domains are listed under each answer, so drop the glued copy.
    .replace(/([a-z0-9)%])(?<!\bwww)\.(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|org|net|co|io)(?=[\s,;:]|$)/gi, "$1.");
  for (const raw of clean.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      if (blocks.length && blocks[blocks.length - 1].k !== "hr") blocks.push({ k: "hr", parts: [] });
      continue;
    }
    if (/^\|?\s*:?-{2,}/.test(line) && /^[\s|:-]+$/.test(line)) continue; // table separator
    const h = /^#{1,6}\s*(.*)$/.exec(line);
    if (h) {
      flush();
      const t = h[1].replace(/#+\s*$/, "").trim();
      if (t) blocks.push({ k: "h", parts: inlineParts(t, m) });
      continue;
    }
    const li = /^(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      blocks.push({ k: "li", parts: inlineParts((li[1] ? `${li[1]}. ` : "") + li[2], m) });
      continue;
    }
    if (line.startsWith("|")) {
      flush();
      const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
      if (cells.length) blocks.push({ k: "li", parts: inlineParts(cells.join(" · "), m) });
      continue;
    }
    para.push(line);
  }
  flush();
  while (blocks.length && blocks[blocks.length - 1].k === "hr") blocks.pop();
  while (blocks.length && blocks[0].k === "hr") blocks.shift();
  return blocks.filter((b) => b.k === "hr" || b.parts.some((p) => p.t.trim()));
}

// ---------- platform share ----------

function enginesOf(ds: Dataset): Engine[] {
  const keys = [...ds.client.ai_engines];
  for (const r of ds.aiAnswers) if (!keys.includes(r.engine)) keys.push(r.engine);
  return keys
    .filter((k) => ds.aiAnswers.some((r) => r.engine === k))
    .map((k) => ({ key: k, label: ds.aiAnswers.find((r) => r.engine === k)?.engine_label ?? k }));
}

/** StatCounter label -> engine key ("Google Gemini" -> "gemini" when an engine is labelled "Gemini"). */
function engineFor(label: string, engines: Engine[]): string | null {
  const l = label.toLowerCase();
  const e = engines.find((x) => {
    const el = x.label.toLowerCase();
    return l === el || new RegExp(`${W_BEFORE}${escapeRegExp(el)}${W_AFTER}`, "u").test(l);
  });
  return e?.key ?? null;
}

function buildPlatforms(rows: AiPlatformShareRow[], engines: Engine[]): AiPlatformPanel | null {
  if (!rows.length) return null;
  const partialMonths = new Set(rows.filter((r) => r.partial).map((r) => r.month));
  const full = [...new Set(rows.map((r) => r.month))].filter((m) => !partialMonths.has(m)).sort().slice(-WINDOW);
  if (!full.length) return null;
  const labels = [...new Set(rows.map((r) => r.platform))];
  const val = new Map(rows.map((r) => [`${r.platform}\u0000${r.month}`, r.share_pct]));
  const series = (p: string) => full.map((m) => val.get(`${p}\u0000${m}`) ?? 0);
  const leaderOf = full.map((m) => labels.reduce((a, b) => ((val.get(`${b}\u0000${m}`) ?? 0) > (val.get(`${a}\u0000${m}`) ?? 0) ? b : a)));
  const out: AiPlatformRow[] = labels.map((label) => {
    const s = series(label);
    return {
      label,
      avg: Number(pyFixed(mean(s), 1)),
      latest: s[s.length - 1],
      series: s,
      led: leaderOf.filter((x) => x === label).length,
      engine: engineFor(label, engines),
    };
  });
  out.sort((a, b) => b.avg - a.avg);

  let swing: AiPlatformPanel["swing"] = null;
  for (const r of out) {
    for (let i = 1; i < r.series.length; i++) {
      const pts = Math.abs(r.series[i] - r.series[i - 1]);
      if (!swing || pts > swing.pts) {
        swing = {
          label: r.label,
          from: r.series[i - 1],
          to: r.series[i],
          fromMonth: monthLabel(full[i - 1]),
          toMonth: monthLabel(full[i]),
          pts: Number(pyFixed(pts, 1)),
        };
      }
    }
  }
  const unstable = !!swing && swing.pts >= UNSTABLE_PTS;
  const src = rows[0];
  const latestCaptured = rows.map((r) => r.captured_at).sort().pop() ?? src.captured_at;
  const partial = [...partialMonths].sort();
  const top = out[0];
  const n = full.length;
  const latestLabel = monthLabel(full[n - 1]);
  const latestTop = [...out].sort((a, b) => b.latest - a.latest)[0];
  const p = [`${top.label} averaged ${pyFixed(top.avg, 1)}% of AI chatbot referrals in ${src.region} over these ${n} months.`];
  if (unstable && swing) {
    p.push(
      `${swing.label === top.label ? "Its share" : swing.label} went from ${pyFixed(swing.from, 1)}% in ${swing.fromMonth} to ${pyFixed(swing.to, 1)}% in ${swing.toMonth}. A one-month move that large usually means a change in how visits are tracked, so plan on the ${n}-month average, not the latest month.`,
    );
  } else if (latestTop.label !== top.label) {
    p.push(`In ${latestLabel}, ${latestTop.label} led with ${pyFixed(latestTop.latest, 1)}%.`);
  }
  return {
    region: src.region,
    source: src.source,
    sourceUrl: src.source_url,
    captured: dayMonYear(latestCaptured.slice(0, 10)),
    months: full.map(monthLabel),
    window: `${monthLabel(full[0])} to ${latestLabel}`,
    latestLabel,
    partialNote: partial.length
      ? `${partial.map(monthLabel).join(", ")} ${partial.length === 1 ? "was" : "were"} still running at capture, so ${partial.length === 1 ? "it is" : "they are"} left out.`
      : null,
    rows: out,
    swing,
    unstable,
    soWhat: { h: `${top.label} sent the most AI referrals in ${top.led} of ${n} months`, p: p.join(" ") },
  };
}

// ---------- per-engine scorecard ----------

function buildEngines(ds: Dataset, client: BrandRow, brands: BrandRow[], engines: Engine[], m: ReturnType<typeof brandMatcher>, shares: Map<string, number>): AiEngineCard[] {
  return engines.map((e) => {
    const rs = ds.aiAnswers.filter((r) => r.engine === e.key);
    const named = rs.map((r) => namedIds(r, client, brands, m));
    const hits = named.filter((ids) => ids.includes(client.id)).length;
    const posList = rs.filter((r, i) => named[i].includes(client.id) && r.client_position).map((r) => r.client_position as number);
    const board: AiEngineBrandCount[] = brands
      .map((b) => ({ brandId: b.id, n: named.filter((ids) => ids.includes(b.id)).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n); // stable: ties keep brand order (client first)
    const topN = board[0]?.n ?? 0;
    const clientN = board.find((x) => x.brandId === client.id)?.n ?? 0;
    const domc = new Map<string, number>();
    for (const r of rs) for (const d of r.cited_domains) domc.set(d, (domc.get(d) ?? 0) + 1);
    const domains = [...domc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d, n]) => ({ d, n }));
    return {
      key: e.key,
      label: e.label,
      hits,
      of: rs.length,
      pct: rs.length ? Number(pyFixed((hits / rs.length) * 100, 0)) : 0,
      first: rs.filter((r, i) => named[i].includes(client.id) && r.client_position === 1).length,
      avgPos: posList.length ? pyFixed(mean(posList), 1) : null,
      rank: clientN ? 1 + board.filter((x) => x.n > clientN).length : null,
      rankOf: board.length,
      board,
      top: topN ? board.filter((x) => x.n === topN) : [],
      cited: rs.filter((r) => r.client_cited).length,
      citations: rs.reduce((a, r) => a + r.cited_domains.length, 0),
      domains,
      share: shares.get(e.key) ?? null,
    };
  });
}

function buildWeighted(cards: AiEngineCard[], plain: string, panel: AiPlatformPanel | null): AiWeighted | null {
  if (!panel) return null;
  const withShare = panel.rows.filter((r) => r.engine && cards.some((c) => c.key === r.engine && c.of));
  if (!withShare.length) return null;
  const calc = (pick: (r: AiPlatformRow) => number) => {
    let num = 0;
    let den = 0;
    for (const r of withShare) {
      const c = cards.find((x) => x.key === r.engine)!;
      num += (c.hits / c.of) * pick(r);
      den += pick(r);
    }
    return den ? `${pyFixed((num / den) * 100, 0)}%` : null;
  };
  const avg = calc((r) => r.avg);
  if (!avg) return null;
  const latest = calc((r) => r.latest);
  return {
    pct: avg,
    plain,
    formula: "Sum over engines of (answers naming you ÷ answers) × that engine’s referral share, divided by the sum of those shares.",
    basis: `${panel.months.length}-month average referral share, ${panel.window} (${withShare.map((r) => r.label).join(", ")}). Engines we did not test are left out.`,
    alt: latest ? { label: `On ${panel.latestLabel} shares alone`, pct: latest } : null,
  };
}

// ---------- assemble ----------

export function buildAiDeep(ds: Dataset): AiDeepView {
  const sorted = [...ds.brands].sort((a, b) => a.sort - b.sort);
  const client = sorted.find((b) => b.is_client);
  if (!client) throw new Error("dataset has no client brand");
  const brands = [client, ...sorted.filter((b) => !b.is_client)];
  const m = brandMatcher(brands);
  const engines = enginesOf(ds);
  const platforms = buildPlatforms(ds.aiPlatformShare ?? [], engines);
  const shares = new Map<string, number>();
  for (const r of platforms?.rows ?? []) if (r.engine) shares.set(r.engine, r.avg);
  const cards = buildEngines(ds, client, brands, engines, m, shares);

  const questions = [...ds.client.ai_questions];
  for (const r of ds.aiAnswers) if (!questions.includes(r.question)) questions.push(r.question);
  const qs = questions.filter((q) => ds.aiAnswers.some((r) => r.question === q));

  const answers: AiAnswerCard[] = [];
  qs.forEach((q, qi) => {
    for (const e of engines) {
      const r = ds.aiAnswers.find((x) => x.question === q && x.engine === e.key);
      if (!r) continue;
      const ids = namedIds(r, client, brands, m);
      answers.push({
        id: r.id,
        qi,
        engine: e.key,
        engineLabel: e.label,
        named: ids.includes(client.id),
        pos: r.client_position,
        brands: ids,
        blocks: answerBlocks(r.answer_md, m),
        domains: r.cited_domains,
        captured: dayMonYear(r.captured_at.slice(0, 10)),
      });
    }
  });

  const hitsAll = answers.filter((a) => a.named).length;
  const plain = answers.length ? `${pyFixed((hitsAll / answers.length) * 100, 0)}%` : "0%";
  const capturedDates = [...new Set(ds.aiAnswers.map((r) => r.captured_at.slice(0, 10)))].sort();

  return {
    platforms,
    engines: cards,
    weighted: buildWeighted(cards, plain, platforms),
    questions: qs.map((q, i) => ({ i, q, missing: answers.filter((a) => a.qi === i && !a.named).length })),
    answers,
    captured: capturedDates.length ? capturedDates.map(dayMonYear).join(", ") : "not captured",
    countNote:
      "A brand counts as named when the answer lists it or one of its products. Counts use the brand and product names stored with each answer.",
  };
}
