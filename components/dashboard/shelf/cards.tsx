"use client";

/**
 * Product-level views of the digital shelf: what a shopper sees first (top 3
 * product cards per app and search), your best listing against the #1
 * listing, and the ranked listings nobody could buy. Product photos are local
 * copies under /demo/... (downloaded once at capture); never a platform CDN.
 */
import { useState } from "react";
import type { ShelfProductCard, ShelfSeeFirst, ShelfStockFlag, ShelfVersus, ShelfVersusMetric } from "@/lib/model/dashboard";
import { PlatformLogo, SectionIcon } from "../icons";
import { YouTag } from "../kit";
import { BAD, BAD_BG, BORDER, GOOD, GOOD_BG, INK, LABEL, MUTED, NUM, R, SP, SegTabs } from "../ui";
import { ChannelTag, Mark, Plain } from "./charts";
import { T } from "./type";

export const CARDS_CSS = `
.si-sf-row{display:grid;grid-template-columns:168px minmax(0,1fr);gap:16px;align-items:stretch;padding:12px 0;border-top:1px solid #ECECEC}
.si-sf-row:first-of-type{border-top:0;padding-top:0}
.si-sf-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.si-vs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.si-vt{display:flex;flex-direction:column}
.si-vt-row{display:grid;grid-template-columns:200px minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:center;padding:8px 0;border-top:1px solid #ECECEC}
.si-vt-head{border-top:0;padding-top:0}
@media (max-width:760px){.si-vt-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);row-gap:8px}.si-vt-row>[role=rowheader]{grid-column:1 / -1}.si-vt-head{display:none}.si-vt-cell{flex-direction:column;align-items:flex-start !important}.si-vt-name{white-space:normal !important}}
.si-oos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.si-pc-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media (max-width:1100px){.si-sf-row{grid-template-columns:minmax(0,1fr);gap:8px}.si-vs-grid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:600px){.si-vs-side{flex-direction:column}.si-vs-grid{--si-vs-k:92px}.si-sf-head{flex-direction:row !important;flex-wrap:wrap;align-items:center;column-gap:8px !important}}
@media (max-width:900px){.si-sf-cards{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:4px;margin-right:-16px;padding-right:16px}.si-sf-cards>*{flex:0 0 min(272px,78vw);scroll-snap-align:start}}
`;

const capFirst = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);

// ---------------------------------------------------------------------------
// Product photo with rank and stock badges
// ---------------------------------------------------------------------------

function Photo({ c, size }: { c: ShelfProductCard; size: number }) {
  return (
    <span style={{ position: "relative", width: size, height: size, flex: "none", borderRadius: R.s, border: `1px solid ${BORDER}`, background: "#FFFFFF", overflow: "hidden", display: "block" }}>
      {c.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={c.image}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", filter: c.available ? undefined : "grayscale(1)", opacity: c.available ? 1 : 0.55 }}
        />
      ) : (
        <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: MUTED }}>
          <SectionIcon name="product" size={20} />
        </span>
      )}
      <span
        aria-hidden="true"
        style={{ position: "absolute", top: 4, left: 4, minWidth: 22, height: 22, padding: "0 6px", borderRadius: R.pill, background: INK, color: "#FFFFFF", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", ...NUM }}
      >
        #{c.rank}
      </span>
      {!c.available ? (
        <span style={{ position: "absolute", left: 4, right: 4, bottom: 4, borderRadius: 4, background: BAD, color: "#FFFFFF", fontSize: 12, lineHeight: "16px", fontWeight: 700, textAlign: "center" }}>Out of stock</span>
      ) : null}
    </span>
  );
}

function Price({ c }: { c: ShelfProductCard }) {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 6, ...NUM }}>
      <b style={{ ...T.title, fontWeight: 700 }}>{c.priceLabel}</b>
      {c.mrpLabel ? <s style={{ ...T.meta, color: MUTED }}>{c.mrpLabel}</s> : null}
      {c.discountLabel ? <span style={{ ...T.meta, fontWeight: 700, color: GOOD }}>{c.discountLabel}</span> : null}
    </span>
  );
}

