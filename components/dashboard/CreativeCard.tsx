"use client";

/** Creative card used in every grid (prototype ccard()). Clicking it opens the detail modal. */
import type { CSSProperties } from "react";
import type { Item } from "@/lib/model/dashboard";
import { BORDER, MUTED, css, useTheme } from "./ui";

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
  const pill: CSSProperties = { position: "absolute", top: 10, padding: "4px 10px", borderRadius: 999, color: "#FFFFFF", fontSize: 11 };
  return (
    <button
      type="button"
      onClick={() => open(item)}
      aria-label={`Open ${item.brand} ${item.kind}`}
      style={{
        all: "unset",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        background: "#FFFFFF",
        border: `1px solid ${BORDER}`,
        borderRadius: 18,
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <div style={{ position: "relative", width: "100%", background: "#F2F2F2", overflow: "hidden", ...mediaStyle }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.image} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        {item.top ? <span style={{ ...pill, left: 10, background: theme.accent, fontWeight: 700 }}>Top performer</span> : null}
        <span style={{ ...pill, right: 10, background: "rgba(11,10,11,0.78)", fontWeight: 600 }}>{item.kind}</span>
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
            left: 10,
            bottom: 10,
            padding: "6px 10px",
            borderRadius: 10,
            background: "rgba(11,10,11,0.82)",
            color: "#FFFFFF",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {item.engLabel}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.logo}
          alt=""
          style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover", border: `1px solid ${BORDER}`, flex: "none" }}
        />
        <span
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            fontSize: 12,
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {item.title}
        </span>
        <span style={{ fontSize: 11, color: MUTED, whiteSpace: "nowrap" }}>{item.dateLabel}</span>
      </div>
    </button>
  );
}
