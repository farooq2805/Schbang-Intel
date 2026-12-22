"use client";

/**
 * Boardroom Overview pieces, all read from d.board (lib/insights/board.ts):
 * - AnswerHero: the one-line answer (SCR) + 4 proof chips
 * - MarketShare: Share of Search (bars + 12-month lines), Share of Voice vs
 *   Share of Search (paired bars per brand, sorted by the gap), Share of AI
 *   answers, Share of Shelf
 * - DemandCapture: category demand vs the client's estimated reach + missed keywords
 * - OutExecution: where rivals beat the client, with the picture and the proof
 * - Moves: impact x effort matrix + move cards (team and impact; no CTA button)
 * - KpiStrip: what we'll track weekly, client vs leader
 * Each returns null when its data is empty.
 */
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { BoardFact, BoardView, Dashboard, Move, ProxyCell, ShareProxy, SovVsSos } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { MoveCard, YouTag, askHref } from "../kit";
import { IconTile, SectionIcon, type SectionIconName } from "../icons";
import { BAD, BORDER, BrandLogo, Button, Card, DarkPanel, GOOD, GOOD_BG, HERO, HERO_CLASS, INK, LABEL, MUTED, MUTED_ON_DARK, NUM, R, SECTION, SP, SectionHead, T, useTheme } from "../ui";

type Go = ScreenProps["go"];

const CSS = `
.si-bd-g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.si-bd-chips{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.si-bd-scr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.si-bd-dem{display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);gap:24px;align-items:start}
.si-bd-oe{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:16px}
.si-bd-moves{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:stretch}
.si-bd-mlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(310px,100%),1fr));gap:12px}
.si-bd-mrow{all:unset;box-sizing:border-box;width:100%;cursor:pointer;display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px 12px;border-radius:12px;min-height:44px}
.si-bd-mrow:hover{background:#F6F5F2}
.si-bd-mrow:focus-visible{outline:2px solid #FF6428}
.si-bd-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:32px}
.si-bd-kpirow{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr);gap:6px;padding:12px 0;border-top:1px solid #ECECEC}
.si-bd-kpirow:hover .si-bd-kpil{text-decoration:underline}
.si-bd-kpi>.si-bd-kpirow:nth-child(-n+2){border-top:none}
.si-bd-fc{display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:12px;align-items:stretch}
@media (max-width:1180px){.si-bd-fc.n4{grid-template-columns:repeat(2,minmax(0,1fr))}.si-bd-fc.n5{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:820px){.si-bd-fc.si-bd-fc{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:520px){.si-bd-fc.si-bd-fc{grid-template-columns:minmax(0,1fr)}}
.si-bd-dot{cursor:pointer;transition:transform .15s ease-out}
.si-bd-dot:hover,.si-bd-dot:focus-visible{transform:scale(1.15)}
.si-bd-dot:focus-visible{outline:2px solid #FF6428;outline-offset:2px}
.si-bd-move.on{box-shadow:0 0 0 2px #0B0A0B}
@media (max-width:1100px){.si-bd-moves{grid-template-columns:minmax(0,1fr)}.si-bd-chips{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){.si-bd-g2,.si-bd-dem,.si-bd-scr,.si-bd-kpi{grid-template-columns:minmax(0,1fr)}.si-bd-kpi>.si-bd-kpirow:nth-child(2){border-top:1px solid #ECECEC}}
@media (prefers-reduced-motion:reduce){.si-bd-dot{transition:none}.si-bd-dot:hover,.si-bd-dot:focus-visible{transform:none}}
@media (max-width:640px){.si-bd-mtime{display:none !important}.si-bd-oe{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;margin:0 -16px;padding:0 16px 6px;scroll-padding-inline:16px}.si-bd-oe>*{flex:0 0 84%;scroll-snap-align:start}}
`;

export function BoardStyles() {
  return <style>{CSS}</style>;
}

