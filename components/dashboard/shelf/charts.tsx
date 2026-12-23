"use client";

/**
 * Digital-shelf charts (E-com & quick commerce screen). Everything is read
 * from ShelfView; the client is the `me` series and is drawn in the client's
 * primary colour. Brand logos for tracked brands, a neutral initial for
 * untracked ones; product photos live in ./cards.tsx (local copies only).
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import type {
  BrandSeries,
  ShelfChannelKey,
  ShelfChannelSplit,
  ShelfCoverageRow,
  ShelfFirst3Row,
  ShelfPriceRow,
  ShelfSlice,
  ShelfSlot,
  ShelfStockFlag,
  ShelfView,
} from "@/lib/model/dashboard";
import { PlatformLogo } from "../icons";
import { YouTag, readableOn } from "../kit";
import {
  BAD,
  BAD_BG,
  BORDER,
  BrandLogo,
  INK,
  LABEL,
  MUTED,
  NUM,
  R,
  SP,
  SUBTLE,
  SegTabs,
  useTheme,
  ScrollTable,
} from "../ui";
import { T } from "./type";

export const SHELF_CSS = `
.si-sh-hero{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:32px;align-items:start}
.si-sh-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.si-sh-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.si-sh-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.si-sh-f3{display:grid;grid-template-columns:100px repeat(var(--cols),minmax(136px,1fr));gap:8px;min-width:calc(100px + var(--cols) * 144px)}
.si-sh-mx{display:grid;grid-template-columns:150px repeat(var(--cols),minmax(84px,1fr)) 64px;gap:6px;min-width:calc(214px + var(--cols) * 90px)}
.si-sh-price{display:grid;grid-template-columns:140px minmax(0,1fr) minmax(0,0.8fr);gap:8px 16px;align-items:center}
.si-sh-moves{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.si-sh-bar{display:grid;grid-template-columns:132px minmax(0,1fr) 56px;gap:12px;align-items:center}
@media (max-width:1000px){.si-sh-hero{grid-template-columns:minmax(0,1fr)}.si-sh-two{grid-template-columns:minmax(0,1fr)}.si-sh-moves{grid-template-columns:minmax(0,1fr)}}
@media (max-width:600px){.si-sh-bar .si-sh-you,.si-sh-price .si-sh-you,.si-sh-mx .si-sh-you{display:none !important}.si-sh-price{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 16px}.si-sh-prow{grid-column:1 / -1;flex-direction:row !important;gap:8px !important;align-items:center;margin-top:8px}.si-sh-bar{grid-template-columns:96px minmax(0,1fr) 44px;gap:8px}.si-sh-f3{grid-template-columns:84px repeat(var(--cols),minmax(140px,1fr));min-width:calc(84px + var(--cols) * 148px)}.si-sh-mx{grid-template-columns:104px repeat(var(--cols),minmax(64px,1fr)) 48px;min-width:calc(152px + var(--cols) * 70px)}.si-sh-hide-sm{display:none !important}}
`;

/**
 * A bare block. These charts sit inside an evidence card or the More detail
 * panel, so they carry no card of their own (one card, no card in a card).
 */
export function Plain({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return <div style={{ minWidth: 0, ...style }}>{children}</div>;
}

const capFirst = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);

export const CHANNEL_TAG: Record<ShelfChannelKey, { t: string; fg: string; bg: string }> = {
  quick: { t: "Quick", fg: "#0B5A4A", bg: "#E1F4EE" },
  ecom: { t: "E-com", fg: "#24406B", bg: "#E6ECF5" },
};

export function ChannelTag({ ch }: { ch: ShelfChannelKey | null }) {
  if (!ch) return null;
  const c = CHANNEL_TAG[ch];
  return <span style={{ alignSelf: "flex-start", ...T.meta, fontWeight: 600, padding: "0 6px", borderRadius: R.pill, background: c.bg, color: c.fg, whiteSpace: "nowrap" }}>{c.t}</span>;
}

