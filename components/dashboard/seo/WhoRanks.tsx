"use client";

/**
 * "Who ranks for your category" (SeoView.ranking): the page-one grid (one row
 * per search, one tile per position, tiles coloured by site type and marked
 * with the brand logo, platform mark or a monogram), the selected search's
 * results with the signals observed on each, the brand leaderboard, the sites
 * that hold page one and the per-cluster "how to break in" plays.
 * A thin renderer: every number and sentence comes from the view model.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { PresenceCell, SeoKeywordRow, SeoRankingView, SerpQueryView, SerpResultView, SerpSiteType } from "@/lib/model/dashboard";
import { BrandMark, IconTile, PlatformLogo, SectionIcon, useBrand, type SectionIconName } from "../icons";
import { YouTag } from "../kit";
import { BG, BORDER, GRID_GAP, INK, InsightGrid, MUTED, NUM, R, SERIES, SP, ScrollTable, T, sx, useTheme } from "../ui";
import { LABEL, PANEL, SMALL } from "./parts";

// ---------------------------------------------------------------------------
// site-type palette (categorical; Schbang orange stays for Schbang actions)
// ---------------------------------------------------------------------------

export const SITE_COLOR: Record<SerpSiteType, string> = {
  brand: SERIES[0],
  marketplace: SERIES[2],
  review: SERIES[3],
  publisher: "#9A9A9A",
  other: "#CFCFCF",
};
export const SITE_NAME: Record<SerpSiteType, string> = {
  brand: "Brand store",
  marketplace: "Marketplace",
  review: "List / review",
  publisher: "Publisher, video, forum",
  other: "Other",
};
const SITE_ORDER: SerpSiteType[] = ["brand", "marketplace", "review", "publisher", "other"];

const INTENT_ICON: Record<SerpQueryView["intent"], SectionIconName> = {
  shop: "shelf",
  lists: "rank",
  learn: "discover",
  brand: "store",
  mixed: "layers",
  offtopic: "alert",
};

const SHORT_INTENT: Record<SerpQueryView["intent"], string> = {
  shop: "Shops",
  lists: "Best-of lists",
  learn: "Advice, video",
  brand: "Brand stores",
  mixed: "Mixed",
  offtopic: "Off-topic",
};

/** Section heading with an icon: same type scale as H2. */
export function IconHead({ icon, title, sub, children, id }: { icon: SectionIconName; title: ReactNode; sub?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: SP.m }}>
      <div style={{ display: "flex", gap: SP.m, alignItems: "flex-start", minWidth: 0, flex: "1 1 420px" }}>
        <IconTile name={icon} size={32} />
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
          <h2 id={id} style={{ margin: 0, ...T.h2 }}>{title}</h2>
          {sub ? <span style={{ ...T.small, color: MUTED }}>{sub}</span> : null}
        </div>
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// small pieces
// ---------------------------------------------------------------------------

/** Favicon-style badge for a result: tracked brand logo, platform mark, or a monogram on the site-type tint. */
export function SiteBadge({ r, size = 28 }: { r: Pick<SerpResultView, "brandId" | "platform" | "mono" | "site" | "domain">; size?: number }) {
  if (r.brandId) return <BrandMark brandId={r.brandId} size={size} />;
  if (r.platform) return <PlatformLogo id={r.platform} size={size} title="" style={{ borderRadius: size * 0.28 }} />;
  const c = SITE_COLOR[r.site];
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: `color-mix(in srgb, ${c} 22%, #FFFFFF)`,
        color: INK,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: Math.round(size * 0.46),
        fontWeight: 700,
        flex: "none",
      }}
    >
      {r.mono}
    </span>
  );
}

function SiteChip({ site, label }: { site: SerpSiteType; label?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: "#4A4A4A", whiteSpace: "nowrap" }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: SITE_COLOR[site], flex: "none" }} />
      {label ?? SITE_NAME[site]}
    </span>
  );
}

