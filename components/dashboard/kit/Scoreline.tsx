import type { CSSProperties } from "react";
import type { KpiView } from "@/lib/model/dashboard";
import { StateWord } from "./VerdictChip";

const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** "you vs them" at hero size, a short label, the state word and at most one honesty note. A ruled strip, not cards. */
export function Scoreline({ kpis }: { kpis: KpiView[] }) {
  const list = kpis.slice(0, 3);
  if (!list.length) return null;
  return (
    <ul className="v3-score" aria-label="Scoreline" style={{ "--n": list.length } as CSSProperties}>
      {list.map((k) => (
        <li key={k.id} data-kpi={k.id}>
          <span className="v3-hero">
            <span className="v3-you">{k.you}</span>
            {k.them !== null ? (
              <>
                <span className="v3-vs">vs</span>
                <span className="v3-them">{k.them}</span>
              </>
            ) : null}
          </span>
          <span className="v3-copy v3-strong">{k.label}</span>
          <span className="v3-score-row">
            {k.themName && k.them !== null ? <span className="v3-label">{joinAnd([k.themName, ...(k.themAlso ?? [])])}</span> : null}
            <StateWord s={k.state} />
          </span>
          {k.note ? <span className="v3-label">{k.note}</span> : null}
        </li>
      ))}
    </ul>
  );
}
