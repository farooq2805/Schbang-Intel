"use client";

/**
 * The SEO screen's evidence bodies (the claim titles come from
 * d.screens.seo.evidence, built by lib/insights/screens.ts). Each renders
 * inside a kit Evidence card, so none is a card itself. Type stays on the
 * four kit sizes; the client is marked with its colour and a "You" tag,
 * rivals in greys, and no chart uses red or green for a brand.
 */
import type { BoardFact, BoardView, DemandCapture, KeywordTierBrand, KeywordTierRow, KeywordTiersView, ProxyCell, ShareTrend, WhiteSpaceKeyword } from "@/lib/model/dashboard";
import { YouTag } from "../kit";
import { BrandLogo, SERIES } from "../ui";

const CSS = `
.si-sv-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.si-sv-row{display:grid;grid-template-columns:minmax(0,1fr) 72px;gap:var(--sp-3);align-items:center;padding:var(--sp-2) 0;border-top:1px solid var(--border)}
.si-sv-row:first-child{border-top:none;padding-top:0}
.si-sv-kw{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:var(--sp-2);row-gap:2px;min-width:0}
.si-sv-kw b{font-weight:600}
.si-sv-track{display:block;height:8px;border-radius:4px;background:var(--rival-track);overflow:hidden;margin-top:6px}
.si-sv-fill{display:block;height:100%;border-radius:4px;background:var(--subtle)}
.si-sv-val{text-align:right;font-weight:600}
.si-sv-share{display:grid;grid-template-columns:20px minmax(80px,128px) minmax(0,1fr) 44px;gap:var(--sp-2);align-items:center;min-height:28px}
.si-sv-name{display:flex;align-items:center;gap:6px;min-width:0}
.si-sv-name span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.si-sv-bar{display:block;height:12px;border-radius:6px;background:var(--rival-track);overflow:hidden}
.si-sv-bar>span{display:block;height:100%;border-radius:6px}
.si-sv-col{display:flex;flex-direction:column;gap:var(--sp-2);min-width:0}
.si-sv-plot{display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:var(--sp-2)}
.si-sv-axis{position:relative;height:160px}
.si-sv-axis span{position:absolute;right:0;transform:translateY(-50%)}
.si-sv-area{position:relative;height:160px}
.si-sv-area svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.si-sv-months{grid-column:2;display:flex;justify-content:space-between;padding-top:4px}
.si-sv-legend{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;column-gap:var(--sp-3);row-gap:var(--sp-1)}
.si-sv-legend li{display:inline-flex;align-items:center;gap:6px}
.si-sv-swatch{width:16px;height:4px;border-radius:2px;flex:none}
.si-sv-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap-cards)}
.si-sv-fact{display:flex;flex-direction:column;gap:var(--sp-1);padding:var(--sp-3);border-radius:var(--radius-inner);background:var(--bg);min-width:0}
.si-kt-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.si-kt-row{display:grid;grid-template-columns:minmax(180px,1.1fr) minmax(120px,0.7fr) minmax(0,2fr);gap:var(--sp-3);padding:var(--sp-3) 0;border-top:1px solid var(--border);align-items:start}
.si-kt-row:first-child{border-top:none;padding-top:0}
.si-kt-head{display:grid;grid-template-columns:24px minmax(0,1fr);column-gap:var(--sp-2);row-gap:2px;align-items:baseline}
.si-kt-n{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:12px;background:var(--bg);font-weight:600;align-self:start}
.si-kt-vol{display:flex;flex-direction:column;gap:2px;min-width:0}
.si-kt-brand{display:grid;grid-template-columns:20px minmax(72px,120px) minmax(0,1fr) 152px;gap:var(--sp-2);align-items:center;min-height:28px}
.si-kt-brand .si-sv-name span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.si-kt-val{display:flex;align-items:baseline;justify-content:flex-end;gap:var(--sp-2);text-align:right;white-space:nowrap}
.si-kt-big{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:var(--sp-2)}
.si-kt-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:var(--sp-1)}
.si-kt-list li{display:flex;flex-wrap:wrap;column-gap:var(--sp-2);align-items:baseline}
.si-kt-gap{padding:var(--sp-3) var(--sp-3);border-radius:var(--radius-inner);background:var(--bg);display:flex;flex-direction:column;gap:var(--sp-1)}
@media (max-width:899px){.si-kt-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);row-gap:var(--sp-3)}.si-kt-detail{grid-column:1/-1}.si-kt-vol{align-items:flex-end;text-align:right}}
@media (max-width:599px){.si-kt-row{grid-template-columns:minmax(0,1fr)}.si-kt-vol{align-items:flex-start;text-align:left;padding-left:32px}.si-kt-detail{grid-column:auto}.si-kt-brand{grid-template-columns:20px minmax(0,1.3fr) minmax(40px,0.7fr) 92px}.si-kt-val{flex-direction:column;align-items:flex-end;gap:0}}
@media (max-width:599px){.si-sv-facts{grid-template-columns:minmax(0,1fr)}.si-sv-share{grid-template-columns:20px minmax(0,1.3fr) minmax(40px,1fr) 40px}}
`;