function Stars({ c }: { c: ShelfProductCard }) {
  if (!c.ratingLabel) return <span style={{ ...T.meta, color: MUTED }}>No ratings shown</span>;
  return (
    <span style={{ ...T.meta, color: INK, ...NUM }}>
      <b style={{ fontWeight: 700 }}>{c.ratingLabel}</b> <span style={{ color: MUTED }}>{c.ratingCountLabel}</span>
    </span>
  );
}

/** Horizontal product card: photo left, brand, title, price, pack and rating right. */
export function ProductCard({ c }: { c: ShelfProductCard }) {
  const meta = [c.pack, c.per100gLabel !== "n/a" ? c.per100gLabel : ""].filter(Boolean).join(" · ");
  return (
    <a
      href={c.url}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={`#${c.rank} ${c.short}: ${c.title}, ${c.priceLabel}${c.available ? "" : ", out of stock"}`}
      style={{
        display: "flex",
        gap: SP.m,
        padding: SP.s,
        borderRadius: R.s + 2,
        border: c.me ? `2px solid ${INK}` : `1px solid ${BORDER}`,
        background: c.me ? "#FFFBD6" : "#FFFFFF",
        color: INK,
        textDecoration: "none",
        minWidth: 0,
      }}
    >
      <Photo c={c} size={92} />
      <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, flex: 1 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, ...T.small, fontWeight: 600 }}>
          <Mark logo={c.logo} name={c.short} size={18} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{c.short}</span>
          {c.me ? <YouTag /> : null}
        </span>
        <span className="si-pc-title" style={{ ...T.meta, fontWeight: 400, color: MUTED }} title={c.title}>
          {c.title}
        </span>
        <Price c={c} />
        {meta ? <span style={{ ...T.meta, fontWeight: 400, color: MUTED, ...NUM }}>{meta}</span> : null}
        <Stars c={c} />
      </span>
    </a>
  );
}

// ---------------------------------------------------------------------------
// What shoppers see first
// ---------------------------------------------------------------------------

