/**
 * Small coercion helpers shared by the actor normalisers. Apify actor output
 * is loosely typed (fields go missing, numbers arrive as strings, flattened
 * exports turn lists into Python-repr strings), so every normaliser reads raw
 * items through these instead of trusting the shape.
 */

export type Raw = Record<string, unknown>;

export const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

export function str(v: unknown, d = ""): string {
  if (v == null) return d;
  return typeof v === "string" ? v : String(v);
}

export function strOrNull(v: unknown): string | null {
  const s = str(v).trim();
  return s ? s : null;
}

export function num(v: unknown, d = 0): number {
  if (v == null || v === "") return d;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : d;
}

export function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function bool(v: unknown): boolean {
  if (typeof v === "string") return ["true", "t", "1", "yes"].includes(v.trim().toLowerCase());
  return v === true || v === 1;
}

/** Lists that may arrive as arrays, JSON strings or Python-repr strings. */
export function list(v: unknown): unknown[] {
  const p = loose(v);
  return Array.isArray(p) ? p : [];
}

export function strList(v: unknown): string[] {
  return list(v)
    .filter((x) => x != null && x !== "")
    .map((x) => str(x));
}

/** Object that may arrive as a JSON / Python-repr string. */
export function obj(v: unknown): Raw {
  const p = loose(v);
  return isObj(p) ? p : {};
}

/**
 * Parse a value that should be structured but may be a string: JSON first,
 * then a Python literal ("['a', 'b']", "{'k': True, 'n': None}"). Anything
 * else is returned unchanged.
 */
export function loose(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s || !"[{(".includes(s[0])) return v;
  try {
    return JSON.parse(s);
  } catch {
    /* fall through */
  }
  try {
    return parsePyLiteral(s);
  } catch {
    return v;
  }
}

/** Minimal parser for Python literals (str, int, float, True/False/None, list, tuple, dict). */
export function parsePyLiteral(src: string): unknown {
  let i = 0;
  const ws = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  const fail = (msg: string): never => {
    throw new SyntaxError(`python literal: ${msg} at ${i}`);
  };
  const value = (): unknown => {
    ws();
    const c = src[i];
    if (c === "[" || c === "(") return seq(c === "[" ? "]" : ")");
    if (c === "{") return dict();
    if (c === "'" || c === '"') return string();
    if (src.startsWith("True", i)) return (i += 4), true;
    if (src.startsWith("False", i)) return (i += 5), false;
    if (src.startsWith("None", i)) return (i += 4), null;
    const m = /^[-+]?(\d+\.?\d*(e[-+]?\d+)?|\.\d+|inf|nan)/i.exec(src.slice(i));
    if (!m) return fail("unexpected token");
    i += m[0].length;
    return Number(m[0]);
  };
  const string = (): string => {
    const q = src[i++];
    let out = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") {
        const e = src[i + 1];
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"', "0": "\0" };
        if (e === "u" || e === "x" || e === "U") {
          const len = e === "x" ? 2 : e === "u" ? 4 : 8;
          out += String.fromCodePoint(parseInt(src.slice(i + 2, i + 2 + len), 16));
          i += 2 + len;
          continue;
        }
        out += map[e] ?? e;
        i += 2;
        continue;
      }
      out += src[i++];
    }
    if (src[i] !== q) fail("unterminated string");
    i++;
    return out;
  };
  const seq = (close: string): unknown[] => {
    i++;
    const out: unknown[] = [];
    for (;;) {
      ws();
      if (src[i] === close) return i++, out;
      out.push(value());
      ws();
      if (src[i] === ",") i++;
      else if (src[i] !== close) fail("expected , or close");
    }
  };
  const dict = (): Raw => {
    i++;
    const out: Raw = {};
    for (;;) {
      ws();
      if (src[i] === "}") return i++, out;
      const k = value();
      ws();
      if (src[i++] !== ":") fail("expected :");
      out[str(k)] = value();
      ws();
      if (src[i] === ",") i++;
      else if (src[i] !== "}") fail("expected , or }");
    }
  };
  const v = value();
  ws();
  if (i !== src.length) fail("trailing input");
  return v;
}

/** Any timestamp-ish value (ISO string, "2026-12-21 08:00:00", epoch seconds/ms) -> ISO UTC, or null. */
export function isoOrNull(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "number" || /^\d{9,13}$/.test(str(v))) {
    const n = num(v);
    const d = new Date(n < 1e12 ? n * 1000 : n);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  let s = str(v).trim();
  // "2026-12-21 11:48:26 +00:00" / "2026-12-21 08:00:00" (UTC, no zone)
  s = s.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(:\d{2}(\.\d+)?)?)\s*/, "$1T$2");
  if (/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(s)) s += "Z";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += "T00:00:00Z";
  const d = new Date(s.replace(/\s+(?=[+-]\d{2}:?\d{2}$)/, ""));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** YYYY-MM-DD of a timestamp-ish value, or null. */
export function dayOrNull(v: unknown): string | null {
  const s = str(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s) && !/^\d{9,13}$/.test(s)) return s.slice(0, 10);
  return isoOrNull(v)?.slice(0, 10) ?? null;
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const round = (v: number, dp = 0): number => {
  const f = 10 ** dp;
  return Math.round((v + Number.EPSILON) * f) / f;
};

/** Days between two YYYY-MM-DD (or ISO) dates, by calendar day. */
export function dayDiff(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export const normHandle = (v: unknown): string =>
  str(v)
    .trim()
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .toLowerCase();

/** "https://www.Example.com/x" | "example.com" -> "example.com" */
export function normDomain(v: unknown): string {
  let s = str(v).trim().toLowerCase();
  if (!s) return "";
  if (!/^[a-z]+:\/\//.test(s)) s = "http://" + s;
  try {
    return new URL(s).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function sameOrSubdomain(host: string, domain: string): boolean {
  const h = normDomain(host);
  const d = normDomain(domain);
  return Boolean(h && d && (h === d || h.endsWith("." + d)));
}

export function uniq<T>(xs: T[], key: (x: T) => unknown = (x) => x): T[] {
  const seen = new Set<unknown>();
  return xs.filter((x) => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Short stable hash (FNV-1a, 32 bit, base36) for ids built from text. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Run `fn` over items with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : str(e)).slice(0, 2000);
