"use client";

/**
 * Small shared pieces for the prescriptive sections (Share of attention,
 * Google Ads, Website audit), so a "do X -> expect Y" card, an impact/effort
 * reading and the client marker look the same on every screen.
 */
import type { ReactNode } from "react";
import type { Level } from "@/lib/model/dashboard";
import { BG, Card, GOOD, GOOD_BG, INK, LABEL, MUTED, R, SP, T, useTheme } from "./ui";

/** The client marker: a small pill in the client's primary colour. */
export function YouTag() {
  const theme = useTheme();
  return (
    <span style={{ ...T.meta, fontWeight: 700, padding: "0 6px", borderRadius: R.pill, background: theme.primary, color: INK, flex: "none", whiteSpace: "nowrap" }}>
      You
    </span>
  );
}

const LEVEL_N: Record<Level, number> = { low: 1, medium: 2, high: 3 };
const LEVEL_WORD: Record<Level, string> = { low: "Low", medium: "Med", high: "High" };

/** "Impact ■■□ Med": three squares, filled to the level. */
export function LevelDots({ label, level, good }: { label: string; level: Level; good?: boolean }) {
  return (
    <span role="img" aria-label={`${label}: ${level}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: MUTED, whiteSpace: "nowrap" }}>
      {label}
      <span aria-hidden="true" style={{ display: "inline-flex", gap: 2 }}>
        {[1, 2, 3].map((i) => (
          <span key={i} style={{ width: 8, height: 8, borderRadius: 2, background: i <= LEVEL_N[level] ? (good ? GOOD : INK) : "#E2E2E2" }} />
        ))}
      </span>
      <b style={{ color: INK }}>{LEVEL_WORD[level]}</b>
    </span>
  );
}

function ArrowDown() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke={MUTED} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ alignSelf: "center" }}>
      <path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" />
    </svg>
  );
}

export interface ActionCardProps {
  n: number;
  title: ReactNode;
  /** Evidence line: the numbers behind the move. */
  why?: ReactNode;
  do: ReactNode;
  outcome: ReactNode;
  impact: Level;
  effort: Level;
  /** Optional tag after impact/effort (e.g. Measured / Expert estimate). */
  badge?: ReactNode;
  /** Optional last row, e.g. the "Ask Schbang to run this" link. */
  footer?: ReactNode;
}

/** Numbered prescriptive card: evidence, then Do, then the expected outcome. */
export function ActionCard({ n, title, why, do: doText, outcome, impact, effort, badge, footer }: ActionCardProps) {
  const theme = useTheme();
  return (
    <Card as="article" pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: SP.m }}>
        <span
          aria-hidden="true"
          style={{ width: 28, height: 28, flex: "none", borderRadius: "50%", background: theme.primary, color: INK, display: "flex", alignItems: "center", justifyContent: "center", ...T.meta, fontWeight: 700 }}
        >
          {n}
        </span>
        <h3 style={{ ...T.title, margin: 0, minWidth: 0, textWrap: "balance" }}>
          {title}
        </h3>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.l}px` }}>
        <LevelDots label="Impact" level={impact} good />
        <LevelDots label="Effort" level={effort} />
        {badge}
      </div>
      {why ? <p style={{ ...T.meta, color: MUTED, margin: 0 }}>{why}</p> : null}
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <div style={{ background: BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={LABEL}>Do</span>
          <span style={T.small}>{doText}</span>
        </div>
        <ArrowDown />
        <div style={{ background: GOOD_BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ ...LABEL, color: GOOD }}>Expected outcome</span>
          <span style={{ ...T.small, color: "#0B3D19" }}>{outcome}</span>
        </div>
      </div>
      {footer ? <div style={{ marginTop: "auto" }}>{footer}</div> : null}
    </Card>
  );
}

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ink or white, whichever has the higher WCAG contrast on `hex` (a 6-digit colour). */
export function readableOn(hex: string): string {
  if (!/^#?[0-9a-f]{6}$/i.test(hex)) return INK;
  const L = lum(hex);
  const vsWhite = 1.05 / (L + 0.05);
  const vsInk = (L + 0.05) / (lum(INK) + 0.05);
  return vsInk >= vsWhite ? INK : "#FFFFFF";
}