function Img({ src, alt, style }: { src: string | null; alt: string; style?: CSSProperties }) {
  if (!src) return <div aria-hidden="true" style={{ background: "#EDEBE6", ...style }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" width={640} height={400} style={{ display: "block", objectFit: "cover", objectPosition: "top", background: "#EDEBE6", ...style }} />;
}

const ordinal = (n: number) => `#${n}`;

/** Caveat chip (estimate, sample, counts): outlined and muted, so a caveat never looks like a status. */
const caveat: CSSProperties = { display: "inline-flex", alignItems: "center", padding: "1px 8px", borderRadius: R.pill, border: "1px solid #DADADA", color: MUTED, ...T.meta, fontWeight: 600, whiteSpace: "nowrap" };

function EstTag({ children = "Estimate" }: { children?: ReactNode }) {
  return <span style={caveat}>{children}</span>;
}

/** Cross-tab jump as a plain text link: the verb says where it goes, so no arrow. */
function LinkBtn({ onClick, children, label }: { onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button type="button" className="si-textlink" onClick={onClick} aria-label={label} style={{ alignSelf: "flex-start" }}>
      {children}
    </button>
  );
}

const usable = (b: BoardView | undefined): b is BoardView => !!b && !b.empty;

/** A section title with its icon tile (the tile is decorative; the words carry the meaning). */
function HeadT({ id, icon, children }: { id: string; icon: SectionIconName; children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
      <IconTile name={icon} size={28} />
      <span id={id}>{children}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// 1. The answer
// ---------------------------------------------------------------------------

interface ChipRow {
  k: string;
  label: string;
  v: string;
  share: number;
  rank: number | null;
  n: number;
  lead: string;
  anchor: string;
  /** The best rival on this proxy (the leader, or the next best when you lead). */
  rival: { short: string; share: number; label: string; color: string } | null;
}

function chipRows(b: BoardView): ChipRow[] {
  const m = b.marketShare;
  const me = m.sovVsSos.find((s) => s.me);
  const sovRank = me ? m.sovVsSos.filter((s) => s.sov > me.sov).length + 1 : null;
  const rows: ChipRow[] = [];
  const push = (p: ShareProxy, label: string, anchor: string) => {
    if (p.empty) return;
    const c = p.cells.find((x) => x.me);
    if (!c) return;
    const best = p.cells.filter((x) => !x.me).sort((x, y) => y.share - x.share)[0];
    rows.push({
      k: p.k,
      label,
      v: c.label,
      share: c.share,
      rank: c.rank,
      n: p.cells.length,
      lead: c.rank === 1 ? (best ? `Next best: ${best.short} ${best.label}` : "You lead") : `${best?.short ?? p.leader} leads with ${best?.label ?? ""}`,
      anchor,
      rival: best ? { short: best.short, share: best.share, label: best.label, color: best.color } : null,
    });
  };
  push(m.shareOfSearch, "Share of search", "si-bd-sos");
  if (me && sovRank) {
    const best = m.sovVsSos.filter((x) => !x.me).sort((x, y) => y.sov - x.sov)[0];
    rows.push({
      k: "voice",
      label: "Share of voice (counts)",
      v: `${me.sov}%`,
      share: me.sov,
      rank: sovRank,
      n: m.sovVsSos.length,
      lead: sovRank === 1 ? (best ? `Next best: ${best.short} ${best.sov}%` : "You lead") : `${best?.short ?? ""} leads with ${best?.sov ?? 0}%`,
      anchor: "si-bd-sov",
      rival: best ? { short: best.short, share: best.sov, label: `${best.sov}%`, color: best.color } : null,
    });
  }
  push(m.shareOfAI, "Share of AI mentions", "si-bd-ai");
  push(m.shareOfShelf, "Share of shelf", "si-bd-shelf");
  return rows;
}

/** You against the best rival on one proxy: two thin bars on a shared 0-max scale. The only animated element in the product. */
function VsBars({ c }: { c: ChipRow }) {
  const theme = useTheme();
  const max = Math.max(1, c.share, c.rival?.share ?? 0);
  const bar = (w: number, color: string, ring: boolean) => (
    <span style={{ display: "block", height: 8, borderRadius: 4, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
      <span className="si-grow" style={{ display: "block", height: "100%", width: `${(w / max) * 100}%`, minWidth: w > 0 ? 3 : 0, borderRadius: 4, background: color, boxShadow: ring ? "inset 0 0 0 1px rgba(255,255,255,0.35)" : undefined }} />
    </span>
  );
  return (
    <span aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 4 }}>
      {bar(c.share, theme.primary, false)}
      {c.rival ? bar(c.rival.share, c.rival.color, true) : null}
    </span>
  );
}

export function AnswerHero({ d }: { d: Dashboard }) {
  const b = d.board;
  if (!usable(b)) return null;
  const a = b.answer;
  const chips = chipRows(b);
  const scr = [
    { k: "Where you stand", t: a.situation },
    { k: "The problem", t: a.complication },
    { k: "What to do first", t: a.resolution },
  ].filter((x) => x.t);
  return (
    <DarkPanel>
      <h1 className={HERO_CLASS} style={{ ...HERO, textWrap: "balance", maxWidth: "28ch" }}>
        {a.line}
      </h1>
      {chips.length ? (
        <div className="si-bd-chips">
          {chips.map((c) => {
            const good = c.rank === 1;
            const bad = c.rank != null && c.rank > Math.ceil(c.n / 2);
            return (
              <a
                key={c.k}
                href={`#${c.anchor}`}
                aria-label={`${c.label}: you ${c.v}, rank ${c.rank} of ${c.n}. ${c.lead}.`}
                style={{ display: "flex", flexDirection: "column", gap: SP.s, padding: `${SP.m}px 0 0`, borderTop: "1px solid #2B2B2B", color: "#FFFFFF", textDecoration: "none", minWidth: 0 }}
              >
                <span style={{ ...LABEL, color: MUTED_ON_DARK }}>{c.label}</span>
                <span style={{ display: "flex", alignItems: "baseline", gap: SP.s, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 36, lineHeight: "40px", fontWeight: 700, letterSpacing: "-0.02em", ...NUM }}>{c.v}</span>
                  {c.rank ? (
                    <span style={{ ...T.meta, fontWeight: 700, color: good ? "#9BE7A8" : bad ? "#FFB4A8" : "#E5E5E5", ...NUM }}>
                      {ordinal(c.rank)} of {c.n}
                    </span>
                  ) : null}
                </span>
                <VsBars c={c} />
                <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{c.lead}</span>
              </a>
            );
          })}
        </div>
      ) : null}
      {scr.length ? (
        <div className="si-bd-scr">
          {scr.map((x) => (
            <div key={x.k} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ ...LABEL, color: MUTED_ON_DARK }}>{x.k}</span>
              <span style={{ ...T.small, color: "#E5E5E5" }}>{x.t}</span>
            </div>
          ))}
        </div>
      ) : null}
      {b.moves.length ? (
        <a href="#si-bd-mv" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6, minHeight: 32, ...T.small, fontWeight: 600, color: "#FFFFFF", textUnderlineOffset: 4 }}>
          <SectionIcon name="move" size={16} />
          See the {b.moves.length} moves
        </a>
      ) : null}
    </DarkPanel>
  );
}

// ---------------------------------------------------------------------------
// 2. Market share, as the board sees it
// ---------------------------------------------------------------------------