/** Tracked brand logo, or a neutral initial for an untracked brand. */
export function Mark({ logo, name, size = 20 }: { logo: string; name: string; size?: number }) {
  if (logo) return <BrandLogo src={logo} size={size} alt="" />;
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: "50%", background: "#EDEBE6", color: MUTED, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flex: "none", border: `1px solid ${BORDER}` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Series fill: client primary for the client, its own colour otherwise. */
function useFill() {
  const theme = useTheme();
  return (s: { me: boolean; color: string }) => (s.me ? theme.primary : s.color);
}

function BrandName({ s, bold }: { s: BrandSeries; bold?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "100%", overflow: "hidden", fontWeight: bold || s.me ? 600 : 400 }}>
      <Mark logo={s.logo} name={s.short} />
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.short}</span>
      {s.me ? (
        <span className="si-sh-you" style={{ display: "inline-flex", flex: "none" }}>
          <YouTag />
        </span>
      ) : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Share of shelf: stacked bars per platform or per search
// ---------------------------------------------------------------------------

export function ShareOfShelf({ s, initialBy = "platform" }: { s: ShelfView; initialBy?: "platform" | "query" }) {
  const [by, setBy] = useState<"platform" | "query">(initialBy);
  const fill = useFill();
  const slices: ShelfSlice[] = by === "platform" ? s.byPlatform : s.byQuery;
  const legendBrands = s.brands.filter((b) => b.positions > 0);
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center", justifyContent: "space-between" }}>
        <SegTabs
          label="Share of shelf by"
          value={by}
          onChange={setBy}
          options={[
            { key: "platform", label: "By platform" },
            { key: "query", label: "By search" },
          ]}
        />
        <span style={{ display: "flex", flexWrap: "wrap", gap: `${SP.xs}px ${SP.m}px`, ...T.meta, color: INK }}>
          {legendBrands.map((b) => (
            <span key={b.brand} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: b.me ? 700 : 500 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: fill(b), boxShadow: b.me ? `inset 0 0 0 1.5px ${INK}` : undefined }} />
              <Mark logo={b.logo} name={b.short} size={16} />
              {b.short}
            </span>
          ))}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: MUTED }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: "#C9C9C9" }} />
            Untracked brands
          </span>
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }} role="list">
        {slices.map((sl) => {
          const me = sl.cells.find((c) => c.me);
          return (
            <div key={sl.k} role="listitem" className="si-sh-bar">
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 600 }}>
                  {by === "platform" ? <PlatformLogo id={sl.k} size={18} title="" /> : null}
                  {by === "query" ? capFirst(sl.label) : sl.label}
                </span>
                {by === "platform" ? <ChannelTag ch={sl.channel} /> : <span style={{ ...T.meta, color: MUTED }}>{sl.positions} slots</span>}
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <span style={{ display: "flex", height: 26, borderRadius: 6, overflow: "hidden", background: "#F2F2F2" }}>
                  {sl.cells
                    .filter((c) => c.n > 0)
                    .map((c) => (
                      <span
                        key={c.key}
                        title={`${c.short}: ${c.n} of ${sl.positions} (${c.share}%)`}
                        style={{
                          width: c.w,
                          background: c.key === "others" ? "#C9C9C9" : fill(c),
                          color: c.key === "others" ? INK : readableOn(fill(c)),
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                          overflow: "hidden",
                          whiteSpace: "nowrap",
                          boxShadow: c.me ? `inset 0 0 0 2px ${INK}` : undefined,
                          ...NUM,
                        }}
                      >
                        {c.key === "others" ? (c.share >= 15 ? `${c.share}%` : "") : c.logo && c.share >= 7 ? <BrandLogo src={c.logo} size={18} style={{ border: "1.5px solid #FFFFFF" }} /> : ""}
                      </span>
                    ))}
                </span>
                {sl.topOther ? (
                  <span style={{ ...T.meta, color: MUTED, overflowWrap: "anywhere" }}>
                    Top untracked: {sl.topOther.name} {sl.topOther.share}%
                  </span>
                ) : null}
              </span>
              <span style={{ ...T.title, ...NUM, textAlign: "right" }} title="Your share">
                {me ? `${me.share}%` : "–"}
              </span>
            </div>
          );
        })}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>Right column: your share of the top {s.topN} results. You are the segment outlined in ink; grey is brands not tracked here.</span>
    </Plain>
  );
}

// ---------------------------------------------------------------------------
// Who owns the first 3 slots: query x platform
// ---------------------------------------------------------------------------

