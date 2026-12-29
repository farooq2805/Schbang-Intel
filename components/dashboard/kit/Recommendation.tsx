"use client";

import type { ActionView, Exemplar } from "@/lib/model/dashboard";

const LEVEL: Record<string, string> = { low: "Low", medium: "Medium", high: "High" };

/** "Because they ran …": lower-case the first word only when it is a common word, never a brand name. */
export function becauseLine(b: string): string {
  const first = b.split(/\s+/)[0] ?? "";
  const common = /^(It|They|One|The|A|An|This|These|Those|Threads|Your|You|Its|Their|Most|No|None|All|Every|Each)$/.test(first);
  return `Because ${common ? first.toLowerCase() + b.slice(first.length) : b}`;
}

/** "Measure: <metric>, <today> today · <Impact> impact · <Effort> effort · <time>". */
export function metaLine(a: ActionView): string {
  const m = a.measure.replace(/\.\s*(Re-[a-z]+|Compared)[^.]*\.?$/, "").replace(/\.$/, "");
  return [`Measure: ${m}`, `${LEVEL[a.impact] ?? a.impact} impact`, `${LEVEL[a.effort] ?? a.effort} effort`, a.timeToImpact].filter(Boolean).join(" · ");
}

/** What we recommend: title, because-line, meta line, the Brief drawer (closed) and a link to its finding. No proof box. */
export function Recommendation({ a, n, onFinding }: { a: ActionView; n: number; onFinding?: (id: string) => void }) {
  return (
    <li className="v3-card v3-rec" data-rec={a.id} data-stage={a.stage}>
      <h3>
        <span className="v3-rec-n">{n}</span> {a.title}
      </h3>
      {a.because ? <p className="v3-copy">{becauseLine(a.because)}</p> : null}
      <p className="v3-label">{metaLine(a)}</p>
      <div className="v3-rec-foot">
        <details className="v3-brief">
          <summary>Brief</summary>
          <dl className="v3-label" style={{ color: "var(--ink)" }}>
            {a.how ? (
              <>
                <dt>How</dt>
                <dd>{a.how}</dd>
              </>
            ) : null}
            {a.channel ? (
              <>
                <dt>Where</dt>
                <dd>{a.channel}</dd>
              </>
            ) : null}
            {a.why ? (
              <>
                <dt>Why</dt>
                <dd>{a.why}</dd>
              </>
            ) : null}
          </dl>
        </details>
        {a.findingId && onFinding ? (
          <button type="button" className="v3-link" onClick={() => onFinding(a.findingId!)}>
            See the finding ↑
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function RecommendationList({ recs, onFinding }: { recs: ActionView[]; onFinding?: (id: string) => void }) {
  if (!recs.length) return null;
  return (
    <ol className="v3-row3 v3-recs">
      {recs.slice(0, 3).map((a, i) => (
        <Recommendation key={a.id} a={a} n={i + 1} onFinding={onFinding} />
      ))}
    </ol>
  );
}

/** Overview's one-line form: title, because-line, "Open <screen>". The screen holds the full recommendation. */
export function RecommendationLines({ recs, screenTitle, onOpen, itemsOf, onItem }: { recs: ActionView[]; screenTitle: (a: ActionView) => string; onOpen: (a: ActionView) => void; itemsOf?: (a: ActionView) => Exemplar[]; onItem?: (e: Exemplar) => void }) {
  if (!recs.length) return null;
  return (
    <ol className="v3-recline">
      {recs.slice(0, 3).map((a, i) => (
        <li key={a.id} data-rec={a.id} data-stage={a.stage}>
          <span className="v3-rec-n">{i + 1}</span>
          <div>
            <h3>{a.title}</h3>
            {a.because ? <p className="v3-label">{becauseLine(a.because)}</p> : null}
            {(() => {
              // The items the recommendation names, when every one has a picture (a partial set would mislead).
              const xs = itemsOf?.(a) ?? [];
              if (!xs.length || !xs.every((e) => e.img)) return null;
              return (
                <ul className="v3-recline-items">
                  {/* The lead item only: it is the one the because-line names. */}
                  {xs.slice(0, 1).map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => onItem?.(e)} aria-label={[e.brand, e.num, e.date].filter(Boolean).join(" · ")} title={[e.brand, e.num, e.date].filter(Boolean).join(" · ")}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={e.img!} alt="" loading="lazy" decoding="async" width={40} height={40} />
                        <span className="v3-label">{[e.brand, e.num, e.date].filter(Boolean).join(" · ")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </div>
          <button type="button" className="v3-link" onClick={() => onOpen(a)}>
            Open {screenTitle(a)} →
          </button>
        </li>
      ))}
    </ol>
  );
}
