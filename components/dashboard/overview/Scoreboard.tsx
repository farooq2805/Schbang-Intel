"use client";

import type { ScreenId, SystemView } from "@/lib/model/dashboard";
import { BrandMark } from "../icons";
import { STAGE_LABEL } from "../kit/StageChip";
import { StateChip } from "../kit/StateChip";

/**
 * The compact scoreboard (Overview only): one line per screen, its main
 * measure, grouped by stage in journey order. You, the leader (or the next best when
 * you lead), the state and a link to the screen. Two lines per row on phones.
 */
export function CompactScoreboard({ rows, go, titles }: { rows: SystemView["scoreboard"]; go: (k: ScreenId) => void; titles: Record<ScreenId, string> }) {
  if (!rows.length) return null;
  return (
    <section className="si-section" aria-labelledby="si-scoreboard">
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h2 id="si-scoreboard" className="si-t-title">
          Screen by screen
        </h2>
        <span className="si-t-meta si-muted">Each screen&apos;s main measure, the same number the screen opens with: you against the leader, or the next best where you lead.</span>
      </div>
      <div className="si-k-card" style={{ paddingTop: "var(--sp-4)", paddingBottom: "var(--sp-2)" }}>
        <table className="si-k-sb">
          <thead>
            <tr>
              <th scope="col">Stage</th>
              <th scope="col">Screen and measure</th>
              <th scope="col">You</th>
              <th scope="col">Benchmark</th>
              <th scope="col">State</th>
              <th scope="col">
                <span className="si-sr">Screen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const first = i === 0 || rows[i - 1].stage !== r.stage;
              return (
                <tr key={r.k} data-first={first && i > 0 ? "true" : undefined}>
                  <td data-col="stage">{first ? <span className="si-k-stage-label">{STAGE_LABEL[r.stage]}</span> : null}</td>
                  <th scope="row" data-col="ch" style={{ fontWeight: 600, fontSize: "inherit", color: "inherit" }}>
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <span>{titles[r.screen]}</span>
                      <span className="si-t-meta si-muted" style={{ fontWeight: 400 }}>
                        {r.label}
                      </span>
                    </span>
                  </th>
                  <td data-col="you" className="si-num" style={{ fontWeight: 600 }}>
                    {r.you}
                  </td>
                  <td data-col="vs">
                    <span className="si-k-vs">
                      <span className="si-k-vs-you si-num" style={{ fontWeight: 600 }}>
                        You {r.you}
                      </span>
                      {r.them && r.themName ? (
                        <>
                          <span className="si-muted">{r.themLabel === "Level with" ? "level with" : r.themLabel ? `${r.themLabel.toLowerCase()}` : "vs"}</span>
                          <span className="si-k-who">
                            <BrandMark brandId={r.themName} size={16} />
                            <span>
                              {r.themName} <span className="si-num">{r.them}</span>
                            </span>
                          </span>
                        </>
                      ) : (
                        <span className="si-muted">Rivals not measured</span>
                      )}
                    </span>
                  </td>
                  <td data-col="state">
                    <StateChip state={r.state} />
                  </td>
                  <td data-col="open">
                    <button type="button" className="si-k-link" onClick={() => go(r.screen)} aria-label={`Open ${titles[r.screen]}: ${r.label}`}>
                      Open
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