function SlotChip({ x }: { x: ShelfSlot }) {
  const theme = useTheme();
  const bg = x.me ? theme.primary : x.tracked ? "#F2F4F8" : "#F4F3F0";
  return (
    <span
      title={`#${x.rank} ${x.title}${x.available ? "" : " (out of stock)"}`}
      style={{
        display: "grid",
        gridTemplateColumns: "16px 18px minmax(0,1fr)",
        alignItems: "center",
        gap: 6,
        padding: "4px 6px",
        borderRadius: R.s,
        background: bg,
        ...T.meta,
        color: INK,
        fontWeight: x.me ? 700 : 500,
        textDecoration: x.available ? undefined : "line-through",
      }}
    >
      <span style={{ ...NUM, color: x.me ? INK : MUTED, fontWeight: 700 }}>{x.rank}</span>
      <Mark logo={x.logo} name={x.name} size={18} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
    </span>
  );
}

export function FirstThree({ rows, platforms }: { rows: ShelfFirst3Row[]; platforms: ShelfView["platforms"] }) {
  const cols = platforms.length;
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <ScrollTable label="Who owns the top 3 slots, by app and search" minWidth={0}>
        <div className="si-sh-f3" style={{ ["--cols" as string]: cols }}>
          <span />
          {platforms.map((p) => (
            <span key={p.k} style={{ display: "flex", alignItems: "center", gap: 6, ...LABEL, color: INK }}>
              <PlatformLogo id={p.k} size={18} title="" />
              {p.label} <ChannelTag ch={p.channel} />
            </span>
          ))}
          {rows.map((r) => (
            <FirstRow key={r.query} r={r} platforms={platforms} />
          ))}
        </div>
      </ScrollTable>
      <span style={{ ...T.meta, color: MUTED }}>Your slots are filled in your brand colour. Struck-through slots were out of stock at capture. Untracked brands are named as listed.</span>
    </Plain>
  );
}