export function SeeFirst({ rows, topN }: { rows: ShelfSeeFirst[]; topN: number }) {
  const [q, setQ] = useState(rows[0]?.query ?? "");
  const r = rows.find((x) => x.query === q) ?? rows[0];
  if (!r) return null;
  const mineTop3 = r.cells.filter((c) => c.clientBest != null && c.clientBest <= 3).length;
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SP.m }}>
        <SegTabs label="Search" value={r.query} onChange={setQ} options={rows.map((x) => ({ key: x.query, label: `“${x.query}”` }))} />
        <span style={{ ...T.small, fontWeight: 600, color: mineTop3 ? INK : BAD, ...NUM }}>
          You are in the top 3 on {mineTop3} of {r.cells.length} apps
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {r.cells.map((c) => (
          <div key={c.k} className="si-sf-row">
            <div className="si-sf-head" style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: SP.s, ...T.title }}>
                <PlatformLogo id={c.k} size={24} title="" />
                {c.label}
              </span>
              <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
                <ChannelTag ch={c.channel} />
                <BestPill best={c.clientBest} topN={topN} />
              </span>
            </div>
            <div className="si-sf-cards" role="list" aria-label={`Top 3 on ${c.label} for ${r.query}`}>
              {c.cards.map((x) => (
                <div key={`${x.rank}-${x.url}`} role="listitem" style={{ minWidth: 0, display: "flex" }}>
                  <ProductCard c={x} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>
        The first three results for the search, as listed on each app. Your listings carry an ink outline. Prices, MRP, ratings and stock as shown at capture; sponsored slots are not flagged by the apps&apos; pages we read.
      </span>
    </Plain>
  );
}

function BestPill({ best, topN }: { best: number | null; topN: number }) {
  const top = best != null && best <= 3;
  const txt = best == null ? `You: not in top ${topN}` : top ? `You: #${best}` : `Your best: #${best}`;
  return (
    <span style={{ ...T.meta, fontWeight: 700, padding: "0 8px", borderRadius: R.pill, background: top ? GOOD_BG : best == null ? BAD_BG : "#FFF1E8", color: top ? GOOD : best == null ? BAD : "#9A3A0C", whiteSpace: "nowrap", ...NUM }}>
      {txt}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Your listing vs the #1 listing
// ---------------------------------------------------------------------------

const TONE = {
  good: { fg: GOOD, bg: GOOD_BG, icon: "good" as const },
  bad: { fg: BAD, bg: BAD_BG, icon: "risk" as const },
  neutral: { fg: "#9A3A0C", bg: "#FFF1E8", icon: "idea" as const },
};

function MiniSide({ c, label, empty }: { c: ShelfProductCard | null; label: string; empty?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <span style={{ ...LABEL }}>{label}</span>
      {c ? (
        <div className="si-vs-side" style={{ display: "flex", gap: SP.s, minWidth: 0 }}>
          <Photo c={c} size={72} />
          <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 600, minWidth: 0 }}>
              <Mark logo={c.logo} name={c.short} size={18} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.short}</span>
            </span>
            <a href={c.url} target="_blank" rel="noreferrer noopener" className="si-pc-title" style={{ ...T.meta, fontWeight: 400, color: MUTED, textDecoration: "none" }} title={c.title}>
              {c.title}
            </a>
          </span>
        </div>
      ) : (
        <div style={{ minHeight: 72, borderRadius: R.s, border: `1px dashed ${BAD}`, background: BAD_BG, color: BAD, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: SP.s, ...T.meta, fontWeight: 600 }}>
          {empty}
        </div>
      )}
    </div>
  );
}

function MetricRow({ m }: { m: ShelfVersusMetric }) {
  const win = (side: "them" | "us") => m.edge === side;
  const cell = (v: string, side: "them" | "us") => (
    <span
      style={{
        ...T.small,
        ...NUM,
        display: "inline-block",
        padding: "0 6px",
        marginLeft: -6,
        borderRadius: 4,
        fontWeight: win(side) ? 700 : 400,
        background: win(side) ? (side === "us" ? GOOD_BG : BAD_BG) : undefined,
        color: win(side) ? (side === "us" ? GOOD : BAD) : INK,
      }}
    >
      {v}
    </span>
  );
  return (
    <div role="row" style={{ display: "contents" }}>
      <span role="rowheader" style={{ ...T.meta, color: MUTED, alignSelf: "center" }}>
        {m.k}
      </span>
      <span role="cell">{cell(m.them, "them")}</span>
      <span role="cell">{cell(m.us, "us")}</span>
    </div>
  );
}

function VersusCard({ v, topN }: { v: ShelfVersus; topN: number }) {
  const tone = TONE[v.tone];
  const themLabel = v.clientIsFirst ? `Next listing, #${v.them.rank}` : "#1 listing";
  const usLabel = v.us ? `Your best, #${v.us.rank}` : "Your best";
  const status = !v.us ? `Not in top ${topN}` : v.clientIsFirst ? (v.us.available ? "You hold #1" : "#1, out of stock") : `You are #${v.us.rank}`;
  return (
    <article style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0, padding: SP.l, borderRadius: R.s, border: `1px solid ${BORDER}`, background: "#FFFFFF" }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
        <PlatformLogo id={v.k} size={24} title="" />
        <h3 style={{ ...T.title, margin: 0 }}>{v.label}</h3>
        <ChannelTag ch={v.channel} />
        <span style={{ flex: 1 }} />
        <span style={{ ...T.meta, fontWeight: 700, padding: "2px 8px", borderRadius: R.pill, background: tone.bg, color: tone.fg, whiteSpace: "nowrap", ...NUM }}>{status}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: SP.m }}>
        <MiniSide c={v.them} label={themLabel} />
        <MiniSide c={v.us} label={usLabel} empty={`Not in the top ${topN} results`} />
      </div>
      <div role="table" aria-label={`${v.label}: your listing vs ${themLabel}`} style={{ display: "grid", gridTemplateColumns: "var(--si-vs-k, 112px) minmax(0,1fr) minmax(0,1fr)", columnGap: SP.m, rowGap: 6, paddingTop: SP.s, borderTop: `1px solid ${BORDER}` }}>
        {v.metrics.map((m) => (
          <MetricRow key={m.k} m={m} />
        ))}
      </div>
      <p style={{ margin: 0, marginTop: "auto", display: "flex", gap: SP.s, alignItems: "flex-start", padding: SP.m, borderRadius: R.s, background: tone.bg, color: INK, ...T.small }}>
        <span style={{ color: tone.fg, display: "inline-flex", paddingTop: 1 }}>
          <SectionIcon name={tone.icon} size={16} />
        </span>
        <span>
          <b style={{ fontWeight: 700 }}>So what: </b>
          {v.soWhat}
        </span>
      </p>
    </article>
  );
}

