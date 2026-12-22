"use client";

/**
 * Small shared pieces for the prescriptive sections, so a move card, an
 * impact/effort reading, the Schbang ask and the client marker look the same
 * on every screen.
 */
import type { ReactNode } from "react";
import type { Level } from "@/lib/model/dashboard";
import { BAD, BORDER, BORDER_STRONG, Card, GOOD, INK, LABEL, MUTED, NUM, R, SP, T, useTheme } from "./ui";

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

/** "Impact ■■□ medium": three squares filled to the level, with the word, so the level never rests on the squares alone. */
export function LevelDots({ label, level, good }: { label: string; level: Level; good?: boolean }) {
  return (
    <span role="img" aria-label={`${label} ${level}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: MUTED, whiteSpace: "nowrap" }}>
      {label}
      <span aria-hidden="true" style={{ display: "inline-flex", gap: 2 }}>
        {[1, 2, 3].map((i) => (
          <span key={i} style={{ width: 8, height: 8, borderRadius: 2, background: i <= LEVEL_N[level] ? (good ? GOOD : INK) : "#E2E2E2" }} />
        ))}
      </span>
      <b style={{ color: INK, fontWeight: 600 }}>{level}</b>
    </span>
  );
}

/** mailto: with the move in the subject, the same mechanism as the sidebar's "Talk to your Schbang team". */
export function askHref(client: string, m: { title: string; gap?: string; why?: string; do: string; outcome: string; team?: string }): string {
  const subject = `Schbang Intel: ${client}: ${m.title}`;
  const lines = [
    "Hi team,",
    "",
    `Please brief us on this move for ${client}.`,
    "",
    m.title,
    m.gap || m.why ? `Gap: ${m.gap || m.why}` : "",
    `Do: ${m.do}`,
    `Outcome: ${m.outcome}`,
    m.team ? `Team: ${m.team}` : "",
  ].filter((x, i) => x || i < 4);
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n") + "\n")}`;
}

/** The one Schbang action. Orange is reserved for asking Schbang. */
export function AskLink({ href, children = "Brief Schbang on this move", note }: { href: string; children?: ReactNode; note?: ReactNode | false }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: SP.xs, alignItems: "flex-start" }}>
      <a className="si-ask" href={href}>
        {children}
      </a>
      {note ? <span style={{ ...T.meta, color: MUTED, maxWidth: "40ch" }}>{note}</span> : null}
    </span>
  );
}

export interface MoveCardProps {
  n: number;
  title: ReactNode;
  /** Schbang team that owns the move. */
  team?: ReactNode;
  /** Time to impact ("2-4 weeks"). */
  time?: ReactNode;
  /** The number side by side: the leader's value against yours. */
  proof?: { label?: string; them: string; us: string; leader?: string; usLabel?: string } | null;
  /** The gap (or, for older views, the evidence line). */
  gap?: ReactNode;
  do: ReactNode;
  outcome: ReactNode;
  impact: Level;
  effort: Level;
  /** Optional tag after impact/effort (e.g. Measured / Expert estimate). */
  badge?: ReactNode;
  /** mailto for "Brief Schbang on this move"; no CTA without it. */
  ask?: string;
  /** What happens after the client says yes, shown under the ask. */
  nextStep?: string;
  /** The rule behind the impact level, one line. */
  impactBasis?: string;
  /** Optional secondary text link ("See the data"). */
  seeData?: { label: string; onClick: () => void; ariaLabel?: string };
  /** Optional last row. */
  footer?: ReactNode;
  id?: string;
  className?: string;
}

/**
 * The single move card used on every tab: number + title, owner and timing,
 * one evidence pair, then Gap / Do / Outcome as rows in one container (no
 * nested boxes), impact and effort, and at most one Schbang action.
 */
