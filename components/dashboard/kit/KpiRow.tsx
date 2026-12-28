import type { KpiView } from "@/lib/model/dashboard";
import { BrandMark } from "../icons";
import { StateChip } from "./StateChip";

export interface KpiTileProps {
  kpi: KpiView;
  clientShort: string;
}

/**
 * One measure, you vs the benchmark: label and state on top, your value in
 * display size, the benchmark under it, and one caveat line when the data
 * carries one (estimate, sample, public opinion). No icons, no sparklines.
 */
export function KpiTile({ kpi, clientShort }: KpiTileProps) {
  const bench = kpi.them != null && !!kpi.themName && !!kpi.themLabel;
  const tied = kpi.themAlso?.length && bench ? `${kpi.themLabel === "Level with" ? "Also level: " : "Tied with "}${kpi.themAlso.join(" and ")}` : "";
  const caveat = [tied, kpi.note, kpi.source === "estimate" && !/estimate/i.test(kpi.note ?? "") ? "Estimate" : ""].filter(Boolean).join("; ");
  return (
    <div className="si-k-card si-k-kpi">
      <div className="si-k-kpi-head">
        <span className="si-t-meta si-muted" style={{ fontWeight: 600 }} title={kpi.gloss}>
          {kpi.label}
        </span>
        <StateChip state={kpi.state} />
      </div>
      <p className="si-k-kpi-value si-t-display si-num" aria-label={`${clientShort}: ${kpi.you}`}>
        {kpi.you}
      </p>
      {bench ? (
        <span className="si-k-vs si-t-body">
          <span className="si-muted">{kpi.themLabel === "Level with" ? "Level with" : `${kpi.themLabel}:`}</span>
          <span className="si-k-who">
            <BrandMark brandId={kpi.themName} size={16} />
            <span>
              {kpi.themName} <b className="si-num" style={{ fontWeight: 600 }}>{kpi.them}</b>
            </span>
          </span>
        </span>
      ) : (
        <span className="si-t-body si-muted">Rivals not measured</span>
      )}
      {caveat || kpi.gloss ? <span className="si-t-meta si-muted">{caveat || kpi.gloss}</span> : null}
    </div>
  );
}

/** 3 or 4 tiles in one row (2 per row on tablets, stacked on phones). Extra tiles are dropped. */
export function KpiRow({ kpis, clientShort }: { kpis: KpiView[]; clientShort: string }) {
  const shown = kpis.slice(0, 4);
  if (!shown.length) return null;
  const span = shown.length === 4 ? "si-span-3" : shown.length === 3 ? "si-span-4" : "si-span-6";
  return (
    <section aria-label="Where you stand" className="si-g12">
      {shown.map((k) => (
        <div key={k.id} className={span} style={{ display: "flex" }}>
          <KpiTile kpi={k} clientShort={clientShort} />
        </div>
      ))}
    </section>
  );
}
