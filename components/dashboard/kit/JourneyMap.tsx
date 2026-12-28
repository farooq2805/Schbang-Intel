"use client";

import { ArrowRight } from "lucide-react";
import type { ScreenId, StageView } from "@/lib/model/dashboard";
import { BrandMark } from "../icons";
import { StageChip } from "./StageChip";
import { StateChip } from "./StateChip";

export interface JourneyMapProps {
  stages: StageView[];
  leakLine: string;
  clientShort: string;
  go: (k: ScreenId) => void;
  titles: Record<ScreenId, string>; // sidebar labels
}

/**
 * The system map: the four stages of the shopper journey in order, each with
 * the shopper's question, the stage KPI (you vs the leader), its state, one
 * line and links to its screens, each with who leads that screen's main measure,
 * so a rival named on a screen is already named here. The biggest leak gets a
 * red border and the words "Biggest leak".
 */
export function JourneyMap({ stages, leakLine, clientShort, go, titles }: JourneyMapProps) {
  return (
    <section className="si-section" aria-labelledby="si-journey">
      <div className="si-section-head">
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id="si-journey" className="si-t-title">
            Where you win and lose the shopper
          </h2>
          <span className="si-t-meta si-muted">Four stages, from first seeing a brand to buying it. Each card shows the main measure of its weakest screen, then who leads each screen.</span>
        </div>
      </div>
      <ol className="si-k-journey" aria-label="Shopper journey">
        {stages.map((s, i) => {
          const k = s.kpi;
          const chip = s.blocker && s.score > 0 ? "Ahead, but blocked" : s.mixed ? "Mixed" : undefined;
          return (
            <li key={s.key} style={{ display: "flex" }}>
              <div className="si-k-card si-k-stage" data-leak={s.leak ? "true" : undefined} style={{ flex: "1 1 auto" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <StageChip stage={s.key} />
                  {s.leak ? (
                    <span className="si-k-chip" data-state="behind">
                      Biggest leak
                    </span>
                  ) : null}
                </div>
                <span className="si-t-body si-muted">{s.question}</span>
                <span className="si-k-stage-kpi">
                  <span className="si-t-meta si-muted" style={{ fontWeight: 600 }} title={k.gloss}>
                    {k.label}
                  </span>
                  <b className="si-t-display si-num" aria-label={`${clientShort}: ${k.you}`}>
                    {k.you}
                  </b>
                  {k.them != null && k.themName ? (
                    <span className="si-k-vs si-t-body">
                      <span className="si-muted">{k.themLabel === "Next best" ? "Next best" : "vs"}</span>
                      <span className="si-k-who">
                        <BrandMark brandId={k.themName} size={16} />
                        <span>
                          {k.themName} <b className="si-num" style={{ fontWeight: 600 }}>{k.them}</b>
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="si-t-body si-muted">Rivals not measured</span>
                  )}
                </span>
                <span>
                  <StateChip state={s.state} label={chip} />
                </span>
                <span className="si-t-body">{s.line}</span>
                <ul className="si-k-stage-links" aria-label={`${s.label} screens and who leads each`}>
                  {s.screens.map((sc) => {
                    const lead = (s.leads ?? []).find((l) => l.screen === sc);
                    return (
                      <li key={sc}>
                        <button type="button" className="si-k-link" onClick={() => go(sc)}>
                          {titles[sc]}
                        </button>
                        {lead ? (
                          <span className="si-k-stage-lead si-t-meta">
                            {lead.leader ? <BrandMark brandId={lead.leader} size={14} /> : null}
                            <span className={lead.leader ? undefined : "si-muted"}>{lead.line}</span>
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {i < stages.length - 1 ? (
                  <span className="si-k-stage-arrow" aria-hidden="true">
                    <ArrowRight size={16} />
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {leakLine ? <p className="si-t-body" style={{ margin: 0, maxWidth: "70ch" }}>{leakLine}</p> : null}
    </section>
  );
}
