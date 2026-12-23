import type { StageKey } from "@/lib/model/dashboard";

/** Stage labels and journey order (Discover, Search, Consider, Buy). */
export const STAGE_LABEL: Record<StageKey | "all", string> = {
  discover: "Discover",
  search: "Search",
  consider: "Consider",
  buy: "Buy",
  all: "All stages",
};

const ORDER: StageKey[] = ["discover", "search", "consider", "buy"];

/**
 * The stage a screen or action sits in: the word, plus four small steps with
 * this stage filled, so the chip also says where it falls in the journey.
 */
export function StageChip({ stage }: { stage: StageKey | "all" }) {
  const i = stage === "all" ? -1 : ORDER.indexOf(stage);
  const sr = stage === "all" ? "All four stages of the shopper journey" : `Stage ${i + 1} of 4: ${STAGE_LABEL[stage]}`;
  return (
    <span className="si-k-chip" data-kind="stage" aria-label={sr} role="img">
      <span className="si-k-steps" aria-hidden="true">
        {ORDER.map((k, n) => (
          <span key={k} data-on={stage === "all" || n === i ? "true" : undefined} />
        ))}
      </span>
      <span aria-hidden="true">{STAGE_LABEL[stage]}</span>
    </span>
  );
}
