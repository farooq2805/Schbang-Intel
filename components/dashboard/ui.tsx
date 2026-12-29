/**
 * Shared UI primitives and design tokens for the client dashboard.
 *
 * The system (use these instead of literal values):
 * - Type roles `T.*`: meta 12/16, small 13/18, body 14/20, title 16/22,
 *   h2 20/26, h1 28/34 (phone 24/30), stat 28/32, hero 36/42 (phone 28/34).
 *   Allowed font sizes: 12, 13, 14, 16, 20, 24, 28, 36. `NUM` for numerals,
 *   `LABEL` for labels (sentence case, untracked).
 * - Spacing `SP`: 4, 8, 12, 16, 24, 32, 48. `SECTION.gap` 12, `GRID_GAP` 16,
 *   `SCREEN.gap` 32 (24 on phone via `SCREEN_CLASS`).
 * - Radii `R`: 8 (badges, bars, inputs), 14 (tiles, inner panels, media),
 *   20 (cards, panels, modal), 999 (chips, pills).
 * - Colour grammar: client colours (theme.primary / theme.accent) mean only
 *   "this is you". Status uses GOOD / BAD (+ *_BG). Categorical series use
 *   SERIES. Text on ORANGE or on the client accent is INK, never white.
 * - Responsive behaviour lives in app/globals.css (`si-*` classes), because
 *   inline styles cannot hold media queries.
 *
 * The view model carries inline CSS fragments ("background: #F8E800; color:
 * #0B0A0B") in fields like `c`, `fill`, `style`, `card`, `row`, `av`,
 * `paidStyle`, `ls`: turn them into React style objects with `css()`.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import type { BrandRef, Dashboard, Insight, Leg, Seg } from "@/lib/model/dashboard";

// ---------- colours ----------

export const INK = "#0B0A0B";
export const BG = "#F6F5F2";
export const SURFACE = "#FFFFFF";
export const ORANGE = "#FF6428"; // Schbang orange: Schbang actions and the focus ring. Text on it is INK.
export const MUTED = "#5E5E5E"; // secondary text (6.4:1 on white)
export const SUBTLE = "#8A8A8A"; // non-text only on light surfaces (tracks, dividers)
export const BORDER = "#ECECEC";
export const BORDER_STRONG = "#DADADA";
export const GOOD = "#0B5A23";
export const GOOD_BG = "#E8F7EE";
export const BAD = "#B42318";
export const BAD_BG = "#FDECEC";
/** Muted text on the ink panels and sidebar. */
export const MUTED_ON_DARK = "#A3A3A3";
/**
 * Categorical chart series (format, destination, category, tier). Low-chroma
 * and kept apart from the rival brand hues (lib/insights/palette.ts), so a
 * colour never means both "a brand" and "a format". Never the client colours,
 * never ORANGE.
 */
export const SERIES = ["#3E4A56", "#8FA3A0", "#D4A64A", "#9C8DA8", "#BFC3C7", "#A6876F"] as const;

/** Client brand colours (d.client.colors). Shell provides them; defaults match the demo prototype. */
export interface Theme {
  primary: string; // client primary: marks the client (bars, row tint, chips)
  accent: string; // client accent: marks the client ("Top performer"); text on it is INK
}
export const DEFAULT_THEME: Theme = { primary: "#F8E800", accent: "#F80060" };
export const ThemeContext = createContext<Theme>(DEFAULT_THEME);
export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * A rival's fixed hue, read from the board's brand series (the same colour the
 * Overview charts use), so one brand keeps one colour on every tab. Falls back
 * to INK when the board carries no series for that brand.
 */
export function brandHue(d: Pick<Dashboard, "board">, brand: string, fallback: string = INK): string {
  const ms = d.board?.marketShare;
  const all = [...(ms?.sovVsSos ?? []), ...(ms?.shareOfSearch?.cells ?? []), ...(ms?.shareOfAI?.cells ?? [])];
  const hit = all.find((x) => x.brand === brand || x.short === brand);
  return hit && !hit.me ? hit.color : fallback;
}

