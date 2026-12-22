"use client";

/**
 * Ad intelligence (Ads screen, under each platform tab): how top ads are
 * picked, a brand-by-hook heat table, and one small-multiple card per brand
 * with format mix, freshness, ad age, hooks, landing pages, CTAs, surfaces and
 * the three top ads, each with a "so what" line. Reads Dashboard.adIntel
 * (lib/insights/adintel.ts). Every number is a count from the ad sample.
 */
import { useState } from "react";
import type { AdIntelBrand, AdIntelChannel, IntelShare } from "@/lib/model/social-intel";
import { YouTag } from "../../kit";
import { IconTile, PlatformLogo, SectionIcon } from "../../icons";
import { BG, BORDER, BrandLogo, Card, H3, INK, LABEL, MUTED, NUM, R, SERIES, SP, T, useTheme } from "../../ui";

const FMT_COLOR: Record<string, string> = {
  VIDEO: SERIES[0],
  IMAGE: SERIES[1],
  CAROUSEL: SERIES[3],
  DPA: SERIES[2],
  DCO: SERIES[5],
  TEXT: SERIES[0],
};

const DEST_COLOR: Record<string, string> = {
  qc: "#C76B4E",
  market: "#8C6BB1",
  app: "#4C9A8F",
  ig: "#9AA5B1",
  home: "#2F4B7C",
  category: "#5B7BB0",
  product: "#93ACD6",
  other: "#BFC3C7",
  none: "#E4E4E4",
};

