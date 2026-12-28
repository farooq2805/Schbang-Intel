"use client";

/** Creative card used in every grid. Clicking it opens the detail modal. */
import type { CSSProperties } from "react";
import type { Item } from "@/lib/model/dashboard";
import { BORDER, INK, MUTED, css, useTheme } from "./ui";

export function PlayIcon({ size = 20, color = "#0B0A0B" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill={color} />
    </svg>
  );
}

export default function CreativeCard({
  item,
  open,
  media = "aspect-ratio: 4 / 5",
}: {
  item: Item;
  open: (item: Item) => void;
  /** CSS fragment or style for the media box size (prototype `h` argument), default "aspect-ratio: 4 / 5". */
  media?: string | CSSProperties;
}) {
  const theme = useTheme();
  const mediaStyle = typeof media === "string" ? css(media) : media;
  const pill: CSSProperties = {
    position: "absolute",
    top: 8,
    padding: "2px 8px",
    borderRadius: 999,
    color: "#FFFFFF",
    fontSize: 12,
    lineHeight: "16px",
  };
  // Ad cards already show "Nd live" / "Nd served" on the media; the footer would repeat it.
  const showDate = item.src === "ig" || !item.engLabel;
  return (
    <button
      type="button"
      className="si-card"
      onClick={() => open(item)}
      aria-label={`Open ${item.brand} ${item.kind}`}
      style={{
        all: "unset",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        background: "#FFFFFF",
        border: `1px solid ${BORDER}`,
        borderRadius: 20,
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <div style={{ position: "relative", width: "100%", background: "#F2F2F2", overflow: "hidden", ...mediaStyle }}>
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img width={400} height={500} src={item.image} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 12, textAlign: "center", fontSize: 12, color: MUTED }}>Image not captured</span>
        )}
        {/* One row for both badges so they never overlap on narrow (2-up phone) cards: "Top performer" truncates first. */}
        <span style={{ position: "absolute", top: 8, left: 8, right: 8, display: "flex", gap: 4, alignItems: "flex-start", pointerEvents: "none" }}>
          {item.top ? (
            <span
              title="Top performer"
              style={{ ...pill, position: "static", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", background: theme.accent, color: INK, fontWeight: 600 }}
            >
              Top performer
            </span>
          ) : null}
          <span style={{ ...pill, position: "static", flex: "none", marginLeft: "auto", whiteSpace: "nowrap", background: "rgba(11,10,11,0.78)", fontWeight: 600 }}>{item.kind}</span>
        </span>
        {item.isVideo ? (
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: 48,
              height: 48,
              borderRadius: "50%",
              background: "rgba(255,255,255,0.9)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <PlayIcon />
          </span>
        ) : null}
        <span
          style={{
            position: "absolute",
            left: 8,
            bottom: 8,
            padding: "4px 8px",
            borderRadius: 8,
            background: "rgba(11,10,11,0.82)",
            color: "#FFFFFF",
            fontSize: 13,
            lineHeight: "18px",
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {item.engLabel}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 12 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img width={22} height={22}
          src={item.logo}
          alt=""
          style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover", border: `1px solid ${BORDER}`, flex: "none" }}
        />
        <span
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            fontSize: 13,
            lineHeight: "18px",
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {item.title}
        </span>
        {showDate && item.dateLabel ? (
          <span style={{ flex: "none", fontSize: 12, lineHeight: "16px", color: MUTED, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
            {item.dateLabel}
          </span>
        ) : null}
      </div>
    </button>
  );
}
