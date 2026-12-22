"use client";

/**
 * One good-fit creator: picture, handle, tier and niche, three numbers, the
 * fit score, the top two reasons and a strip of recent posts. The main area is
 * one button that opens the detail drawer; Shortlist and the Instagram link
 * sit below it as their own controls.
 */
import type { ProspectView } from "@/lib/model/dashboard";
import { BG, BORDER, BORDER_STRONG, INK, MUTED, NUM, R, SP, T, sx, useTheme } from "../ui";
import { FLAG_STYLE, FitBar, IconBookmark, IconExternal, IconPlay, IconVerified, PILL, Pic, Thumb, playsOf } from "./parts";

export default function CreatorCard({
  p,
  onOpen,
  shortlisted,
  onToggle,
}: {
  p: ProspectView;
  onOpen: (p: ProspectView, opener: HTMLElement) => void;
  shortlisted: boolean;
  onToggle: (u: string) => void;
}) {
  const theme = useTheme();
  const plays = playsOf(p);
  const tie = p.flags.find((f) => f.tone === "bad");
  const clean = p.flags.find((f) => f.tone === "good");
  const reasons = p.fitReasons.filter((r) => r.pts > 0).slice(0, 2);
  const slots = [0, 1, 2];

  return (
    <article
      className="gf-card si-card"
      style={{
        background: "#FFFFFF",
        border: `1px solid ${shortlisted ? INK : BORDER}`,
        borderRadius: R.l,
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <button
        type="button"
        className="gf-main"
        onClick={(e) => onOpen(p, e.currentTarget)}
        aria-label={`Open details for @${p.u}, fit ${p.fit} of 100`}
        style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: SP.m, padding: SP.l, minWidth: 0 }}
      >
        <div style={{ display: "flex", gap: SP.m, alignItems: "center", minWidth: 0 }}>
          <Pic p={p} size={52} />
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
            <span style={{ display: "flex", alignItems: "center", gap: SP.xs, minWidth: 0 }}>
              <span style={{ ...T.title, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
              {p.verified ? <IconVerified /> : null}
            </span>
            <span style={{ ...T.meta, fontWeight: 400, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>@{p.u}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
          <span style={PILL}>{p.tierLabel}</span>
          <span style={PILL}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: p.nicheDot, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />
            {p.niche}
          </span>
        </div>

        <FitBar fit={p.fit} label={p.fitLabel} primary={theme.primary} />

        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
          {[
            { k: "Followers", v: p.followersLabel },
            { k: "Engagement", v: p.erLabel },
            { k: plays.what.startsWith("#") ? "Hashtag reel" : "Median reel", v: plays.label },
          ].map((s) => (
            <div key={s.k} style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <dt style={{ ...T.meta, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.k}</dt>
              <dd style={{ margin: 0, ...T.title, fontWeight: 700, ...NUM }}>{s.v}</dd>
            </div>
          ))}
        </dl>

        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
          {reasons.map((r) => (
            <li key={r.t} style={{ display: "flex", gap: SP.s, alignItems: "flex-start", ...T.meta, fontWeight: 400, color: "#333333" }}>
              <span
                style={{
                  flex: "none",
                  minWidth: 32,
                  textAlign: "center",
                  borderRadius: R.s,
                  background: BG,
                  ...T.meta,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                +{r.pts}
              </span>
              <span>{r.t}</span>
            </li>
          ))}
        </ul>

        {p.thumbs.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
            {slots.map((i) => {
              const t = p.thumbs[i];
              if (!t) return null;
              return (
                <span key={i} className="gf-zoom" style={{ position: "relative", aspectRatio: "4 / 5", borderRadius: R.s, background: "#EFEEEA" }}>
                  {t ? (
                    <>
                      <Thumb src={t.src} />
                      <span
                        style={{
                          position: "absolute",
                          left: 4,
                          bottom: 4,
                          maxWidth: "calc(100% - 8px)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "0 4px",
                          borderRadius: R.s,
                          background: "rgba(11,10,11,0.78)",
                          color: "#FFFFFF",
                          ...T.meta,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          ...NUM,
                        }}
                      >
                        {t.plays ? <IconPlay size={12} /> : null}
                        {t.plays ?? (t.likes === "Hidden" ? "Likes hidden" : `${t.likes} likes`)}
                      </span>
                    </>
                  ) : null}
                </span>
              );
            })}
          </div>
        ) : (
          <span style={{ ...T.meta, fontWeight: 400, color: MUTED, padding: "8px 12px", borderRadius: R.s, background: BG }}>No post images stored for this creator</span>
        )}

        {tie || clean ? (
          <span style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            <span style={sx(PILL, FLAG_STYLE[(tie ?? clean)!.tone], { whiteSpace: "normal" })}>{(tie ?? clean)!.t}</span>
          </span>
        ) : null}
      </button>

      <div style={{ marginTop: "auto", display: "flex", gap: SP.s, padding: "0 16px 16px" }}>
        <button
          type="button"
          className={shortlisted ? "gf-chip-btn si-tap" : "gf-chip-btn si-chip"}
          aria-pressed={shortlisted}
          onClick={() => onToggle(p.u)}
          style={{
            fontFamily: "inherit",
            flex: "1 1 auto",
            minHeight: 40,
            borderRadius: 999,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: SP.s,
            ...T.small,
            fontWeight: 600,
            cursor: "pointer",
            background: shortlisted ? INK : "#FFFFFF",
            color: shortlisted ? "#FFFFFF" : INK,
            border: `1px solid ${shortlisted ? INK : BORDER_STRONG}`,
          }}
        >
          <IconBookmark filled={shortlisted} />
          {shortlisted ? "Shortlisted" : "Shortlist"}
        </button>
        <a
          href={p.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open @${p.u} on Instagram (new tab)`}
          className="gf-chip-btn si-chip"
          style={{
            flex: "none",
            minHeight: 40,
            padding: "0 16px",
            borderRadius: R.pill,
            border: `1px solid ${BORDER_STRONG}`,
            background: "#FFFFFF",
            display: "inline-flex",
            alignItems: "center",
            gap: SP.s,
            ...T.small,
            fontWeight: 600,
            color: INK,
            textDecoration: "none",
          }}
        >
          Instagram <IconExternal size={14} />
        </a>
      </div>
    </article>
  );
}

