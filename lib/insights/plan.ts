/** Growth plan: the analyst's plan rows and 90-day roadmap (GROWTH PLAN in gen/app.py). */
import type { Dataset } from "@/lib/model/rows";
import type { PlanView } from "@/lib/model/dashboard";

export function buildPlan(ds: Dataset): PlanView {
  return {
    rows: (ds.notes.plan ?? []).map((r) => ({ ...r })),
    roadmap: (ds.notes.roadmap ?? []).map((r) => ({ days: r.days, title: r.title, items: [...r.items] })),
  };
}
