"use client";

/**
 * This week on Instagram (top of the Content screen): every format (reels,
 * carousels, images), collabs, stories, the dominant brand of the week and
 * outlier posts. Reads Dashboard.week (lib/insights/week.ts).
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Item, WeekBrandStat, WeekNumbers, WeekPostView, WeekStoryBrand, WeekView } from "@/lib/model/dashboard";
import DetailModal from "../DetailModal";
import { PlayIcon } from "../CreativeCard";
import { ActionCard, YouTag } from "../kit";
import type { ScreenProps } from "../types";
import {
  BAD,
  BAD_BG,
  BG,
  BORDER,
  Bar,
  BrandLogo,
  Button,
  Card,
  DarkPanel,
  GOOD,
  GOOD_BG,
  H3,
  HERO,
  HERO_CLASS,
  INK,
  LABEL,
  Live,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  R,
  SERIES,
  SP,
  SectionHead,
  SegTabs,
  StatTile,
  T,
  useTheme,
} from "../ui";
import { weekPostItem } from "./toItem";

type Which = "this" | "last";

const SEG = [
  { k: "reel", label: "reels", one: "reel", c: SERIES[0] },
  { k: "carousel", label: "carousels", one: "carousel", c: SERIES[1] },
  { k: "image", label: "images", one: "image", c: SERIES[2] },
  { k: "collab", label: "collabs", one: "collab", c: SERIES[3] },
  { k: "story", label: "stories live", one: "story live", c: SERIES[5] },
] as const;

const STICKER: Record<string, string> = {
  music: "Music",
  link: "Link",
  feed_post: "Feed reshare",
  mention: "Mention",
  hashtag: "Hashtag",
  location: "Location",
  poll: "Poll",
  question: "Question",
  quiz: "Quiz",
  countdown: "Countdown",
  product: "Product",
  other: "Other",
};

const fmtK = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : String(Math.round(v)));

/** "1.4x" -> "1.4×" for display (the label itself comes from insights). */
const times = (l: string) => l.replace(/(\d)x\b/g, "$1×");

function Delta({ label, dark }: { label: string; dark?: boolean }) {
  const up = label.startsWith("+") || label.endsWith("x");
  const down = label.startsWith("-");
  const fg = up ? (dark ? "#7CE08A" : GOOD) : down ? (dark ? "#FF9C8F" : BAD) : MUTED;
  const bg = up ? GOOD_BG : down ? BAD_BG : "#F2F2F2";
  return (
    <span style={{ ...T.meta, fontWeight: 700, ...NUM, padding: "2px 8px", borderRadius: R.pill, color: fg, background: dark ? "transparent" : bg, whiteSpace: "nowrap" }}>
      {up && !label.startsWith("+") ? "↑ " : ""}
      {label === "n/a" ? "–" : label}
      <span style={{ fontWeight: 500, color: dark ? "#A3A3A3" : MUTED }}> vs last week</span>
    </span>
  );
}

function Badge({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <span style={{ padding: "2px 8px", borderRadius: R.pill, ...T.meta, fontWeight: 700, whiteSpace: "nowrap", background: "rgba(11,10,11,0.82)", color: "#FFFFFF", ...style }}>
      {children}
    </span>
  );
}

// ---------- hero ----------