function Tag({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <span style={sx({ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 10px", borderRadius: R.pill, background: "#F2F1ED", ...T.meta, fontWeight: 600, whiteSpace: "nowrap" }, style)}>
      {children}
    </span>
  );
}

function SiteLegend() {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.s}px ${SP.l}px` }}>
      {SITE_ORDER.map((s) => (
        <SiteChip key={s} site={s} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// the page-one grid
// ---------------------------------------------------------------------------

function Tile({ r, selected }: { r: SerpResultView; selected: boolean }) {
  const theme = useTheme();
  const c = SITE_COLOR[r.site];
  const bg = r.me ? theme.primary : r.brandId ? "#FFFFFF" : `color-mix(in srgb, ${c} ${selected ? 30 : 20}%, #FFFFFF)`;
  return (
    <span
      title={`#${r.pos} ${r.domain}: ${r.siteLabel}, ${r.pageLabel.toLowerCase()}`}
      className="si-serp-tile"
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        background: bg,
        boxShadow: r.brandId ? `inset 0 0 0 2px ${r.me ? INK : c}` : `inset 0 -3px 0 ${c}`,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        position: "relative",
      }}
    >
      {r.brandId ? (
        <BrandMark brandId={r.brandId} size={24} />
      ) : r.platform ? (
        <PlatformLogo id={r.platform} size={18} title="" />
      ) : (
        <span aria-hidden="true" style={{ ...T.meta, fontWeight: 700, color: INK }}>
          {r.mono}
        </span>
      )}
    </span>
  );
}

function PageOneGrid({ rk, sel, onSel }: { rk: SeoRankingView; sel: string; onSel: (k: string) => void }) {
  const maxPos = Math.max(0, ...rk.queries.flatMap((q) => q.results.map((r) => r.pos)));
  const cols = Array.from({ length: maxPos }, (_, i) => i + 1);
  const grid: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `minmax(190px, 250px) 64px repeat(${maxPos}, 40px) minmax(88px, 1fr)`,
    columnGap: 6,
    alignItems: "center",
  };
  return (
    <ScrollTable label="Google page one for each category search" minWidth={280}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <div aria-hidden="true" className="si-serp-head" style={{ ...grid, padding: `0 ${SP.s}px ${SP.s}px` }}>
          <span style={LABEL}>Search</span>
          <span style={{ ...LABEL, textAlign: "right" }}>Per month</span>
          {cols.map((p) => (
            <span key={p} style={{ ...LABEL, textAlign: "center", ...NUM }}>
              #{p}
            </span>
          ))}
          <span style={{ ...LABEL, paddingLeft: SP.s }}>What Google shows</span>
        </div>
        {rk.queries.map((q) => {
          const on = q.keyword === sel;
          return (
            <button
              key={q.keyword}
              type="button"
              aria-pressed={on}
              aria-label={`${q.keyword}: ${q.results.map((r) => `#${r.pos} ${r.domain}, ${r.siteLabel}`).join("; ")}`}
              onClick={() => onSel(q.keyword)}
              className="si-tap si-serp-row"
              style={{
                ...grid,
                ["--si-serp-n" as string]: maxPos,
                font: "inherit",
                color: INK,
                textAlign: "left",
                border: "none",
                cursor: "pointer",
                padding: `6px ${SP.s}px`,
                borderRadius: 12,
                background: on ? "#EFEDE7" : "transparent",
                opacity: q.offTopic ? 0.55 : 1,
              }}
            >
              <span className="si-serp-kw" style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                <SectionIcon name={INTENT_ICON[q.intent]} size={14} color={MUTED} />
                <span style={{ ...T.small, fontWeight: on ? 700 : 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.keyword}</span>
              </span>
              <span className="si-serp-vol" style={{ ...T.meta, ...NUM, textAlign: "right", color: q.volume === null ? MUTED : INK, fontWeight: 600 }}>
                {q.volume === null ? "not measured" : q.volumeLabel.replace(" a month", "")}
              </span>
              {cols.map((p) => {
                const r = q.results.find((x) => x.pos === p);
                return (
                  <span key={p} style={{ display: "flex", justifyContent: "center" }}>
                    {r ? <Tile r={r} selected={on} /> : <span aria-hidden="true" className="si-serp-tile" style={{ width: 36, height: 36, borderRadius: 10, border: `1px dashed ${BORDER}` }} />}
                  </span>
                );
              })}
              <span className="si-serp-intent" style={{ ...T.meta, color: MUTED, paddingLeft: SP.s, whiteSpace: "nowrap" }}>{SHORT_INTENT[q.intent]}</span>
            </button>
          );
        })}
      </div>
    </ScrollTable>
  );
}

// ---------------------------------------------------------------------------
// the selected search
// ---------------------------------------------------------------------------

function NamedMark({ id }: { id: string }) {
  const b = useBrand(id);
  return <BrandMark brandId={id} size={18} alt={b?.short ?? ""} />;
}

function Signals({ r }: { r: SerpResultView }) {
  if (!r.signals.length) return <span style={SMALL}>No visible signal: the title and URL do not carry the search.</span>;
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 6 }}>
      {r.signals.map((s, i) => (
        <li
          key={i}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "2px 8px",
            borderRadius: R.pill,
            ...T.meta,
            background: s.tone === "plus" ? "#EEF5EF" : "#F2F2F2",
            color: s.tone === "plus" ? "#14532D" : MUTED,
          }}
        >
          <SectionIcon name={s.tone === "plus" ? "good" : "info"} size={14} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function QueryDetail({ q, kw, clientShort }: { q: SerpQueryView; kw: SeoKeywordRow | undefined; clientShort: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.l, background: BG, borderRadius: R.l, padding: "var(--si-pad, 24px)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "flex-start", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0, flex: "1 1 360px" }}>
          <span style={LABEL}>Google page one for</span>
          <span style={{ ...T.h2, margin: 0 }}>“{q.keyword}”</span>
          <span style={{ ...T.body, color: "#3A3A3A", maxWidth: "70ch" }}>{q.read}</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
          <Tag>
            <SectionIcon name={INTENT_ICON[q.intent]} size={14} />
            {q.intentLabel}
          </Tag>
          <Tag>
            <SectionIcon name="search" size={14} />
            {q.volumeLabel}
          </Tag>
          <Tag>
            <SectionIcon name="help" size={14} />
            {q.paa} People also ask
          </Tag>
          <Tag>
            <SectionIcon name="spark" size={14} />
            {q.aiOverview ? (q.aiNamedIds.length ? "AI Overview names" : "AI Overview, no tracked brand") : "No AI Overview"}
            {q.aiNamedIds.map((id) => (
              <NamedMark key={id} id={id} />
            ))}
          </Tag>
          {kw ? (
            <a href={kw.searchUrl} target="_blank" rel="noopener noreferrer" className="si-link" style={{ ...T.meta, fontWeight: 600, color: INK, display: "inline-flex", alignItems: "center", gap: 4, minHeight: 32 }}>
              Open on Google <SectionIcon name="external" size={14} />
            </a>
          ) : null}
        </div>
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: SP.m }}>
        {q.results.map((r) => (
          <li
            key={`${r.pos}-${r.url}`}
            style={{
              background: "#FFFFFF",
              borderRadius: R.m,
              border: `1px solid ${r.me ? INK : BORDER}`,
              padding: SP.l,
              display: "grid",
              gridTemplateColumns: "32px minmax(0, 1fr)",
              gap: SP.m,
              alignContent: "start",
            }}
          >
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <b style={{ ...T.small, fontWeight: 700, ...NUM }}>#{r.pos}</b>
              <SiteBadge r={r} size={28} />
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `4px ${SP.m}px` }}>
                <span style={{ ...T.meta, fontWeight: 600, color: INK, overflowWrap: "anywhere" }}>{r.domain}</span>
                <SiteChip site={r.site} label={r.siteLabel} />
                <span style={{ ...T.meta, color: MUTED }}>{r.pageLabel}</span>
                {r.me ? <YouTag /> : null}
              </span>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="si-link" style={{ ...T.small, fontWeight: 600, color: INK, textUnderlineOffset: 3, overflowWrap: "anywhere" }}>
                {r.title || r.domain}
              </a>
              {r.text ? (
                <span style={{ ...T.meta, color: MUTED, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{r.text}</span>
              ) : null}
              {r.namedIds.length ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: "#3A3A3A" }}>
                  Names
                  {r.namedIds.map((id) => (
                    <NamedMark key={id} id={id} />
                  ))}
                </span>
              ) : null}
              <span style={{ ...LABEL, marginTop: 2 }}>Why it may rank (signals we can see)</span>
              <Signals r={r} />
            </span>
          </li>
        ))}
      </ol>
      {!q.results.some((r) => r.me) ? (
        <span style={{ ...T.small, color: "#3A3A3A" }}>
          <b>{clientShort}</b> has no own page here. See “How to break in” below for this search&apos;s cluster.
        </span>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// mix bar
// ---------------------------------------------------------------------------

function MixBar({ rk }: { rk: SeoRankingView }) {
  const total = rk.mixTotal.reduce((a, m) => a + m.n, 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      <div role="img" aria-label={`Page-one results by site type: ${rk.mixTotal.map((m) => `${SITE_NAME[m.site]} ${m.n}`).join(", ")}`} style={{ display: "flex", height: 28, borderRadius: 8, overflow: "hidden", gap: 2 }}>
        {rk.mixTotal.map((m) => (
          <span key={m.site} style={{ flex: `${m.n} 1 0`, background: SITE_COLOR[m.site], minWidth: 4, display: "flex", alignItems: "center", paddingLeft: 8, ...T.meta, fontWeight: 700, color: m.site === "brand" ? "#FFFFFF" : INK, overflow: "hidden", whiteSpace: "nowrap" }}>
            {m.n / total > 0.08 ? m.pct : ""}
          </span>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.xs}px ${SP.l}px` }}>
        {rk.mixTotal.map((m) => (
          <span key={m.site} style={{ display: "inline-flex", gap: 6, alignItems: "center", ...T.meta }}>
            <SiteChip site={m.site} />
            <b style={NUM}>{m.n}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// exported sections
// ---------------------------------------------------------------------------

export function WhoRanks({ rk, keywords, clientShort }: { rk: SeoRankingView; keywords: SeoKeywordRow[]; clientShort: string }) {
  const first = rk.queries.find((q) => q.results.some((r) => r.me)) ?? rk.queries[0];
  const [sel, setSel] = useState<string>(first?.keyword ?? "");
  const q = rk.queries.find((x) => x.keyword === sel) ?? first;
  const kw = useMemo(() => keywords.find((k) => k.keyword === q?.keyword), [keywords, q]);
  if (!q) return null;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }} aria-label="Who ranks for your category">
      <IconHead
        icon="rank"
        title="Who ranks for your category"
        sub={`Every result on Google's page one for ${rk.N} category searches: who owns it, what kind of page it is, and the signals we can see on it.${(() => { const off = rk.queries.filter((x) => x.offTopic).length; return off ? ` ${off === 1 ? "1 search returned" : `${off} searches returned`} mostly off-category results and ${off === 1 ? "is" : "are"} left out of the totals.` : ""; })()}`}
      />
      {rk.insights.length ? <InsightGrid items={rk.insights} /> : null}
      <div style={PANEL}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Who holds page one ({rk.mixTotal.reduce((a, m) => a + m.n, 0)} results on the on-topic searches)</span>
          <MixBar rk={rk} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: SP.m, alignItems: "center" }}>
          <span style={{ ...T.small, color: MUTED }}>Tap a search to see each result and why it may rank. Tracked brands show their logo; marketplaces and video sites show their mark.</span>
        </div>
        <PageOneGrid rk={rk} sel={q.keyword} onSel={setSel} />
        <QueryDetail q={q} kw={kw} clientShort={clientShort} />
        <span style={SMALL}>{rk.caveat}</span>
      </div>
    </section>
  );
}

export function Leaderboard({ rk }: { rk: SeoRankingView }) {
  const N = rk.matrix.filter((m) => !m.offTopic).length;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }} aria-label="Competitor search ranking">
      <IconHead
        icon="leader"
        title="How the tracked brands rank on Google"
        sub={`Across ${N} on-topic searches. Ranked by own-site rankings, then average position, then searches reached in any form.`}
      />
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: SP.m }}>
        {rk.leaders.map((l, i) => (
          <li key={l.brandId} style={sx(PANEL, { gap: SP.m, padding: SP.l, border: l.me ? `1.5px solid ${INK}` : undefined })}>
            <span style={{ display: "flex", alignItems: "center", gap: SP.s }}>
              <span style={{ ...T.meta, fontWeight: 700, color: MUTED, ...NUM }}>#{i + 1}</span>
              <BrandMark brandId={l.brandId} size={28} />
              <b style={{ ...T.small, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.short}</b>
              {l.me ? <YouTag /> : null}
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ display: "flex", alignItems: "baseline", gap: SP.s }}>
                <span style={{ fontSize: 32, lineHeight: "36px", fontWeight: 700, ...NUM }}>{l.own}</span>
                <span style={{ ...T.meta, color: MUTED }}>own-site rankings of {N}</span>
              </span>
              <span style={{ ...T.meta, fontWeight: 600 }}>
                {l.best ? `Best: #${l.best.pos} for “${l.best.keyword}”, ${l.pages.toLowerCase()}` : "No own page on page one"}
              </span>
            </span>
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "1fr auto", gap: `4px ${SP.m}px`, ...T.meta }}>
              {(
                [
                  ["Avg own position", l.avgPos ?? "n/a"],
                  ["Via marketplace listings", String(l.listings)],
                  ["Named by other pages", String(l.named)],
                  ["Named in AI Overview", String(l.ai)],
                  ["Searches reached, any form", `${l.reach} of ${N}`],
                ] as const
              ).map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt style={{ color: MUTED }}>{k}</dt>
                  <dd style={{ margin: 0, fontWeight: 700, textAlign: "right", ...NUM }}>{v}</dd>
                </div>
              ))}
            </dl>
            <span style={{ ...T.meta, color: "#3A3A3A", borderTop: `1px solid ${BORDER}`, paddingTop: SP.s }}>{l.why}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SitesPanel({ rk }: { rk: SeoRankingView }) {
  return (
    <section style={PANEL} aria-label="Sites that hold page one">
      <IconHead icon="web" title="Sites that hold page one" sub="Page-one results per site across the on-topic searches" />
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
        {rk.sites.map((d) => (
          <li key={d.domain} style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 190px) minmax(0, 1fr) auto", gap: SP.m, alignItems: "center", ...T.small }}>
            <SiteBadge r={d} size={24} />
            <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.domain}</span>
              <SiteChip site={d.site} label={d.siteLabel} />
            </span>
            <span style={{ height: 10, borderRadius: 5, background: "#F2F2F2", overflow: "hidden" }}>
              <span style={{ display: "block", height: "100%", width: d.w, background: SITE_COLOR[d.site] }} />
            </span>
            <span style={{ ...NUM, whiteSpace: "nowrap" }}>
              <b>{d.n}</b>
              <span style={{ color: MUTED }}>, {d.top3} top 3</span>
            </span>
          </li>
        ))}
      </ul>
      <SiteLegend />
    </section>
  );
}

