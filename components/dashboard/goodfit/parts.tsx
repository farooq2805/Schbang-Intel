"use client";

/**
 * Shared pieces of the Good-fit section: icons, profile picture with an
 * initials fallback, the fit bar, filtering/sorting and the scoped CSS
 * (hover/focus zoom, card hover) that inline styles cannot express.
 */
import { useState, type CSSProperties } from "react";
import type { ProspectTier, ProspectView } from "@/lib/model/dashboard";
import { BAD, BAD_BG, BORDER, GOOD, GOOD_BG, INK, MUTED, R, T, sx } from "../ui";

// ---------- icons (one stroke family, 1.75 / 24) ----------

function Svg({ size = 16, children, style }: { size?: number; children: React.ReactNode; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={sx({ flex: "none" }, style)}
    >
      {children}
    </svg>
  );
}
export const IconExternal = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M14 4h6v6" />
    <path d="M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </Svg>
);
export const IconClose = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const IconChevron = ({ dir = "right", size }: { dir?: "left" | "right" | "down"; size?: number }) => (
  <Svg size={size} style={{ transform: dir === "left" ? "rotate(180deg)" : dir === "down" ? "rotate(90deg)" : undefined }}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
export const IconBookmark = ({ filled = false, size }: { filled?: boolean; size?: number }) => (
  <Svg size={size}>
    <path d="M6 4h12v16l-6-4-6 4z" fill={filled ? "currentColor" : "none"} />
  </Svg>
);
export const IconCopy = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a1 1 0 0 1 1-1h10" />
  </Svg>
);
export const IconCheck = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const IconPlay = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}>
    <path d="M8 5v14l11-7z" fill="currentColor" />
  </svg>
);
export const IconVerified = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Verified" role="img" style={{ flex: "none" }}>
    <path
      d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.8.9 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.8-.9-2.8 2.5-1.7.9-2.9 3 .2z"
      fill="#1D9BF0"
    />
    <path d="M8 12.2l2.6 2.6L16 9.4" stroke="#FFFFFF" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ---------- picture with initials fallback ----------

/** Initials fallback: neutral fill, ink initials (same as the shared Avatar; hues carried no meaning). */
function avatarStyle(): CSSProperties {
  return { background: "#F2F2F2", color: INK };
}

export function Pic({ p, size = 56, ring }: { p: Pick<ProspectView, "pic" | "ini" | "u">; size?: number; ring?: string }) {
  const [failed, setFailed] = useState(false);
  const base: CSSProperties = {
    width: size,
    height: size,
    borderRadius: "50%",
    flex: "none",
    boxShadow: ring ? `0 0 0 2px #FFFFFF, 0 0 0 4px ${ring}` : `inset 0 0 0 1px rgba(11,10,11,0.06)`,
  };
  if (!p.pic || failed) {
    return (
      <span
        aria-hidden="true"
        style={sx(base, avatarStyle(), {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: Math.max(12, Math.round(size * 0.34)),
          fontWeight: 600,
        })}
      >
        {p.ini}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.pic} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} style={sx(base, { objectFit: "cover", background: "#F2F2F2" })} />
  );
}

/** Post thumbnail that hides itself (showing a neutral tile) when the image is missing. */
export function Thumb({ src, alt = "", style }: { src: string | null; alt?: string; style?: CSSProperties }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span aria-hidden="true" style={sx({ display: "block", width: "100%", height: "100%", background: "#EFEEEA" }, style)} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} style={sx({ width: "100%", height: "100%", objectFit: "cover", display: "block" }, style)} />
  );
}

// ---------- fit ----------

export function fitTone(fit: number, primary: string): { bg: string; fg: string; border: string } {
  // status pair, not the client colours (those mean "this is you"); `primary` kept for compatibility
  void primary;
  if (fit >= 70) return { bg: GOOD_BG, fg: GOOD, border: GOOD_BG };
  if (fit >= 55) return { bg: "#F2F2F2", fg: INK, border: "#F2F2F2" };
  return { bg: "#FFFFFF", fg: MUTED, border: "#DADADA" };
}

/** Score out of 100 as a number plus a bar: the bar carries the comparison across cards. */
export function FitBar({ fit, label, primary, compact = false }: { fit: number; label: string; primary: string; compact?: boolean }) {
  const t = fitTone(fit, primary);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: compact ? 92 : 140 }}>
      {compact ? null : <span style={{ ...T.meta, color: MUTED }}>Fit score (estimate)</span>}
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, justifyContent: "space-between" }}>
        <span style={{ ...(compact ? T.statSm : T.stat) }}>
          {fit}
          <span style={{ ...T.meta, fontWeight: 600, color: MUTED, letterSpacing: 0 }}>/100</span>
        </span>
        <span
          style={{
            ...T.meta,
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: R.pill,
            background: t.bg,
            color: t.fg,
            border: `1px solid ${t.border}`,
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      </div>
      <div
        role="meter"
        aria-label="Fit score (estimate)"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={fit}
        style={{ height: 6, borderRadius: 999, background: "#EEEDE9", overflow: "hidden" }}
      >
        <div style={{ width: `${fit}%`, height: "100%", borderRadius: 999, background: INK }} />
      </div>
    </div>
  );
}

