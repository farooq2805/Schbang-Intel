"use client";

/**
 * The consulting frame on every tab: a dark "So what" verdict card at the top
 * (one headline, client vs the field, with the proof number and rank) and a
 * "Moves from this tab" section at the bottom (gap -> do -> outcome, effort /
 * impact, the Schbang team, and an "Ask Schbang to run this" mail link, the
 * same mailto mechanism as the sidebar CTA). Reads d.tabs[tab] only.
 */
import type { Dashboard, Move, TabKey, TabVerdict as TabVerdictView } from "@/lib/model/dashboard";
import { LevelDots } from "../kit";
import { askHref } from "../board/Board";
import { BG, BORDER_STRONG, Card, GOOD, GOOD_BG, INK, LABEL, MUTED, MUTED_ON_DARK, ORANGE, R, SECTION, SP, SectionHead, T, useTheme } from "../ui";

const TONE: Record<TabVerdictView["tone"], { label: string; dot: string }> = {
  good: { label: "You lead", dot: "#7CE08A" },
  warn: { label: "Mid-pack", dot: "#F5C04A" },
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

/** Dark "So what" card. Renders nothing when the tab has no verdict. */
export function TabVerdict({ d, tab }: { d: Pick<Dashboard, "tabs">; tab: TabKey }) {
  const theme = useTheme();
  const v = d.tabs?.[tab];
  if (!v) return null;
  const tone = TONE[v.tone];
  return (
    <section
      aria-label="So what"
      className="si-panel"
      style={{ background: INK, color: "#FFFFFF", borderRadius: R.l, padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: SP.m }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
        <span style={{ padding: "2px 10px", borderRadius: R.pill, background: theme.primary, color: INK, ...T.meta, fontWeight: 700 }}>So what</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: "#D4D4D4" }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: tone.dot }} />
          {tone.label}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: "var(--si-verdict-size, 22px)", lineHeight: "var(--si-verdict-lh, 30px)", fontWeight: 600, letterSpacing: "-0.01em", maxWidth: "52ch", textWrap: "balance" }}>
        {v.headline}
      </p>
      {v.sub ? <p style={{ margin: 0, ...T.small, color: MUTED_ON_DARK, maxWidth: "90ch" }}>{v.sub}</p> : null}
      {v.moves.length ? (
        <a
          href={`#moves-${tab}`}
          style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 600, color: "#FFFFFF", textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          {v.moves.length} {v.moves.length === 1 ? "move" : "moves"} from this tab
          <ArrowDown color="#FFFFFF" />
        </a>
      ) : null}
    </section>
  );
}

function MoveCard({ m, n, client }: { m: Move; n: number; client: string }) {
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
        <h3 style={{ ...T.title, margin: 0, minWidth: 0, overflowWrap: "anywhere", textWrap: "balance" }}>{m.title}</h3>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.m}px` }}>
        <span style={{ padding: "2px 8px", borderRadius: R.pill, border: `1px solid ${BORDER_STRONG}`, ...T.meta, fontWeight: 600, whiteSpace: "nowrap" }}>{m.team}</span>
        <span style={{ ...T.meta, color: MUTED, whiteSpace: "nowrap" }}>{m.timeToImpact}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...LABEL, color: "#B42318" }}>Gap</span>
        <span style={{ ...T.small, color: INK, overflowWrap: "anywhere" }}>{m.gap}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, alignItems: "stretch" }}>
        <div style={{ background: BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={LABEL}>Do</span>
          <span style={{ ...T.small, overflowWrap: "anywhere" }}>{m.do}</span>
        </div>
        <span style={{ alignSelf: "center", display: "inline-flex" }}>
          <ArrowDown color={MUTED} />
        </span>
        <div style={{ background: GOOD_BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ ...LABEL, color: GOOD }}>Outcome</span>
          <span style={{ ...T.small, color: "#0B3D19", overflowWrap: "anywhere" }}>{m.outcome}</span>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.l}px` }}>
        <LevelDots label="Impact" level={m.impact} good />
        <LevelDots label="Effort" level={m.effort} />
      </div>
      <a
        href={askHref(client, m)}
        className="si-cta"
        style={{
          marginTop: "auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 44,
          padding: "0 16px",
          borderRadius: R.pill,
          background: ORANGE,
          color: INK,
          ...T.small,
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        Ask Schbang to run this
      </a>
    </Card>
  );
}

/** "Moves from this tab": 2-3 move cards. Renders nothing when the tab has no moves. */
export function TabMoves({ d, tab }: { d: Pick<Dashboard, "tabs" | "client">; tab: TabKey }) {
  const v = d.tabs?.[tab];
  if (!v || !v.moves.length) return null;
  const client = d.client?.name ?? "";
  return (
    <section id={`moves-${tab}`} style={{ ...SECTION, scrollMarginTop: 80 }} aria-label="Moves from this tab">
      <SectionHead title="Moves from this tab" sub="Gap, the step, the metric it moves. Effort and impact are Schbang's judgement." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: SP.l }}>
        {v.moves.map((m, i) => (
          <MoveCard key={m.id} m={m} n={i + 1} client={client} />
        ))}
      </div>
    </section>
  );
}