function FirstRow({ r, platforms }: { r: ShelfFirst3Row; platforms: ShelfView["platforms"] }) {
  return (
    <>
      <span style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: SP.xs }}>
        <span style={{ ...T.small, fontWeight: 600 }}>{capFirst(r.query)}</span>
        <span style={{ ...T.meta, color: r.clientSlots ? INK : BAD, fontWeight: 600, ...NUM }}>
          You: {r.clientSlots}/{r.slots}
        </span>
      </span>
      {platforms.map((p) => {
        const c = r.cells.find((x) => x.platform === p.label);
        return (
          <span key={p.k} style={{ display: "flex", flexDirection: "column", gap: 4, padding: SP.xs, borderRadius: R.s, border: `1px solid ${BORDER}`, minWidth: 0 }}>
            {c ? c.slots.map((x) => <SlotChip key={x.rank} x={x} />) : <span style={{ ...T.meta, color: MUTED }}>not captured</span>}
            {c ? (
              <span style={{ ...T.meta, color: c.clientBest != null && c.clientBest <= 3 ? MUTED : c.clientBest == null ? BAD : MUTED, paddingLeft: 2 }}>
                {c.clientBest == null ? "You: not in top results" : `Your best: #${c.clientBest}`}
              </span>
            ) : null}
          </span>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Presence heat-matrix: brand x platform, best rank and listings
// ---------------------------------------------------------------------------

function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function PresenceMatrix({ rows, platforms }: { rows: ShelfCoverageRow[]; platforms: ShelfView["platforms"] }) {
  const fill = useFill();
  const max = Math.max(1, ...rows.flatMap((r) => r.cells.map((c) => c.n)));
  const cols = platforms.length;
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <ScrollTable label="Brand presence by platform" minWidth={0}>
        <div className="si-sh-mx" style={{ ["--cols" as string]: cols }} role="table" aria-label="Brand presence by platform">
          <span role="columnheader" />
          {platforms.map((p) => (
            <span key={p.k} role="columnheader" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, ...LABEL, color: INK, textAlign: "center" }}>
              <PlatformLogo id={p.k} size={20} title="" />
              {p.label}
              <ChannelTag ch={p.channel} />
            </span>
          ))}
          <span role="columnheader" style={{ ...LABEL, textAlign: "center", alignSelf: "end" }}>
            Apps
          </span>
          {rows.map((r) => (
            <MatrixRow key={r.brand} r={r} fill={fill(r)} max={max} />
          ))}
        </div>
      </ScrollTable>
      <span style={{ ...T.meta, color: MUTED }}>Each cell: best rank, then listings in the top results across the searches. Darker = more listings.</span>
    </Plain>
  );
}

function MatrixRow({ r, fill, max }: { r: ShelfCoverageRow; fill: string; max: number }) {
  return (
    <>
      <span role="rowheader" style={{ display: "flex", alignItems: "center", ...T.small, minWidth: 0 }}>
        <BrandName s={r} />
      </span>
      {r.cells.map((c) => {
        const a = c.n ? 0.18 + 0.62 * (c.n / max) : 0;
        const dark = !r.me && a > 0.55;
        return (
          <span
            key={c.platform}
            role="cell"
            title={c.n ? `${r.short} on ${c.platform}: best #${c.best}, ${c.n} listings` : `${r.short} not in the top results on ${c.platform}`}
            style={{
              minHeight: 48,
              borderRadius: R.s,
              background: c.n ? hexA(fill, a) : "#F6F5F2",
              color: dark ? "#FFFFFF" : INK,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              ...NUM,
            }}
          >
            {c.n ? (
              <>
                <span style={{ ...T.title }}>#{c.best}</span>
                <span style={{ fontSize: 12, lineHeight: "16px", opacity: 0.85 }}>{c.n} listed</span>
              </>
            ) : (
              <span style={{ ...T.meta, color: MUTED }}>Not seen</span>
            )}
          </span>
        );
      })}
      <span role="cell" style={{ ...T.title, ...NUM, textAlign: "center", alignSelf: "center" }}>
        {r.platforms}
      </span>
    </>
  );
}

// ---------------------------------------------------------------------------
// Price per 100 g and discount depth: dot plot per search
// ---------------------------------------------------------------------------

function Dot({ x, color, logo, name, label, me }: { x: number | null; color: string; logo: string; name: string; label: string; me: boolean }) {
  if (x == null) return <span style={{ ...T.meta, color: MUTED }}>n/a</span>;
  return (
    <span style={{ position: "relative", height: 28, display: "block" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 13, height: 2, background: "#ECEBE7", borderRadius: 1 }} />
      <span aria-hidden="true" style={{ position: "absolute", left: 0, width: `${x * 100}%`, top: 13, height: 2, background: me ? INK : SUBTLE, opacity: me ? 0.7 : 0.35, borderRadius: 1 }} />
      <span
        style={{
          position: "absolute",
          left: `calc(${x * 100}% - 12px)`,
          top: 2,
          width: 24,
          height: 24,
          borderRadius: "50%",
          boxShadow: `0 0 0 2px ${me ? INK : color}`,
          background: "#FFFFFF",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {logo ? <BrandLogo src={logo} size={22} /> : <span style={{ width: 10, height: 10, transform: "rotate(45deg)", background: color }} />}
      </span>
      <span
        style={{
          position: "absolute",
          top: 6,
          ...(x > 0.7 ? { right: `calc(${(1 - x) * 100}% + 18px)` } : { left: `calc(${x * 100}% + 18px)` }),
          ...T.meta,
          fontWeight: me ? 700 : 600,
          whiteSpace: "nowrap",
          background: "#FFFFFF",
          padding: "0 4px",
          borderRadius: 4,
          ...NUM,
        }}
        title={name}
      >
        {label}
      </span>
    </span>
  );
}

export function PriceDots({ rows, initial }: { rows: ShelfPriceRow[]; initial?: string }) {
  const [q, setQ] = useState((initial && rows.some((x) => x.query === initial) ? initial : rows[0]?.query) ?? "");
  const r = rows.find((x) => x.query === q) ?? rows[0];
  if (!r) return null;
  const lines = [
    ...r.points.map((p) => ({ key: p.brand, s: p as BrandSeries, p100: p.per100g, p100L: p.per100gLabel, d: p.discount, dL: p.discountLabel, n: p.listings })),
    { key: "others", s: { brand: "Untracked", short: "Untracked (median)", logo: "", me: false, color: "#9AA5B1" }, p100: r.others.per100g, p100L: r.others.per100gLabel, d: r.others.discount, dL: r.others.discountLabel, n: r.others.listings },
  ];
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <SegTabs label="Search" value={r.query} onChange={setQ} options={rows.map((x) => ({ key: x.query, label: capFirst(x.query) }))} />
      <div className="si-sh-price" role="table" aria-label={`Price per 100 g and discount, ${r.query}`}>
        <span role="columnheader" className="si-sh-hide-sm" style={LABEL}>
          Brand
        </span>
        <span role="columnheader" style={{ ...LABEL, display: "flex", justifyContent: "space-between" }}>
          <span>Price per 100 g</span>
          <span style={NUM}>₹{r.max}</span>
        </span>
        <span role="columnheader" style={{ ...LABEL, display: "flex", justifyContent: "space-between" }}>
          <span>Discount off MRP</span>
          <span style={NUM}>{r.maxDiscount}%</span>
        </span>
        {lines.map((l) => (
          <PriceLine key={l.key} l={l} max={r.max} maxD={r.maxDiscount} />
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>Median over listings with a readable pack size. A few multipacks list one bar&apos;s weight, so read prices as a range.</span>
    </Plain>
  );
}

function PriceLine({ l, max, maxD }: { l: { key: string; s: BrandSeries; p100: number | null; p100L: string; d: number | null; dL: string; n: number }; max: number; maxD: number }) {
  const fill = useFill();
  return (
    <>
      <span role="rowheader" className="si-sh-prow" style={{ display: "flex", flexDirection: "column", gap: 0, ...T.small, minWidth: 0 }}>
        {l.key === "others" ? <span style={{ color: MUTED }}>Untracked (median)</span> : <BrandName s={l.s} />}
        <span style={{ ...T.meta, color: MUTED }}>{l.n === 1 ? "1 listing" : `${l.n} listings`}</span>
      </span>
      <span role="cell">
        <Dot x={l.p100 == null ? null : Math.min(1, l.p100 / max)} color={fill(l.s)} logo={l.s.logo} name={l.s.short} label={l.p100L} me={l.s.me} />
      </span>
      <span role="cell">
        <Dot x={l.d == null ? null : Math.min(1, l.d / maxD)} color={fill(l.s)} logo={l.s.logo} name={l.s.short} label={l.dL} me={l.s.me} />
      </span>
    </>
  );
}

// ---------------------------------------------------------------------------
// Social proof: most-rated listings
// ---------------------------------------------------------------------------

export function SocialProof({ s }: { s: ShelfView }) {
  const theme = useTheme();
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <span style={LABEL}>Most-rated listings in the top results, any brand</span>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.s }}>
        {s.reviewLeaders.map((r, i) => (
          <li
            key={`${r.platform}-${r.query}-${r.rank}-${i}`}
            style={{ display: "grid", gridTemplateColumns: "20px minmax(0,1fr) 64px", gap: SP.m, alignItems: "center", padding: `${SP.s}px ${SP.s}px`, borderRadius: R.s, background: r.me ? "#FFFBD6" : undefined, boxShadow: r.me ? `inset 0 0 0 1.5px ${theme.primary}` : undefined }}
          >
            <span style={{ ...T.meta, color: MUTED, fontWeight: 700, ...NUM }}>{i + 1}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, ...T.small }}>
                <Mark logo={r.logo} name={r.short} />
                <b style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{r.short}</b>
                {r.me ? <YouTag /> : null}
              </span>
              <span style={{ ...T.meta, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {r.platform}, “{r.query}”, rank #{r.rank}
              </span>
              <span style={{ display: "block", height: 8, borderRadius: 4, background: "#F2F2F2" }}>
                <span style={{ display: "block", height: 8, borderRadius: 4, width: r.w, background: r.me ? theme.primary : r.tracked ? r.color : "#B9B9B9" }} />
              </span>
            </span>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", ...NUM }}>
              <b style={{ ...T.small, fontWeight: 700 }}>{r.reviewsLabel}</b>
              <span style={{ ...T.meta, color: MUTED }}>{r.ratingLabel}</span>
            </span>
          </li>
        ))}
      </ol>
    </Plain>
  );
}

/** Brand totals: ratings across listings (deduped). */
export function RatingTotals({ s }: { s: ShelfView }) {
  const fill = useFill();
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <span style={LABEL}>Ratings across all listed products, per brand</span>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        {s.socialProof.map((b) => (
          <div key={b.brand} className="si-sh-bar">
            <span style={{ ...T.small, minWidth: 0 }}>
              <BrandName s={b} />
            </span>
            <span style={{ display: "block", height: 12, borderRadius: 6, background: "#F2F2F2" }}>
              <span style={{ display: "block", height: 12, borderRadius: 6, width: b.w, background: fill(b), boxShadow: b.me ? `inset 0 0 0 1.5px ${INK}` : undefined }} />
            </span>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", ...NUM }}>
              <b style={{ ...T.small, fontWeight: 700 }}>{b.reviewsLabel}</b>
              <span style={{ ...T.meta, color: MUTED }}>{b.ratingLabel}</span>
            </span>
          </div>
        ))}
      </div>
    </Plain>
  );
}

// ---------------------------------------------------------------------------
// Quick commerce vs e-commerce
// ---------------------------------------------------------------------------

export function ChannelSplit({ rows }: { rows: ShelfChannelSplit[] }) {
  const fill = useFill();
  const max = Math.max(1, ...rows.flatMap((r) => [r.quick, r.ecom]));
  const live = rows.filter((r) => r.quick || r.ecom);
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.l, justifyContent: "space-between" }}>
        <span style={LABEL}>Share of the top results</span>
        <span style={{ display: "flex", gap: SP.m, ...T.meta, color: MUTED }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 12, height: 8, borderRadius: 2, background: INK }} /> Quick commerce
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 12, height: 8, borderRadius: 2, background: "rgba(138,138,138,0.4)" }} /> E-commerce
          </span>
        </span>
      </div>
      {live.map((r) => (
        <div key={r.brand} className="si-sh-bar" style={{ alignItems: "center" }}>
          <span style={{ ...T.small, minWidth: 0 }}>
            <BrandName s={r} />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ display: "block", height: 10, borderRadius: 5, background: "#F2F2F2" }}>
              <span style={{ display: "block", height: 10, borderRadius: 5, width: `${(r.quick / max) * 100}%`, background: fill(r), boxShadow: `inset 0 0 0 1.5px ${INK}` }} />
            </span>
            <span style={{ display: "block", height: 10, borderRadius: 5, background: "#F2F2F2" }}>
              <span style={{ display: "block", height: 10, borderRadius: 5, width: `${(r.ecom / max) * 100}%`, background: hexA(fill(r), 0.4) }} />
            </span>
          </span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", ...T.meta, ...NUM, fontWeight: 600 }}>
            <span>{r.quickLabel}</span>
            <span style={{ color: MUTED }}>{r.ecomLabel}</span>
          </span>
        </div>
      ))}
    </Plain>
  );
}