// ---------- filtering ----------

export type GfSort = "fit" | "er" | "followers" | "plays";
export interface GfFilter {
  niche: string; // "all" or a niche
  tier: ProspectTier | "all";
  noTies: boolean;
  sort: GfSort;
}
export const NO_FILTER: GfFilter = { niche: "all", tier: "all", noTies: false, sort: "fit" };

export const hasCompetitorTie = (p: ProspectView) => p.fitReasons.some((r) => r.pts < 0);
/** Plays shown for a creator: median of recent reels when known, else the reel that surfaced them. */
export function playsOf(p: ProspectView): { n: number; label: string; what: string } {
  if (p.medPlays !== null) return { n: p.medPlays, label: p.medPlaysLabel, what: "Median reel plays" };
  if (p.surfaced?.plays) return { n: parseCompact(p.surfaced.plays), label: p.surfaced.plays, what: `#${p.surfaced.hashtag} reel plays` };
  return { n: -1, label: "–", what: "Reel plays" };
}
function parseCompact(s: string): number {
  const m = /^([\d.,]+)\s*([KM]?)$/.exec(s.trim());
  if (!m) return 0;
  const v = Number(m[1].replace(/,/g, ""));
  return m[2] === "M" ? v * 1e6 : m[2] === "K" ? v * 1e3 : v;
}

export function applyFilter(list: ProspectView[], f: GfFilter): ProspectView[] {
  const key = (p: ProspectView) =>
    f.sort === "er" ? (p.er ?? -1) : f.sort === "followers" ? p.followers : f.sort === "plays" ? playsOf(p).n : p.fit;
  return list
    .filter((p) => (f.niche === "all" || p.niche === f.niche) && (f.tier === "all" || p.tier === f.tier) && (!f.noTies || !hasCompetitorTie(p)))
    .slice()
    .sort((a, b) => key(b) - key(a) || b.fit - a.fit);
}

// ---------- scoped CSS ----------

export const GF_CSS = `
.gf-card:focus-within{border-color:var(--border-strong, #DADADA) !important;box-shadow:0 4px 16px rgba(11,10,11,.06)}
.gf-zoom{overflow:hidden}
.gf-zoom img{transition:transform 200ms cubic-bezier(.2,.7,.2,1)}
@media (hover: hover){.gf-card:hover .gf-zoom img,.gf-tlink:hover img{transform:scale(1.06)}}
.gf-main:focus-visible .gf-zoom img,.gf-tlink:focus-visible img{transform:scale(1.06)}
.gf-chip-btn{transition:background-color 150ms ease-out,border-color 150ms ease-out,color 150ms ease-out}
@media (hover: hover){.gf-chip-btn:hover{border-color:#0B0A0B !important}}
.gf-drawer{animation:gf-in 220ms cubic-bezier(.2,.7,.2,1)}
.gf-scrim{animation:gf-fade 180ms ease-out}
@keyframes gf-in{from{transform:translateX(24px);opacity:.4}to{transform:none;opacity:1}}
@keyframes gf-fade{from{opacity:0}to{opacity:1}}
.gf-bar{animation:gf-up 200ms cubic-bezier(.2,.7,.2,1)}
@keyframes gf-up{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}
details.gf-details>summary{list-style:none;cursor:pointer}
details.gf-details>summary::-webkit-details-marker{display:none}
details.gf-details[open] .gf-caret{transform:rotate(90deg)}
.gf-caret{transition:transform 150ms ease-out;display:inline-flex}
@media (prefers-reduced-motion: reduce){
  .gf-card,.gf-zoom img,.gf-drawer,.gf-scrim,.gf-bar,.gf-caret{transition:none !important;animation:none !important}
  .gf-card:hover .gf-zoom img,.gf-tlink:hover img{transform:none}
}
@media (max-width: 560px){
  .gf-drawer{width:100vw !important;border-radius:0 !important}
}
`;

export const PILL: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  borderRadius: R.pill,
  ...T.meta,
  fontWeight: 600,
  whiteSpace: "nowrap",
  border: `1px solid ${BORDER}`,
  background: "#FFFFFF",
  color: INK,
};
export const FLAG_STYLE: Record<"good" | "bad" | "neutral", CSSProperties> = {
  good: { background: GOOD_BG, color: GOOD, border: `1px solid ${GOOD_BG}` },
  bad: { background: BAD_BG, color: BAD, border: `1px solid ${BAD_BG}` },
  neutral: { background: "#F6F5F2", color: "#3D3D3D", border: "1px solid #ECEAE4" },
};