function Hero({ w, onOpen }: { w: WeekView; onOpen: (p: WeekPostView) => void }) {
  const theme = useTheme();
  const dm = w.dominant!;
  // Same basis as the headline: unusual posts (likes far above comments) are left out.
  const engOf = (b: WeekView["brands"][number]) => b.thisWeek.engClean ?? b.thisWeek.eng;
  const total = w.brands.reduce((a, b) => a + engOf(b), 0);
  const shares = w.brands.map((b) => ({ b, pct: total ? (engOf(b) / total) * 100 : 0 }));
  const anyUnusual = w.brands.some((b) => b.thisWeek.engClean != null && b.thisWeek.engClean !== b.thisWeek.eng);
  const p = dm.post;
  return (
    <DarkPanel>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xl, alignItems: "stretch" }}>
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: SP.l }}>
          <span style={{ ...LABEL, color: theme.primary }}>This week, {w.thisWeek.label}</span>
          <div style={{ display: "flex", alignItems: "center", gap: SP.m }}>
            <BrandLogo src={dm.logo} size={48} style={{ border: "2px solid #FFFFFF" }} />
            <h2 className={HERO_CLASS} style={{ ...HERO, minWidth: 0, textWrap: "balance" }}>
              {dm.short} owned the week
            </h2>
          </div>
          <p style={{ ...T.body, color: "#D4D4D4", margin: 0, maxWidth: 560 }}>{dm.reason}.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(130px, 100%), 1fr))", gap: SP.s }}>
            {dm.stats.map((s) => (
              <StatTile key={s.l} dark label={s.l} value={s.v} />
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
            <span style={{ ...LABEL, color: MUTED_ON_DARK }}>Share of own-post engagement this week{anyUnusual ? ", unusual posts left out" : ""}</span>
            <div role="img" aria-label={shares.map((s) => `${s.b.short} ${Math.round(s.pct)}%`).join(", ")} style={{ display: "flex", height: 18, borderRadius: 9, overflow: "hidden", background: "#2B2B2B" }}>
              {shares.map((s) => (
                <span key={s.b.brand} title={`${s.b.short} ${Math.round(s.pct)}%`} style={{ width: `${s.pct}%`, background: s.b.color, minWidth: s.pct > 0 ? 3 : 0 }} />
              ))}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.xs}px ${SP.l}px` }}>
              {shares.map((s) => (
                <span key={s.b.brand} style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: s.b.me ? "#FFFFFF" : "#D4D4D4", fontWeight: s.b.me ? 700 : 500 }}>
                  <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: s.b.color }} />
                  {s.b.short}
                  <b style={NUM}>{Math.round(s.pct)}%</b>
                  {s.b.me ? <YouTag /> : null}
                </span>
              ))}
            </div>
          </div>
        </div>
        {p ? (
          <button
            type="button"
            onClick={() => onOpen(p)}
            className="si-card"
            aria-label={`Open ${p.short} ${p.formatLabel}, ${p.metricLabel}`}
            style={{ all: "unset", cursor: "pointer", flex: "0 1 260px", minWidth: 200, maxWidth: 300, margin: "0 auto", borderRadius: R.m, overflow: "hidden", position: "relative", background: "#1A1A1A", aspectRatio: "4 / 5", alignSelf: "center", width: "100%" }}
          >
            {p.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img width={400} height={500} src={p.img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : null}
            <span style={{ position: "absolute", top: SP.s, left: SP.s, right: SP.s, display: "flex", gap: SP.xs, justifyContent: "space-between" }}>
              <span style={{ display: "flex", flexWrap: "wrap", gap: SP.xs }}>
                {p.multiple !== null ? <Badge style={{ background: "#FFFFFF", color: INK }}>{times(p.multipleLabel)}</Badge> : null}
                {p.unusual ? <Badge style={{ background: "#FBF1DC", color: "#6B4A00" }}>Unusual: likes far above comments</Badge> : null}
              </span>
              <Badge>{p.formatLabel}</Badge>
            </span>
            {p.format === "reel" ? (
              <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 52, height: 52, borderRadius: "50%", background: "rgba(255,255,255,0.9)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PlayIcon />
              </span>
            ) : null}
            <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: SP.m, background: "linear-gradient(transparent, rgba(11,10,11,0.9))", display: "flex", flexDirection: "column", gap: 2 }}>
              <b style={{ ...T.title, color: "#FFFFFF", ...NUM }}>{p.metricLabel}</b>
              <span style={{ ...T.meta, color: "#D4D4D4" }}>{p.dayLabel}</span>
            </span>
          </button>
        ) : null}
      </div>
    </DarkPanel>
  );
}

// ---------- scorecards ----------

function FormatSplit({ n, stories, showStories }: { n: WeekNumbers; stories: number; showStories: boolean }) {
  const vals: Record<string, number> = { reel: n.byFormat.reel, carousel: n.byFormat.carousel, image: n.byFormat.image, collab: n.collabs, story: showStories ? stories : 0 };
  const segs = SEG.filter((s) => showStories || s.k !== "story");
  const total = segs.reduce((a, s) => a + vals[s.k], 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      <div role="img" aria-label={segs.map((s) => `${s.label} ${vals[s.k]}`).join(", ")} style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "#F2F2F2", gap: total ? 2 : 0 }}>
        {segs.map((s) => (vals[s.k] ? <span key={s.k} style={{ flex: `${vals[s.k]} 0 0`, background: s.c }} /> : null))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `2px ${SP.m}px`, ...T.meta, color: MUTED }}>
        {segs.map((s) =>
          vals[s.k] ? (
            <span key={s.k} style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: s.c }} />
              <b style={{ color: INK, ...NUM }}>{vals[s.k]}</b> {vals[s.k] === 1 ? s.one : s.label}
            </span>
          ) : null,
        )}
        {total === 0 ? <span>Nothing posted</span> : null}
      </div>
    </div>
  );
}

function ScoreCard({ b, which, total }: { b: WeekBrandStat; which: Which; total: number }) {
  const theme = useTheme();
  const n = which === "this" ? b.thisWeek : b.lastWeek;
  const quiet = n.posts === 0 && n.collabs === 0;
  return (
    <Card
      as="article"
      pad={SP.l}
      style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0, ...(b.me ? { boxShadow: `inset 0 4px 0 ${theme.primary}` } : {}) }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: SP.s, minWidth: 0 }}>
        <BrandLogo src={b.logo} size={28} />
        <span style={{ flex: "1 1 auto", minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 6px", paddingTop: 3 }}>
          <H3 style={{ minWidth: 0 }}>{b.short}</H3>
          {b.me ? <YouTag /> : null}
        </span>
      </div>
      {quiet ? (
        <div style={{ background: BG, borderRadius: R.s, padding: SP.m, ...T.small, color: MUTED }}>Posted nothing {which === "this" ? "this" : "last"} week.</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: `0 ${SP.s}px` }}>
            <span style={{ ...T.stat }}>{fmtK(n.eng)}</span>
            <span style={{ ...T.meta, color: MUTED }}>engagement</span>
          </div>
          {which === "this" ? (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.xs }}>
              <Delta label={b.wowLabel.eng} />
              <span style={{ flex: "1 1 auto" }} />
              <span title="Rank by own-post engagement this week" style={{ flex: "none", ...T.meta, fontWeight: 700, ...NUM, padding: "2px 8px", borderRadius: R.pill, background: b.rank === 1 ? INK : "#F2F2F2", color: b.rank === 1 ? "#FFFFFF" : INK }}>
                #{b.rank} of {total}
              </span>
            </div>
          ) : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s, ...T.meta, color: MUTED }}>
            <span>
              <b style={{ display: "block", ...T.title, color: INK, ...NUM }}>{n.posts}</b>posts
            </span>
            <span>
              <b style={{ display: "block", ...T.title, color: INK, ...NUM }}>{n.avgEng === null ? "–" : fmtK(n.avgEng)}</b>avg
            </span>
            <span>
              <b style={{ display: "block", ...T.title, color: INK, ...NUM }}>{n.plays ? fmtK(n.plays) : "–"}</b>plays
            </span>
          </div>
        </>
      )}
      <FormatSplit n={n} stories={b.stories} showStories={which === "this"} />
      {which === "this" && b.collabEng > 0 ? (
        <span style={{ ...T.meta, color: MUTED }}>
          + <b style={{ color: INK, ...NUM }}>{fmtK(b.collabEng)}</b> more on collabs (kept apart)
        </span>
      ) : null}
    </Card>
  );
}

// ---------- formats ----------

function Formats({ w }: { w: WeekView }) {
  const theme = useTheme();
  return (
    <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <H3>Which format wins</H3>
        <span style={{ ...T.meta, color: MUTED }}>Average likes + comments per own post, this week</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
        {w.formatTotals.map((f, i) => (
          <div key={f.k} style={{ padding: `${SP.s}px 0 0`, display: "flex", flexDirection: "column", gap: 2, minWidth: 0, borderTop: `3px solid ${SERIES[i]}` }}>
            <span style={{ ...LABEL }}>{f.label}</span>
            <b style={{ ...T.statSm }}>{f.avgLabel}</b>
            <span style={{ ...T.meta, color: MUTED }}>{f.posts} posts</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        {w.formats.map((f) => (
          <div key={f.brand} style={{ display: "grid", gridTemplateColumns: "minmax(72px, 120px) repeat(3, minmax(0, 1fr))", gap: SP.s, alignItems: "center" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, ...T.small, fontWeight: f.me ? 700 : 600 }}>
              <BrandLogo src={f.logo} size={20} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.short}</span>
            </span>
            {f.cells.map((c, i) => (
              <span key={c.k} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }} title={`${c.label}: ${c.posts} posts, avg ${c.avgLabel}`}>
                <span style={{ display: "flex", alignItems: "baseline", gap: 4, ...T.meta, ...NUM }}>
                  <b style={{ color: c.posts ? INK : "#B5B5B5" }}>{c.posts ? c.avgLabel : "–"}</b>
                  {c.best && f.cells.filter((x) => x.posts).length > 1 ? <span style={{ fontWeight: 700, color: GOOD }}>best</span> : null}
                </span>
                <Bar w={c.w} fill={f.me ? theme.primary : SERIES[i]} h={8} />
              </span>
            ))}
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(72px, 120px) repeat(3, minmax(0, 1fr))", gap: SP.s, ...T.meta, color: MUTED }}>
          <span />
          {w.formatTotals.map((f) => (
            <span key={f.k}>{f.label}</span>
          ))}
        </div>
      </div>
    </Card>
  );
}

// ---------- post wall ----------

function PostTile({ p, onOpen }: { p: WeekPostView; onOpen: (p: WeekPostView) => void }) {
  return (
    <button
      type="button"
      className="si-card"
      onClick={() => onOpen(p)}
      aria-label={`Open ${p.short} ${p.formatLabel}${p.collab ? " collab" : ""}, ${p.metricLabel}`}
      style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", background: "#FFFFFF", border: `1px solid ${BORDER}`, borderRadius: R.m, overflow: "hidden", minWidth: 0 }}
    >
      <div style={{ position: "relative", aspectRatio: "4 / 5", background: "#F2F2F2", overflow: "hidden" }}>
        {p.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img width={400} height={500} src={p.img} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...T.meta, color: MUTED }}>No preview</span>
        )}
        <span style={{ position: "absolute", top: SP.s, left: SP.s, right: SP.s, display: "flex", gap: SP.xs, alignItems: "flex-start", flexWrap: "wrap" }}>
          {p.multiple !== null && p.multiple >= 2 ? <Badge style={{ background: "#FFFFFF", color: INK }}>{times(p.multipleLabel.replace(" median", ""))}</Badge> : null}
          {p.unusual ? <Badge style={{ background: "#FBF1DC", color: "#6B4A00" }}>Unusual</Badge> : null}
          {p.collab ? <Badge style={{ background: "#FFFFFF", color: INK }}>Collab</Badge> : null}
          <span style={{ flex: "1 1 auto" }} />
          <Badge>{p.formatLabel}</Badge>
        </span>
        {p.format === "reel" && p.img ? (
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.88)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <PlayIcon size={16} />
          </span>
        ) : null}
        <span style={{ position: "absolute", left: SP.s, bottom: SP.s }}>
          <Badge style={{ ...T.small, fontWeight: 700 }}>{p.metricLabel}</Badge>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: `${SP.s}px ${SP.m}px` }}>
        <BrandLogo src={p.logo} size={20} />
        <span style={{ flex: "1 1 auto", minWidth: 0, ...T.meta, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.short}</span>
        <span style={{ flex: "none", ...T.meta, color: MUTED, ...NUM }}>{p.dayLabel.slice(4)}</span>
      </div>
    </button>
  );
}

// ---------- stories ----------

function StoryRow({ s }: { s: WeekStoryBrand }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center", padding: `${SP.m}px 0`, borderTop: `1px solid ${BORDER}` }}>
      <div style={{ flex: "0 0 168px", display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
        <BrandLogo src={s.logo} size={32} style={s.n ? { border: `2px solid ${s.color}` } : undefined} />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 700 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.short}</span>
            {s.me ? <YouTag /> : null}
          </span>
          <span style={{ ...T.meta, color: MUTED }}>{s.cadenceLabel}</span>
        </div>
        <b style={{ marginLeft: "auto", ...T.statSm, color: s.n ? INK : "#B5B5B5" }}>{s.n}</b>
      </div>
      <div className="si-scroll" style={{ flex: "1 1 260px", minWidth: 0, display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
        {s.thumbs.map((t) => (
          <span key={t.id} title={`${t.timeLabel} UTC${t.stickers.length ? " · " + t.stickers.map((k) => STICKER[k] ?? k).join(", ") : ""}`} style={{ position: "relative", flex: "none", width: 48, height: 84, borderRadius: R.s, overflow: "hidden", background: "#F2F2F2" }}>
            {t.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img width={400} height={500} src={t.img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : (
              <span aria-label="No preview captured" role="img" style={{ position: "absolute", inset: 0, background: "#3A3A3A", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PlayIcon size={14} color="#A3A3A3" />
              </span>
            )}
            <span style={{ position: "absolute", left: 2, right: 2, bottom: 2, fontSize: 10, lineHeight: "12px", fontWeight: 700, color: "#FFFFFF", textShadow: "0 1px 2px rgba(0,0,0,0.8)", textAlign: "center", ...NUM }}>{t.timeLabel}</span>
          </span>
        ))}
        {s.n === 0 ? <span style={{ ...T.meta, color: MUTED, alignSelf: "center" }}>No stories live</span> : null}
      </div>
      {s.stickers.length ? (
        <div style={{ flex: "1 1 100%", display: "flex", flexWrap: "wrap", gap: SP.xs }}>
          {s.stickers.map((k) => (
            <span key={k.k} style={{ ...T.meta, padding: "2px 8px", borderRadius: R.pill, background: ["poll", "question", "quiz", "countdown", "link"].includes(k.k) ? GOOD_BG : "#F2F2F2", color: ["poll", "question", "quiz", "countdown", "link"].includes(k.k) ? GOOD : INK, whiteSpace: "nowrap" }}>
              {STICKER[k.k] ?? k.k} <b style={NUM}>{k.n}</b>
            </span>
          ))}
          {s.n > 0 && s.withLink === 0 ? <span style={{ ...T.meta, padding: "2px 8px", borderRadius: R.pill, background: BAD_BG, color: BAD }}>No link sticker</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function Stories({ w }: { w: WeekView }) {
  const st = w.stories;
  return (
    <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: SP.s }}>
        <H3>Stories live now</H3>
        <span style={{ ...T.meta, color: MUTED }}>{st.capturedLabel}</span>
      </div>
      {st.brands.map((s) => (
        <StoryRow key={s.brand} s={s} />
      ))}
      <span style={{ ...T.meta, color: MUTED, display: "flex", gap: 6, alignItems: "center" }}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A10 10 0 0122 12a17 17 0 01-3 3.9M6.1 6.1A17 17 0 002 12s4 7 10 7a9.6 9.6 0 004-.9" />
        </svg>
        {st.note}
      </span>
    </Card>
  );
}

function Takeaways({ w }: { w: WeekView }) {
  const theme = useTheme();
  const tone = (c: string) => (c === BAD ? BAD : c === GOOD ? GOOD : c.toUpperCase() === "#E0A43A" ? SERIES[2] : theme.primary);
  return (
    <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
      <H3>What the week says</H3>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.m }}>
        {w.insights.map((x) => (
          <li key={x.h} style={{ display: "flex", gap: SP.s, minWidth: 0, paddingTop: SP.s, borderTop: `1px solid ${BORDER}` }}>
            <span aria-hidden="true" style={{ flex: "none", width: 8, height: 8, marginTop: 6, borderRadius: 2, background: tone(x.c) }} />
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <b style={{ ...T.small, fontWeight: 700 }}>{x.h}</b>
              <span style={{ ...T.meta, color: MUTED }}>{x.p}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ---------- main ----------

export default function WeeklyInstagram({ d, go, open }: Pick<ScreenProps, "d" | "go" | "open">) {
  const [which, setWhich] = useState<Which>("this");
  const [wall, setWall] = useState<"out" | "all">("out");
  const [sel, setSel] = useState<Item | null>(null);
  const w = d.week;
  if (!w || w.empty) return null;
  const onOpen = (p: WeekPostView) => setSel(weekPostItem(p));
  const list = wall === "out" ? w.outliers : w.posts;

  return (
    <section aria-labelledby="si-week-h" style={{ display: "flex", flexDirection: "column", gap: SP.xl }}>
      <SectionHead
        title={<span id="si-week-h">This week on Instagram</span>}
        sub={`Reels, carousels, images, collabs and stories, ${w.thisWeek.label} vs ${w.lastWeek.label}`}
      >
        <Live>{w.source}</Live>
      </SectionHead>

      {w.dominant ? <Hero w={w} onOpen={onOpen} /> : <Card style={{ ...T.body, color: MUTED }}>{w.headline.body}</Card>}

      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
          <H3>Brand scorecards</H3>
          <span style={{ flex: "1 1 auto" }} />
          <SegTabs
            label="Week"
            idPrefix="si-week"
            value={which}
            onChange={setWhich}
            options={[
              { key: "this", label: `This week, ${w.thisWeek.label}` },
              { key: "last", label: `Last week, ${w.lastWeek.label}` },
            ]}
          />
        </div>
        <div id="si-week-panel" role="tabpanel" aria-labelledby={`si-week-${which}`} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(190px, 100%), 1fr))", gap: SP.m }}>
          {w.brands.map((b) => (
            <ScoreCard key={b.brand} b={b} which={which} total={w.brands.length} />
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.xs}px ${SP.l}px`, ...T.meta, color: MUTED }}>
          {SEG.filter((s) => which === "this" || s.k !== "story").map((s) => (
            <span key={s.k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: s.c }} />
              {s.label[0].toUpperCase() + s.label.slice(1)}
            </span>
          ))}
          <span>{w.rankBasis}</span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <H3>{wall === "out" ? "Standout posts this week" : `All ${w.posts.length} posts this week`}</H3>
            <span style={{ ...T.meta, color: MUTED }}>Badge = engagement vs the brand&apos;s own median post. Tap to open.</span>
          </div>
          <span style={{ flex: "1 1 auto" }} />
          <SegTabs
            label="Posts"
            value={wall}
            onChange={setWall}
            options={[
              { key: "out", label: `Standouts (${w.outliers.length})` },
              { key: "all", label: `All posts (${w.posts.length})` },
            ]}
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(150px, 45%), 1fr))", gap: SP.m }}>
          {list.map((p) => (
            <PostTile key={p.shortcode} p={p} onOpen={onOpen} />
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: SP.m, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
          <Formats w={w} />
          {w.insights.length ? <Takeaways w={w} /> : null}
        </div>
        <Stories w={w} />
      </div>

      {/* The tab's Moves section carries these when it has any; one moves list per tab. */}
      {w.actions.length && !d.tabs?.content?.moves?.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
            <H3>Moves for next week</H3>
            <span style={{ flex: "1 1 auto" }} />
            <Button light onClick={() => go("comp")}>
              See competitor profiles
            </Button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: SP.m }}>
            {w.actions.map((a, i) => (
              <ActionCard key={a.title} n={i + 1} title={a.title} why={a.why} do={a.do} outcome={a.outcome} impact={a.impact} effort={a.effort} />
            ))}
          </div>
        </div>
      ) : null}

      <ul style={{ margin: 0, paddingLeft: SP.l, ...T.meta, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
        {w.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>

      <DetailModal
        item={sel}
        items={d.items}
        open={(it) => {
          setSel(null);
          open(it);
        }}
        onClose={() => setSel(null)}
      />
    </section>
  );
}
