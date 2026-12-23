"use client";

/**
 * Every post this week, brand by brand (Social content, More detail): own
 * posts in date order, then collabs after a divider, each a thumbnail that
 * opens the post. The sampling notes of the week view sit under the strips.
 * Reads Dashboard.week (lib/insights/week.ts). The week's headline blocks
 * (who won, formats, stories) are the screen's evidence, in WeekEvidence.tsx.
 */
import type { WeekBrandStat, WeekPostView, WeekView } from "@/lib/model/dashboard";
import { PlayIcon } from "../CreativeCard";
import { YouTag } from "../kit";
import { BrandLogo } from "../ui";

const fmtK = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : String(Math.round(v)));
const fmtCount = (v: number | null) => (v === null ? "hidden" : fmtK(v));

function Tag({ children, light }: { children: string; light?: boolean }) {
  return (
    <span
      className="si-t-meta"
      style={{ padding: "0 6px", borderRadius: "var(--radius-chip)", fontWeight: 600, whiteSpace: "nowrap", background: light ? "#FFFFFF" : "rgba(11,10,11,0.82)", color: light ? "var(--ink)" : "#FFFFFF" }}
    >
      {children}
    </span>
  );
}

function StripTile({ p, onOpen }: { p: WeekPostView; onOpen: (p: WeekPostView) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(p)}
      className="si-card si-tap"
      aria-label={`Open ${p.short} ${p.formatLabel}${p.collab ? ` collab by @${p.owner}` : ""}, ${p.dayLabel}, ${fmtCount(p.likes)} likes, ${p.comments} comments`}
      style={{ all: "unset", cursor: "pointer", flex: "none", width: 112, display: "flex", flexDirection: "column", gap: 4 }}
    >
      <span style={{ position: "relative", display: "block", width: 112, height: 140, borderRadius: "var(--radius-inner)", overflow: "hidden", background: "var(--rival-track)", outline: p.collab ? "2px dashed var(--border-strong)" : undefined }}>
        {p.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img width={224} height={280} src={p.img} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: p.collab ? 0.85 : 1 }} />
        ) : (
          <span className="si-t-meta si-muted" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 8 }}>
            Image not captured
          </span>
        )}
        <span style={{ position: "absolute", top: 4, left: 4, right: 4, display: "flex", gap: 2, flexWrap: "wrap" }}>
          <Tag>{p.formatLabel}</Tag>
          {p.collab ? <Tag light>Collab</Tag> : null}
        </span>
        {p.format === "reel" && p.img ? (
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.88)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <PlayIcon size={12} />
          </span>
        ) : null}
      </span>
      <span className="si-t-meta si-num">
        {fmtCount(p.likes)} likes, {fmtK(p.comments)} comments
      </span>
      <span className="si-t-meta si-muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {p.collab ? `@${p.owner}` : p.dayLabel}
      </span>
    </button>
  );
}

/** Every post each brand published this week, own posts first, collabs after a divider. */
export function WeekPostStrips({ w, onOpen }: { w: WeekView; onOpen: (p: WeekPostView) => void }) {
  const mine = (b: WeekBrandStat) => w.posts.filter((p) => p.thisWeek && p.brand === b.brand);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span className="si-t-meta si-muted" style={{ paddingBottom: "var(--sp-2)" }}>
        Own posts in date order, then collabs (dashed: posted by another account, not counted in the brand&apos;s numbers). Tap a post to open it.
      </span>
      {w.brands.map((b) => {
        const ps = mine(b);
        const own = ps.filter((p) => !p.collab).sort((a, z) => a.postedAt.localeCompare(z.postedAt));
        const col = ps.filter((p) => p.collab).sort((a, z) => a.postedAt.localeCompare(z.postedAt));
        return (
          <div key={b.brand} style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-3)", alignItems: "flex-start", padding: "var(--sp-3) 0", borderTop: "1px solid var(--border)" }}>
            <div style={{ flex: "0 0 160px", display: "flex", alignItems: "center", gap: "var(--sp-2)", minWidth: 0 }}>
              <BrandLogo src={b.logo} size={32} />
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <span className="si-t-body" style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.short}</span>
                  {b.me ? <YouTag /> : null}
                </span>
                <span className="si-t-meta si-muted si-num">
                  {own.length} own{col.length ? `, ${col.length} collab${col.length === 1 ? "" : "s"}` : ""}
                </span>
              </div>
            </div>
            <div className="si-scroll" style={{ flex: "1 1 300px", minWidth: 0, display: "flex", gap: "var(--sp-2)", overflowX: "auto", paddingBottom: 4, alignItems: "flex-start" }}>
              {own.map((p) => (
                <StripTile key={p.shortcode} p={p} onOpen={onOpen} />
              ))}
              {!own.length ? (
                <span className="si-t-body si-muted" style={{ alignSelf: "center", padding: "0 var(--sp-2)" }}>
                  No own posts this week
                </span>
              ) : null}
              {col.length ? <span aria-hidden="true" style={{ flex: "none", width: 1, alignSelf: "stretch", background: "var(--border)", margin: "0 var(--sp-1)" }} /> : null}
              {col.map((p) => (
                <StripTile key={p.shortcode} p={p} onOpen={onOpen} />
              ))}
            </div>
          </div>
        );
      })}
      {w.notes.length ? (
        <ul className="si-t-meta si-muted" style={{ margin: 0, paddingLeft: "var(--sp-4)", paddingTop: "var(--sp-2)", display: "flex", flexDirection: "column", gap: 2 }}>
          {w.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