function ShareBars({ cells, fillFor }: { cells: ProxyCell[]; fillFor: (c: ProxyCell) => string }) {
  const sorted = [...cells].sort((a, b) => a.rank - b.rank || b.share - a.share);
  return (
    <div role="list" style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      {sorted.map((c) => (
        <div key={c.brand} role="listitem" style={{ display: "grid", gridTemplateColumns: "22px minmax(84px, 120px) minmax(0,1fr) 44px", alignItems: "center", gap: SP.s }}>
          {c.logo ? <BrandLogo src={c.logo} size={22} /> : <span />}
          <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span style={{ ...T.small, fontWeight: c.me ? 700 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.short}</span>
            {c.me ? <YouTag /> : null}
          </span>
          <span style={{ height: 14, borderRadius: 7, background: "#F2F2F2", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: c.w, minWidth: c.share > 0 ? 3 : 0, borderRadius: 7, background: fillFor(c), boxShadow: c.me ? `inset 0 0 0 1px ${INK}` : undefined }} />
          </span>
          <span style={{ ...T.small, fontWeight: 700, textAlign: "right", ...NUM }}>{c.label}</span>
        </div>
      ))}
    </div>
  );
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[Number(m) - 1] ?? m} ${y.slice(2)}`;
}

function TrendLines({ b }: { b: BoardView }) {
  const theme = useTheme();
  const t = b.marketShare.sosTrend;
  if (t.months.length < 2) return null;
  const W = 440;
  const H = 170;
  const pad = { l: 34, r: 124, t: 10, b: 22 };
  const max = Math.max(10, ...t.series.flatMap((s) => s.values));
  const top = Math.ceil(max / 10) * 10;
  const x = (i: number) => pad.l + (i / (t.months.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const order = [...t.series].sort((a, c) => Number(a.me) - Number(c.me)); // client drawn last (on top)
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  // de-overlap end labels
  const ends = t.series.map((s) => ({ s, y: y(s.values[s.values.length - 1] ?? 0) })).sort((a, c) => a.y - c.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Share of Search per month, ${monthLabel(t.months[0])} to ${monthLabel(t.months[t.months.length - 1])}`} style={{ display: "block" }}>
      {[0, top / 2, top].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#EEEEEE" />
          <text x={pad.l - 6} y={y(g) + 4} textAnchor="end" fontSize="12" fill={MUTED}>
            {g}%
          </text>
        </g>
      ))}
      <text x={pad.l} y={H - 4} fontSize="12" fill={MUTED}>
        {monthLabel(t.months[0])}
      </text>
      <text x={W - pad.r} y={H - 4} fontSize="12" fill={MUTED} textAnchor="end">
        {monthLabel(t.months[t.months.length - 1])}
      </text>
      {order.map((s) =>
        s.me ? (
          <g key={s.brand}>
            <path d={path(s.values)} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
            <path d={path(s.values)} fill="none" stroke={theme.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ) : (
          <path key={s.brand} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={1.75} strokeOpacity={0.85} strokeLinejoin="round" />
        ),
      )}
      {ends.map(({ s, y: ly }) => (
        <text key={s.brand} x={W - pad.r + 6} y={ly + 4} fontSize="12" fontWeight={s.me ? 700 : 500} fill={s.me ? INK : MUTED}>
          {s.short} {s.values[s.values.length - 1]}%
        </text>
      ))}
    </svg>
  );
}

/** Gap (voice minus search, pts) at or beyond which a brand reads as ahead of or behind its demand. */
const GAP_BAND = 5;

function voiceVerdict(excess: number): { word: string; fg: string; bg: string } {
  if (excess >= GAP_BAND) return { word: "Voice ahead of demand", fg: GOOD, bg: GOOD_BG };
  if (excess <= -GAP_BAND) return { word: "Voice behind demand", fg: BAD, bg: "#FDECEC" };
  return { word: "Balanced", fg: INK, bg: "#F2F1ED" };
}

const VOICE_C = INK;
const SEARCH_C = "#B9B3A8";

/**
 * Share of voice against share of search, one row per brand: two aligned bars
 * on one 0-max scale, the gap as a chip and a plain verdict. Sorted by the gap,
 * so the brand putting out the most voice for its demand sits on top.
 */
function VoiceVsSearch({ rows }: { rows: SovVsSos[] }) {
  const theme = useTheme();
  const max = Math.max(1, ...rows.flatMap((r) => [r.sov, r.sos]));
  const sorted = [...rows].sort((a, b) => b.excess - a.excess);
  const bar = (v: number, color: string, label: string) => (
    <span style={{ display: "grid", gridTemplateColumns: "52px minmax(0,1fr) 40px", alignItems: "center", gap: SP.s }}>
      <span style={{ ...T.meta, color: MUTED }}>{label}</span>
      <span style={{ height: 10, borderRadius: 5, background: "#F2F2F2", overflow: "hidden" }}>
        <span style={{ display: "block", height: "100%", width: `${(v / max) * 100}%`, minWidth: v > 0 ? 3 : 0, borderRadius: 5, background: color }} />
      </span>
      <span style={{ ...T.small, fontWeight: 700, textAlign: "right", ...NUM }}>{v}%</span>
    </span>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      <div aria-hidden="true" style={{ display: "flex", gap: SP.l, flexWrap: "wrap", ...T.meta, color: MUTED }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: SEARCH_C }} />
          Search: share of brand searches (demand)
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: VOICE_C }} />
          Voice: share of ads + posts counted
        </span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.xs }}>
        {sorted.map((r) => {
          const vd = voiceVerdict(r.excess);
          return (
            <li
              key={r.brand}
              aria-label={`${r.short}: search ${r.sos}%, voice ${r.sov}%, gap ${r.excessLabel}. ${vd.word}.`}
              style={{ display: "flex", flexDirection: "column", gap: 6, padding: `${SP.s}px ${SP.m}px`, borderRadius: R.s, background: r.me ? `${theme.primary}1F` : undefined, boxShadow: r.me ? `inset 0 0 0 1px ${theme.primary}66` : `inset 0 -1px 0 ${BORDER}` }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
                {r.logo ? <BrandLogo src={r.logo} size={22} /> : null}
                <span style={{ ...T.small, fontWeight: 700 }}>{r.short}</span>
                {r.me ? <YouTag /> : null}
                <span style={{ flex: 1 }} />
                <span style={{ padding: "1px 8px", borderRadius: R.pill, background: vd.bg, color: vd.fg, ...T.meta, fontWeight: 700, ...NUM, whiteSpace: "nowrap" }}>{r.excessLabel}</span>
                <span style={{ ...T.meta, fontWeight: 600, color: vd.fg, whiteSpace: "nowrap" }}>{vd.word}</span>
              </span>
              <span aria-hidden="true" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {bar(r.sos, SEARCH_C, "Search")}
                {bar(r.sov, VOICE_C, "Voice")}
              </span>
            </li>
          );
        })}
      </ul>
      <span style={{ ...T.meta, color: MUTED }}>
        Gap = voice minus search, in points. Within {GAP_BAND} pts either way reads as balanced.
      </span>
    </div>
  );
}

