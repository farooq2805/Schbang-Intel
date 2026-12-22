"use client";

/** Small pieces of the keyword search volume block: volume sparkline, intent / competition chips, top-3 badges. */
import type { CSSProperties } from "react";
import type { KeywordRowView } from "@/lib/model/dashboard";
import { BAD, BORDER, GOOD, INK, MUTED, R, SP, T } from "../ui";
import { BrandLogo } from "../ui";

export const INTENT: Record<string, { label: string; bg: string; fg: string }> = {
  transactional: { label: "Buy", bg: "#E8F7EE", fg: "#0B5A23" },
  commercial: { label: "Compare", bg: "#EEF0F2", fg: "#3E4A56" },
  informational: { label: "Learn", bg: "#F2F2F2", fg: "#4A4A4A" },
  navigational: { label: "Brand", bg: "#F3EEFA", fg: "#5B3F86" },
};

export function IntentChip({ intent }: { intent: string | null }) {
  if (!intent) return null;
  const x = INTENT[intent] ?? { label: intent, bg: "#F2F2F2", fg: "#4A4A4A" };
  return (
    <span title={`Search intent: ${intent}`} style={{ padding: "1px 8px", borderRadius: R.pill, background: x.bg, color: x.fg, ...T.meta, fontWeight: 600, whiteSpace: "nowrap" }}>
      {x.label}
    </span>
  );
}

/** Three-step meter for ad competition (LOW / MEDIUM / HIGH). */
export function CompMeter({ level }: { level: KeywordRowView["competition"] }) {
  const n = level === "HIGH" ? 3 : level === "MEDIUM" ? 2 : level === "LOW" ? 1 : 0;
  return (
    <span title={level ? `Ad competition: ${level.toLowerCase()}` : "No data"} style={{ display: "inline-flex", alignItems: "center", gap: SP.s, ...T.meta, color: MUTED }}>
      <span aria-hidden="true" style={{ display: "inline-flex", gap: 2 }}>
        {[1, 2, 3].map((i) => (
          <span key={i} style={{ width: 6, height: 6 + i * 3, borderRadius: 2, background: i <= n ? INK : "#E3E3E3", alignSelf: "flex-end" }} />
        ))}
      </span>
      {level ? level[0] + level.slice(1).toLowerCase() : "n/a"}
    </span>
  );
}

/** Monthly volume sparkline on the keyword's own scale (shape only). */
export function VolSpark({ points, color = INK, w = 96, h = 28, label }: { points: number[]; color?: string; w?: number; h?: number; label: string }) {
  if (points.length < 2) return <span style={{ ...T.meta, color: MUTED }}>n/a</span>;
  const max = Math.max(...points, 1);
  const min = Math.min(...points);
  const pad = 3;
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - pad * 2);
  const span = max - min || max;
  const y = (v: number) => pad + (1 - (v - (max === min ? 0 : min)) / span) * (h - pad * 2);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ display: "block", flex: "none" }}>
      <path d={area} fill={color} opacity={0.08} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r={2.5} fill={color} />
    </svg>
  );
}

export function Yoy({ v, label }: { v: number | null; label: string }) {
  const c = v === null ? MUTED : v > 0 ? GOOD : v < 0 ? BAD : MUTED;
  return <span style={{ ...T.meta, fontWeight: 700, color: c, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{v === null ? "n/a" : `${v > 0 ? "▲" : v < 0 ? "▼" : ""} ${label}`}</span>;
}

/** One top-3 slot: brand logo when the domain is a tracked brand, else the domain. */
export function TopSlot({
  t,
  logo,
  accent,
}: {
  t: KeywordRowView["top3"][number];
  logo: string | null;
  accent: string;
}) {
  const ring: CSSProperties = t.me ? { outline: `2px solid ${accent}`, outlineOffset: 1 } : {};
  return (
    <span
      title={`#${t.pos} ${t.short ?? t.domain}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0, maxWidth: 132, padding: "2px 8px 2px 2px", borderRadius: R.pill, border: `1px solid ${BORDER}`, background: t.me ? "#FFF6FA" : "#FFFFFF", ...ring }}
    >
      <span style={{ width: 18, height: 18, borderRadius: "50%", background: INK, color: "#FFFFFF", fontSize: 10, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
        {t.pos}
      </span>
      {logo ? <BrandLogo src={logo} size={18} alt="" /> : null}
      <span style={{ ...T.meta, fontWeight: t.short ? 700 : 500, color: t.short ? INK : "#4A4A4A", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {t.short ?? t.domain}
      </span>
    </span>
  );
}