/** The evidence bodies share one small style sheet; render it once per screen. */
export function SeoEvidenceStyles() {
  return <style>{CSS}</style>;
}

/** Rival greys from the series palette, in a fixed order so a brand keeps its grey across charts. */
const RIVAL_GREYS = [SERIES[0], SERIES[1], SERIES[3], SERIES[4], SERIES[5]];

function rivalGrey(cells: { brand: string; me: boolean }[], brand: string): string {
  const rivals = cells.filter((c) => !c.me).map((c) => c.brand);
  return RIVAL_GREYS[Math.max(0, rivals.indexOf(brand)) % RIVAL_GREYS.length];
}

// ---------------------------------------------------------------------------
// seo.missed: the big searches whose page-one spots you don't hold
// ---------------------------------------------------------------------------

export function MissedSearches({ dc, limit = 5 }: { dc: DemandCapture; limit?: number }) {
  const rows = dc.missed.slice(0, limit);
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.map((m) => m.volume));
  return (
    <div className="si-sv-col">
      <span className="si-t-meta si-muted">Searches a month, and who holds #1 today</span>
      <ol className="si-sv-rows">
        {rows.map((m) => (
          <li key={m.keyword} className="si-sv-row">
            <span style={{ minWidth: 0 }}>
              <span className="si-sv-kw">
                <b className="si-t-body">{m.keyword}</b>
                {m.holder ? <span className="si-t-meta si-muted">#1 is {m.holder}</span> : null}
              </span>
              <span className="si-sv-track" aria-hidden="true">
                <span className="si-sv-fill" style={{ width: `${(m.volume / max) * 100}%` }} />
              </span>
            </span>
            <span className="si-sv-val si-t-body si-num">{m.volumeLabel}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// seo.trend: share of search now, and month by month
// ---------------------------------------------------------------------------

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[Number(m) - 1] ?? m} ${y.slice(2)}`;
}

function ShareBars({ cells }: { cells: ProxyCell[] }) {
  const sorted = [...cells].sort((a, b) => a.rank - b.rank || b.share - a.share);
  return (
    <ul className="si-sv-rows" style={{ gap: "var(--sp-1)" }}>
      {sorted.map((c) => (
        <li key={c.brand} className="si-sv-share">
          {c.logo ? <BrandLogo src={c.logo} size={20} /> : <span />}
          <span className="si-sv-name si-t-body" style={{ fontWeight: c.me ? 600 : 400 }}>
            <span>{c.short}</span>
            {c.me ? <YouTag /> : null}
          </span>
          <span className="si-sv-bar" aria-hidden="true">
            <span
              style={{
                width: c.w,
                minWidth: c.share > 0 ? 3 : 0,
                background: c.me ? "var(--client)" : rivalGrey(cells, c.brand),
                boxShadow: c.me ? "inset 0 0 0 1px var(--ink)" : undefined,
              }}
            />
          </span>
          <span className="si-sv-val si-t-body si-num">{c.label}</span>
        </li>
      ))}
    </ul>
  );
}

function TrendLines({ t }: { t: ShareTrend }) {
  if (t.months.length < 2) return null;
  const W = 100;
  const H = 100;
  const max = Math.max(10, ...t.series.flatMap((s) => s.values));
  const top = Math.ceil(max / 10) * 10;
  const x = (i: number) => (i / (t.months.length - 1)) * W;
  const y = (v: number) => (1 - v / top) * H;
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const order = [...t.series].sort((a, b) => Number(a.me) - Number(b.me)); // client drawn last, on top
  const legend = [...t.series].sort((a, b) => Number(b.me) - Number(a.me) || (b.values.at(-1) ?? 0) - (a.values.at(-1) ?? 0));
  const first = monthLabel(t.months[0]);
  const last = monthLabel(t.months[t.months.length - 1]);
  return (
    <div className="si-sv-col">
      <div className="si-sv-plot">
        <div className="si-sv-axis si-t-meta si-muted" aria-hidden="true">
          {[top, top / 2, 0].map((g) => (
            <span key={g} style={{ top: `${(1 - g / top) * 100}%` }}>
              {g}%
            </span>
          ))}
        </div>
        <div className="si-sv-area">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Share of search per month, ${first} to ${last}`}>
            {[0, top / 2, top].map((g) => (
              <line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke="#ECECEC" vectorEffect="non-scaling-stroke" />
            ))}
            {order.map((s) =>
              s.me ? (
                <g key={s.brand}>
                  <path d={path(s.values)} fill="none" stroke="var(--ink)" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <path d={path(s.values)} fill="none" stroke="var(--client)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              ) : (
                <path key={s.brand} d={path(s.values)} fill="none" stroke={rivalGrey(t.series, s.brand)} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              ),
            )}
          </svg>
        </div>
        <div className="si-sv-months si-t-meta si-muted" aria-hidden="true">
          <span>{first}</span>
          <span>{last}</span>
        </div>
      </div>
      <ul className="si-sv-legend si-t-meta" aria-label={`Latest month, ${last}`}>
        {legend.map((s) => (
          <li key={s.brand}>
            <span
              className="si-sv-swatch"
              aria-hidden="true"
              style={{ background: s.me ? "var(--client)" : rivalGrey(t.series, s.brand), boxShadow: s.me ? "inset 0 0 0 1px var(--ink)" : undefined }}
            />
            <span style={{ fontWeight: s.me ? 600 : 400 }}>{s.me ? `${s.short} (you)` : s.short}</span>
            <span className="si-num" style={{ fontWeight: 600 }}>
              {s.values.at(-1) ?? 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SearchShare({ ms, averageOnly }: { ms: BoardView["marketShare"]; averageOnly?: boolean }) {
  const t = ms.sosTrend;
  // The proof shows the 12-month average only, the number the screen quotes; the month-by-month lines live in Full data.
  const hasTrend = !averageOnly && t.months.length > 1;
  return (
    <div className="si-g12">
      <div className={`${hasTrend ? "si-span-6" : "si-span-12"} si-sv-col`}>
        {averageOnly ? null : <span className="si-t-meta si-muted">Share of search, average month (the screen&apos;s headline number)</span>}
        <ShareBars cells={ms.shareOfSearch.cells} />
        <span className="si-t-meta si-muted">{ms.shareOfSearch.basis}</span>
      </div>
      {hasTrend ? (
        <div className="si-span-6 si-sv-col">
          <span className="si-t-meta si-muted">
            Month by month, {monthLabel(t.months[0])} to {monthLabel(t.months[t.months.length - 1])}; the key shows the latest month
          </span>
          <TrendLines t={t} />
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// seo.open: searches nobody owns
// ---------------------------------------------------------------------------

export function OpenSearches({ keywords }: { keywords: WhiteSpaceKeyword[] }) {
  if (!keywords.length) return null;
  const max = Math.max(1, ...keywords.map((k) => k.volume));
  return (
    <div className="si-sv-col">
      <span className="si-t-meta si-muted">Searches a month, and the sites in the top 3 today</span>
      <ol className="si-sv-rows">
        {keywords.map((k) => (
          <li key={k.keyword} className="si-sv-row">
            <span style={{ minWidth: 0 }}>
              <span className="si-sv-kw">
                <b className="si-t-body">{k.keyword}</b>
                {k.holders.length ? <span className="si-t-meta si-muted">{[...new Set(k.holders)].join(", ")}</span> : null}
              </span>
              <span className="si-sv-track" aria-hidden="true">
                <span className="si-sv-fill" style={{ width: `${(k.volume / max) * 100}%` }} />
              </span>
            </span>
            <span className="si-sv-val si-t-body si-num">{k.volumeLabel}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// seo.defend: where you already win search
// ---------------------------------------------------------------------------

export function DefendFacts({ facts }: { facts: BoardFact[] }) {
  if (!facts.length) return null;
  return (
    <ul className="si-sv-facts" style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {facts.slice(0, 2).map((f) => (
        <li key={f.h} className="si-sv-fact">
          {f.label ? <span className="si-t-meta si-muted">{f.label}</span> : null}
          {f.v ? <span className="si-t-display si-num">{f.v}</span> : null}
          <span className="si-t-body">{f.t ?? f.h}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// seo.tiers: the keyword universe in five tiers
// ---------------------------------------------------------------------------

function TierBrands({ brands }: { brands: KeywordTierBrand[] }) {
  const shown = brands.filter((b) => b.measured > 0);
  const missing = brands.filter((b) => b.measured === 0);
  return (
    <div className="si-sv-col" style={{ gap: "var(--sp-1)" }}>
      {shown.length ? (
        <ul className="si-sv-rows" style={{ gap: "var(--sp-1)" }}>
          {shown.map((b) => (
            <li key={b.brand} className="si-kt-brand">
              {b.logo ? <BrandLogo src={b.logo} size={20} /> : <span />}
              <span className="si-sv-name si-t-body" style={{ fontWeight: b.me ? 600 : 400 }}>
                <span>{b.short}</span>
                {b.me ? <YouTag /> : null}
              </span>
              <span className="si-sv-bar" aria-hidden="true">
                <span style={{ width: b.w, minWidth: b.volume > 0 ? 3 : 0, background: b.me ? "var(--client)" : "var(--rival)", boxShadow: b.me ? "inset 0 0 0 1px var(--ink)" : undefined }} />
              </span>
              <span className="si-kt-val">
                <b className="si-t-body si-num">{b.volumeLabel}</b>
                <span className="si-t-meta si-muted si-num">
                  {b.measured} of {b.total} measured
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {missing.length ? (
        <span className="si-t-meta si-muted">
          {shown.length ? "Not measured yet: " : "None measured yet: "}
          {missing.map((b) => `${b.short} (${b.total} ${b.total === 1 ? "keyword" : "keywords"})`).join(", ")}
        </span>
      ) : null}
    </div>
  );
}

function TierKeywords({ t }: { t: KeywordTierRow }) {
  if (t.offPageOne.length) {
    return (
      <div className="si-sv-col" style={{ gap: "var(--sp-1)" }}>
        <span className="si-t-meta si-muted">
          Biggest searches you are not on page one for ({t.checked} of {t.total} checked on Google)
        </span>
        <ol className="si-kt-list">
          {t.offPageOne.map((m) => (
            <li key={m.keyword}>
              <b className="si-t-body">{m.keyword}</b>
              <span className="si-t-body si-num">{m.volumeLabel}</span>
              {m.holder ? <span className="si-t-meta si-muted">#1 is {m.holder}</span> : null}
            </li>
          ))}
        </ol>
      </div>
    );
  }
  if (!t.top.length) return null;
  return (
    <div className="si-sv-col" style={{ gap: "var(--sp-1)" }}>
      <span className="si-t-meta si-muted">{t.checked ? "On page one for every search checked. Biggest searches" : "Biggest searches (not checked on page one)"}</span>
      <ol className="si-kt-list">
        {t.top.map((m) => (
          <li key={m.keyword}>
            <b className="si-t-body">{m.keyword}</b>
            <span className="si-t-body si-num">{m.volumeLabel}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function KeywordTiers({ kt }: { kt: KeywordTiersView }) {
  if (kt.empty || !kt.tiers.length) return null;
  return (
    <div className="si-sv-col" style={{ gap: "var(--sp-3)" }}>
      <ol className="si-kt-rows" aria-label="Keyword tiers">
        {kt.tiers.map((t) => (
          <li key={t.k} className="si-kt-row">
            <span className="si-kt-head">
              <span className="si-kt-n si-t-meta" aria-hidden="true">
                {t.n}
              </span>
              <b className="si-t-body" style={{ fontWeight: 600 }}>
                {t.label}
              </b>
              <span className="si-t-meta si-muted" style={{ gridColumn: 2 }}>
                {t.definition}
              </span>
            </span>
            <span className="si-kt-vol">
              {t.measured ? (
                <span className="si-kt-big">
                  <span className="si-t-title si-num">{t.volumeLabel}</span>
                  <span className="si-t-meta si-muted">searches a month</span>
                </span>
              ) : (
                <span className="si-t-body" style={{ fontWeight: 600 }}>
                  Not measured yet
                </span>
              )}
              <span className="si-t-meta si-muted si-num">
                {t.measured} of {t.total} keywords measured
              </span>
              {t.notMeasured ? <span className="si-t-meta si-muted si-num">{t.notMeasured} not measured yet</span> : null}
            </span>
            <span className="si-kt-detail" style={{ minWidth: 0 }}>
              {t.brands.length ? <TierBrands brands={t.brands} /> : <TierKeywords t={t} />}
            </span>
          </li>
        ))}
      </ol>
      {kt.gapNote ? (
        <div className="si-kt-gap">
          <b className="si-t-body" style={{ fontWeight: 600 }}>
            How to fill the gaps: {kt.notMeasured} of {kt.total} keywords not measured yet
          </b>
          <span className="si-t-meta">{kt.gapNote}</span>
        </div>
      ) : null}
    </div>
  );
}
