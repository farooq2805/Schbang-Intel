"use client";

import type { RivalView, ScreenId } from "@/lib/model/dashboard";
import { BrandMark } from "../icons";

/** Wins shown per rival before "and N more" (the rest sit on the screens). */
const MAX_WINS = 4;

/**
 * Who beats you where (Overview only, right after the journey map): one row
 * per rival that leads you on at least one measure, with its logo, its role in
 * plain words and the measures it leads, each a link to its screen. Brands
 * outside the tracked set that lead a measure follow, marked not tracked. Reads
 * d.system.rivals and d.system.untracked; every number is a screen's KPI.
 */
export function RivalsSection({
  rivals,
  untracked,
  go,
  titles,
}: {
  rivals: RivalView[];
  untracked: RivalView[];
  go: (k: ScreenId) => void;
  titles: Record<ScreenId, string>;
}) {
  if (!rivals.length && !untracked.length) return null;
  const rows = [...rivals, ...untracked];
  return (
    <section className="si-section" aria-labelledby="si-rivals">
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h2 id="si-rivals" className="si-t-title">
          {rivals.length > 1 ? "Different rivals beat you on different measures" : "Who beats you where"}
        </h2>
        <span className="si-t-meta si-muted">Every measure where a rival is ahead of you, grouped by rival. Each one opens the screen it comes from.</span>
      </div>
      <div className="si-k-card si-k-rivals">
        {rows.map((r) => {
          const shown = r.wins.slice(0, MAX_WINS);
          const more = r.wins.length - shown.length;
          return (
            <div key={r.brandId ?? r.short} className="si-k-rival">
              <span className="si-k-rival-who">
                {r.tracked ? <BrandMark brandId={r.brandId ?? r.short} size={22} /> : null}
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <span>{r.short}</span>
                  {!r.tracked ? (
                    <span className="si-t-meta si-muted" style={{ fontWeight: 400 }}>
                      Not tracked
                    </span>
                  ) : null}
                </span>
              </span>
              <div className="si-k-rival-body">
                <span className="si-t-body">{r.role}</span>
                <ul className="si-k-rival-wins" aria-label={`Measures ${r.short} leads`}>
                  {shown.map((w) => (
                    <li key={w.kpiId}>
                      <button type="button" className="si-k-win" onClick={() => go(w.screen)} title={`Open ${titles[w.screen]}`}>
                        {w.measure} <b className="si-num">{w.them}</b> vs your <b className="si-num">{w.you}</b>
                        {w.smallSample ? <span className="si-muted"> (small sample)</span> : null}
                        {w.sharedWith?.length ? <span className="si-muted"> (tied with {w.sharedWith.join(" and ")})</span> : null}
                      </button>
                    </li>
                  ))}
                  {more > 0 ? (
                    <li className="si-t-meta si-muted" style={{ padding: "2px 0" }}>
                      and {more} more {more === 1 ? "measure" : "measures"}
                    </li>
                  ) : null}
                </ul>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
