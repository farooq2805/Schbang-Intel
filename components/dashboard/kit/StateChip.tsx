import { ArrowDown, ArrowUp, Minus, CircleDashed } from "lucide-react";
import type { StandState } from "@/lib/model/dashboard";

/** One word per state, everywhere: Ahead, Close, Behind, Not measured. */
export const STATE_LABEL: Record<StandState, string> = {
  lead: "Ahead",
  close: "Close",
  behind: "Behind",
  none: "Not measured",
};

const GLYPH = { lead: ArrowUp, close: Minus, behind: ArrowDown, none: CircleDashed } as const;

/** Where you stand: a tinted chip with a word and a 12 px glyph (colour is never the only cue). */
export function StateChip({ state, label }: { state: StandState; label?: string }) {
  const Icon = GLYPH[state];
  return (
    <span className="si-k-chip" data-state={state}>
      <Icon aria-hidden="true" focusable="false" size={12} strokeWidth={2.5} />
      {label ?? STATE_LABEL[state]}
    </span>
  );
}