/** Your best listing on each app against the #1 listing, one search at a time, every measure. */
export function VersusBoard({ rows, queries, topN }: { rows: ShelfVersus[]; queries: string[]; topN: number }) {
  const qs = queries.filter((q) => rows.some((r) => r.query === q));
  const [q, setQ] = useState(qs[0] ?? "");
  const cur = rows.filter((r) => r.query === q);
  if (!qs.length) return null;
  const firsts = cur.filter((v) => v.clientIsFirst && v.us?.available).length;
  const absent = cur.filter((v) => !v.us).length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SP.m }}>
        <SegTabs label="Search" value={q} onChange={setQ} options={qs.map((x) => ({ key: x, label: `“${x}”` }))} />
        <span style={{ ...T.small, color: MUTED, ...NUM }}>
          {capFirst(q)}: you hold #1 on <b style={{ color: INK }}>{firsts}</b> of {cur.length} apps{absent ? `, missing from the top ${topN} on ${absent}` : ""}
        </span>
      </div>
      <div className="si-vs-grid">
        {cur.map((v) => (
          <VersusCard key={`${v.query}-${v.k}`} v={v} topN={topN} />
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>
        Green marks where your listing is ahead, red where the other listing is ahead, judged as a shopper would (lower price per 100 g, deeper discount, higher rating, more ratings, in stock). Small gaps (under 5% on price, 3 points of discount, 0.1 stars, 10% of ratings) count as level. Price per 100 g uses the pack size in the listing; a few multipacks list one bar&apos;s weight.
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Out-of-stock listings with photos
// ---------------------------------------------------------------------------

export function StockGallery({ rows }: { rows: ShelfStockFlag[] }) {
  if (!rows.length) return <Plain style={{ ...T.small, color: MUTED }}>Every tracked listing in the top results was in stock at capture.</Plain>;
  const mine = rows.filter((r) => r.me).length;
  const sorted = [...rows.filter((r) => r.me), ...rows.filter((r) => !r.me)];
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <span style={{ ...T.small, color: INK }}>
        <b style={{ fontWeight: 700, color: mine ? BAD : INK }}>{mine} of yours</b>
        <span style={{ color: MUTED }}>
          {" "}
          and {rows.length - mine} listings of tracked rivals ranked in the top results but showed out of stock.
        </span>
      </span>
      <ul className="si-oos-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {sorted.map((r, i) => (
          <li key={i} style={{ display: "flex", gap: SP.s, padding: SP.s, borderRadius: R.s, border: r.me ? `2px solid ${BAD}` : `1px solid ${BORDER}`, background: r.me ? BAD_BG : "#FFFFFF", minWidth: 0 }}>
            <span style={{ position: "relative", width: 64, height: 64, flex: "none", borderRadius: R.s, overflow: "hidden", background: "#FFFFFF", border: `1px solid ${BORDER}` }}>
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.image} alt="" width={64} height={64} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", filter: "grayscale(1)", opacity: 0.6 }} />
              ) : null}
              <span style={{ position: "absolute", top: 2, left: 2, padding: "0 5px", borderRadius: R.pill, background: INK, color: "#FFFFFF", fontSize: 12, fontWeight: 700, ...NUM }}>#{r.rank}</span>
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 600, minWidth: 0 }}>
                <Mark logo={r.logo} name={r.short} size={18} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.short}</span>
                {r.me ? <YouTag /> : null}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 4, ...T.meta, color: MUTED }}>
                <PlatformLogo id={r.platform} size={14} title="" />
                {r.platform}, “{r.query}”
              </span>
              <a href={r.url} target="_blank" rel="noreferrer noopener" className="si-pc-title" style={{ ...T.meta, fontWeight: 400, color: MUTED }} title={r.title}>
                {r.title}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </Plain>
  );
}

