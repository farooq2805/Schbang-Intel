"use client";

/**
 * The three evidence blocks of the Social content screen, built on the week
 * view (lib/insights/week.ts): who won the week (share of engagement and the
 * winning post), which format earns the most per post, and stories live at
 * capture. Sized to the kit's four type steps; the client is the only brand
 * in the client colour, every rival is one grey.
 */
import type { WeekPostView, WeekStoryBrand, WeekView } from "@/lib/model/dashboard";
import { PlayIcon } from "../CreativeCard";
import { YouTag } from "../kit";
import { BrandLogo } from "../ui";

const engOf = (b: WeekView["brands"][number]) => b.thisWeek.engClean ?? b.thisWeek.eng;

const ROW_GRID = "minmax(96px, 148px) minmax(0, 1fr) 48px";

/** One brand's name with its logo and the "You" tag. */
function BrandName({ b }: { b: { logo: string; short: string; me: boolean } }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-2)", minWidth: 0 }}>
      <BrandLogo src={b.logo} size={24} />
      <span className="si-t-body" style={{ fontWeight: b.me ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {b.short}
      </span>
      {b.me ? <YouTag /> : null}
    </span>
  );
}

/** A horizontal bar: the client in its colour, rivals in one grey, on a light track. */
function Bar({ pct, me, label }: { pct: number; me: boolean; label: string }) {
  return (
    <span role="img" aria-label={label} style={{ display: "block", height: 12, borderRadius: 6, background: "var(--rival-track)" }}>
      <span style={{ display: "block", height: 12, borderRadius: 6, width: `${Math.max(0, Math.min(100, pct))}%`, minWidth: pct > 0 ? 4 : 0, background: me ? "var(--client)" : "var(--rival)" }} />
    </span>
  );
}

/** "RiteBite: 1 own post, left out as unusual": the post count says when the share above leaves posts out. */
function ownPostsLine(b: WeekView["brands"][number]): string {
  const n = b.thisWeek.posts;
  const odd = Math.min(b.thisWeek.unusual ?? 0, n);
  const base = `${b.short}: ${n} own ${n === 1 ? "post" : "posts"}`;
  if (!odd) return base;
  if (odd === n) return `${base}, ${n === 1 ? "left out as unusual" : n === 2 ? "both left out as unusual" : "all left out as unusual"}`;
  return `${base} (${odd} left out as unusual)`;
}

/** E1: share of own-post engagement by brand, sorted, beside the post that won the week. */
export function WinnerEvidence({ w, onOpen }: { w: WeekView; onOpen: (p: WeekPostView) => void }) {
  const total = w.brands.reduce((s, b) => s + engOf(b), 0);
  const rows = [...w.brands]
    .map((b) => ({ b, pct: total > 0 ? Math.round((engOf(b) / total) * 100) : 0 }))
    .sort((x, y) => y.pct - x.pct);
  const unusual = w.brands.some((b) => b.thisWeek.engClean != null && b.thisWeek.engClean !== b.thisWeek.eng);
  const p = w.dominant?.post ?? null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-5)", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
        <span className="si-t-meta si-muted">
          Share of likes + comments on each brand&apos;s own posts, {w.thisWeek.label}
          {unusual ? ". Unusual posts (likes far above comments) left out" : ""}
        </span>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
          {rows.map(({ b, pct }) => (
            <li key={b.brand} style={{ display: "grid", gridTemplateColumns: ROW_GRID, gap: "var(--sp-3)", alignItems: "center" }}>
              <BrandName b={b} />
              <Bar pct={pct} me={b.me} label={`${b.short} ${pct}%`} />
              <b className="si-t-body si-num" style={{ textAlign: "right" }}>
                {pct}%
              </b>
            </li>
          ))}
        </ol>
        <span className="si-t-meta si-muted">
          {rows.map(({ b }) => ownPostsLine(b)).join("; ")}
        </span>
      </div>
      {p ? (
        <button
          type="button"
          onClick={() => onOpen(p)}
          className="si-card si-tap"
          aria-label={`Open ${p.short}'s winning ${p.formatLabel}, ${p.metricLabel}`}
          style={{ all: "unset", cursor: "pointer", flex: "0 0 200px", maxWidth: "100%", display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}
        >
          <span style={{ position: "relative", display: "block", width: 200, maxWidth: "100%", aspectRatio: "4 / 5", borderRadius: "var(--radius-inner)", overflow: "hidden", background: "var(--rival-track)" }}>
            {p.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img width={400} height={500} src={p.img} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : (
              <span className="si-t-meta si-muted" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                Image not captured
              </span>
            )}
            {p.format === "reel" && p.img ? (
              <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.9)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PlayIcon size={16} />
              </span>
            ) : null}
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <b className="si-t-body">
              {p.short}, {p.formatLabel.toLowerCase()}
            </b>
            <span className="si-t-meta si-muted si-num">
              {p.metricLabel}, {p.dayLabel}
            </span>
          </span>
        </button>
      ) : null}
    </div>
  );
}