function MixBar({ segs, colors, label }: { segs: IntelShare[]; colors: Record<string, string>; label: string }) {
  if (!segs.length) return <span style={{ ...T.meta, color: MUTED }}>Not measured</span>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div role="img" aria-label={`${label}: ${segs.map((s) => `${s.label} ${s.n}`).join(", ")}`} style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden", gap: 2, background: "#F2F2F2" }}>
        {segs.map((s) => (
          <span key={s.k} title={`${s.label}: ${s.n} (${s.pct}%)`} style={{ flex: `${s.n} 0 0`, background: colors[s.k] ?? SERIES[4] }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `2px ${SP.m}px`, ...T.meta, color: MUTED }}>
        {segs.map((s) => (
          <span key={s.k} style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: colors[s.k] ?? SERIES[4] }} />
            {s.label} <b style={{ color: INK, ...NUM }}>{s.n}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function Mini({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, padding: `${SP.s}px ${SP.m}px`, borderRadius: R.s, background: BG }}>
      <span style={{ ...LABEL }}>{label}</span>
      <b style={{ ...T.title, ...NUM }}>{value}</b>
      {sub ? <span style={{ ...T.meta, color: MUTED }}>{sub}</span> : null}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      <span style={{ ...LABEL }}>{title}</span>
      {children}
    </div>
  );
}

function Chip({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: R.pill, background: strong ? INK : "#F2F2F2", color: strong ? "#FFFFFF" : INK, ...T.meta, whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>
      {children}
    </span>
  );
}

function BrandCard({ b, ch }: { b: AdIntelBrand; ch: AdIntelChannel }) {
  const theme = useTheme();
  const google = ch.key === "google";
  return (
    <Card
      as="article"
      pad={SP.l}
      style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0, ...(b.me ? { boxShadow: `inset 0 4px 0 ${theme.primary}` } : {}) }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
        <BrandLogo src={b.logo} size={32} />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <H3 style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.short}</H3>
            {b.me ? <YouTag /> : null}
          </span>
          <span style={{ ...T.meta, color: MUTED, ...NUM }}>
            {b.n} {b.n === 1 ? "ad" : "ads"} read{b.n ? `, ${b.readable} with readable copy` : ""}
          </span>
        </div>
        {b.small ? <Chip>Small sample</Chip> : null}
      </div>

      {b.n === 0 ? (
        <div style={{ background: BG, borderRadius: R.s, padding: SP.m, ...T.small, color: MUTED }}>{b.soWhat}</div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
            <Mini label="New, 7d" value={String(b.new7)} sub={`${b.new7Pct}% of ads`} />
            <Mini label="New, 30d" value={String(b.new30)} sub={`${b.new30Pct}% of ads`} />
            <Mini label={google ? "Longest served" : "Oldest live"} value={b.longestDays === null ? "–" : `${b.longestDays}d`} sub={b.medianDays === null ? undefined : `median ${b.medianDays}d`} />
          </div>

          <Block title="Format mix">
            <MixBar segs={b.formats} colors={FMT_COLOR} label="Format mix" />
          </Block>

          {google ? (
            <Block title="Where it shows (a creative can be on several)">
              <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xs }}>
                {b.surfaces.map((s) => (
                  <Chip key={s.k} strong={s.pct >= 50}>
                    <PlatformLogo id={s.k} size={14} title="" />
                    {s.label} <b style={NUM}>{s.n}</b>
                  </Chip>
                ))}
              </div>
            </Block>
          ) : null}

          <Block title="Hooks in the copy">
            {b.hooks.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xs }}>
                {b.hooks.slice(0, 6).map((h, i) => (
                  <span key={h.k} title={`“${h.t}”`}>
                    <Chip strong={i === 0}>
                      {h.label} <b style={NUM}>{h.n}</b>
                    </Chip>
                  </span>
                ))}
              </div>
            ) : (
              <span style={{ ...T.meta, color: MUTED }}>{b.readable ? "None of the hook rules matched its copy" : "No readable copy to count"}</span>
            )}
            {b.hooks[0] ? <span style={{ ...T.meta, color: MUTED, fontStyle: "italic" }}>e.g. “{b.hooks[0].t}”</span> : null}
          </Block>

          <Block title="Where the click lands">
            <MixBar segs={b.dests} colors={DEST_COLOR} label="Landing pages" />
            {b.hosts.length ? (
              <span style={{ ...T.meta, color: MUTED }}>
                {b.hosts.map((h, i) => (
                  <span key={h.t}>
                    {i ? ", " : ""}
                    {h.t} <b style={{ color: INK, ...NUM }}>{h.n}</b>
                  </span>
                ))}
              </span>
            ) : null}
          </Block>

          <Block title="Call to action">
            <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xs }}>
              {b.ctas.slice(0, 4).map((c) => (
                <Chip key={c.k}>
                  {c.label} <b style={NUM}>{c.n}</b>
                </Chip>
              ))}
            </div>
          </Block>

          {b.top.length ? (
            <Block title={google ? "Top ads: most days served" : "Top ads: longest running"}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
                {b.top.map((a) => (
                  <a
                    key={a.id}
                    href={a.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${b.short} ad, ${a.days} days: ${a.t}. Opens the ad library.`}
                    className="si-card"
                    style={{ position: "relative", display: "block", aspectRatio: "1 / 1", borderRadius: R.s, overflow: "hidden", background: "#F2F2F2", border: `1px solid ${BORDER}`, color: INK, textDecoration: "none" }}
                  >
                    {a.img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.img} alt="" width={160} height={160} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    ) : (
                      <span style={{ position: "absolute", inset: 0, padding: 6, paddingTop: 8, ...T.meta, fontSize: 11, lineHeight: "14px", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 5, WebkitBoxOrient: "vertical" }}>
                        {a.t || a.format}
                      </span>
                    )}
                    <span style={{ position: "absolute", left: 4, bottom: 4, padding: "0 6px", borderRadius: R.pill, background: "rgba(11,10,11,0.82)", color: "#FFFFFF", fontSize: 11, lineHeight: "16px", fontWeight: 700, ...NUM }}>{a.days}d</span>
                  </a>
                ))}
              </div>
            </Block>
          ) : null}

          <div style={{ marginTop: "auto", display: "flex", gap: SP.s, alignItems: "flex-start", padding: SP.m, borderRadius: R.s, background: b.me ? "#FFF8E6" : "#F2F1ED" }}>
            <SectionIcon name="idea" size={16} style={{ marginTop: 1 }} />
            <span style={{ ...T.small }}>
              <b>So what: </b>
              {b.soWhat}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

/** Brand x hook heat table: share of each brand's readable ads that use the hook. */
function HookMatrix({ ch }: { ch: AdIntelChannel }) {
  const theme = useTheme();
  const brands = ch.brands.filter((b) => b.readable > 0);
  const used = ch.hookRules.filter((r) => brands.some((b) => b.hooks.some((h) => h.k === r.k)));
  if (!brands.length || !used.length) return null;
  const cols = `minmax(150px, 1.4fr) repeat(${brands.length}, minmax(64px, 1fr))`;
  return (
    <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.s }}>
        <IconTile name="chat" size={32} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <H3>Recurring hooks, brand by brand</H3>
          <span style={{ ...T.meta, color: MUTED }}>Share of each brand’s readable ads that use the hook. Darker = leans on it more. Hover a row for the rule.</span>
        </div>
      </div>
      <div className="si-scroll" style={{ overflowX: "auto" }}>
        <div role="table" aria-label="Hooks by brand" style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 560 }}>
          <div role="row" style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "end" }}>
            <span role="columnheader" style={{ ...LABEL }}>
              Hook
            </span>
            {brands.map((b) => (
              <span key={b.brand} role="columnheader" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, ...T.meta, fontWeight: b.me ? 700 : 600, textAlign: "center" }}>
                <BrandLogo src={b.logo} size={22} />
                {b.short}
                <span style={{ color: MUTED, fontWeight: 500, ...NUM }}>{b.readable} {b.readable === 1 ? "ad" : "ads"}</span>
              </span>
            ))}
          </div>
          {used.map((r) => (
            <div key={r.k} role="row" title={`Rule: ${r.rule}`} style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "stretch" }}>
              <span role="rowheader" style={{ ...T.small, fontWeight: 600, alignSelf: "center" }}>
                {r.label}
              </span>
              {brands.map((b) => {
                const h = b.hooks.find((x) => x.k === r.k);
                const p = h?.pct ?? 0;
                const dark = p >= 50;
                const bg = p === 0 ? "#F7F7F5" : b.me ? `color-mix(in srgb, ${theme.primary} ${Math.max(18, p)}%, #FFFFFF)` : `color-mix(in srgb, #2F4B7C ${Math.max(12, p)}%, #FFFFFF)`;
                return (
                  <span
                    key={b.brand}
                    role="cell"
                    title={h ? `${b.short}: ${h.n} of ${b.readable} ads. e.g. “${h.t}”` : `${b.short}: not used`}
                    style={{ borderRadius: 6, padding: "6px 4px", textAlign: "center", background: bg, color: dark && !b.me ? "#FFFFFF" : INK, ...T.meta, fontWeight: 700, ...NUM }}
                  >
                    {p ? `${p}%` : "–"}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <details>
        <summary style={{ ...T.meta, fontWeight: 600, cursor: "pointer" }}>How hooks are counted</summary>
        <ul style={{ margin: `${SP.s}px 0 0`, paddingLeft: SP.l, ...T.meta, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
          {ch.hookRules.map((r) => (
            <li key={r.k}>
              <b style={{ color: INK }}>{r.label}</b>: {r.rule}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

export function PickRule({ text }: { text: string }) {
  return (
    <div style={{ display: "flex", gap: SP.s, alignItems: "flex-start", padding: `${SP.m}px ${SP.l}px`, borderRadius: R.m, background: "#EDEBE6" }}>
      <SectionIcon name="info" size={16} style={{ marginTop: 2 }} />
      <span style={{ ...T.small }}>
        <b>How we pick top ads. </b>
        {text}
      </span>
    </div>
  );
}

export default function AdIntel({ ch, matrix = true }: { ch: AdIntelChannel | undefined; matrix?: boolean }) {
  const [showAll, setShowAll] = useState(false);
  if (!ch || ch.empty) return null;
  const brands = showAll ? ch.brands : ch.brands.filter((b) => b.n > 0);
  const hidden = ch.brands.length - ch.brands.filter((b) => b.n > 0).length;
  return (
    <section aria-labelledby={`si-adintel-${ch.key}`} style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.m }}>
        <IconTile name="target" size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id={`si-adintel-${ch.key}`} style={{ margin: 0, ...T.h2 }}>
            {ch.label}: what each brand is running
          </h2>
          <span style={{ ...T.small, color: MUTED }}>{ch.source}</span>
        </div>
      </div>

      {ch.insights.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: SP.m }}>
          {ch.insights.map((x, i) => (
            <Card key={x.h} pad={SP.l} style={{ display: "flex", gap: SP.m, alignItems: "flex-start" }}>
              <IconTile name={i === 0 ? "target" : i === 1 ? "fast" : "time"} size={32} />
              <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <b style={{ ...T.title }}>{x.h}</b>
                <span style={{ ...T.small, color: MUTED }}>{x.p}</span>
              </span>
            </Card>
          ))}
        </div>
      ) : null}

      {matrix ? <HookMatrix ch={ch} /> : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: SP.m, alignItems: "stretch" }}>
        {brands.map((b) => (
          <BrandCard key={b.brand} b={b} ch={ch} />
        ))}
      </div>
      {hidden ? (
        <button type="button" onClick={() => setShowAll((x) => !x)} style={{ all: "unset", cursor: "pointer", ...T.meta, fontWeight: 600, textDecoration: "underline", alignSelf: "flex-start" }}>
          {showAll ? "Hide brands with no ads" : `${hidden} ${hidden === 1 ? "brand shows" : "brands show"} no ads here. Show ${hidden === 1 ? "it" : "them"}`}
        </button>
      ) : null}
      <ul style={{ margin: 0, paddingLeft: SP.l, ...T.meta, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
        {ch.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

/** Heading text with a section icon tile in front (for H2 titles on the ad screens). */
export function IconTitle({ icon, children }: { icon: Parameters<typeof IconTile>[0]["name"]; children: React.ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
      <IconTile name={icon} size={32} />
      <span>{children}</span>
    </span>
  );
}
