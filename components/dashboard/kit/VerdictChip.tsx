import type { StandState, Verdict } from "@/lib/model/dashboard";

export const VERDICT_LABEL: Record<Verdict, string> = { strength: "Strength", gap: "Gap", risk: "Risk" };
const GLYPH: Record<Verdict, string> = { strength: "↑", gap: "↔", risk: "!" };

/** The one filled colour on a screen: Strength / Gap / Risk, with a glyph and its word. */
export function VerdictChip({ v }: { v: Verdict }) {
  return (
    <span className="v3-chip" data-v={v} data-chip="verdict">
      <span aria-hidden="true">{GLYPH[v]}</span>
      {VERDICT_LABEL[v]}
    </span>
  );
}

const STATE_WORD: Record<StandState, string> = { lead: "Ahead ↑", close: "Close ↔", behind: "Behind ↓", none: "Rivals not tracked" };

/** "Ahead ↑" / "Behind ↓" as coloured text, no fill. */
export function StateWord({ s }: { s: StandState }) {
  return (
    <span className="v3-state" data-s={s}>
      {STATE_WORD[s]}
    </span>
  );
}