// ---------------------------------------------------------------------------
// Compact: where a rival listing sits above yours, its ratings against yours
// ---------------------------------------------------------------------------

function ListingCell({ c, lead }: { c: ShelfProductCard; lead: boolean }) {
  return (
    <span className="si-vt-cell" style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
      <Photo c={c} size={56} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.body, fontWeight: 600, minWidth: 0 }}>
          <Mark logo={c.logo} name={c.short} size={18} />
          <span className="si-vt-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.short}</span>
          {c.me ? <YouTag /> : null}
        </span>
        <span style={{ ...T.meta, color: MUTED, ...NUM }}>
          {c.ratingLabel ? (
            <>
              {c.ratingLabel},{" "}
              <b style={{ fontWeight: 700, color: lead ? BAD : INK }}>{c.ratingCountLabel || "no count"}</b>
            </>
          ) : (
            "No ratings shown"
          )}
        </span>
      </span>
    </span>
  );
}

/**
 * One row per app where a rival listing holds #1 above your best listing:
 * the two product photos, rank, star rating and ratings count. Red marks the
 * side with more ratings when it is the rival's.
 */
export function VersusTable({ rows: all, queries }: { rows: ShelfVersus[]; queries: string[] }) {
  const rows = all.filter((r) => r.us && !r.clientIsFirst);
  const qs = queries.filter((q) => rows.some((r) => r.query === q));
  const [q, setQ] = useState(qs[0] ?? "");
  const cur = rows.filter((r) => r.query === q);
  if (!qs.length) return null;
  const edge = (v: ShelfVersus) => v.metrics.find((m) => m.k === "Ratings")?.edge;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SP.m }}>
        <SegTabs label="Search" value={q} onChange={setQ} options={qs.map((x) => ({ key: x, label: `“${x}”` }))} />
        <span style={{ ...T.meta, color: MUTED, ...NUM }}>
          {capFirst(q)}: a rival listing sits above yours on {cur.length} {cur.length === 1 ? "app" : "apps"}
        </span>
      </div>
      <div role="table" aria-label={`${capFirst(q)}: the #1 listing against your best listing, by app`} className="si-vt">
        <div role="row" className="si-vt-row si-vt-head">
          <span role="columnheader" style={LABEL}>App</span>
          <span role="columnheader" style={LABEL}>#1 listing</span>
          <span role="columnheader" style={LABEL}>Your best listing</span>
        </div>
        {cur.map((v) => (
          <div role="row" key={`${v.query}-${v.k}`} className="si-vt-row">
            <span role="rowheader" style={{ display: "flex", alignItems: "center", gap: SP.s, ...T.body, fontWeight: 600, minWidth: 0 }}>
              <PlatformLogo id={v.k} size={20} title="" />
              {v.label}
              <span style={{ ...T.meta, fontWeight: 600, color: MUTED, ...NUM }}>you #{v.us!.rank}</span>
            </span>
            <span role="cell" style={{ minWidth: 0 }}>
              <ListingCell c={v.them} lead={edge(v) === "them"} />
            </span>
            <span role="cell" style={{ minWidth: 0 }}>
              <ListingCell c={v.us!} lead={false} />
            </span>
          </div>
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>
        Red marks a #1 listing with clearly more ratings than yours (10% or more). Ratings as shown on each app at capture.
      </span>
    </div>
  );
}
