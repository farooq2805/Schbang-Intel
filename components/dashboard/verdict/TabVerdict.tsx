"use client";

/**
 * The consulting frame on every tab: a dark verdict card at the top (one
 * headline, where you stand, an optional KPI strip from the tab) and a
 * "Moves" section at the bottom, drawn with the shared MoveCard (gap -> do ->
 * outcome, impact / effort, the Schbang team, and one "Brief Schbang on this
 * move" mail link, the same mailto mechanism as the sidebar CTA). Reads
 * d.tabs[tab] only.
 */
import type { ReactNode } from "react";
import type { Dashboard, TabKey, TabVerdict as TabVerdictView } from "@/lib/model/dashboard";
import { MoveCard, askHref } from "../kit";
import { INK, MUTED_ON_DARK, R, SECTION, SP, SectionHead, T } from "../ui";

/** Where you stand, as a word and a dot (the word carries the meaning, the dot only echoes it). */
const TONE: Record<TabVerdictView["tone"], { label: string; dot: string }> = {
  good: { label: "Ahead", dot: "#7CE08A" },
  warn: { label: "Close", dot: "#F5C04A" },
  bad: { label: "Behind", dot: "#FF9C8F" },
  neutral: { label: "Snapshot", dot: "#D4D4D4" },
};

/** mailto link for one move: one helper shared with the Overview move cards, so the ask reads the same everywhere. */
export { askHref };

function ArrowDown({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" />
    </svg>
  );
}

/**
 * The verdict panel itself: where you stand, one headline, a sub line, the
 * tab's KPI strip (`children`) and the jump to its moves. Every tab, Shelf
 * included, uses this one component, so a tab has one answer at the top.
 */
export function VerdictPanel({
  headline,
  sub,
  tone,
  meta,
  moves,
  movesHref,
  children,
}: {
  headline?: ReactNode;
  sub?: ReactNode;
  tone?: TabVerdictView["tone"];
  /** One muted line under the sub (capture date, sample). */
  meta?: ReactNode;
  moves?: number;
  movesHref?: string;
  children?: ReactNode;
}) {
  const t = tone ? TONE[tone] : null;
  return (
    <section
      aria-label="Verdict"
      className="si-panel"
      style={{ background: INK, color: "#FFFFFF", borderRadius: R.l, padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: SP.l }}
    >
      {headline ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          {t ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, fontWeight: 600, color: "#E5E5E5" }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: t.dot }} />
              {t.label}
            </span>
          ) : null}
          <p style={{ margin: 0, fontSize: "var(--si-verdict-size, 24px)", lineHeight: "var(--si-verdict-lh, 32px)", fontWeight: 600, letterSpacing: "-0.01em", maxWidth: "48ch", textWrap: "balance" }}>
            {headline}
          </p>
          {sub ? <p style={{ margin: 0, ...T.small, color: MUTED_ON_DARK, maxWidth: "80ch" }}>{sub}</p> : null}
          {meta ? <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{meta}</span> : null}
        </div>
      ) : null}
      {children}
      {moves && movesHref ? (
        <a
          href={movesHref}
          style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6, minHeight: 32, ...T.small, fontWeight: 600, color: "#FFFFFF", textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          {moves} {moves === 1 ? "move" : "moves"} for this tab
          <ArrowDown color="#FFFFFF" />
        </a>
      ) : null}
    </section>
  );
}

/**
 * Dark verdict card for a tab. `children` slots the tab's own KPI strip under
 * the headline. Renders `children` alone (in the same panel) when the tab has
 * no verdict, and nothing when both are empty.
 */
export function TabVerdict({ d, tab, children }: { d: Pick<Dashboard, "tabs">; tab: TabKey; children?: ReactNode }) {
  const v = d.tabs?.[tab];
  if (!v && !children) return null;
  return (
    <VerdictPanel headline={v?.headline} sub={v?.sub} tone={v?.tone} moves={v?.moves.length} movesHref={`#moves-${tab}`}>
      {children}
    </VerdictPanel>
  );
}

/** "Moves": 2-3 move cards in the shared grammar. Renders nothing when the tab has no moves. */
export function TabMoves({ d, tab }: { d: Pick<Dashboard, "tabs" | "client">; tab: TabKey }) {
  const v = d.tabs?.[tab];
  if (!v || !v.moves.length) return null;
  const client = d.client?.name ?? "";
  // A proof shared by several moves is the tab's headline number, not each move's own evidence: show it only where it is distinct.
  const proofKey = (p: { them: string; us: string; label: string }) => `${p.label}|${p.them}|${p.us}`;
  const seen = new Map<string, number>();
  for (const m of v.moves) seen.set(proofKey(m.proof), (seen.get(proofKey(m.proof)) ?? 0) + 1);
  return (
    <section id={`moves-${tab}`} style={{ ...SECTION, scrollMarginTop: 80 }} aria-labelledby={`moves-${tab}-h`}>
      <SectionHead title={<span id={`moves-${tab}-h`}>Moves</span>} sub="The gap, the step, the number it should move. Impact and effort are Schbang's judgement; each brief opens an email to your Schbang team with the move filled in." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: SP.l }}>
        {v.moves.map((m, i) => (
          <MoveCard
            key={m.id}
            n={i + 1}
            title={m.title}
            team={[m.team, ...(m.alsoTeams ?? [])].join(" + ")}
            time={m.timeToImpact}
            proof={(seen.get(proofKey(m.proof)) ?? 0) > 1 ? null : m.proof}
            gap={m.gap}
            do={m.do}
            outcome={m.outcome}
            impact={m.impact}
            effort={m.effort}
            ask={askHref(client, m)}
            nextStep={m.nextStep}
            impactBasis={m.impactBasis}
          />
        ))}
      </div>
    </section>
  );
}