function ShareCard({ id, icon, title, tag, sowhat, children, foot, link }: { id: string; icon?: SectionIconName; title: string; tag?: ReactNode; sowhat: string; children: ReactNode; foot?: string; link?: ReactNode }) {
  return (
    <Card as="article" style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0, scrollMarginTop: 80 }}>
      <div id={id} style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
          {icon ? <IconTile name={icon} size={28} /> : null}
          <h3 style={{ ...T.title, margin: 0 }}>{title}</h3>
          {tag}
        </div>
        <p style={{ margin: 0, ...T.body, fontWeight: 600, color: INK, textWrap: "balance" }}>{sowhat}</p>
      </div>
      {children}
      <span style={{ flex: 1 }} />
      {foot ? <span style={{ ...T.meta, color: MUTED }}>{foot}</span> : null}
      {link}
    </Card>
  );
}

function soWhatProxy(p: ShareProxy, noun: string): string {
  const me = p.cells.find((c) => c.me);
  if (!me) return "";
  if (me.rank === 1) {
    const second = [...p.cells].filter((c) => !c.me).sort((a, b) => b.share - a.share)[0];
    return `You lead ${noun} with ${me.label}${second ? `, ${me.share - second.share} pts ahead of ${second.short}` : ""}.`;
  }
  const lead = p.cells.find((c) => c.short === p.leader);
  return `${p.leader} leads ${noun} with ${lead?.label ?? ""}; you are #${me.rank} with ${me.label}.`;
}

