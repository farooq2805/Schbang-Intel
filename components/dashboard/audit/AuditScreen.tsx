"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { Dashboard, Item, ScreenView } from "@/lib/model/dashboard";
import DetailModal from "../DetailModal";
import { AuditFrame, Part } from "../kit/AuditFrame";
import { Closers, FullData, HowWeKnow } from "../kit/FullData";
import { FindingList, type ShownElsewhere } from "../kit/FindingList";
import { OutlierStrip } from "../kit/OutlierStrip";
import { RecommendationList } from "../kit/Recommendation";
import { Scoreline } from "../kit/Scoreline";

/**
 * One screen as an audit section (v3 spec 3): meta and scope, verdict, scoreline, what we found,
 * outliers, what we recommend, then Full data and How we know, closed. `proof` is the one optional visual.
 */
export function AuditScreen({ d, v, full, fullItems, proof, proofShows, fullOpen, onFullToggle }: { d: Dashboard; v: ScreenView; full: ReactNode; fullItems: string[]; proof?: ReactNode; proofShows?: ShownElsewhere; fullOpen?: boolean; onFullToggle?: (o: boolean) => void }) {
  const [sel, setSel] = useState<Item | null>(null);
  const open = useCallback((it: Item) => setSel(it), []);
  const toFinding = useCallback((id: string) => {
    const el = document.getElementById(`finding-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
  }, []);
  const seeAll = useCallback(() => {
    onFullToggle?.(true);
    window.requestAnimationFrame(() => document.getElementById("full-data")?.scrollIntoView({ block: "start" }));
  }, [onFullToggle]);
  const findings = v.findings ?? [];
  // A "Fix" outlier a finding already shows (an out-of-stock listing) is not drawn twice.
  const shown = new Set(findings.flatMap((f) => f.exemplars.map((e) => e.id)));
  const outliers = (v.outliers ?? []).filter((o) => !(o.kind === "fix" && shown.has(o.item.id)));
  const recs = v.recommendations ?? v.actions;
  return (
    <AuditFrame stage={v.stage} title={v.title} scope={v.audit?.line} verdict={v.verdict ?? v.answer}>
      <Scoreline kpis={v.scoreline ?? v.kpis.slice(0, 3)} />
      {findings.length ? (
        <Part id={`${v.key}-found`} title="What we found">
          <FindingList findings={findings} onOpen={open} onSeeAll={onFullToggle ? seeAll : undefined} elsewhere={proof ? proofShows : undefined} />
        </Part>
      ) : null}
      {outliers.length || (v.outlierTooFew ?? []).length ? (
        <Part id={`${v.key}-outliers`} title="Outliers">
          <OutlierStrip outliers={outliers} rule={v.outlierRule} tooFew={outliers.length ? [] : v.outlierTooFew} onOpen={open} />
        </Part>
      ) : null}
      {recs.length ? (
        <Part id={`${v.key}-recommend`} title="What we recommend">
          <RecommendationList recs={recs} onFinding={findings.length ? toFinding : undefined} />
        </Part>
      ) : null}
      {proof}
      <Closers>
        <FullData items={fullItems} open={fullOpen} onToggle={onFullToggle}>
          {full}
        </FullData>
        <HowWeKnow lines={v.howWeKnow ?? (v.source ? [`Sources: ${v.source}`] : [])} />
      </Closers>
      <DetailModal item={sel} items={d.items} open={open} onClose={() => setSel(null)} />
    </AuditFrame>
  );
}
