"use client";

/**
 * The Website screen's evidence bodies and the compact fix table in its More
 * detail. Claim titles come from d.screens.web (lib/insights/screens.ts);
 * these only draw the data under them. Each renders inside a kit Evidence
 * card, so none is a card itself, and type stays on the four kit sizes.
 */
import type { Fix, SchemaMatrix, SiteH2H, StandState } from "@/lib/model/dashboard";
import { StateChip } from "../kit/StateChip";
import { YouTag } from "../kit";
import { BrandLogo, ScrollTable } from "../ui";

const CSS = `
.si-we-col{display:flex;flex-direction:column;gap:var(--sp-3);min-width:0}
.si-we-table{border-collapse:collapse;width:100%}
.si-we-table th{text-align:left;font-size:var(--fs-meta);line-height:var(--lh-meta);font-weight:600;color:var(--muted);padding:0 var(--sp-3) var(--sp-2);white-space:nowrap}
.si-we-table td,.si-we-table tbody th{padding:var(--sp-2) var(--sp-3);border-top:1px solid var(--border);vertical-align:middle;text-align:left;font-size:var(--fs-body);line-height:var(--lh-body);font-weight:400}
.si-we-table tr>:first-child{padding-left:0}
.si-we-table tr>:last-child{padding-right:0}
.si-we-table tr[data-me="true"]>*{background:#fafaf5}
.si-we-brand{display:inline-flex;align-items:center;gap:var(--sp-2);white-space:nowrap}
.si-we-dot{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--border-strong);vertical-align:middle}
.si-we-dot[data-on="true"]{background:var(--ink);border-color:var(--ink)}
.si-we-h2h{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.si-we-h2h li{display:grid;grid-template-columns:minmax(120px,1.1fr) minmax(64px,0.6fr) minmax(150px,1.3fr) minmax(96px,0.8fr) minmax(80px,0.6fr);gap:var(--sp-3);align-items:center;padding:var(--sp-2) 0;border-top:1px solid var(--border)}
.si-we-h2h li[data-head="true"]{border-top:none;padding-top:0}
.si-we-h2h .si-we-cell{display:flex;flex-direction:column;gap:2px;min-width:0}
.si-we-h2h .si-we-cell>span:first-child{display:none}
@media (max-width:599px){
  .si-we-h2h li{grid-template-columns:minmax(0,1fr) minmax(0,1fr);row-gap:var(--sp-2)}
  .si-we-h2h li[data-head="true"]{display:none}
  .si-we-h2h li:nth-child(2){border-top:none}
  .si-we-h2h .si-we-front{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)}
  .si-we-h2h .si-we-cell>span:first-child{display:block}
  .si-we-h2h .si-we-hide-sm{display:none}
}
.si-we-front-chip{display:none}
.si-we-shots .si-seg{font-size:var(--fs-body)!important;line-height:var(--lh-body)!important}
.si-we-shots .si-segtabs{flex-wrap:wrap!important;border-radius:22px!important}
@media (max-width:599px){.si-we-front-chip{display:inline-flex}}
`;

export function WebEvidenceStyles() {
  return <style>{CSS}</style>;
}

// ---------------------------------------------------------------------------
// web.schema: which page-code types each brand has
// ---------------------------------------------------------------------------

