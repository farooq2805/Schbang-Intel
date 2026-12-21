/**
 * Shared UI primitives for the client dashboard, ported 1:1 from the
 * prototype's helpers in gen/app.py (h2, live, stat, chips, ins, stack,
 * legend, avatar, GRID4). Screens build on these; keep sizes, radii and
 * colours as they are.
 *
 * The view model carries inline CSS fragments ("background: #F8E800; color:
 * #0B0A0B") in fields like `c`, `fill`, `style`, `card`, `row`, `av`,
 * `paidStyle`, `ls`: turn them into React style objects with `css()`.
 */
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import type { BrandRef, Insight, Leg, Seg } from "@/lib/model/dashboard";

// ---------- colours ----------

export const INK = "#0B0A0B";
export const BG = "#F6F5F2";
export const ORANGE = "#FF6428"; // Schbang orange
export const MUTED = "#5E5E5E";
export const BORDER = "#ECECEC";

/** Client brand colours (d.client.colors). Shell provides them; defaults match the demo prototype. */
export interface Theme {
  primary: string; // prototype YBY (yellow): chips, "why it works" tags, highlights
  accent: string; // prototype YBP (pink): "Top performer", watch button
}
export const DEFAULT_THEME: Theme = { primary: "#F8E800", accent: "#F80060" };
export const ThemeContext = createContext<Theme>(DEFAULT_THEME);
export function useTheme(): Theme {
  return useContext(ThemeContext);
}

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

/** The prototype's `card` fragment. */
export const CARD: CSSProperties = { background: "#FFFFFF", border: `1px solid ${BORDER}`, borderRadius: 20 };

/** Responsive creative grid (the prototype's GRID4). */
export const GRID4: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
  gap: 14,
};

/** Table header / cell styles (prototype TH / TD). */
export const TH: CSSProperties = { padding: 12, fontWeight: 600 };
export const TD: CSSProperties = { padding: 12, borderTop: "1px solid #F0F0F0" };

/** Section wrapper: column with 14px gap (most prototype sections). */
export const SECTION: CSSProperties = { display: "flex", flexDirection: "column", gap: 14 };

/** Screen wrapper: column with 28px gap (prototype screen roots use 22–28px). */
export const SCREEN: CSSProperties = { display: "flex", flexDirection: "column", gap: 28 };

// ---------- primitives ----------

export function Card({
  children,
  style,
  pad = 18,
  as: Tag = "div",
}: {
  children?: ReactNode;
  style?: CSSProperties | string;
  pad?: number | string;
  as?: "div" | "section" | "article";
}) {
  return <Tag style={sx(CARD, { padding: pad }, style)}>{children}</Tag>;
}

/** Section title + optional sub line (prototype h2). */
export function H2({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <h2 style={{ margin: 0, fontSize: 22, lineHeight: "28px", fontWeight: 600, letterSpacing: "-0.02em" }}>
        {title ?? children}
      </h2>
      {sub ? <span style={{ fontSize: 13, color: MUTED }}>{sub}</span> : null}
    </div>
  );
}

/** H2 on the left, actions (buttons, chips) on the right, wrapping on small screens. */
export function SectionHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}>
      <H2 title={title} sub={sub} />
      <span style={{ flex: "1 1 auto" }} />
      {children}
    </div>
  );
}

/** Green "Live · ..." badge. */
export function Live({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 999,
        background: "#E8F7EE",
        color: "#0B5A23",
        fontSize: 11,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#0AAC23" }} />
      {children}
    </span>
  );
}

export type Tone = "good" | "bad" | "neutral" | "accent";

/** Sub-line colour for a tone, matching the prototype's hero tiles (dark) and light tiles. */
export function toneColor(tone: Tone | undefined, dark: boolean, theme: Theme = DEFAULT_THEME): string {
  switch (tone) {
    case "good":
      return dark ? "#7CE08A" : "#0B5A23";
    case "bad":
      return dark ? "#FF8FB4" : "#C2003F";
    case "accent":
      return dark ? theme.primary : ORANGE;
    default:
      return dark ? "#D4D4D4" : MUTED;
  }
}

/**
 * Stat tile (prototype stat()). `subColor` wins over `tone`. `dark` is the
 * variant used on the ink hero panels.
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
  const sc = subColor ?? (tone ? toneColor(tone, dark, theme) : MUTED);
  return (
    <div
      style={sx(
        bg,
        { borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 },
        style,
      )}
    >
      <span style={{ fontSize: 12, color: dark ? "#A3A3A3" : MUTED }}>{label}</span>
      <span
        style={{
          fontSize: 30,
          lineHeight: "36px",
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: dark ? "#FFFFFF" : INK,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </span>
      {sub ? <span style={{ fontSize: 12, fontWeight: 600, color: sc }}>{sub}</span> : null}
    </div>
  );
}

/** Auto-fit grid for stat tiles (prototype hero: minmax(170px, 1fr)). */
export function StatGrid({ children, min = 170, style }: { children: ReactNode; min?: number; style?: CSSProperties }) {
  return (
    <div style={sx({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 12 }, style)}>
      {children}
    </div>
  );
}

