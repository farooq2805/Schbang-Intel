"use client";

/**
 * Detail drawer for one good-fit creator: bio, numbers, every fit reason with
 * its points, flags, recent posts (linking to Instagram), the reel that
 * surfaced them and the Shortlist toggle. Escape closes, Tab stays inside,
 * focus returns to the card that opened it; arrow keys step through the list.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { ProspectView } from "@/lib/model/dashboard";
import { BAD, BG, BORDER, BORDER_STRONG, H3, INK, MUTED, NUM, R, SP, SUBTLE, T, sx, useTheme } from "../ui";
import {
  FLAG_STYLE,
  FitBar,
  IconBookmark,
  IconChevron,
  IconClose,
  IconExternal,
  IconPlay,
  IconVerified,
  PILL,
  Pic,
  Thumb,
  playsOf,
} from "./parts";

const BTN: CSSProperties = {
  fontFamily: "inherit",
  minHeight: 44,
  borderRadius: R.pill,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: SP.s,
  ...T.small,
  fontWeight: 600,
  cursor: "pointer",
  textDecoration: "none",
};
const ICON_BTN: CSSProperties = { ...BTN, width: 44, padding: 0, border: `1px solid ${BORDER_STRONG}`, background: "#FFFFFF", color: INK };

function Block({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: SP.s }}>
        <H3>{title}</H3>
        {aside ? <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}>{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

export default function CreatorDrawer({
  p,
  index,
  total,
  onClose,
  onStep,
  shortlisted,
  onToggle,
}: {
  p: ProspectView | null;
  index: number;
  total: number;
  onClose: () => void;
  onStep: (delta: number) => void;
  shortlisted: boolean;
  onToggle: (u: string) => void;
}) {
  const theme = useTheme();
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const isOpen = p !== null;

  // Escape, arrow keys, focus trap, scroll lock.
  useEffect(() => {
    if (!isOpen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        onStep(e.key === "ArrowRight" ? 1 : -1);
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const els = panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!panel.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [isOpen, onClose, onStep]);

  const u = p?.u;
  useEffect(() => {
    if (!u) return;
    closeBtn.current?.focus();
    panel.current?.scrollTo?.({ top: 0 });
  }, [u]);

  if (!p) return null;
  const plays = playsOf(p);
  const maxPts = Math.max(...p.fitReasons.map((r) => Math.abs(r.pts)), 1);

  return (
    <div
      className="gf-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(11,10,11,0.56)", display: "flex", justifyContent: "flex-end" }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gf-drawer-title"
        className="gf-drawer"
        style={{
          width: "min(580px, 100vw)",
          height: "100%",
          background: "#FFFFFF",
          borderRadius: "20px 0 0 20px",
          overflowY: "auto",
          overscrollBehavior: "contain",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 1,
            background: "rgba(255,255,255,0.96)",
            borderBottom: `1px solid ${BORDER}`,
            padding: "12px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <button type="button" aria-label="Previous creator" onClick={() => onStep(-1)} disabled={total < 2} style={ICON_BTN}>
            <IconChevron dir="left" />
          </button>
          <button type="button" aria-label="Next creator" onClick={() => onStep(1)} disabled={total < 2} style={ICON_BTN}>
            <IconChevron dir="right" />
          </button>
          <span style={{ ...T.meta, fontWeight: 400, color: MUTED, ...NUM }}>
            {index + 1} of {total}
          </span>
          <span style={{ flex: "1 1 auto" }} />
          <button ref={closeBtn} type="button" aria-label="Close details" onClick={onClose} style={ICON_BTN}>
            <IconClose />
          </button>
        </div>

        <div style={{ padding: "24px 24px 32px", display: "flex", flexDirection: "column", gap: SP.xl }}>
          <header style={{ display: "flex", gap: SP.l, alignItems: "center", flexWrap: "wrap" }}>
            <Pic p={p} size={88} ring={BORDER_STRONG} />
            <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0, flex: "1 1 220px" }}>
              <span style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                <h2 id="gf-drawer-title" style={{ margin: 0, ...T.h2 }}>
                  {p.name}
                </h2>
                {p.verified ? <IconVerified size={18} /> : null}
              </span>
              <span style={{ ...T.small, color: MUTED }}>
                @{p.u}
                {p.category ? `, ${p.category}` : ""}
              </span>
              <span style={{ display: "flex", flexWrap: "wrap", gap: SP.s, paddingTop: SP.xs }}>
                <span style={PILL}>{p.tierLabel}</span>
                <span style={PILL}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: p.nicheDot }} />
                  {p.niche}
                </span>
              </span>
            </div>
          </header>

          <div style={{ display: "flex", gap: SP.s, flexWrap: "wrap" }}>
            <a
              href={p.link}
              target="_blank"
              rel="noopener noreferrer"
              className="si-btn"
              style={sx(BTN, { flex: "1 1 200px", padding: "0 16px", background: INK, color: "#FFFFFF", border: `1px solid ${INK}` })}
            >
              Open profile on Instagram <IconExternal size={14} />
            </a>
            <button
              type="button"
              aria-pressed={shortlisted}
              onClick={() => onToggle(p.u)}
              style={sx(BTN, {
                flex: "1 1 160px",
                padding: "0 16px",
                background: shortlisted ? "#F2F2F2" : "#FFFFFF",
                color: INK,
                border: `1px solid ${shortlisted ? INK : BORDER_STRONG}`,
              })}
            >
              <IconBookmark filled={shortlisted} />
              {shortlisted ? "On your shortlist" : "Add to shortlist"}
            </button>
          </div>

          {p.bio ? (
            <p style={{ margin: 0, ...T.body, color: "#333333", whiteSpace: "pre-line", maxWidth: "65ch" }}>{p.bio}</p>
          ) : null}

          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: SP.s }}>
            {[
              { k: "Followers", v: p.followersLabel, s: p.tierLabel },
              { k: "Engagement", v: p.erLabel, s: p.sampleN ? `Median of ${p.sampleN} posts` : "Not enough visible likes" },
              { k: plays.what.startsWith("#") ? "Hashtag reel plays" : "Median reel plays", v: plays.label, s: plays.what.startsWith("#") ? "The reel that surfaced them" : "Recent reels" },
              { k: "Posting", v: p.postsPerWeekLabel, s: "Recent posts" },
            ].map((x) => (
              <div key={x.k} style={{ background: BG, borderRadius: R.m, padding: "12px 16px", display: "flex", flexDirection: "column", gap: SP.xs }}>
                <dt style={{ ...T.meta, color: MUTED }}>{x.k}</dt>
                <dd style={{ margin: 0, ...T.h2, fontWeight: 700, ...NUM, whiteSpace: "nowrap" }}>{x.v}</dd>
                <dd style={{ margin: 0, ...T.meta, fontWeight: 400, color: MUTED }}>{x.s}</dd>
              </div>
            ))}
          </dl>

          <Block title="Why this score">
            <FitBar fit={p.fit} label={p.fitLabel} primary={theme.primary} />
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
              {p.fitReasons.map((r) => (
                <li
                  key={r.t}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "44px minmax(0, 1fr)",
                    gap: SP.m,
                    alignItems: "start",
                    padding: "12px 0",
                    borderTop: "1px solid #F0F0F0",
                  }}
                >
                  <span
                    style={{
                      ...T.small,
                      fontWeight: 700,
                      ...NUM,
                      color: r.pts < 0 ? BAD : INK,
                      textAlign: "right",
                    }}
                  >
                    {r.pts > 0 ? `+${r.pts}` : r.pts}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
                    <span style={{ ...T.small, color: "#333333" }}>{r.t}</span>
                    <span aria-hidden="true" style={{ height: 4, borderRadius: 999, background: "#F2F1ED", overflow: "hidden" }}>
                      <span
                        style={{
                          display: "block",
                          height: "100%",
                          width: `${(Math.abs(r.pts) / maxPts) * 100}%`,
                          background: r.pts < 0 ? BAD : SUBTLE,
                          borderRadius: 999,
                        }}
                      />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Block>

          {p.flags.length ? (
            <Block title="Flags">
              <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
                {p.flags.map((f) => (
                  <span key={f.t} style={sx(PILL, FLAG_STYLE[f.tone], { padding: "4px 12px", whiteSpace: "normal" })}>
                    {f.t}
                  </span>
                ))}
              </div>
            </Block>
          ) : null}

          {p.surfaced ? (
            <Block title="The reel that surfaced them" aside={`#${p.surfaced.hashtag}, ${p.surfaced.dateLabel}`}>
              <a
                href={p.surfaced.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Watch the #${p.surfaced.hashtag} reel on Instagram (new tab)`}
                className="gf-tlink si-card"
                style={{ display: "flex", gap: SP.l, alignItems: "stretch", textDecoration: "none", color: INK, border: `1px solid ${BORDER}`, borderRadius: R.m, padding: SP.m }}
              >
                <span className="gf-zoom" style={{ position: "relative", width: 96, flex: "none", aspectRatio: "9 / 16", borderRadius: R.s, background: "#EFEEEA" }}>
                  <Thumb src={p.surfaced.thumb} />
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: "50%",
                      top: "50%",
                      transform: "translate(-50%,-50%)",
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.94)",
                      color: INK,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <IconPlay size={16} />
                  </span>
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0, padding: "4px 0" }}>
                  <span style={{ display: "flex", gap: SP.l, flexWrap: "wrap" }}>
                    <span>
                      <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{p.surfaced.plays ?? "–"}</span>
                      <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}> plays</span>
                    </span>
                    <span>
                      <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{p.surfaced.likes}</span>
                      <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}> likes</span>
                    </span>
                  </span>
                  <span style={{ ...T.small, color: "#333333", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical" }}>
                    {p.surfaced.caption || "(no caption)"}
                  </span>
                  <span style={{ marginTop: "auto", ...T.meta, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: SP.xs }}>
                    Watch on Instagram <IconExternal size={13} />
                  </span>
                </span>
              </a>
            </Block>
          ) : null}

          <Block title="Recent posts" aside={p.thumbs.length ? "Open on Instagram" : undefined}>
            {p.thumbs.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
                {p.thumbs.map((t) => (
                  <a
                    key={t.url}
                    href={t.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gf-tlink"
                    aria-label={`${t.kind} on Instagram: ${t.caption || "no caption"} (new tab)`}
                    style={{ display: "flex", flexDirection: "column", gap: SP.xs, textDecoration: "none", color: INK, minWidth: 0 }}
                  >
                    <span className="gf-zoom" style={{ position: "relative", aspectRatio: "4 / 5", borderRadius: R.m, background: "#EFEEEA" }}>
                      <Thumb src={t.src} />
                      <span
                        style={{
                          position: "absolute",
                          right: 8,
                          top: 8,
                          padding: "0 8px",
                          borderRadius: R.pill,
                          background: "rgba(11,10,11,0.78)",
                          color: "#FFFFFF",
                          ...T.meta,
                        }}
                      >
                        {t.kind}
                      </span>
                    </span>
                    <span style={{ ...T.meta, fontWeight: 400, color: MUTED, ...NUM }}>
                      {t.plays ? `${t.plays} plays, ` : ""}
                      {t.likes === "Hidden" ? "Likes hidden" : `${t.likes} likes`}
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <span style={{ ...T.small, color: MUTED }}>No post images stored for this creator. Their profile link above shows the latest posts.</span>
            )}
          </Block>

          {p.discoveredVia.length ? (
            <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}>Found through {p.discoveredVia.map((h) => `#${h}`).join(", ")}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