// ---------------------------------------------------------------------------
// Availability flags
// ---------------------------------------------------------------------------

export function StockFlags({ rows }: { rows: ShelfStockFlag[] }) {
  if (!rows.length) {
    return (
      <Plain style={{ ...T.small, color: MUTED }}>Every tracked listing in the top results was in stock at capture.</Plain>
    );
  }
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      <span style={LABEL}>Ranked listings shown out of stock</span>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.s }}>
        {rows.map((r, i) => (
          <li key={i} style={{ display: "grid", gridTemplateColumns: "76px minmax(0,1fr)", gap: SP.m, alignItems: "center", padding: SP.s, borderRadius: R.s, background: r.me ? BAD_BG : "#FAFAF8" }}>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center", ...NUM }}>
              <span style={{ ...T.title, color: r.me ? BAD : INK }}>#{r.rank}</span>
              <span style={{ fontSize: 12, lineHeight: "14px", fontWeight: 600, color: r.me ? BAD : MUTED, whiteSpace: "nowrap" }}>Out of stock</span>
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 8, ...T.small, minWidth: 0 }}>
                <BrandName s={r} />
                <span style={{ color: MUTED, whiteSpace: "nowrap" }}>
                  {r.platform}, “{r.query}”
                </span>
              </span>
              <a href={r.url} target="_blank" rel="noreferrer noopener" style={{ ...T.meta, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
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
// Untracked shelf rivals
// ---------------------------------------------------------------------------

export function ShelfRivals({ s }: { s: ShelfView }) {
  const max = Math.max(1, ...s.rivals.map((r) => r.positions));
  return (
    <Plain style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <span style={LABEL}>Brands you don&apos;t track, by slots held</span>
      {s.rivals.map((r) => (
        <div key={r.name} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 4, alignItems: "center" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.small, minWidth: 0 }}>
            <Mark logo="" name={r.name} />
            <b style={{ fontWeight: 600 }}>{r.name}</b>
            <span style={{ color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.queries.join(", ")}</span>
          </span>
          <span style={{ ...T.meta, ...NUM, fontWeight: 600 }}>
            {r.share}%, {r.first3} in the top 3
          </span>
          <span style={{ gridColumn: "1 / -1", display: "block", height: 6, borderRadius: 3, background: "#F2F2F2" }}>
            <span style={{ display: "block", height: 6, borderRadius: 3, width: `${(r.positions / max) * 100}%`, background: "#9AA5B1" }} />
          </span>
        </div>
      ))}
    </Plain>
  );
}