// ---------- chips ----------

export interface ChipOption<K extends string = string> {
  key: K;
  label: ReactNode;
  logo?: string; // optional round logo
}

export const CHIP_ON = "background: #0B0A0B; color: #FFFFFF; border: 1px solid #0B0A0B";
export const CHIP_OFF = "background: #FFFFFF; color: #0B0A0B; border: 1px solid #DADADA";

/**
 * Toggle chips (prototype chips()). `variant="sort"` uses the yellow selected
 * style of the prototype's sort chips.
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
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => {
        const sel = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={sel}
            onClick={() => onChange(o.key)}
            style={sx(
              {
                fontFamily: "inherit",
                fontStyle: "inherit",
                lineHeight: "inherit",
                fontSize: 13,
                fontWeight: 600,
                minHeight: 40,
                padding: o.logo ? "6px 14px 6px 8px" : "6px 14px",
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
              },
              sel ? on : CHIP_OFF,
            )}
          >
            {o.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.logo} alt="" style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover" }} />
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

// ---------- insights, bars, legends ----------

/** Insight cards with a colour bar (prototype ins()). */
export function InsightGrid({ items, min = 240 }: { items: Insight[]; min?: number }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 12 }}>
      {items.map((x, i) => (
        <div key={i} style={sx(CARD, { padding: 18, display: "flex", flexDirection: "column", gap: 8 })}>
          <span style={{ width: 28, height: 6, borderRadius: 3, background: x.c }} />
          <b style={{ fontSize: 16, lineHeight: "22px", letterSpacing: "-0.01em" }}>{x.h}</b>
          <span style={{ fontSize: 13, lineHeight: "20px", color: "#4A4A4A" }}>{x.p}</span>
        </div>
      ))}
    </div>
  );
}

/** Stacked horizontal bar of segments (prototype stack()). Each segment has a title tooltip "k p". */
export function StackBar({ segs, h = 14, style }: { segs: Seg[]; h?: number; style?: CSSProperties }) {
  return (
    <span
      style={sx(
        {
          flex: "1 1 160px",
          display: "flex",
          height: h,
          borderRadius: 6,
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

/** Colour legend (prototype legend()). */
export function Legend({ items }: { items: Leg[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12, color: "#4A4A4A" }}>
      {items.map((l, i) => (
        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={sx({ width: 10, height: 10, borderRadius: 3 }, l.c)} />
          {l.k}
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

/** Initials avatar (prototype avatar()); `av` is the CSS fragment from CreatorView.av. */
export function Avatar({ ini, av, size = 40 }: { ini: string; av: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={sx(
        {
          width: size,
          height: size,
          borderRadius: "50%",
          flex: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: Math.round(size * 0.34),
          fontWeight: 700,
        },
        av,
      )}
    >
      {ini}
    </span>
  );
}

/** Small rounded label. `style` is a fragment or object (e.g. paidStyle). */
export function Pill({ children, style }: { children: ReactNode; style?: CSSProperties | string }) {
  return (
    <span style={sx({ padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }, style)}>
      {children}
    </span>
  );
}

/** Ink pill button (prototype "See all content"). `light` gives the white outlined variant. */
export function Button({
  children,
  onClick,
  light = false,
  style,
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  light?: boolean;
  style?: CSSProperties | string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      style={sx(
        {
          fontFamily: "inherit",
          fontStyle: "inherit",
          lineHeight: "inherit",
          fontSize: 13,
          fontWeight: 700,
          minHeight: 40,
          padding: "8px 16px",
          borderRadius: 999,
          cursor: "pointer",
        },
        light ? { border: "1px solid #DADADA", background: "#FFFFFF", color: INK } : { border: "none", background: INK, color: "#FFFFFF" },
        style,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Ink hero panel with the prototype's decorative circles (Overview, Influencers).
 * Pass `circles={false}` for a plain dark panel.
 */
export function DarkPanel({
  children,
  circles = true,
  style,
}: {
  children: ReactNode;
  circles?: boolean;
  style?: CSSProperties | string;
}) {
  const theme = useTheme();
  return (
    <section
      style={sx(
        {
          background: INK,
          color: "#FFFFFF",
          borderRadius: 28,
          padding: 28,
          display: "flex",
          flexDirection: "column",
          gap: 22,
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
            style={{ position: "absolute", right: -110, top: -130, width: 300, height: 300, borderRadius: "50%", background: theme.primary }}
          />
          <div
            aria-hidden="true"
            style={{ position: "absolute", right: 120, top: 70, width: 80, height: 80, borderRadius: "50%", background: theme.accent }}
          />
        </>
      ) : null}
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 22 }}>{children}</div>
    </section>
  );
}