export function BreakIn({ rk }: { rk: SeoRankingView }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }} aria-label="How to break in">
      <IconHead
        icon="attack"
        title="How to break in, search type by search type"
        sub="Searches grouped by what Google shows on page one. Each group needs a different play."
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))", gap: GRID_GAP }}>
        {rk.clusters.map((c) => (
          <article key={c.intent} style={sx(PANEL, { gap: SP.m, opacity: c.intent === "offtopic" ? 0.8 : 1 })}>
            <span style={{ display: "flex", alignItems: "center", gap: SP.m }}>
              <IconTile name={INTENT_ICON[c.intent]} size={32} />
              <span style={{ display: "flex", flexDirection: "column" }}>
                <b style={T.title}>{c.label}</b>
                <span style={{ ...T.meta, color: MUTED }}>{c.volumeLabel}</span>
              </span>
            </span>
            <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {c.keywords.map((k) => (
                <Tag key={k} style={{ fontWeight: 500 }}>
                  {k}
                </Tag>
              ))}
            </span>
            <span style={{ ...T.small, color: "#3A3A3A" }}>{c.diagnosis}</span>
            {c.holders.length ? (
              <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, ...T.meta, color: MUTED }}>
                Holds most:
                {c.holders.map((h) => (
                  <Tag key={h.domain} style={{ background: "#FFFFFF", border: `1px solid ${BORDER}`, fontWeight: 500 }}>
                    {h.domain} <b style={NUM}>{h.n}</b>
                  </Tag>
                ))}
              </span>
            ) : null}
            <span style={LABEL}>{c.intent === "offtopic" ? "What to do" : "How to break in"}</span>
            <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: SP.s, ...T.small }}>
              {c.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {c.evidence ? (
              <span style={{ display: "flex", gap: SP.s, alignItems: "flex-start", ...T.meta, color: "#3A3A3A", background: BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px` }}>
                <SectionIcon name="schema" size={14} style={{ marginTop: 1 }} />
                {c.evidence}
              </span>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

/** Brand presence on one search, for the keyword matrix: own rank, marketplace listing, named, or absent. */
export function PresenceChip({ cell, me, url }: { cell: PresenceCell | undefined; me: boolean; url?: string | null }) {
  const theme = useTheme();
  if (!cell) return null;
  const ai = cell.ai ? (
    <span title="Named in Google's AI Overview" style={{ display: "inline-flex", color: "#6B4A9E" }}>
      <SectionIcon name="spark" size={14} />
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>, named in AI Overview</span>
    </span>
  ) : null;
  const base: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 24, padding: "0 8px", borderRadius: R.pill, ...T.meta, fontWeight: 700, whiteSpace: "nowrap", ...NUM };
  let body: ReactNode;
  if (cell.kind === "own") {
    const style = me ? { background: theme.primary, color: INK } : { background: INK, color: "#FFFFFF" };
    body = <span style={{ ...base, ...style }}>#{cell.pos}</span>;
  } else if (cell.kind === "listing") {
    body = (
      <span style={{ ...base, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${SITE_COLOR.marketplace}`, color: INK, fontWeight: 600 }}>
        <SectionIcon name="shelf" size={14} />#{cell.pos}
      </span>
    );
  } else if (cell.kind === "named") {
    body = (
      <span style={{ ...base, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${SITE_COLOR.review}`, color: INK, fontWeight: 600 }}>
        <SectionIcon name="chat" size={14} />#{cell.pos}
      </span>
    );
  } else {
    body = (
      <span style={{ color: "#B8B8B8", ...T.small }} aria-hidden="true">
        ·
      </span>
    );
  }
  const inner = (
    <span title={cell.label} aria-label={`${cell.label}${cell.ai ? ", named in AI Overview" : ""}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, position: "relative" }}>
      {body}
      {ai}
    </span>
  );
  return url && cell.kind === "own" ? (
    <a href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44 }}>
      {inner}
    </a>
  ) : (
    inner
  );
}

export function PresenceLegend() {
  const theme = useTheme();
  const box = (s: CSSProperties, c: ReactNode) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 20, padding: "0 6px", borderRadius: R.pill, ...T.meta, fontWeight: 700, ...s }}>{c}</span>
  );
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.s}px ${SP.l}px`, ...T.meta, color: "#4A4A4A", alignItems: "center" }}>
      <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        {box({ background: theme.primary }, "#1")}
        {box({ background: INK, color: "#FFFFFF" }, "#1")} own site
      </span>
      <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        {box({ boxShadow: `inset 0 0 0 1.5px ${SITE_COLOR.marketplace}` }, <SectionIcon name="shelf" size={14} />)} marketplace listing that names the brand
      </span>
      <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
        {box({ boxShadow: `inset 0 0 0 1.5px ${SITE_COLOR.review}` }, <SectionIcon name="chat" size={14} />)} another page names it
      </span>
      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "#6B4A9E" }}>
        <SectionIcon name="spark" size={14} /> <span style={{ color: "#4A4A4A" }}>named in Google&apos;s AI Overview</span>
      </span>
      <span>· not on page one</span>
    </div>
  );
}
