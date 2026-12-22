"use client";

/**
 * Small building blocks of the SEO & search screen: sparkline, rank chip,
 * result-kind dot/legend and the opportunity pill. Colours: the client's
 * accent marks the client, ink marks competitors, a categorical series hue
 * marks marketplaces (never Schbang orange, which is for Schbang actions),
 * greys the rest.
 */
import type { CSSProperties, ReactNode } from "react";
import type { SerpKind } from "@/lib/model/dashboard";
import { BAD, CARD, GOOD, GOOD_BG, GRID_GAP, INK, LABEL as UI_LABEL, MUTED, NUM, PANEL_PAD, R, SERIES, SP, T, sx, useTheme, type Theme } from "../ui";

export const PANEL: CSSProperties = sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 });
export const SMALL: CSSProperties = { ...T.meta, color: MUTED };
/** Labels inside panels: the shared LABEL (12/16, 600, sentence case, untracked). */
export const LABEL: CSSProperties = UI_LABEL;
export const TWO_COL: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(380px, 100%), 1fr))",
  gap: GRID_GAP,
};
/** Neutral chip for related / top searches. */
export const QCHIP: CSSProperties = { padding: "4px 12px", borderRadius: R.pill, background: "#F2F2F2", ...T.meta };

export const KIND_LABEL: Record<SerpKind, string> = {
  client: "Client",
  competitor: "Competitor",
  marketplace: "Marketplace",
  publisher: "Publisher",
  other: "Other site",
};

export function kindColor(kind: SerpKind, theme: Theme): string {
  switch (kind) {
    case "client":
      return theme.primary;
    case "competitor":
      return INK;
    case "marketplace":
      return SERIES[2];
    case "publisher":
      return "#8F8F8F";
    default:
      return "#CFCFCF";
  }
}

export function KindDot({ kind, size = 8 }: { kind: SerpKind; size?: number }) {
  const theme = useTheme();
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: "50%", background: kindColor(kind, theme), flex: "none", display: "inline-block" }}
    />
  );
}

export function KindLegend({ kinds, clientLabel }: { kinds: SerpKind[]; clientLabel: string }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.s}px ${SP.l}px`, ...T.meta, color: "#4A4A4A" }}>
      {kinds.map((k) => (
        <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
          <KindDot kind={k} size={10} />
          {k === "client" ? clientLabel : KIND_LABEL[k]}
        </span>
      ))}
    </div>
  );
}

/** "#3" chip for a tracked brand's rank; a dash when not on page one. */
export function RankChip({ rank, me, title }: { rank: number | null; me: boolean; title?: string }) {
  const theme = useTheme();
  if (rank === null)
    return (
      <span title={title ?? "Not on page 1"} style={{ color: MUTED, ...T.small }}>
        <span aria-hidden="true">—</span>
        <span className="sr-only" style={SR_ONLY}>
          Not on page 1
        </span>
      </span>
    );
  const style: CSSProperties = me
    ? rank === 1
      ? { background: theme.primary, color: INK, boxShadow: `inset 0 0 0 1.5px ${INK}` }
      : { background: theme.primary, color: INK }
    : rank <= 3
      ? { background: INK, color: "#FFFFFF" }
      : { background: "#EDEDED", color: INK };
  return (
    <span
      title={title}
      style={sx(
        {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 36,
          height: 24,
          padding: "0 8px",
          borderRadius: R.pill,
          ...T.meta,
          fontWeight: 700,
          ...NUM,
        },
        style,
      )}
    >
      #{rank}
    </span>
  );
}

export const SR_ONLY: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

export function OppPill({ score, label }: { score: number; label: "High" | "Medium" | "Low" }) {
  const style: CSSProperties =
    label === "High"
      ? { background: GOOD_BG, color: GOOD }
      : label === "Medium"
        ? { background: "#FBF1DC", color: "#6B4A00" }
        : { background: "#F2F2F2", color: "#5E5E5E" };
  return (
    <span
      style={sx(
        {
          display: "inline-flex",
          alignItems: "center",
          gap: SP.xs,
          padding: "4px 12px",
          borderRadius: R.pill,
          ...T.meta,
          fontWeight: 700,
          whiteSpace: "nowrap",
          ...NUM,
        },
        style,
      )}
    >
      {score}
      <span style={{ fontWeight: 600 }}>{label}</span>
    </span>
  );
}

/** Momentum label coloured by direction. */
export function Momentum({ v, label }: { v: number | null; label: string }) {
  const color = v === null ? MUTED : v > 0 ? GOOD : v < 0 ? BAD : MUTED;
  return <span style={{ ...T.small, fontWeight: 600, color, ...NUM, whiteSpace: "nowrap" }}>{label}</span>;
}

/**
 * Sparkline of weekly 0-100 values on a fixed 0-100 scale (so lines are
 * comparable). The last point is drawn as a dot.
 */
export function Spark({
  points,
  w = 120,
  h = 32,
  color = INK,
  fill,
  label,
  strokeWidth = 1.75,
}: {
  points: number[];
  w?: number;
  h?: number;
  color?: string;
  fill?: string;
  label: string;
  strokeWidth?: number;
}) {
  if (points.length < 2) return null;
  const pad = 3;
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - Math.max(0, Math.min(100, v)) / 100) * (h - pad * 2);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  const last = points[points.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ display: "block", flex: "none", maxWidth: "100%" }}>
      <line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke="#EDEDED" strokeWidth={1} />
      {fill ? <path d={area} fill={fill} /> : null}
      <path d={line} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last)} r={2.5} fill={color} />
    </svg>
  );
}

/** Text button that looks like a link (show more / less). */
export function LinkButton({ children, onClick, expanded }: { children: ReactNode; onClick: () => void; expanded?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className="si-tap"
      style={{
        alignSelf: "flex-start",
        background: "none",
        border: "none",
        padding: "8px 0",
        minHeight: 40,
        fontFamily: "inherit",
        ...T.small,
        fontWeight: 600,
        color: INK,
        textDecoration: "underline",
        textUnderlineOffset: 3,
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}