export function MoveCard({ n, title, team, time, proof, gap, do: doText, outcome, impact, effort, badge, impactBasis, seeData, footer, id, className }: MoveCardProps) {
  const theme = useTheme();
  const rows = [
    { k: "Gap", t: gap, c: BAD },
    { k: "Do", t: doText, c: INK },
    { k: "Outcome", t: outcome, c: GOOD },
  ].filter((r) => r.t);
  const hasProof = !!proof && !!(proof.them || proof.us);
  return (
    <Card as="article" pad={SP.l} className={className} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0, scrollMarginTop: 80 }}>
      <div id={id} style={{ display: "flex", alignItems: "flex-start", gap: SP.m }}>
        <span
          aria-hidden="true"
          style={{ width: 28, height: 28, flex: "none", borderRadius: "50%", background: INK, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", ...T.meta, fontWeight: 700 }}
        >
          {n}
        </span>
        <h3 style={{ ...T.title, margin: 0, minWidth: 0, overflowWrap: "anywhere", textWrap: "balance" }}>{title}</h3>
      </div>
      {team || time ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.m}px`, ...T.meta, color: MUTED }}>
          {team ? <span style={{ padding: "1px 8px", borderRadius: R.pill, border: `1px solid ${BORDER_STRONG}`, color: INK, fontWeight: 600, whiteSpace: "nowrap" }}>{team}</span> : null}
          {time ? <span style={{ whiteSpace: "nowrap" }}>Impact in {time}</span> : null}
        </div>
      ) : null}
      {hasProof && proof ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <div style={{ display: "grid", gridTemplateColumns: proof.us ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}` }}>
            <div style={{ padding: `${SP.s}px ${SP.m}px ${SP.s}px 0`, minWidth: 0 }}>
              {proof.leader ? <span style={{ ...LABEL, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{proof.leader}</span> : null}
              <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{proof.them}</span>
            </div>
            {proof.us ? (
              <div style={{ padding: `${SP.s}px 0 ${SP.s}px ${SP.m}px`, borderLeft: `1px solid ${BORDER}`, minWidth: 0 }}>
                <span style={{ ...LABEL, display: "flex", alignItems: "center", gap: 6, color: INK }}>
                  {proof.usLabel ? null : <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: theme.primary, boxShadow: `inset 0 0 0 1px ${INK}` }} />}
                  {proof.usLabel ?? "You"}
                </span>
                <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{proof.us}</span>
              </div>
            ) : null}
          </div>
          {proof.label ? <span style={{ ...T.meta, color: MUTED }}>{proof.label}</span> : null}
        </div>
      ) : null}
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", columnGap: SP.m, rowGap: SP.s }}>
        {rows.map((r) => (
          <div key={r.k} style={{ display: "contents" }}>
            <dt style={{ ...T.meta, fontWeight: 700, color: r.c, paddingTop: 1 }}>{r.k}</dt>
            <dd style={{ margin: 0, ...T.small, color: INK, overflowWrap: "anywhere" }}>{r.t}</dd>
          </div>
        ))}
      </dl>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.l}px` }}>
        <LevelDots label="Impact" level={impact} good />
        <LevelDots label="Effort" level={effort} />
        {badge}
      </div>
      {impactBasis ? <span style={{ ...T.meta, color: MUTED, marginTop: -SP.s }}>{impactBasis}</span> : null}
      {/* No "Brief Schbang" CTA on moves (client feedback, round 8): `ask` and `nextStep` are accepted for older callers and ignored. */}
      {seeData || footer ? (
        <div style={{ marginTop: "auto", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: `${SP.s}px ${SP.m}px`, paddingTop: SP.xs }}>
          {seeData ? (
            <button type="button" className="si-textlink" onClick={seeData.onClick} aria-label={seeData.ariaLabel}>
              {seeData.label}
            </button>
          ) : null}
          {footer}
        </div>
      ) : null}
    </Card>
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
  /** Optional last row, e.g. the "Brief Schbang" link. */
  footer?: ReactNode;
  /** The number behind the action, when the builder has one. */
  proof?: MoveCardProps["proof"];
}

/** An Action (do X -> outcome Y) in the shared MoveCard grammar: the evidence line takes the Gap row. */
export function ActionCard({ n, title, why, do: doText, outcome, impact, effort, badge, footer, proof }: ActionCardProps) {
  return <MoveCard n={n} title={title} gap={why} proof={proof} do={doText} outcome={outcome} impact={impact} effort={effort} badge={badge} footer={footer} />;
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