export function SchemaEvidence({ m }: { m: SchemaMatrix }) {
  if (!m.rows.length) return null;
  return (
    <div className="si-we-col">
      <span className="si-t-meta si-muted">Schema types found on the home and product-listing pages. A filled dot means found.</span>
      <ScrollTable label="Schema types by brand" minWidth={760}>
        <table className="si-we-table">
          <thead>
            <tr>
              <th scope="col">Brand</th>
              {m.types.map((t) => (
                <th key={t} scope="col" style={{ textAlign: "center", whiteSpace: "normal", width: 72 }}>
                  {t.replace(/([a-z])([A-Z])/g, "$1\u200B$2")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => (
              <tr key={r.brand} data-me={r.me ? "true" : undefined}>
                <th scope="row">
                  <span className="si-we-brand">
                    <BrandLogo src={r.logo} size={20} />
                    <span style={{ fontWeight: r.me ? 600 : 400 }}>{r.short}</span>
                    {r.me ? <YouTag /> : null}
                    <span className="si-t-meta si-muted si-num">{r.blocked ? "not read" : `${r.n} of ${m.types.length}`}</span>
                  </span>
                </th>
                {r.blocked ? (
                  <td colSpan={m.types.length} className="si-t-meta si-muted" style={{ textAlign: "center", fontSize: "var(--fs-meta)" }}>
                    Site blocked our check, so not read
                  </td>
                ) : (
                  r.has.map((h, i) => (
                    <td key={m.types[i]} style={{ textAlign: "center" }}>
                      <span className="si-we-dot" data-on={h ? "true" : undefined} role="img" aria-label={`${m.types[i]}: ${h ? "found" : "not found"}`} />
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      {m.note ? <span className="si-t-meta si-muted">{m.note}</span> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// web.h2h: you vs the best rival, front by front
// ---------------------------------------------------------------------------

const H2H_STATE: Record<SiteH2H["verdict"], StandState> = { ahead: "lead", level: "close", behind: "behind", na: "none" };

export function H2HTable({ rows }: { rows: SiteH2H[] }) {
  if (!rows.length) return null;
  return (
    <div className="si-we-col">
      <ol className="si-we-h2h">
        <li data-head="true" aria-hidden="true" className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
          <span>Front</span>
          <span>You</span>
          <span>Best rival</span>
          <span>Where you stand</span>
          <span>Basis</span>
        </li>
        {rows.map((h) => {
          const me = h.rows.find((r) => r.me);
          const best = h.rows.filter((r) => !r.me && r.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
          const chip = <StateChip state={H2H_STATE[h.verdict]} />;
          return (
            <li key={h.k}>
              <span className="si-we-front">
                <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                  <b className="si-t-body" style={{ fontWeight: 600 }}>
                    {h.label}
                  </b>
                  {h.measures ? <span className="si-t-meta si-muted">{h.measures.charAt(0).toUpperCase() + h.measures.slice(1)}</span> : null}
                </span>
                <span className="si-we-front-chip">{chip}</span>
              </span>
              <span className="si-we-cell">
                <span className="si-t-meta si-muted">You</span>
                <span className="si-t-body si-num" style={{ fontWeight: 600 }}>
                  {me?.label ?? "n/a"}
                </span>
              </span>
              <span className="si-we-cell">
                <span className="si-t-meta si-muted">Best rival</span>
                {best ? (
                  <span className="si-we-brand si-t-body">
                    <BrandLogo src={best.logo} size={20} />
                    <span>{best.short}</span>
                    <b className="si-num" style={{ fontWeight: 600 }}>
                      {best.label}
                    </b>
                  </span>
                ) : (
                  <span className="si-t-body si-muted">Rivals not measured</span>
                )}
              </span>
              <span className="si-we-hide-sm">{chip}</span>
              <span className="si-we-cell">
                <span className="si-t-meta si-muted">Basis</span>
                <span className="si-t-meta si-muted">{h.source === "estimate" ? "Expert review, estimate" : "Measured"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <span className="si-t-meta si-muted">Score 0 to 100 on each front. Measured comes from Google and page code; an estimate is judged from the screenshots.</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// More detail: the website fixes that are not on the screen as actions
// ---------------------------------------------------------------------------

const AREA_LABEL: Record<NonNullable<Fix["area"]>, string> = {
  speed: "Speed",
  tech: "Technical",
  schema: "Schema",
  onpage: "On-page",
  offpage: "Off-page",
  ux: "Page experience",
};

const AREA_ORDER: NonNullable<Fix["area"]>[] = ["speed", "tech", "schema", "onpage", "offpage", "ux"];
const LEVEL_TEXT: Record<string, string> = { high: "high", med: "medium", medium: "medium", low: "low" };

export function FixTable({ fixes }: { fixes: Fix[] }) {
  if (!fixes.length) return null;
  const groups = AREA_ORDER.map((area) => ({ area, items: fixes.filter((f) => f.area === area) }))
    .filter((g) => g.items.length);
  const loose = fixes.filter((f) => !f.area);
  if (loose.length) groups.push({ area: undefined as unknown as NonNullable<Fix["area"]>, items: loose });
  const starts = groups.map((_, gi) => groups.slice(0, gi).reduce((t, g) => t + g.items.length, 0));
  return (
    <section className="si-fx" aria-label="The other website fixes">
      <span className="si-t-meta si-muted">
        {fixes.length} fixes, grouped by area and ranked by impact, then effort. Impact and effort are Schbang&apos;s judgement.
      </span>
      {groups.map((g, gi) => (
        <div key={g.area ?? "other"} className="si-fx-group">
          <h4 className="si-t-meta si-fx-area">
            {g.area ? AREA_LABEL[g.area] : "Other"} <span className="si-muted">· {g.items.length}</span>
          </h4>
          <ol className="si-fx-list">
            {g.items.map((f, i) => {
              const n = starts[gi] + i + 1;
              return (
                <li key={`${f.title}-${n}`} className="si-fx-row">
                  <span className="si-fx-n si-t-meta" aria-hidden="true">{n}</span>
                  <div className="si-fx-body">
                    <span className="si-t-body si-fx-title">{f.title}</span>
                    <span className="si-t-meta si-muted">{f.do}</span>
                  </div>
                  <p className="si-k-size si-t-meta si-fx-meta">
                    <span>Impact <b>{LEVEL_TEXT[f.impact] ?? f.impact}</b></span>
                    <span>Effort <b>{LEVEL_TEXT[f.effort] ?? f.effort}</b></span>
                    <span>{f.source === "estimate" ? "Expert review, estimate" : "Measured"}</span>
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
