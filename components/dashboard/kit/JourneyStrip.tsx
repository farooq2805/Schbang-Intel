"use client";

import type { ScreenId, StageView } from "@/lib/model/dashboard";
import { VerdictChip } from "./VerdictChip";

/** One row, 4 cells: stage word, chip, the stage KPI as you vs them, its label, the strongest rival, links to its screens. */
export function JourneyStrip({ stages, titles, go }: { stages: StageView[]; titles: Record<string, string>; go: (k: ScreenId) => void }) {
  return (
    <ol className="v3-journey" aria-label="The shopper journey">
      {stages.map((s) => {
        const k = s.kpi;
        const v = s.verdict ?? (s.blocker ? "risk" : k.state === "lead" ? "strength" : "gap");
        return (
          <li key={s.key} className="v3-cell" data-stage={s.key} data-verdict={v}>
            <span className="v3-cell-head">
              <span className="v3-copy v3-strong">{s.label}</span>
              <VerdictChip v={v} />
            </span>
            <span className="v3-hero">
              <span className="v3-you">{k.you}</span>
              {k.them !== null ? (
                <>
                  <span className="v3-vs">vs</span>
                  <span className="v3-them">{k.them}</span>
                </>
              ) : null}
            </span>
            <span className="v3-label">
              <span style={{ color: "var(--ink)" }}>{k.label}</span> · {k.them === null ? "Rivals not tracked" : k.state === "lead" ? `next: ${k.themName}` : k.themName}
            </span>
            {s.blocker ? <span className="v3-label" style={{ color: "var(--v-risk)" }}>{s.blocker}</span> : s.aside ? <span className="v3-label">{s.aside}</span> : null}
            <span className="v3-cell-links">
              {s.screens.map((id) => (
                <button key={id} type="button" className="v3-link" onClick={() => go(id)}>
                  {titles[id] ?? id}
                </button>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