export function MarketShare({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const b = d.board;
  if (!usable(b)) return null;
  const m = b.marketShare;
  const fill = (c: ProxyCell) => (c.me ? theme.primary : c.color);
  const t = m.sosTrend;
  const me = m.sovVsSos.find((s) => s.me);
  const buyer = m.sovVsSos.filter((s) => !s.me).sort((a, c) => c.excess - a.excess)[0];
  const sosSoWhat =
    soWhatProxy(m.shareOfSearch, "brand search") + (t.clientChange != null ? ` ${t.clientChange >= 0 ? "Up" : "Down"} ${Math.abs(t.clientChange)} pts in ${t.months.length} months.` : "");
  const sovSoWhat = me
    ? buyer && buyer.excess > 0
      ? me.excess <= -GAP_BAND
        ? `You hold ${me.sos}% of brand searches but only ${me.sov}% of the voice. ${buyer.short} puts out the most voice for its demand (${buyer.excessLabel}).`
        : `${buyer.short} puts out the most voice for its demand (${buyer.excessLabel}); your gap is ${me.excessLabel}.`
      : `Your gap between voice and search is ${me.excessLabel}.`
    : "";
  const others = m.shareOfShelf.empty ? 0 : Math.max(0, 100 - m.shareOfShelf.cells.reduce((a, c) => a + c.share, 0));
  return (
    <section style={SECTION} aria-labelledby="si-bd-ms">
      <SectionHead title={<HeadT id="si-bd-ms" icon="chart">Market share, as the board sees it</HeadT>} sub="Public proxies, not sales: what people search, what brands put out, what AI names, what the shelf shows." />
      <div className="si-bd-g2">
        {!m.shareOfSearch.empty ? (
          <ShareCard id="si-bd-sos" icon="search" title="Share of search" tag={<span style={caveat}>Tends to lead share</span>} sowhat={sosSoWhat} foot={m.shareOfSearch.basis} link={<LinkBtn onClick={() => go("seo")}>See search demand</LinkBtn>}>
            <ShareBars cells={m.shareOfSearch.cells} fillFor={fill} />
            {t.months.length > 1 ? <span style={{ ...LABEL, marginBottom: -SP.s }}>Monthly share, {monthLabel(t.months[0])} to {monthLabel(t.months[t.months.length - 1])}</span> : null}
            <TrendLines b={b} />
          </ShareCard>
        ) : null}
        {m.sovVsSos.length ? (
          <ShareCard id="si-bd-sov" icon="ads" title="Share of voice vs share of search" tag={<span style={caveat}>Counts, not spend</span>} sowhat={sovSoWhat} foot={`Binet & Field found brands whose voice share runs ahead of their market share tend to grow. These are counts, not spend, so read the gap as a question. ${m.sovBasis}`} link={<LinkBtn onClick={() => go("ads")}>See the ads</LinkBtn>}>
            <VoiceVsSearch rows={m.sovVsSos} />
          </ShareCard>
        ) : null}
        {!m.shareOfAI.empty ? (
          <ShareCard id="si-bd-ai" icon="ai" title="Share of AI mentions" tag={<span style={caveat}>Sample</span>} sowhat={soWhatProxy(m.shareOfAI, "AI mentions")} foot={m.shareOfAI.basis} link={<LinkBtn onClick={() => go("ai")}>See the AI answers</LinkBtn>}>
            <ShareBars cells={m.shareOfAI.cells} fillFor={fill} />
          </ShareCard>
        ) : null}
        {!m.shareOfShelf.empty ? (
          <ShareCard id="si-bd-shelf" icon="shelf" title="Share of shelf" tag={<span style={caveat}>E-com and quick commerce</span>} sowhat={`${soWhatProxy(m.shareOfShelf, "the tracked set")}${others ? ` ${others}% of the slots go to brands outside it.` : ""}`} foot={m.shareOfShelf.basis} link={<LinkBtn onClick={() => go("shelf")}>See the shelf</LinkBtn>}>
            <ShareBars cells={m.shareOfShelf.cells} fillFor={fill} />
            {others ? (
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "#F2F2F2" }} aria-hidden="true">
                  {m.shareOfShelf.cells.map((c) => (c.share ? <span key={c.brand} style={{ width: `${c.share}%`, background: fill(c) }} /> : null))}
                  <span style={{ width: `${others}%`, background: "#D9D9D9" }} />
                </span>
                <span style={{ ...T.meta, color: MUTED }}>All slots: tracked brands vs others ({others}%)</span>
              </div>
            ) : null}
          </ShareCard>
        ) : null}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. Demand you are and aren't catching
// ---------------------------------------------------------------------------

export function DemandCapture({ d, go }: { d: Dashboard; go: Go }) {
  const theme = useTheme();
  const b = d.board;
  if (!usable(b) || b.demandCapture.empty) return null;
  const dc = b.demandCapture;
  const maxMiss = Math.max(1, ...dc.missed.map((m) => m.volume));
  const client = d.client?.short || d.client?.name || "You";
  const bars = [{ k: "you", label: client, me: true, share: dc.clientReachShare, v: dc.clientReachLabel, color: theme.primary }];
  if (dc.best) bars.push({ k: "best", label: dc.best.short, me: false, share: dc.best.share, v: dc.best.reachLabel, color: dc.best.color });
  const maxShare = Math.max(1, ...bars.map((x) => x.share));
  return (
    <section style={SECTION} aria-labelledby="si-bd-dc">
      <SectionHead title={<HeadT id="si-bd-dc" icon="search">Demand you are and aren&apos;t catching</HeadT>} sub="Category searches a month on Google, and the share that reaches you through page-one ranks.">
        <LinkBtn onClick={() => go("seo")}>See every keyword</LinkBtn>
      </SectionHead>
      <Card>
        <div className="si-bd-dem">
          <div style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={LABEL}>Category searches a month</span>
              <span style={{ fontSize: 48, lineHeight: "52px", fontWeight: 700, letterSpacing: "-0.03em", ...NUM }}>{dc.categorySearchesLabel}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
              <span style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
                <span style={LABEL}>Reached through top-3 ranks</span>
                <EstTag>Benchmark CTR</EstTag>
              </span>
              {bars.map((x) => (
                <div key={x.k} style={{ display: "grid", gridTemplateColumns: "minmax(80px,110px) minmax(0,1fr) auto", gap: SP.s, alignItems: "center" }}>
                  <span style={{ ...T.small, fontWeight: x.me ? 700 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.label}</span>
                  <span style={{ height: 14, borderRadius: 7, background: "#F2F2F2", overflow: "hidden" }}>
                    <span style={{ display: "block", height: "100%", width: `${(x.share / maxShare) * 100}%`, minWidth: 3, background: x.color, boxShadow: x.me ? `inset 0 0 0 1px ${INK}` : undefined }} />
                  </span>
                  <span style={{ ...T.small, fontWeight: 700, ...NUM, whiteSpace: "nowrap" }}>
                    {x.share}% <span style={{ fontWeight: 500, color: MUTED }}>{x.v}</span>
                  </span>
                </div>
              ))}
              <span style={{ ...T.meta, color: MUTED }}>{dc.ctrNote}</span>
            </div>
          </div>
          {dc.missed.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
              <span style={LABEL}>Biggest searches where you are not in the top 3</span>
              {dc.missed.map((m) => (
                <div key={m.keyword} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 56px", gap: SP.s, alignItems: "center", padding: `${SP.s}px 0`, borderTop: `1px solid ${BORDER}` }}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "baseline", gap: SP.s, minWidth: 0 }}>
                      <span style={{ ...T.body, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.keyword}</span>
                      {m.holder ? <span style={{ ...T.meta, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#1 is {m.holder}</span> : null}
                    </span>
                    <span style={{ height: 8, borderRadius: 4, background: "#F2F2F2", overflow: "hidden" }}>
                      <span style={{ display: "block", height: "100%", width: `${(m.volume / maxMiss) * 100}%`, background: "#9A9A9A" }} />
                    </span>
                  </span>
                  <span style={{ ...T.title, fontWeight: 700, textAlign: "right", ...NUM }}>{m.volumeLabel}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. Where rivals out-execute you (cards)
// ---------------------------------------------------------------------------

/** The number side by side: rival (in its hue) | you (in yours), split by a hairline. */
function ProofPair({ leader, leaderColor, them, us, label }: { leader: string; leaderColor?: string; them: string; us: string; label?: string }) {
  const theme = useTheme();
  const head = (txt: string, color: string) => (
    <span style={{ ...LABEL, display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, flex: "none", background: color, boxShadow: color === theme.primary ? `inset 0 0 0 1px ${INK}` : undefined }} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{txt}</span>
    </span>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}` }}>
        <div style={{ padding: `${SP.s}px ${SP.m}px ${SP.s}px 0`, minWidth: 0 }}>
          {head(leader, leaderColor ?? INK)}
          <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{them}</span>
        </div>
        <div style={{ padding: `${SP.s}px 0 ${SP.s}px ${SP.m}px`, borderLeft: `1px solid ${BORDER}`, minWidth: 0 }}>
          {head("You", theme.primary)}
          <span style={{ ...T.title, fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{us}</span>
        </div>
      </div>
      {label ? <span style={{ ...T.meta, color: MUTED }}>{label}</span> : null}
    </div>
  );
}

export function OutExecutionCards({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  if (!usable(b) || !b.outExecution.length) return null;
  const KIND: Record<string, string> = { post: "Their post", ad: "Their ad", site: "Their site", logo: "", none: "" };
  return (
    <div className="si-bd-oe">
      {b.outExecution.map((e) => (
        <Card key={e.brand} as="article" pad={0} style={{ overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ position: "relative", aspectRatio: "16 / 10", background: "#EDEBE6" }}>
            <Img src={e.img} alt={e.text ? `${e.short}: ${e.text.slice(0, 80)}` : `${e.short} ${KIND[e.imgKind] ?? ""}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <span style={{ position: "absolute", top: SP.s, left: SP.s, display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 3px", borderRadius: R.pill, background: "rgba(255,255,255,0.94)", ...T.meta, fontWeight: 700, color: INK }}>
              {e.logo ? <BrandLogo src={e.logo} size={22} /> : null}
              {e.short}
            </span>
            {KIND[e.imgKind] ? <span style={{ position: "absolute", bottom: SP.s, left: SP.s, padding: "2px 8px", borderRadius: R.pill, background: "rgba(11,10,11,0.78)", color: "#FFFFFF", ...T.meta, fontWeight: 600 }}>{KIND[e.imgKind]}</span> : null}
          </div>
          <div style={{ padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m, flex: 1 }}>
            <h3 style={{ ...T.title, margin: 0, textWrap: "balance" }}>{e.gap}</h3>
            <ProofPair leader={e.short} leaderColor={e.color} them={e.proof.them} us={e.proof.us} label={e.proof.label} />
            <span style={{ flex: 1 }} />
            <LinkBtn onClick={() => go(e.screen, e.screen === "comp" ? { compBrand: e.brand } : { brand: e.brand })} label={`${e.screenLabel}: ${e.short}`}>
              {e.screenLabel}
            </LinkBtn>
          </div>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. The moves
// ---------------------------------------------------------------------------

const LV: Record<string, number> = { low: 0, medium: 1, high: 2 };

/** mailto: with the move in the subject (kept here for older imports; the helper lives in kit). */
export { askHref };

/** How many move cards open by default; the rest sit behind "Show moves 4-8". */
const OPEN_MOVES = 3;

function Matrix({ moves, sel, pick }: { moves: Move[]; sel: string | null; pick: (id: string) => void }) {
  // stack dots that share a cell
  const cells = new Map<string, Move[]>();
  for (const m of moves) {
    const k = `${m.impact}|${m.effort}`;
    cells.set(k, [...(cells.get(k) ?? []), m]);
  }
  const idx = new Map(moves.map((m, i) => [m.id, i + 1]));
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h3 style={{ ...T.title, margin: 0 }}>Impact × effort</h3>
        <span style={{ ...T.meta, color: MUTED }}>Select a number to open that move.</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr)", gap: SP.s }}>
        <div style={{ display: "grid", gridTemplateRows: "repeat(3, minmax(72px, auto)) 16px", gap: 4, ...T.meta, color: MUTED, textAlign: "right" }}>
          <span style={{ alignSelf: "center" }}>High impact</span>
          <span style={{ alignSelf: "center" }}>Medium</span>
          <span style={{ alignSelf: "center" }}>Low impact</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gridTemplateRows: "repeat(3, minmax(72px, auto))", gap: 4 }}>
            {["high", "medium", "low"].map((imp) =>
              ["low", "medium", "high"].map((eff) => {
                const list = cells.get(`${imp}|${eff}`) ?? [];
                const quick = imp === "high" && eff !== "high";
                const bg = quick ? GOOD_BG : LV[imp] - LV[eff] >= 1 ? "#F3F8F4" : LV[eff] - LV[imp] >= 1 ? "#F7F7F7" : "#FAFAF7";
                return (
                  <div key={imp + eff} style={{ position: "relative", background: bg, borderRadius: R.s, padding: SP.s, paddingTop: quick && eff === "low" ? 24 : SP.s, display: "flex", flexWrap: "wrap", alignContent: "center", justifyContent: "center", gap: 6 }}>
                    {quick && eff === "low" ? <span style={{ position: "absolute", top: 4, left: 8, ...T.meta, fontWeight: 700, color: GOOD }}>Do first</span> : null}
                    {list.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="si-bd-dot"
                        onClick={() => pick(m.id)}
                        aria-label={`Move ${idx.get(m.id)}: ${m.title}`}
                        aria-pressed={sel === m.id}
                        style={{ all: "unset", width: 32, height: 32, borderRadius: R.pill, background: INK, color: "#FFFFFF", display: "grid", placeItems: "center", ...T.small, fontWeight: 700, boxShadow: sel === m.id ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${INK}` : undefined }}
                      >
                        {idx.get(m.id)}
                      </button>
                    ))}
                  </div>
                );
              }),
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", ...T.meta, color: MUTED, textAlign: "center" }}>
            <span>Low effort</span>
            <span>Medium</span>
            <span>High effort</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function Moves({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  const [sel, setSel] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!usable(b) || !b.moves.length) return null;
  const pick = (id: string) => {
    setSel(id);
    const i = b.moves.findIndex((m) => m.id === id);
    if (i >= OPEN_MOVES) setAll(true);
    // after the cards render (the move may have just been revealed)
    requestAnimationFrame(() => document.getElementById(`si-move-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const shown = all ? b.moves : b.moves.slice(0, OPEN_MOVES);
  const hidden = b.moves.length - OPEN_MOVES;
  return (
    <section style={{ ...SECTION, scrollMarginTop: 80 }} id="si-bd-mv" aria-labelledby="si-bd-mv-h">
      <SectionHead title={<HeadT id="si-bd-mv-h" icon="move">The moves</HeadT>} sub={`${b.moves.length} moves, each tied to a gap above, high impact and low effort first. Impact and effort are Schbang's judgement; the team named on each card owns it.`} />
      <div className="si-bd-moves">
        <Matrix moves={b.moves} sel={sel} pick={pick} />
        <Card style={{ display: "flex", flexDirection: "column", gap: 2 }} pad={SP.m}>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            {b.moves.map((m, i) => (
              <li key={m.id}>
                <button type="button" className="si-bd-mrow" onClick={() => pick(m.id)} aria-label={`Move ${i + 1}: ${m.title}, ${m.team}, impact in ${m.timeToImpact}`} style={sel === m.id ? { background: "#F6F5F2" } : undefined}>
                  <span style={{ width: 28, height: 28, borderRadius: R.pill, background: INK, color: "#FFFFFF", display: "grid", placeItems: "center", ...T.small, fontWeight: 700 }}>{i + 1}</span>
                  <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ ...T.small, fontWeight: 700, color: INK, overflowWrap: "anywhere", textWrap: "pretty" }}>{m.title}</span>
                    <span style={{ display: "flex", flexWrap: "wrap", gap: `0 ${SP.m}px`, ...T.meta, color: MUTED }}>
                      <span>{m.team}</span>
                      <span>
                        Impact {m.impact}, effort {m.effort}
                      </span>
                    </span>
                  </span>
                  <span className="si-bd-mtime" style={{ ...T.meta, color: MUTED, whiteSpace: "nowrap", ...NUM }}>
                    {m.timeToImpact}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <div className="si-bd-mlist" id="si-bd-mcards">
        {shown.map((m, i) => (
          <MoveCard
            key={m.id}
            id={`si-move-${m.id}`}
            className={`si-bd-move${sel === m.id ? " on" : ""}`}
            n={i + 1}
            title={m.title}
            team={[m.team, ...(m.alsoTeams ?? [])].join(" + ")}
            time={m.timeToImpact}
            proof={m.proof}
            gap={m.gap}
            do={m.do}
            outcome={m.outcome}
            impact={m.impact}
            effort={m.effort}
            impactBasis={m.impactBasis}
            nextStep={m.nextStep}
            seeData={{ label: "See the data", onClick: () => go(m.screen), ariaLabel: `See the data for: ${m.title}` }}
          />
        ))}
      </div>
      {hidden > 0 ? (
        <Button light onClick={() => setAll((x) => !x)} ariaExpanded={all} ariaControls="si-bd-mcards" style={{ alignSelf: "flex-start" }}>
          {all ? `Show the first ${OPEN_MOVES} only` : `Show moves ${OPEN_MOVES + 1} to ${b.moves.length}`}
        </Button>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 6. What we'll track weekly
// ---------------------------------------------------------------------------

const numOf = (s: string): number => {
  const m = /-?[\d.,]+/.exec(s ?? "");
  if (!m) return NaN;
  let v = parseFloat(m[0].replace(/,/g, ""));
  const tail = (s ?? "").slice(m.index + m[0].length).trim().charAt(0).toUpperCase();
  if (tail === "K") v *= 1e3;
  else if (tail === "M") v *= 1e6;
  return v;
};

/** "41% (Whole Truth)" -> { value: "41%", who: "Whole Truth" }. */
function splitBench(s: string): { value: string; who: string } {
  const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(s ?? "");
  return m ? { value: m[1], who: m[2] } : { value: s ?? "", who: "" };
}

/** One KPI as a bullet row: your bar, a tick for the benchmark, and an outlined tick for the proposed target. */
function KpiRow({ k, go }: { k: BoardView["kpis"][number]; go: Go }) {
  const theme = useTheme();
  const bench = splitBench(k.leader);
  const you = numOf(k.current);
  const them = numOf(bench.value);
  const target = k.target ? numOf(k.target) : NaN;
  const max = Math.max(...[you, them, target].filter((x) => Number.isFinite(x)), 0) * 1.1 || 1;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const tied = k.benchmarkLabel === "Level with" || (Number.isFinite(you) && you === them);
  const benchWord = tied ? "Level with" : (k.benchmarkLabel ?? "Leader");
  return (
    <button type="button" className="si-bd-kpirow" onClick={() => go(k.screen)} aria-label={`${k.label}: you ${k.current}. ${benchWord} ${bench.who} ${bench.value}.${k.target ? ` Proposed target ${k.target}.` : ""}`}>
      <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: SP.m, flexWrap: "wrap" }}>
        <span className="si-bd-kpil" style={{ ...T.small, fontWeight: 600, color: INK }}>{k.label}</span>
        <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{k.current}</span>
      </span>
      {Number.isFinite(you) && Number.isFinite(them) ? (
        <span aria-hidden="true" style={{ position: "relative", display: "block", height: 12, borderRadius: 6, background: "#F2F2F2" }}>
          <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: pct(you), minWidth: you > 0 ? 3 : 0, borderRadius: 6, background: theme.primary, boxShadow: `inset 0 0 0 1px ${INK}` }} />
          <span style={{ position: "absolute", top: -3, bottom: -3, left: pct(them), width: 3, marginLeft: -1.5, borderRadius: 2, background: INK }} />
          {Number.isFinite(target) ? <span style={{ position: "absolute", top: -3, bottom: -3, left: pct(target), width: 3, marginLeft: -1.5, borderRadius: 2, background: "#FFFFFF", boxShadow: `0 0 0 1.5px ${INK}` }} /> : null}
        </span>
      ) : null}
      <span style={{ display: "flex", flexWrap: "wrap", gap: `0 ${SP.l}px`, ...T.meta, color: MUTED }}>
        <span>
          {benchWord} {bench.who ? `${bench.who} ` : ""}
          <b style={{ color: INK, ...NUM }}>{bench.value}</b>
        </span>
        {k.target ? (
          <span>
            Proposed target <b style={{ color: INK, ...NUM }}>{k.target}</b>
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function KpiStrip({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  if (!usable(b) || !b.kpis.length) return null;
  const anyTarget = b.kpis.some((k) => k.target);
  return (
    <section style={SECTION} aria-labelledby="si-bd-kpi">
      <SectionHead
        title={<HeadT id="si-bd-kpi" icon="target">What we&apos;ll track weekly</HeadT>}
        sub={`Your bar against the benchmark tick${anyTarget ? " and an outlined tick for a proposed target (a target, not a forecast)" : ""}. Every move above moves one of these.`}
      />
      <Card pad="8px 24px 12px">
        <div className="si-bd-kpi">
          {b.kpis.map((k) => (
            <KpiRow key={k.label} k={k} go={go} />
          ))}
        </div>
      </Card>
      {b.notes.length ? (
        <details style={{ ...T.meta, color: MUTED }}>
          <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 32, display: "flex", alignItems: "center" }}>How these are measured</summary>
          <ul style={{ margin: `${SP.s}px 0 0`, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
            {b.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
            {b.source ? <li>Sources: {b.source}</li> : null}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 7. Evidence strips: what you defend, if nothing changes, the biggest threat, white space
// ---------------------------------------------------------------------------

const FACT_ICON: Record<NonNullable<BoardFact["icon"]>, SectionIconName> = {
  search: "search",
  rank: "rank",
  rating: "rating",
  shelf: "shelf",
  ai: "ai",
  ads: "ads",
  content: "content",
  stock: "product",
  web: "web",
};
const SCREEN_ICON: Partial<Record<string, SectionIconName>> = { seo: "search", shelf: "shelf", ai: "ai", ads: "ads", content: "content", web: "web", comp: "attack", infl: "creators" };

/**
 * Evidence as boxed cards: icon + what it is, the big number, one line of
 * meaning, then the source and "See the data". Equal heights in one row.
 * Facts without a number (older views) fall back to the sentence as the body.
 */
function FactCards({ facts, go, tone }: { facts: BoardFact[]; go: Go; tone: "good" | "bad" }) {
  const fg = tone === "good" ? GOOD : BAD;
  const bg = tone === "good" ? GOOD_BG : "#FDECEC";
  return (
    <ul className={`si-bd-fc n${Math.min(facts.length, 5)}`} style={{ listStyle: "none", margin: 0, padding: 0, ["--n" as string]: Math.min(facts.length, 5) } as CSSProperties}>
      {facts.map((f) => {
        const icon = (f.icon && FACT_ICON[f.icon]) || SCREEN_ICON[f.screen] || (tone === "good" ? "defend" : "risk");
        return (
          <li key={f.h} style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0, background: "#FFFFFF", border: `1px solid ${BORDER}`, borderTop: `3px solid ${fg}`, borderRadius: R.m, padding: SP.l }}>
            <span style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
              <IconTile name={icon} size={28} bg={bg} color={fg} />
              <span style={{ ...LABEL, color: INK, minWidth: 0 }}>{f.label ?? (tone === "good" ? "Where you lead" : "Open gap")}</span>
            </span>
            {f.v ? (
              <>
                <span style={{ fontSize: 32, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.02em", color: INK, ...NUM, overflowWrap: "anywhere" }}>{f.v}</span>
                <span style={{ ...T.small, color: INK, textWrap: "pretty" }}>{f.t ?? f.h}</span>
              </>
            ) : (
              <span style={{ ...T.body, fontWeight: 600, color: INK, textWrap: "pretty" }}>{f.h}</span>
            )}
            <span style={{ flex: 1 }} />
            <span style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: SP.s, borderTop: `1px solid ${BORDER}` }}>
              <span style={{ ...T.meta, color: MUTED }}>{f.source}</span>
              <button type="button" className="si-textlink" style={{ minHeight: 28, fontSize: 12, alignSelf: "flex-start" }} onClick={() => go(f.screen)} aria-label={`See the data: ${f.h}`}>
                See the data
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** "What you defend": the client's evidenced strengths, shown before the gaps. */
export function Strengths({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  if (!usable(b) || !b.strengths?.length) return null;
  return (
    <section style={SECTION} aria-labelledby="si-bd-def">
      <SectionHead title={<HeadT id="si-bd-def" icon="defend">What you defend</HeadT>} sub={`${b.strengths.length === 1 ? "One place" : `${b.strengths.length} places`} you already lead. Each number is measured, with its source.`} />
      <FactCards facts={b.strengths} go={go} tone="good" />
    </section>
  );
}

/** "If nothing changes": observed gaps that stay open. Facts with dates, no forecast. */
export function Inaction({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  if (!usable(b) || !b.inaction?.length) return null;
  return (
    <section style={SECTION} aria-labelledby="si-bd-inact">
      <SectionHead title={<HeadT id="si-bd-inact" icon="risk">If nothing changes</HeadT>} sub={`${b.inaction.length === 1 ? "One gap stays" : `${b.inaction.length} gaps stay`} open. Observed, with dates; not a forecast.`} />
      <FactCards facts={b.inaction} go={go} tone="bad" />
    </section>
  );
}

/** The single biggest threat, picked by a stated rule; the implication stays a question. */
export function Threat({ d }: { d: Dashboard }) {
  const b = d.board;
  const t = usable(b) ? b.threat : null;
  if (!t) return null;
  return (
    <section style={SECTION} aria-labelledby="si-bd-threat">
      <SectionHead title={<HeadT id="si-bd-threat" icon="attack">The rival to watch</HeadT>} sub={t.rule} />
      <Card style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: SP.xl, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: SP.s }}>
            {t.logo ? <BrandLogo src={t.logo} size={32} alt="" /> : null}
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: t.color }} />
            <b style={{ ...T.title }}>{t.short}</b>
          </span>
          <p style={{ margin: 0, ...T.h2, fontSize: 20 }}>{t.h}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
          <ul style={{ margin: 0, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: SP.xs, ...T.small }}>
            {t.facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          {t.question ? (
            <p style={{ margin: 0, padding: `${SP.m}px 0 0`, borderTop: `1px solid ${BORDER}`, ...T.body, fontWeight: 600 }}>
              <span style={{ ...LABEL, display: "block", marginBottom: 2 }}>The question for you</span>
              {t.question}
            </p>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

/** White space: searches where no tracked brand and no marketplace holds Google's top 3. */
export function WhiteSpace({ d, go }: { d: Dashboard; go: Go }) {
  const b = d.board;
  const w = usable(b) ? b.whiteSpace : undefined;
  if (!w || !w.keywords.length) return null;
  const max = Math.max(1, ...w.keywords.map((k) => k.volume));
  return (
    <section style={SECTION} aria-labelledby="si-bd-ws">
      <SectionHead title={<HeadT id="si-bd-ws" icon="discover">Open searches nobody owns</HeadT>} sub={`${w.volumeLabel} searches a month. ${w.rule}`}>
        <LinkBtn onClick={() => go("seo")}>See every keyword</LinkBtn>
      </SectionHead>
      <Card>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
          {w.keywords.map((k, i) => (
            <li key={k.keyword} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 64px", gap: SP.s, alignItems: "center", padding: `${SP.s}px 0`, borderTop: i ? `1px solid ${BORDER}` : undefined }}>
              <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "baseline", gap: SP.s, minWidth: 0, flexWrap: "wrap" }}>
                  <span style={{ ...T.body, fontWeight: 700 }}>{k.keyword}</span>
                  {k.holders.length ? <span style={{ ...T.meta, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Top 3 today: {k.holders.join(", ")}</span> : null}
                </span>
                <span style={{ height: 8, borderRadius: 4, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: `${(k.volume / max) * 100}%`, background: "#9A9A9A" }} />
                </span>
              </span>
              <span style={{ ...T.title, fontWeight: 700, textAlign: "right", ...NUM }}>{k.volumeLabel}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