// ---------- type, spacing, radii ----------

/** Type roles (Sora). Spread into a style: `style={{ ...T.body, color: MUTED }}`. */
export const T = {
  meta: { fontSize: 12, lineHeight: "16px", fontWeight: 500 },
  small: { fontSize: 13, lineHeight: "18px", fontWeight: 400 },
  body: { fontSize: 14, lineHeight: "20px", fontWeight: 400 },
  title: { fontSize: 16, lineHeight: "22px", fontWeight: 600 },
  h2: { fontSize: 20, lineHeight: "26px", fontWeight: 600, letterSpacing: "-0.01em" },
  /** Page title; 24/30 on phone through the --si-h1-* custom properties in globals.css. */
  h1: { fontSize: "var(--si-h1-size, 28px)", lineHeight: "var(--si-h1-lh, 34px)", fontWeight: 600, letterSpacing: "-0.02em" },
  stat: { fontSize: 28, lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" },
  /** Smaller stat for PointList / PulseCard values. */
  statSm: { fontSize: 24, lineHeight: "28px", fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" },
  /** DarkPanel headline; 28/34 on phone through --si-hero-* custom properties. */
  hero: { fontSize: "var(--si-hero-size, 36px)", lineHeight: "var(--si-hero-lh, 42px)", fontWeight: 600, letterSpacing: "-0.02em" },
} satisfies Record<string, CSSProperties>;

/** Tabular numerals for every numeric cell, stat and score. */
export const NUM: CSSProperties = { fontVariantNumeric: "tabular-nums" };

/** Labels and small headings above content: 12/16, 600, sentence case, untracked, MUTED. Use MUTED_ON_DARK on ink. */
export const LABEL: CSSProperties = { fontSize: 12, lineHeight: "16px", fontWeight: 600, color: MUTED };

/** The DarkPanel headline style (= T.hero). Responsive size comes from globals.css. */
export const HERO: CSSProperties = { ...T.hero, margin: 0 };
export const HERO_CLASS = "si-hero";

/** Spacing steps (4px base). No other gap, padding or margin values. */
export const SP = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Radii. Bars may use half their height. */
export const R = { s: 8, m: 14, l: 20, pill: 999 } as const;

/** Gap between cards in a grid. */
export const GRID_GAP = 16;

/** Panel padding: 24, 16 on phone (custom property set in globals.css). */
export const PANEL_PAD = "var(--si-pad, 24px)";

// ---------- css fragment helper ----------

const cache = new Map<string, CSSProperties>();

/**
 * Parse an inline CSS fragment into a React style object:
 * css("background: #F8E800; color: #0B0A0B") -> { background: "#F8E800", color: "#0B0A0B" }.
 * Custom properties (--x) are kept as-is. Empty / undefined input gives {}.
 */
export function css(fragment: string | null | undefined): CSSProperties {
  if (!fragment) return {};
  const hit = cache.get(fragment);
  if (hit) return hit;
  const out: Record<string, string> = {};
  // split on ';' that are not inside parentheses (e.g. url(data:...;base64,...))
  let depth = 0;
  let cur = "";
  const parts: string[] = [];
  for (const ch of fragment) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === ";" && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  for (const part of parts) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const prop = part.slice(0, i).trim();
    const val = part.slice(i + 1).trim();
    if (!prop || !val) continue;
    const key = prop.startsWith("--")
      ? prop
      : prop.replace(/^-ms-/, "ms-").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    out[key] = val;
  }
  const res = out as CSSProperties;
  if (cache.size < 2000) cache.set(fragment, res);
  return res;
}

/** Merge several style objects / CSS fragments (later wins). */
export function sx(...xs: (CSSProperties | string | null | undefined | false)[]): CSSProperties {
  return Object.assign({}, ...xs.map((x) => (typeof x === "string" ? css(x) : x || {})));
}

// ---------- layout constants ----------

/** The card surface: white, hairline border, radius 20. */
export const CARD: CSSProperties = { background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: R.l };

/**
 * Creative grid. Add `className={GRID4_CLASS}` next to `style={GRID4}`: the
 * class gives 2 columns under 600px, 3 to 1099px and 4 from 1100px. Without
 * the class the grid falls back to auto-fill columns of at least 210px.
 */
export const GRID4: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "var(--si-grid4-cols, repeat(auto-fill, minmax(min(210px, 100%), 1fr)))",
  gap: GRID_GAP,
};
export const GRID4_CLASS = "si-grid4";