/** E2: median likes + comments per post by format (the basis of the format action), then each brand's posts per format. */
export function FormatEvidence({ w }: { w: WeekView }) {
  const totals = w.formatTotals.map((f) =>
    f.medEng !== undefined ? { ...f, posts: f.medPosts ?? f.posts, score: f.medEng, scoreLabel: f.medLabel ?? "–", per: "median per post" } : { ...f, score: f.avgEng, scoreLabel: f.avgLabel, per: "avg per post" },
  );
  const best = totals.filter((f) => f.posts > 0 && f.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const used = totals.filter((f) => f.posts > 0);
  const missing = totals.filter((f) => f.posts === 0);
  const cols = `minmax(120px, 1.4fr) repeat(${used.length}, minmax(64px, 1fr))`;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-4)" }}>
      <div className="si-g12" style={{ gap: "var(--gap-cards)" }}>
        {totals.map((f) => (
          <div
            key={f.k}
            className="si-span-4"
            style={{ background: "var(--bg)", borderRadius: "var(--radius-inner)", padding: "var(--sp-3) var(--sp-4)", display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}
          >
            <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
              {f.label}
              {best && f.k === best.k ? ", most per post" : ""}
            </span>
            {f.posts ? (
              <>
                <b className="si-t-title si-num">{f.scoreLabel}</b>
                <span className="si-t-meta si-muted si-num">
                  {f.per}, {f.posts} {f.posts === 1 ? "post" : "posts"}
                </span>
              </>
            ) : (
              <span className="si-t-body si-muted">No brand posted one</span>
            )}
          </div>
        ))}
      </div>
      {used.length ? (
        <div role="table" aria-label="Own posts per format, by brand" style={{ display: "flex", flexDirection: "column", width: "100%", maxWidth: 560 }}>
          <div role="row" style={{ display: "grid", gridTemplateColumns: cols, gap: "var(--sp-3)", padding: "var(--sp-2) 0" }}>
            <span role="columnheader" className="si-t-meta si-muted">
              Own posts this week
            </span>
            {used.map((f) => (
              <span key={f.k} role="columnheader" className="si-t-meta si-muted" style={{ textAlign: "right" }}>
                {f.label}
              </span>
            ))}
          </div>
          {w.brands.map((b) => (
            <div key={b.brand} role="row" style={{ display: "grid", gridTemplateColumns: cols, gap: "var(--sp-3)", alignItems: "center", padding: "var(--sp-2) 0", borderTop: "1px solid var(--border)" }}>
              <span role="cell" style={{ minWidth: 0 }}>
                <BrandName b={b} />
              </span>
              {used.map((f) => {
                const n = b.thisWeek.byFormat[f.k];
                return (
                  <b key={f.k} role="cell" className="si-t-body si-num" style={{ textAlign: "right", fontWeight: n ? 600 : 400, color: n ? "var(--ink)" : "var(--muted)" }}>
                    {n}
                  </b>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
      {missing.map((f) => {
        const one = f.k === "image" ? "single-image post" : f.label.toLowerCase().replace(/s$/, "");
        const collabs = w.posts.filter((p) => p.thisWeek && p.collab && p.format === f.k);
        return (
          <p key={f.k} className="si-t-body" style={{ margin: 0, padding: "var(--sp-3) var(--sp-4)", borderRadius: "var(--radius-inner)", background: "var(--bg)" }}>
            <b>No brand posted a {one} this week.</b>{" "}
            <span className="si-muted">
              {collabs.length
                ? `The only ${one}${collabs.length === 1 ? " came from a collab" : "s came from collabs"} (${collabs.map((p) => `@${p.owner} with ${p.short}`).join(", ")}), counted apart from own posts.`
                : `Every own post was a ${used.map((x) => x.label.toLowerCase().replace(/s$/, "")).join(" or ")}.`}
            </span>
          </p>
        );
      })}
    </div>
  );
}

const STICKER: Record<string, string> = {
  feed_post: "Reshared post",
  music: "Music",
  link: "Link",
  poll: "Poll",
  question: "Question",
  quiz: "Quiz",
  countdown: "Countdown",
  mention: "Mention",
  hashtag: "Hashtag",
  location: "Location",
  product: "Product",
};

const THUMBS = 8;

function StoryRow({ s, max }: { s: WeekStoryBrand; max: number }) {
  // Only stories with a captured preview get a picture; the rest are counted.
  const pics = s.thumbs.filter((t) => t.img).slice(0, THUMBS);
  const extra = s.n - pics.length;
  return (
    <li style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--sp-3) var(--sp-4)", padding: "var(--sp-3) 0", borderTop: "1px solid var(--border)" }}>
      <span style={{ flex: "0 0 200px", display: "grid", gridTemplateColumns: "minmax(0, 1fr) 32px", alignItems: "center", gap: "var(--sp-2)", minWidth: 0 }}>
        <BrandName b={s} />
        <b className="si-t-title si-num" style={{ textAlign: "right", color: s.n ? "var(--ink)" : "var(--muted)" }}>
          {s.n}
        </b>
      </span>
      <span style={{ flex: "1 1 120px", minWidth: 80 }}>
        <Bar pct={max ? (s.n / max) * 100 : 0} me={s.me} label={`${s.short}: ${s.n} stories live`} />
      </span>
      <span className="si-scroll" style={{ flex: "0 1 auto", minWidth: 0, display: "flex", gap: 4, overflowX: "auto", alignItems: "center" }}>
        {pics.map((t) => (
          <span
            key={t.id}
            title={`${t.timeLabel} UTC${t.stickers.length ? `, ${t.stickers.map((k) => STICKER[k] ?? k).join(", ")}` : ""}`}
            style={{ position: "relative", flex: "none", width: 32, height: 56, borderRadius: 4, overflow: "hidden", background: "var(--rival-track)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img width={64} height={112} src={t.img!} alt="" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </span>
        ))}
        {extra > 0 && pics.length ? <span className="si-t-meta si-muted si-num">+{extra}</span> : null}
        {s.n > 0 && !pics.length ? <span className="si-t-meta si-muted">No preview captured</span> : null}
        {s.n === 0 ? <span className="si-t-meta si-muted">None live</span> : null}
      </span>
      {s.n > 0 ? (
        <span className="si-t-meta si-muted" style={{ flex: "1 1 100%" }}>
          {[s.cadenceLabel, s.withLink ? `${s.withLink} with a link` : "no link sticker", ...s.stickers.filter((k) => k.k !== "link").map((k) => `${STICKER[k.k] ?? k.k} ${k.n}`)].join(", ")}
        </span>
      ) : null}
    </li>
  );
}

/** E3: stories live at capture, brand by brand, with what they carried. */
export function StoriesEvidence({ w }: { w: WeekView }) {
  const st = w.stories;
  const max = Math.max(0, ...st.brands.map((b) => b.n));
  const rows = [...st.brands].sort((a, b) => b.n - a.n);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
      <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {rows.map((s) => (
          <StoryRow key={s.brand} s={s} max={max} />
        ))}
      </ol>
      <span className="si-t-meta si-muted">{st.note}</span>
    </div>
  );
}
