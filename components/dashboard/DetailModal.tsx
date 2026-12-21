"use client";

/** Creative detail dialog (prototype `modal`). */
import { useEffect, useRef } from "react";
import type { Item } from "@/lib/model/dashboard";
import { PlayIcon } from "./CreativeCard";
import { BG, BORDER, INK, MUTED, useTheme } from "./ui";

/** Three items from other brands on the same source, highest `eng` first (prototype `similar`). */
export function similarItems(sel: Item, items: Item[], n = 3): Item[] {
  return items
    .filter((i) => i.brand !== sel.brand && i.src === sel.src)
    .slice()
    .sort((a, b) => b.eng - a.eng)
    .slice(0, n);
}

export default function DetailModal({
  item,
  items,
  open,
  onClose,
}: {
  item: Item | null;
  items: Item[]; // all creatives (d.items), for "Compare with competitors"
  open: (item: Item) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Escape closes; remember and restore focus; lock page scroll while open.
  const isOpen = item !== null;
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [isOpen, onClose]);

  // Focus the close button (and scroll to top) whenever a new item opens.
  const id = item?.id;
  useEffect(() => {
    if (!id) return;
    closeRef.current?.focus();
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [id]);

  if (!item) return null;
  const sel = item;
  const similar = similarItems(sel, items);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Creative details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(11,10,11,0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        boxSizing: "border-box",
      }}
    >
      <div
        ref={scrollRef}
        style={{
          background: "#FFFFFF",
          borderRadius: 28,
          width: "100%",
          maxWidth: 1040,
          maxHeight: "92vh",
          overflow: "auto",
          display: "flex",
          flexWrap: "wrap",
        }}
      >
        <a
          href={sel.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={sel.watchLabel}
          style={{
            flex: "1 1 380px",
            alignSelf: "flex-start",
            position: "sticky",
            top: 0,
            height: "min(92vh, 840px)",
            minHeight: 420,
            background: INK,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 0 76px",
            boxSizing: "border-box",
            textDecoration: "none",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sel.image} alt={sel.title} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
          {sel.isVideo ? (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
                width: 84,
                height: 84,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.94)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
              }}
            >
              <PlayIcon size={34} color={theme.accent} />
            </span>
          ) : null}
          <span
            style={{
              position: "absolute",
              left: 16,
              right: 16,
              bottom: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 46,
              borderRadius: 999,
              background: theme.accent,
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            {sel.watchLabel} ↗
          </span>
        </a>

        <div style={{ flex: "1 1 380px", padding: 26, display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sel.logo}
              alt=""
              style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", border: `1px solid ${BORDER}` }}
            />
            <div style={{ display: "flex", flexDirection: "column", flex: "1 1 auto" }}>
              <b style={{ fontSize: 16 }}>{sel.brand}</b>
              <span style={{ fontSize: 12, color: MUTED }}>
                {sel.channel} · {sel.kind} · {sel.dateLabel}
              </span>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              style={{
                fontFamily: "inherit",
                fontStyle: "inherit",
                lineHeight: "inherit",
                fontSize: "inherit",
                fontWeight: "inherit",
                width: 44,
                height: 44,
                borderRadius: "50%",
                border: "1px solid #DADADA",
                background: "#FFFFFF",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "none",
              }}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          {sel.top ? (
            <span
              style={{
                alignSelf: "flex-start",
                padding: "5px 12px",
                borderRadius: 999,
                background: theme.accent,
                color: "#FFFFFF",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              Top performer
            </span>
          ) : null}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            {sel.metrics.map((m, i) => (
              <div key={i} style={{ background: BG, borderRadius: 14, padding: 12, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 11, color: MUTED }}>{m.l}</span>
                <b style={{ fontSize: 18 }}>{m.v}</b>
              </div>
            ))}
          </div>

          {sel.tags.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <b style={{ fontSize: 13 }}>Why it works</b>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {sel.tags.map((t) => (
                  <span key={t} style={{ padding: "6px 12px", borderRadius: 999, background: theme.primary, fontSize: 12, fontWeight: 700 }}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {sel.isIG ? (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "90px minmax(0, 1fr)",
                  gap: "6px 12px",
                  fontSize: 13,
                  background: BG,
                  borderRadius: 14,
                  padding: 14,
                }}
              >
                <span style={{ color: MUTED }}>Theme</span>
                <b>{sel.theme}</b>
                <span style={{ color: MUTED }}>Audio</span>
                <span>{sel.audio}</span>
                <span style={{ color: MUTED }}>Hashtags</span>
                <span style={{ overflowWrap: "anywhere" }}>{sel.hashtags}</span>
                <span style={{ color: MUTED }}>Tagged</span>
                <span style={{ overflowWrap: "anywhere" }}>{sel.mentions}</span>
              </div>
              {sel.comm.length ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <b style={{ fontSize: 13 }}>What people are saying</b>
                  {sel.comm.map((m, i) => (
                    <span
                      key={i}
                      style={{ fontSize: 13, lineHeight: "19px", padding: "10px 12px", borderRadius: "14px 14px 14px 4px", background: "#F2F2F2" }}
                    >
                      “{m.t}”
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <b style={{ fontSize: 13 }}>Copy</b>
            <span style={{ fontSize: 13, lineHeight: "20px", color: "#333333", whiteSpace: "pre-line" }}>{sel.text}</span>
          </div>

          <a
            href={sel.link}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              padding: "0 18px",
              borderRadius: 999,
              background: INK,
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: 13,
              textDecoration: "none",
            }}
          >
            {sel.watchLabel} ↗
          </a>

          {similar.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <b style={{ fontSize: 13 }}>Compare with competitors</b>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                {similar.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => open(c)}
                    aria-label={`Open ${c.brand} creative`}
                    style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.image}
                      alt=""
                      style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: 12, display: "block" }}
                    />
                    <span style={{ fontSize: 11, fontWeight: 600 }}>
                      {c.brand} · {c.engLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