/** Table header / cell styles. */
export const TH: CSSProperties = { padding: SP.m, fontSize: 12, lineHeight: "16px", fontWeight: 600 };
export const TD: CSSProperties = { padding: SP.m, borderTop: "1px solid #F0F0F0" };

/** Section wrapper: heading to its content 12px. */
export const SECTION: CSSProperties = { display: "flex", flexDirection: "column", gap: SP.m };

/** Screen wrapper: 32px between sections (24 on phone with `className={SCREEN_CLASS}`). */
export const SCREEN: CSSProperties = { display: "flex", flexDirection: "column", gap: SP.xxl };
export const SCREEN_CLASS = "si-screen";

// ---------- primitives ----------

export function Card({
  children,
  style,
  pad,
  as: Tag = "div",
  className,
}: {
  children?: ReactNode;
  style?: CSSProperties | string;
  /** Padding; default 24 (16 on phone). */
  pad?: number | string;
  as?: "div" | "section" | "article";
  className?: string;
}) {
  return (
    <Tag className={className} style={sx(CARD, { padding: pad ?? PANEL_PAD }, style)}>
      {children}
    </Tag>
  );
}

/** Card title (16/22, 600) as a real heading. */
export function H3({ children, style, id }: { children: ReactNode; style?: CSSProperties; id?: string }) {
  return (
    <h3 id={id} style={sx(T.title, { margin: 0 }, style)}>
      {children}
    </h3>
  );
}

/** Section title + optional sub line. */
export function H2({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
      <h2 style={{ margin: 0, ...T.h2 }}>{title ?? children}</h2>
      {sub ? <span style={{ ...T.small, color: MUTED }}>{sub}</span> : null}
    </div>
  );
}

/** H2 on the left, actions (buttons, chips) on the right, wrapping on small screens. */
export function SectionHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: SP.m }}>
      <H2 title={title} sub={sub} />
      <span style={{ flex: "1 1 auto" }} />
      {children}
    </div>
  );
}

