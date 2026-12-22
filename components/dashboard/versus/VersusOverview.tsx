"use client";

/**
 * Competitor-first Overview pieces, all read from the view model:
 * - VersusHero: this week's winner + the attention race (d.versus, d.attention, d.week)
 * - Scoreboard: brands x channels with medals and crowns (d.versus.channels)
 * - CompetitorEdges: one visual card per competitor (d.versus.edges)
 * - OutlierStrip: this week's outlier posts across competitors (d.week)
 * - KeywordTeaser: branded search demand per brand (d.kw)
 * Each returns null when its data is empty.
 */
import type { CSSProperties } from "react";
import type { Dashboard, VersusCell, VersusChannel, WeekPostView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { YouTag } from "../kit";
import {
  BAD,
  BAD_BG,
  BORDER,
  BrandLogo,
  Button,
  Card,
  DarkPanel,
  GOOD,
  GOOD_BG,
  HERO,
  HERO_CLASS,
  INK,
  LABEL,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  R,
  SECTION,
  SP,
  SectionHead,
  T,
  useTheme,
} from "../ui";

type Go = ScreenProps["go"];

const MEDAL: Record<number, { bg: string; fg: string }> = {
  1: { bg: "#E8B931", fg: INK },
  2: { bg: "#C9CDD2", fg: INK },
  3: { bg: "#C98A5B", fg: INK },
};

const CSS = `
.si-vs-hero{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:32px;align-items:stretch}
.si-vs-edges{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(250px,100%),1fr));gap:16px}
.si-vs-strip{display:flex;gap:12px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x proximity}
.si-vs-strip>*{scroll-snap-align:start}
.si-vs-row{cursor:pointer}
.si-vs-row:hover td{background:#FAFAF7}
.si-vs-row:hover td.si-vs-me{background:var(--si-vs-me-hover)}
.si-vs-row:focus-visible{outline:2px solid #FF6428;outline-offset:-2px}
.si-vs-kw{display:grid;grid-template-columns:minmax(0,0.8fr) minmax(0,1.4fr);gap:24px;align-items:center}
.si-vs-table{min-width:720px}
@media (max-width:640px){.si-vs-table{min-width:0}.si-vs-val,.si-vs-bname{display:none !important}.si-vs-table th[scope=row]{min-width:0 !important;padding:8px !important;max-width:120px}.si-vs-table td,.si-vs-table thead th{padding:8px 2px !important}.si-vs-arrow{display:none}}
@media (max-width:560px){.si-vs-kwrow{grid-template-columns:minmax(0,1fr) auto 56px !important;row-gap:4px !important}.si-vs-kwbar{grid-column:1 / -1;order:9}}
@media (max-width:640px){.si-vs-edges{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;margin:0 -16px;padding:0 16px 6px;scroll-padding-inline:16px}.si-vs-edges>*{flex:0 0 84%;scroll-snap-align:start}.si-vs-edgeimg{aspect-ratio:16 / 10 !important}}
@media (max-width:900px){.si-vs-hero{grid-template-columns:minmax(0,1fr)}.si-vs-kw{grid-template-columns:minmax(0,1fr)}}
`;

export function VersusStyles() {
  return <style>{CSS}</style>;
}

function Arrow({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function Crown({ size = 16 }: { size?: number }) {
  return (
    <svg aria-label="Winner" role="img" width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
      <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" fill="#E8B931" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Small ▲ / ▼ chip for a week-on-week label ("+16%", "-34%", "50.5x", "new"). */
function Wow({ label, dark, prefix }: { label: string; dark?: boolean; prefix?: string }) {
  if (!label || label === "n/a") return null;
  const down = label.startsWith("-");
  const flat = label === "0%";
  const up = !down && !flat;
  const color = flat ? (dark ? MUTED_ON_DARK : MUTED) : up ? (dark ? "#7CE08A" : GOOD) : dark ? "#FF9C8F" : BAD;
  return (
    <span style={{ ...T.meta, fontWeight: 700, color, whiteSpace: "nowrap", ...NUM }}>
      {prefix ? <span style={{ fontWeight: 600, color: dark ? MUTED_ON_DARK : MUTED }}>{prefix} </span> : null}
      {flat ? "■" : up ? "▲" : "▼"} {label.replace(/^[+-]/, "")}
    </span>
  );
}

function Img({ src, alt, style }: { src: string | null; alt: string; style?: CSSProperties }) {
  if (!src) return <div aria-hidden="true" style={{ background: "#EDEBE6", ...style }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" style={{ display: "block", objectFit: "cover", objectPosition: "top", background: "#EDEBE6", ...style }} />;
}

// ---------------------------------------------------------------------------
// 1. Hero: this week's winner and the attention race
// ---------------------------------------------------------------------------

export function VersusHero({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const v = d.versus;
  const a = d.attention;
  if (!v || v.empty) return null;
  const race = a && !a.empty ? [...a.blended].sort((x, y) => x.rank - y.rank || y.pct - x.pct) : [];
  const max = Math.max(1, ...race.map((r) => r.pct));
  const wk = d.week && !d.week.empty ? d.week : null;
  const wowOf = (brand: string) => wk?.brands.find((b) => b.brand === brand)?.wowLabel.eng ?? "";
  const hero = v.hero;
  const post = wk?.dominant?.post ?? null;
  return (
    <DarkPanel>
      <div className="si-vs-hero">
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xl, minWidth: 0 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
            <span style={{ alignSelf: "flex-start", padding: "4px 12px", borderRadius: R.pill, background: theme.primary, color: INK, ...T.meta, fontWeight: 700 }}>
              {wk ? `This week · ${wk.thisWeek.label}` : "You vs competitors"}
            </span>
            <h1 className={HERO_CLASS} style={{ ...HERO, textWrap: "balance" }}>
              {v.headline.title}
            </h1>
            <p style={{ margin: 0, ...T.body, color: "#D4D4D4", maxWidth: "56ch" }}>{v.headline.body}</p>
          </div>
          {race.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.s }} role="list" aria-label="Share of attention race">
              <div style={{ display: "flex", justifyContent: "space-between", gap: SP.m }}>
                <span style={{ ...LABEL, color: MUTED_ON_DARK }}>Share of attention, all channels</span>
                {wk ? <span style={{ ...LABEL, color: MUTED_ON_DARK }}>IG engagement vs last week</span> : null}
              </div>
              {race.map((r) => (
                <div
                  key={r.brand}
                  role="listitem"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "22px 32px minmax(0,1fr) auto",
                    alignItems: "center",
                    gap: SP.m,
                    padding: `${SP.s}px ${SP.m}px`,
                    borderRadius: R.m,
                    background: r.me ? "rgba(255,255,255,0.08)" : "transparent",
                    boxShadow: r.me ? `inset 0 0 0 1.5px ${theme.primary}` : undefined,
                  }}
                >
                  <span style={{ ...T.title, fontWeight: 700, color: r.rank === 1 ? "#E8B931" : MUTED_ON_DARK, ...NUM }}>{r.rank}</span>
                  {r.logo ? <BrandLogo src={r.logo} size={32} alt="" /> : <span />}
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                      <span style={{ ...T.body, fontWeight: 600, color: "#FFFFFF", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.short}</span>
                      {r.me ? <YouTag /> : null}
                      {r.rank === 1 ? <Crown size={16} /> : null}
                    </span>
                    <span style={{ height: 8, borderRadius: 4, background: "#2B2B2B", overflow: "hidden" }}>
                      <span style={{ display: "block", height: "100%", width: `${(r.pct / max) * 100}%`, borderRadius: 4, background: r.me ? theme.primary : r.rank === 1 ? "#FFFFFF" : "#8F8F8F" }} />
                    </span>
                  </div>
                  <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", minWidth: 64 }}>
                    <span style={{ ...T.title, fontWeight: 700, color: "#FFFFFF", ...NUM }}>{r.label}</span>
                    <Wow label={wowOf(r.brand)} dark prefix="IG" />
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {hero ? (
          <button
            type="button"
            onClick={() => go(hero.screen, { brand: hero.brand })}
            className="si-card"
            aria-label={`${hero.title}: open ${hero.screen === "content" ? "this week's content" : "the comparison"}`}
            style={{
              all: "unset",
              cursor: "pointer",
              boxSizing: "border-box",
              position: "relative",
              borderRadius: R.l,
              overflow: "hidden",
              minHeight: 340,
              background: "#1A1A1A",
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
            }}
          >
            <Img src={hero.img} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(11,10,11,0) 35%, rgba(11,10,11,0.92) 100%)" }} />
            <span style={{ position: "absolute", top: SP.m, left: SP.m, display: "inline-flex", alignItems: "center", gap: SP.s, padding: "4px 10px 4px 4px", borderRadius: R.pill, background: "rgba(11,10,11,0.75)", color: "#FFFFFF", ...T.meta, fontWeight: 700 }}>
              {hero.logo ? <BrandLogo src={hero.logo} size={22} /> : null}
              {hero.short}
              <Crown size={14} />
            </span>
            {post?.multipleLabel && post.multipleLabel !== "n/a" ? (
              <span style={{ position: "absolute", top: SP.m, right: SP.m, padding: "4px 10px", borderRadius: R.pill, background: "#E8B931", color: INK, ...T.meta, fontWeight: 700 }}>{post.multipleLabel}</span>
            ) : null}
            <span style={{ position: "relative", padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs, color: "#FFFFFF" }}>
              <span style={{ ...LABEL, color: "#D4D4D4" }}>{wk ? "Winner of the week" : "Attention leader"}</span>
              <span style={{ fontSize: 32, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.02em", ...NUM }}>{post?.metricLabel || hero.stat.v}</span>
              <span style={{ ...T.small, color: "#D4D4D4" }}>{post ? `${post.formatLabel} · ${post.dayLabel} · ${hero.stat.v} ${hero.stat.l.toLowerCase()}` : hero.stat.l}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: SP.xs, ...T.small, fontWeight: 700, color: theme.primary, marginTop: SP.xs }}>
                See what worked <Arrow />
              </span>
            </span>
          </button>
        ) : null}
      </div>
    </DarkPanel>
  );
}

// ---------------------------------------------------------------------------
// 2. Channel scoreboard
// ---------------------------------------------------------------------------

function Medal({ c }: { c: VersusCell }) {
  if (c.rank == null) return <span style={{ ...T.meta, color: MUTED }}>–</span>;
  const m = MEDAL[c.rank];
  return (
    <span
      aria-label={`Rank ${c.rank}`}
      style={{
        width: 28,
        height: 28,
        borderRadius: "50%",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: m?.bg ?? "#F2F2F2",
        color: m?.fg ?? MUTED,
        border: m ? "none" : `1px solid ${BORDER}`,
        ...T.meta,
        fontWeight: 700,
        flex: "none",
        ...NUM,
      }}
    >
      {c.rank}
    </span>
  );
}

export function Scoreboard({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const v = d.versus;
  if (!v || v.empty) return null;
  const rows = v.channels.filter((c) => !c.empty);
  const order = v.overall.length ? v.overall : rows[0]?.cells.map((c, i) => ({ ...c, rank: i + 1, wins: 0, avgRank: null })) ?? [];
  const tint = `${theme.primary}26`;
  const cellOf = (ch: VersusChannel, brand: string) => ch.cells.find((c) => c.brand === brand)!;
  const meStyle = (me: boolean): CSSProperties => (me ? { background: tint } : {});
  return (
    <section style={SECTION} aria-labelledby="si-vs-board">
      <SectionHead
        title={<span id="si-vs-board">Channel scoreboard</span>}
        sub={`You are #1 on ${v.record.wins} of ${v.record.channels}. Click a row for the detail.`}
      />
      <Card pad={0} style={{ overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table className="si-vs-table" style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, ...T.small }}>
            <thead>
              <tr>
                <th scope="col" style={{ position: "sticky", left: 0, zIndex: 2, background: "#FFFFFF", textAlign: "left", padding: SP.m, ...LABEL, minWidth: 150 }}>
                  Channel
                </th>
                {order.map((b) => (
                  <th key={b.brand} scope="col" className={b.me ? "si-vs-me" : undefined} style={{ padding: `${SP.m}px ${SP.s}px`, textAlign: "center", verticalAlign: "bottom", ...meStyle(b.me) }}>
                    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: SP.xs }}>
                      {b.logo ? <BrandLogo src={b.logo} size={32} /> : null}
                      <span className="si-vs-bname" style={{ ...T.meta, fontWeight: 700, color: INK, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {b.short}
                      </span>
                      {b.me ? <YouTag /> : <span style={{ ...T.meta, color: MUTED }}>&nbsp;</span>}
                    </span>
                  </th>
                ))}
                <th aria-label="Open" className="si-vs-arrow" style={{ width: 36 }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((ch) => (
                <tr
                  key={ch.k}
                  className="si-vs-row"
                  tabIndex={0}
                  onClick={() => go(ch.screen)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      go(ch.screen);
                    }
                  }}
                  aria-label={`${ch.label}: ${ch.winner} leads. Open detail`}
                  style={{ ["--si-vs-me-hover" as string]: `${theme.primary}40` } as CSSProperties}
                >
                  <th scope="row" style={{ position: "sticky", left: 0, zIndex: 1, background: "#FFFFFF", textAlign: "left", padding: SP.m, borderTop: `1px solid ${BORDER}`, fontWeight: 400 }}>
                    <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ ...T.small, fontWeight: 700, color: INK }}>{ch.label}</span>
                      <span style={{ ...T.meta, color: ch.clientRank === 1 ? GOOD : BAD, fontWeight: 600 }}>{ch.gapLabel}</span>
                    </span>
                  </th>
                  {order.map((b) => {
                    const c = cellOf(ch, b.brand);
                    return (
                      <td key={b.brand} className={b.me ? "si-vs-me" : undefined} style={{ padding: `${SP.s}px`, borderTop: `1px solid ${BORDER}`, textAlign: "center", ...meStyle(b.me) }} title={`${c.brand}: ${c.label}`}>
                        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <Medal c={c} />
                            {c.winner ? <span className="si-vs-val" style={{ display: "inline-flex" }}><Crown size={16} /></span> : null}
                          </span>
                          <span className="si-vs-val" style={{ ...T.meta, color: c.winner ? INK : MUTED, fontWeight: c.winner ? 700 : 500, whiteSpace: "nowrap", ...NUM }}>{c.label}</span>
                        </span>
                      </td>
                    );
                  })}
                  <td className="si-vs-arrow" style={{ borderTop: `1px solid ${BORDER}`, color: MUTED, textAlign: "center" }}>
                    <Arrow />
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" style={{ position: "sticky", left: 0, zIndex: 1, background: "#FAFAF7", textAlign: "left", padding: SP.m, borderTop: `2px solid ${INK}`, ...T.small, fontWeight: 700 }}>
                  Channels won
                </th>
                {order.map((b) => {
                  const o = v.overall.find((x) => x.brand === b.brand);
                  return (
                    <td key={b.brand} style={{ padding: SP.m, borderTop: `2px solid ${INK}`, textAlign: "center", background: b.me ? tint : "#FAFAF7" }}>
                      <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{o?.wins ?? 0}</span>
                      <span className="si-vs-val" style={{ ...T.meta, color: MUTED }}> / {v.record.channels}</span>
                    </td>
                  );
                })}
                <td className="si-vs-arrow" style={{ borderTop: `2px solid ${INK}`, background: "#FAFAF7" }} />
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <details style={{ ...T.meta, color: MUTED }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>How each channel is compared</summary>
        <ul style={{ margin: `${SP.s}px 0 0`, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: 2 }}>
          {rows.map((c) => (
            <li key={c.k}>
              <b>{c.label}</b> ({c.source === "estimate" ? "estimate" : "measured"}): {c.basis}
            </li>
          ))}
          {v.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. What competitors do better
// ---------------------------------------------------------------------------

export function CompetitorEdges({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const v = d.versus;
  if (!v || v.empty || !v.edges.length) return null;
  const KIND: Record<string, string> = { post: "Their best post", ad: "Their ad", site: "Their site", none: "" };
  return (
    <section style={SECTION} aria-labelledby="si-vs-edges">
      <SectionHead title={<span id="si-vs-edges">What competitors are doing better</span>} sub="Each rival's biggest edge over you, with the proof and the move." />
      <div className="si-vs-edges">
        {v.edges.map((e) => (
          <Card key={e.brand} as="article" pad={0} style={{ overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div className="si-vs-edgeimg" style={{ position: "relative", aspectRatio: "4 / 3", background: "#EDEBE6" }}>
              <Img src={e.img} alt={e.text ? `${e.short}: ${e.text.slice(0, 80)}` : `${e.short} ${KIND[e.imgKind] ?? ""}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
              <span style={{ position: "absolute", top: SP.s, left: SP.s, display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 3px", borderRadius: R.pill, background: "rgba(255,255,255,0.94)", ...T.meta, fontWeight: 700, color: INK }}>
                {e.logo ? <BrandLogo src={e.logo} size={22} /> : null}
                {e.short}
              </span>
              {KIND[e.imgKind] ? (
                <span style={{ position: "absolute", bottom: SP.s, left: SP.s, padding: "2px 8px", borderRadius: R.pill, background: "rgba(11,10,11,0.78)", color: "#FFFFFF", ...T.meta, fontWeight: 600 }}>{KIND[e.imgKind]}</span>
              ) : null}
            </div>
            <div style={{ padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m, flex: 1 }}>
              <h3 style={{ ...T.title, margin: 0, textWrap: "balance" }}>{e.title}</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: SP.s }}>
                <div style={{ background: "#F6F5F2", borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, minWidth: 0 }}>
                  <span style={{ ...LABEL, display: "block" }}>{e.short}</span>
                  <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{e.proof.them}</span>
                </div>
                <div style={{ background: `${theme.primary}33`, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, minWidth: 0 }}>
                  <span style={{ ...LABEL, display: "block", color: INK }}>You</span>
                  <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{e.proof.us}</span>
                </div>
              </div>
              <span style={{ ...T.meta, color: MUTED, marginTop: -6 }}>{e.proof.label}</span>
              <p style={{ margin: 0, ...T.small, color: INK }}>
                <b>Do: </b>
                {e.do}
              </p>
              <span style={{ flex: 1 }} />
              <Button light onClick={() => go(e.screen, e.screen === "comp" ? { compBrand: e.brand } : { brand: e.brand })} style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }} ariaLabel={`${e.screenLabel}: ${e.short}`}>
                {e.screenLabel} <Arrow />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. This week's outliers across competitors
// ---------------------------------------------------------------------------

export function OutlierStrip({ d, go }: { d: Dashboard; go: Go }) {
  const wk = d.week;
  if (!wk || wk.empty) return null;
  const seen = new Set<string>();
  const list: WeekPostView[] = [];
  for (const p of [...wk.outliers, ...[...wk.posts].sort((a, b) => b.eng - a.eng)]) {
    if (p.me || !p.img || seen.has(p.shortcode)) continue;
    seen.add(p.shortcode);
    list.push(p);
    if (list.length >= 8) break;
  }
  if (!list.length) return null;
  return (
    <section style={SECTION} aria-labelledby="si-vs-out">
      <SectionHead title={<span id="si-vs-out">Competitor outliers this week</span>} sub={`${wk.thisWeek.label}: top competitor posts. Badge = engagement vs that brand's median. Collabs are marked.`}>
        <Button light onClick={() => go("content")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          All posts this week <Arrow />
        </Button>
      </SectionHead>
      <div className="si-vs-strip" role="list">
        {list.map((p) => {
          const big = p.multiple != null && p.multiple >= 2;
          return (
            <button
              key={p.shortcode}
              type="button"
              role="listitem"
              className="si-card"
              onClick={() => go("content", { brand: p.brand })}
              aria-label={`${p.short} ${p.formatLabel}, ${p.metricLabel}, ${p.multipleLabel}`}
              style={{ all: "unset", cursor: "pointer", boxSizing: "border-box", flex: "0 0 184px", borderRadius: R.m, overflow: "hidden", background: "#FFFFFF", border: `1px solid ${BORDER}`, display: "flex", flexDirection: "column" }}
            >
              <span style={{ position: "relative", display: "block", aspectRatio: "4 / 5" }}>
                <Img src={p.img} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
                {p.multipleLabel && p.multipleLabel !== "n/a" ? (
                  <span style={{ position: "absolute", top: 8, left: 8, padding: "2px 8px", borderRadius: R.pill, background: big ? "#E8B931" : "rgba(11,10,11,0.8)", color: big ? INK : "#FFFFFF", ...T.meta, fontWeight: 700 }}>
                    {p.multipleLabel.replace(" median", "")} median
                  </span>
                ) : null}
                {p.collab ? (
                  <span style={{ position: "absolute", top: 8, right: 8, padding: "2px 8px", borderRadius: R.pill, background: "rgba(255,255,255,0.94)", color: INK, ...T.meta, fontWeight: 600 }}>Collab</span>
                ) : null}
              </span>
              <span style={{ padding: `${SP.s}px ${SP.m}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  {p.logo ? <BrandLogo src={p.logo} size={18} /> : null}
                  <span style={{ ...T.meta, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.short}</span>
                </span>
                <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{p.metricLabel}</span>
                <span style={{ ...T.meta, color: MUTED }}>
                  {p.formatLabel} · {p.dayLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 6. Keyword demand teaser
// ---------------------------------------------------------------------------

export function KeywordTeaser({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const kw = d.kw;
  if (!kw || kw.empty || !kw.brandDemand.length) return null;
  const br = d.versus && !d.versus.empty ? d.versus.channels.find((c) => c.k === "branded" && !c.empty && c.gapLabel) : undefined;
  return (
    <section style={SECTION} aria-labelledby="si-vs-kw">
      <SectionHead title={<span id="si-vs-kw">Who people search for</span>} sub="Monthly Google searches for each brand's name and products.">
        <Button light onClick={() => go("seo")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          See keyword demand <Arrow />
        </Button>
      </SectionHead>
      <Card>
        <div className="si-vs-kw">
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={LABEL}>Category searches a month</span>
            <span style={{ fontSize: 44, lineHeight: "48px", fontWeight: 700, letterSpacing: "-0.03em", ...NUM }}>{kw.total.volumeLabel}</span>
            <span style={{ ...T.small, color: MUTED }}>
              Across {kw.total.keywords} category keywords on Google. Bars: searches for each brand by name.
            </span>
            {br ? (
              <span
                style={{
                  alignSelf: "flex-start",
                  marginTop: SP.s,
                  padding: "4px 10px",
                  borderRadius: R.pill,
                  background: br.clientRank === 1 ? GOOD_BG : BAD_BG,
                  color: br.clientRank === 1 ? GOOD : BAD,
                  ...T.small,
                  fontWeight: 700,
                }}
              >
                {br.clientRank === 1 ? "▲" : "▼"} {br.gapLabel} on brand searches
              </span>
            ) : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
            {kw.brandDemand.map((b) => (
              <div key={b.brand} className="si-vs-kwrow" style={{ display: "grid", gridTemplateColumns: "minmax(96px, 140px) minmax(0,1fr) 64px 56px", alignItems: "center", gap: SP.m }}>
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                  {b.logo ? <BrandLogo src={b.logo} size={22} /> : null}
                  <span style={{ ...T.small, fontWeight: b.me ? 700 : 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.short}</span>
                </span>
                <span className="si-vs-kwbar" style={{ height: 14, borderRadius: 7, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: b.w, borderRadius: 7, background: b.me ? theme.primary : b.rank === 1 ? INK : "#9AA5B1", boxShadow: b.me ? `inset 0 0 0 1.5px ${INK}` : undefined }} />
                </span>
                <span style={{ ...T.small, fontWeight: 700, textAlign: "right", ...NUM }}>{b.volumeLabel}</span>
                <span style={{ textAlign: "right" }}>
                  <Wow label={b.yoyLabel} />
                </span>
              </div>
            ))}
            <span style={{ ...T.meta, color: MUTED }}>▲▼ = change vs a year ago. {kw.source}</span>
          </div>
        </div>
      </Card>
    </section>
  );
}

/** Kept for compatibility: hero, scoreboard and edges in one block. */
export default function VersusOverview({ d, go }: Pick<ScreenProps, "d" | "go">) {
  const v = d.versus;
  if (!v || v.empty) return null;
  return (
    <>
      <VersusStyles />
      <VersusHero d={d} go={go} />
      <Scoreboard d={d} go={go} />
      <CompetitorEdges d={d} go={go} />
    </>
  );
}

