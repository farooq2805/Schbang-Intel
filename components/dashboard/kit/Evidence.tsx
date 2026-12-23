import type { ReactNode } from "react";
import type { EvidenceView } from "@/lib/model/dashboard";
import { IconTile, type SectionIconName } from "../icons";

export interface EvidenceProps {
  ev: EvidenceView; // id, claim, source
  icon: SectionIconName; // one IconTile in the head
  children: ReactNode; // the chart / table / pictures
  label?: string; // one sampling caveat chip: "Estimate", "Public opinion, not verified"
}

/**
 * A titled evidence block: the claim it proves (a sentence with its number),
 * its source in one line, then the chart or table. The block is the scroll
 * and focus target of "See the evidence".
 */
export function Evidence({ ev, icon, children, label }: EvidenceProps) {
  const h = `${ev.id}-claim`;
  return (
    <section id={ev.id} tabIndex={-1} aria-labelledby={h} className="si-k-card si-section" style={{ gap: "var(--sp-4)" }}>
      <div className="si-section-head" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
        <IconTile name={icon} size={28} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 220px", minWidth: 0 }}>
          <h3 id={h} className="si-t-title">
            {ev.claim}
          </h3>
          <span className="si-t-meta si-muted">{ev.source}</span>
        </div>
        {label ? (
          <span className="si-k-chip" data-state="none" style={{ whiteSpace: "normal" }}>
            {label}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/**
 * The evidence part of a screen: one heading, then the claim blocks the
 * actions point at, then the screen's More detail. Every stage screen uses it,
 * so the part reads the same everywhere.
 */
export function EvidenceList({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <section className="si-section si-evidence-list" aria-labelledby="si-evidence-head" id={id}>
      <div className="si-section-head">
        <IconTile name="chart" size={28} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id="si-evidence-head" className="si-t-title">
            The evidence
          </h2>
          <span className="si-t-meta si-muted">What each action rests on, claim by claim.</span>
        </div>
      </div>
      {children}
    </section>
  );
}