/** Neutral provenance badge ("Data as of 21 Dec 2026, refreshed weekly"). */
export function Live({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: SP.s,
        padding: "4px 12px",
        borderRadius: R.pill,
        background: "#EDEBE6",
        color: MUTED,
        ...T.meta,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export type Tone = "good" | "bad" | "neutral" | "accent";

/** Text colour for a tone on light tiles or on the ink panels (`dark`). Accent marks the client. */
export function toneColor(tone: Tone | undefined, dark: boolean, theme: Theme = DEFAULT_THEME): string {
  switch (tone) {
    case "good":
      return dark ? "#7CE08A" : GOOD;
    case "bad":
      return dark ? "#FF9C8F" : BAD;
    case "accent":
      // client primary reads on ink; on white the client colours fail contrast, so ink carries it
      return dark ? theme.primary : INK;
    default:
      return dark ? "#D4D4D4" : MUTED;
  }
}

/**
 * Stat tile. `subColor` wins over `tone`. `dark` is the variant used on the
 * ink hero panels.
 */
export function StatTile({
  label,
  value,
  sub,
  subColor,
  tone,
  dark = false,
  style,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  subColor?: string;
  tone?: Tone;
  dark?: boolean;
  style?: CSSProperties | string;
}) {
  const theme = useTheme();
  const bg: CSSProperties = dark ? { background: "#1A1A1A", border: "1px solid #2B2B2B" } : CARD;
  const sc = subColor ?? (tone ? toneColor(tone, dark, theme) : dark ? MUTED_ON_DARK : MUTED);
  return (
    <div
      style={sx(
        bg,
        { borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 },
        style,
      )}
    >
      <span style={{ ...LABEL, color: dark ? MUTED_ON_DARK : MUTED }}>{label}</span>
      <span style={{ ...T.stat, color: dark ? "#FFFFFF" : INK, overflowWrap: "anywhere" }}>{value}</span>
      {sub ? <span style={{ ...T.meta, fontWeight: 600, color: sc }}>{sub}</span> : null}
    </div>
  );
}

/** Auto-fit grid for stat tiles (columns of at least `min` px). */
export function StatGrid({ children, min = 170, style, className }: { children: ReactNode; min?: number; style?: CSSProperties; className?: string }) {
  return (
    <div
      className={className}
      style={sx(
        { display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, calc(50% - ${SP.m / 2}px)), 1fr))`, gap: SP.m },
        style,
      )}
    >
      {children}
    </div>
  );
}

// ---------- chips, tabs, buttons ----------

export interface ChipOption<K extends string = string> {
  key: K;
  label: ReactNode;
  logo?: string; // optional round logo
}

export const CHIP_ON = "background: #0B0A0B; color: #FFFFFF; border: 1px solid #0B0A0B";
export const CHIP_OFF = "background: #FFFFFF; color: #0B0A0B; border: 1px solid #DADADA";

/**
 * Toggle chips (filters). `variant="sort"` uses the client primary as the
 * selected style. For switching between views use `SegTabs`.
 */
export function Chips<K extends string>({
  options,
  value,
  onChange,
  variant = "default",
  label,
}: {
  options: ChipOption<K>[];
  value: K | null;
  onChange: (k: K) => void;
  variant?: "default" | "sort";
  label?: string; // aria-label for the group
}) {
  const theme = useTheme();
  const on =
    variant === "sort" ? `background: ${theme.primary}; color: #0B0A0B; border: 1px solid ${theme.primary}` : CHIP_ON;
  return (
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
      {options.map((o) => {
        const sel = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={sel}
            onClick={() => onChange(o.key)}
            className={sel ? "si-tap" : "si-chip"}
            style={sx(
              {
                fontFamily: "inherit",
                fontStyle: "inherit",
                ...T.small,
                fontWeight: 600,
                minHeight: 40,
                padding: o.logo ? "4px 12px 4px 8px" : "8px 12px",
                borderRadius: R.pill,
                display: "inline-flex",
                alignItems: "center",
                gap: SP.s,
                cursor: "pointer",
              },
              sel ? on : CHIP_OFF,
            )}
          >
            {o.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.logo} alt="" width={24} height={24} style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover" }} />
            ) : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Segmented tabs for switching views (e.g. Meta / Google). Real tabs:
 * role="tablist", arrow keys move the selection. Pass `idPrefix` and give the
 * panel `id={`${idPrefix}-panel`}` + `aria-labelledby={`${idPrefix}-${value}`}`
 * to link them.
 */
export function SegTabs<K extends string>({
  options,
  value,
  onChange,
  label,
  idPrefix,
}: {
  options: ChipOption<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  idPrefix?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex((o) => o.key === value);
    let j = -1;
    if (e.key === "ArrowRight") j = (i + 1) % options.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + options.length) % options.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = options.length - 1;
    if (j < 0) return;
    e.preventDefault();
    onChange(options[j].key);
    refs.current[j]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKey}
      className="si-segtabs"
      style={{
        display: "inline-flex",
        alignSelf: "flex-start",
        flexWrap: "nowrap",
        maxWidth: "100%",
        overflowX: "auto",
        scrollbarWidth: "none",
        gap: SP.xs,
        padding: SP.xs,
        borderRadius: R.pill,
        background: BORDER,
      }}
    >
      {options.map((o, i) => {
        const sel = o.key === value;
        return (
          <button
            key={o.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={idPrefix ? `${idPrefix}-${o.key}` : undefined}
            type="button"
            role="tab"
            aria-selected={sel}
            aria-controls={idPrefix ? `${idPrefix}-panel` : undefined}
            tabIndex={sel ? 0 : -1}
            onClick={() => onChange(o.key)}
            className={sel ? "si-seg si-tap" : "si-seg si-seg-off si-tap"}
            style={{
              fontFamily: "inherit",
              ...T.small,
              fontWeight: 600,
              minHeight: 36,
              padding: o.logo ? "4px 14px 4px 8px" : "8px 14px",
              flex: "none",
              whiteSpace: "nowrap",
              borderRadius: R.pill,
              display: "inline-flex",
              alignItems: "center",
              gap: SP.s,
              cursor: "pointer",
              color: sel ? INK : MUTED,
              background: sel ? SURFACE : "transparent",
              border: sel ? `1px solid ${BORDER_STRONG}` : "1px solid transparent",
            }}
          >
            {o.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.logo} alt="" width={20} height={20} style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }} />
            ) : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Chip options for brands: optional "All brands" first, then d.brands
 * (key = brand name). `exclude` drops brands by name (e.g. the client on the
 * Competitors screen).
 */
export function brandChipOptions(
  brands: BrandRef[],
  opts: { all?: boolean; allLabel?: string; exclude?: string[] } = {},
): ChipOption<string>[] {
  const list: ChipOption<string>[] = brands
    .filter((b) => !opts.exclude?.includes(b.b))
    .map((b) => ({ key: b.b, label: b.short, logo: b.logo }));
  return opts.all ? [{ key: "all", label: opts.allLabel ?? "All brands" }, ...list] : list;
}

// ---------- tables ----------

/**
 * Horizontally scrollable table wrapper. The first column stays put
 * (`th:first-child, td:first-child`, or any cell with `data-sticky` in a CSS
 * grid table), the right edge fades while more columns are hidden, and a
 * "Swipe for more" hint shows on phones when the table overflows.
 */
export function ScrollTable({
  children,
  minWidth = 640,
  label,
  style,
}: {
  children: ReactNode;
  /** Width the content keeps before it starts to scroll. */
  minWidth?: number | string;
  /** Accessible name of the scroll region, e.g. "Competitor comparison". */
  label: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [end, setEnd] = useState(false);
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setOver(el.scrollWidth > el.clientWidth + 1);
    setEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  }, []);
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <div
        ref={ref}
        className="si-scroll"
        role="region"
        aria-label={label}
        tabIndex={over ? 0 : -1}
        data-overflow={over ? "true" : undefined}
        data-end={end ? "true" : undefined}
        onScroll={measure}
        style={sx({ overflowX: "auto", minWidth: 0 }, style)}
      >
        <div style={{ minWidth }}>{children}</div>
      </div>
      {over ? (
        <span className="si-scroll-hint" aria-hidden="true" style={{ ...T.meta, color: MUTED }}>
          Swipe for more
        </span>
      ) : null}
    </div>
  );
}

// ---------- insights, bars, legends ----------

type InsightTone = "good" | "bad" | "watch" | "client" | "note";

const GOOD_HUES = new Set(["#006C10", "#0B5A23", "#43EF18", "#0AAC23"]);
const BAD_HUES = new Set(["#DC3C3D", "#C2003F", "#B42318"]);
const WATCH_HUES = new Set(["#FF6428", "#E0A43A"]);

/** Read the tone of an insight from its colour (the view model carries colours, not tones). */
export function insightTone(c: string, theme: Theme = DEFAULT_THEME): InsightTone {
  const x = (c || "").trim().toUpperCase();
  if (GOOD_HUES.has(x)) return "good";
  if (BAD_HUES.has(x)) return "bad";
  if (WATCH_HUES.has(x)) return "watch";
  if (x === theme.accent.toUpperCase() || x === theme.primary.toUpperCase()) return "client";
  return "note";
}

const INSIGHT_TAG: Record<InsightTone, { t: string; fg: string; bg: string; bar: string }> = {
  good: { t: "Strength", fg: GOOD, bg: GOOD_BG, bar: GOOD },
  bad: { t: "Gap", fg: BAD, bg: BAD_BG, bar: BAD },
  watch: { t: "Watch", fg: "#6B4A00", bg: "#FBF1DC", bar: SERIES[2] },
  client: { t: "Opportunity", fg: INK, bg: "#F2F2F2", bar: INK },
  note: { t: "Note", fg: MUTED, bg: "#F2F2F2", bar: SUBTLE },
};

/**
 * Insight cards. Each card carries a text tag for its tone (Strength, Gap,
 * Watch, Opportunity, Note), so tone never depends on colour alone. Columns
 * follow the item count (5 or 6 items give 3 columns). Passing `min` keeps the
 * old auto-fit behaviour.
 */
export function InsightGrid({ items, min }: { items: Insight[]; min?: number }) {
  const theme = useTheme();
  const n = items.length;
  const cols = n <= 4 ? Math.max(1, n) : n % 3 === 0 || n === 5 ? 3 : 4;
  return (
    <div
      className={min ? undefined : "si-insights"}
      data-cols={cols}
      style={
        min
          ? { display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`, gap: SP.m }
          : { display: "grid", gap: SP.m }
      }
    >
      {items.map((x, i) => {
        const tone = insightTone(x.c, theme);
        const tag = INSIGHT_TAG[tone];
        return (
          <div key={i} style={sx(CARD, { padding: SP.l, display: "flex", flexDirection: "column", gap: SP.s })}>
            {tone === "note" ? null : (
              <span style={{ alignSelf: "flex-start", ...T.meta, fontWeight: 600, padding: "0 8px", borderRadius: R.pill, background: tag.bg, color: tag.fg }}>{tag.t}</span>
            )}
            <H3>{x.h}</H3>
            <span style={{ ...T.body, color: "#4A4A4A" }}>{x.p}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Stacked horizontal bar of segments. Each segment has a title tooltip "k p". */
export function StackBar({ segs, h = 14, style }: { segs: Seg[]; h?: number; style?: CSSProperties }) {
  return (
    <span
      style={sx(
        {
          flex: "1 1 160px",
          display: "flex",
          height: h,
          borderRadius: h / 2,
          overflow: "hidden",
          background: "#F2F2F2",
          minWidth: 120,
        },
        style,
      )}
    >
      {segs.map((z, i) => (
        <span key={i} title={`${z.k} ${z.p}`} style={sx({ display: "block", height: h, width: z.w }, z.c)} />
      ))}
    </span>
  );
}

/** Colour legend. */
export function Legend({ items }: { items: Leg[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", ...T.meta, color: "#4A4A4A" }}>
      {items.map((l, i) => (
        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
          <span aria-hidden="true" style={sx({ width: 10, height: 10, borderRadius: 3, flex: "none" }, l.c)} />
          {l.k.replace(/ · /g, ", ")}
        </span>
      ))}
    </div>
  );
}

/** Simple horizontal bar: track + fill of width `w` ("62%"), fill colour as a CSS fragment or colour. */
export function Bar({ w, fill, h = 10, track = "#F2F2F2" }: { w: string; fill: string; h?: number; track?: string }) {
  const fillStyle = fill.includes(":") ? css(fill) : { background: fill };
  return (
    <span style={{ flex: "1 1 auto", display: "block", height: h, borderRadius: h / 2, background: track, overflow: "hidden" }}>
      <span style={sx({ display: "block", height: h, width: w, borderRadius: h / 2 }, fillStyle)} />
    </span>
  );
}

// ---------- brand bits ----------

/** Round brand logo with a hairline border. */
export function BrandLogo({ src, size = 22, alt = "", style }: { src: string; size?: number; alt?: string; style?: CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={sx(
        { width: size, height: size, borderRadius: "50%", objectFit: "cover", border: `1px solid ${BORDER}`, flex: "none" },
        style,
      )}
    />
  );
}

/**
 * Initials avatar. Neutral fill with ink initials; `av` (the view model's
 * colour fragment) is accepted for compatibility but no longer colours it,
 * since the hues carried no meaning.
 */
export function Avatar({ ini, size = 40, src }: { ini: string; av: string; size?: number; src?: string | null }) {
  const fs = size >= 56 ? 20 : size >= 40 ? 14 : 12;
  const [failed, setFailed] = useState(false);
  if (src && !failed)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        width={size}
        height={size}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: "50%", flex: "none", objectFit: "cover", background: "#F2F2F2", border: `1px solid ${BORDER}` }}
      />
    );
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flex: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: fs,
        fontWeight: 600,
        background: "#F2F2F2",
        color: INK,
        border: `1px solid ${BORDER}`,
      }}
    >
      {ini}
    </span>
  );
}

const WHITE = /^(#fff|#ffffff|white)$/i;

/** Small rounded label. `style` is a fragment or object (e.g. paidStyle). Text on the client accent or orange is ink. */
export function Pill({ children, style }: { children: ReactNode; style?: CSSProperties | string }) {
  const theme = useTheme();
  const st = sx({ padding: "2px 8px", borderRadius: R.pill, ...T.meta, fontWeight: 600, whiteSpace: "nowrap" }, style);
  const bgc = String(st.background ?? st.backgroundColor ?? "").trim().toUpperCase();
  if (WHITE.test(String(st.color ?? "").trim()) && (bgc === theme.accent.toUpperCase() || bgc === ORANGE)) st.color = INK;
  return <span style={st}>{children}</span>;
}

/** Ink pill button. `light` gives the white outlined variant. */
export function Button({
  children,
  onClick,
  light = false,
  style,
  ariaLabel,
  ariaExpanded,
  ariaControls,
}: {
  children: ReactNode;
  onClick?: () => void;
  light?: boolean;
  style?: CSSProperties | string;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  ariaControls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={light ? "si-chip" : "si-btn si-tap"}
      style={sx(
        {
          fontFamily: "inherit",
          fontStyle: "inherit",
          ...T.small,
          fontWeight: 600,
          minHeight: 40,
          padding: "8px 16px",
          borderRadius: R.pill,
          cursor: "pointer",
        },
        light ? { border: `1px solid ${BORDER_STRONG}`, background: SURFACE, color: INK } : { border: "none", background: INK, color: "#FFFFFF" },
        style,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Ink hero panel (Overview, Influencers, SEO). The decorative circles are off
 * by default (they competed with the headline and broke contrast on phones);
 * `circles` is kept for compatibility. Use `HERO` + `HERO_CLASS` for the headline.
 */
export function DarkPanel({
  children,
  circles = false,
  style,
}: {
  children: ReactNode;
  circles?: boolean;
  style?: CSSProperties | string;
}) {
  const theme = useTheme();
  return (
    <section
      className="si-panel"
      style={sx(
        {
          background: INK,
          color: "#FFFFFF",
          borderRadius: R.l,
          padding: PANEL_PAD,
          display: "flex",
          flexDirection: "column",
          gap: SP.xl,
          position: "relative",
          overflow: "hidden",
        },
        style,
      )}
    >
      {circles ? (
        <>
          <div
            aria-hidden="true"
            className="si-panel-deco"
            style={{ position: "absolute", right: -110, top: -130, width: 300, height: 300, borderRadius: "50%", background: theme.primary }}
          />
          <div
            aria-hidden="true"
            className="si-panel-deco"
            style={{ position: "absolute", right: 120, top: 70, width: 80, height: 80, borderRadius: "50%", background: theme.accent }}
          />
        </>
      ) : null}
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: SP.xl }}>{children}</div>
    </section>
  );
}
