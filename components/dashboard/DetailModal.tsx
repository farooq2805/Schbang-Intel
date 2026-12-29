"use client";

/** Creative detail dialog. */
import { useEffect, useRef } from "react";
import type { Item, Metric } from "@/lib/model/dashboard";
import { PlayIcon } from "./CreativeCard";
import { BG, BORDER, BORDER_STRONG, INK, MUTED, NUM, T, useTheme } from "./ui";

/** Three items from other brands on the same source, highest `eng` first (prototype `similar`). */
export function similarItems(sel: Item, items: Item[], n = 3): Item[] {
  return items
    .filter((i) => i.brand !== sel.brand && i.src === sel.src)
    .slice()
    .sort((a, b) => b.eng - a.eng)
    .slice(0, n);
}

/** Metrics that lead the panel when present, in this order; the rest go to the list below. */
const LEAD = ["Plays", "vs brand median", "Engagement rate", "Days live"];

/** Split the item's metrics into up to three lead tiles and the rest, keeping every metric. */
export function splitMetrics(metrics: Metric[]): { lead: Metric[]; rest: Metric[] } {
  const lead: Metric[] = [];
  for (const l of LEAD) {
    const m = metrics.find((x) => x.l === l);
    if (m && lead.length < 3) lead.push(m);
  }
  for (const m of metrics) if (lead.length < 3 && !lead.includes(m)) lead.push(m);
  return { lead, rest: metrics.filter((m) => !lead.includes(m)) };
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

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

  // While open: Escape closes, Tab stays inside the dialog, the app behind is
  // inert, page scroll is locked; on close focus returns to the opener.
  const isOpen = item !== null;
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const app = document.getElementById("top");
    const wasInert = app?.hasAttribute("inert") ?? false;
    app?.setAttribute("inert", "");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const root = scrollRef.current;
      if (!root) return;
      const els = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!els.length) return;
      const firstEl = els[0];
      const lastEl = els[els.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === firstEl || !root.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !root.contains(active))) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (!wasInert) app?.removeAttribute("inert");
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
  const { lead, rest } = splitMetrics(sel.metrics);
  const meta = [sel.channel, sel.kind, sel.dateLabel].filter(Boolean).join(", ");
  const titleId = `si-modal-title-${sel.id}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="si-modal-overlay"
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
        fontFamily: "var(--font-sora), Sora, system-ui, sans-serif",
        color: INK,
      }}
    >
      <div
        ref={scrollRef}
        className="si-modal"
        style={{
          background: "#FFFFFF",
          width: "100%",
          maxWidth: 1040,
          overflow: "auto",
          overscrollBehavior: "contain",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 3,
            minHeight: 72,
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 16px 12px 24px",
            background: "#FFFFFF",
            borderBottom: `1px solid ${BORDER}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={sel.logo}
            alt=""
            width={40}
            height={40}
            style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", border: `1px solid ${BORDER}`, flex: "none" }}
          />
          <div style={{ display: "flex", flexDirection: "column", flex: "1 1 auto", minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, ...T.title }}>
              {sel.brand}
            </h2>
            <span style={{ ...T.meta, color: MUTED }}>{meta}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="si-chip"
            style={{
              fontFamily: "inherit",
              width: 44,
              height: 44,
              borderRadius: "50%",
              border: `1px solid ${BORDER_STRONG}`,
              background: "#FFFFFF",
              color: INK,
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

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start" }}>
          <a
            href={sel.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={sel.watchLabel}
            className="si-modal-media"
            style={{
              flex: "1 1 380px",
              background: INK,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
            }}
          >
            {sel.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img width={400} height={500} src={sel.image} alt={sel.title} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
            ) : (
              <span style={{ ...T.meta, color: MUTED }}>Image not captured</span>
            )}
            {sel.isVideo ? (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  transform: "translate(-50%, -50%)",
                  width: 72,
                  height: 72,
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.94)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                }}
              >
                <PlayIcon size={32} color={INK} />
              </span>
            ) : null}
          </a>

          <div style={{ flex: "1 1 380px", padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: 24, minWidth: 0 }}>
            {sel.top ? (
              <span
                style={{
                  alignSelf: "flex-start",
                  padding: "4px 12px",
                  borderRadius: 999,
                  background: theme.accent,
                  color: INK,
                  ...T.meta,
                  fontWeight: 600,
                }}
              >
                {sel.src === "ig" ? "Well above its usual" : "Live 90+ days"}
              </span>
            ) : null}

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, lead.length)}, minmax(0, 1fr))`, gap: 8 }}>
                {lead.map((m, i) => (
                  <div key={i} style={{ background: BG, borderRadius: 14, padding: 12, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={{ ...T.meta, color: MUTED }}>{m.l}</span>
                    <b style={{ fontSize: 20, lineHeight: "26px", fontWeight: 700, ...NUM, overflowWrap: "anywhere" }}>{m.v}</b>
                  </div>
                ))}
              </div>
              {rest.length ? (
                <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "max-content minmax(0, 1fr)", gap: "8px 16px", padding: "0 4px" }}>
                  {rest.map((m, i) => (
                    <div key={i} style={{ display: "contents" }}>
                      <dt style={{ ...T.meta, color: MUTED, paddingTop: 1 }}>{m.l}</dt>
                      <dd style={{ margin: 0, ...T.small, fontWeight: 600, ...NUM, overflowWrap: "anywhere" }}>{m.v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>

            {sel.tags.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ margin: 0, ...T.small, fontWeight: 600 }}>Why it works</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {sel.tags.map((t) => (
                    <span key={t} style={{ padding: "4px 12px", borderRadius: 999, background: theme.primary, color: INK, ...T.meta, fontWeight: 600 }}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {sel.isIG ? (
              <>
                <dl
                  style={{
                    margin: 0,
                    display: "grid",
                    gridTemplateColumns: "max-content minmax(0, 1fr)",
                    gap: "8px 16px",
                    ...T.small,
                    background: BG,
                    borderRadius: 14,
                    padding: 16,
                  }}
                >
                  <dt style={{ color: MUTED }}>Theme</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>{sel.theme}</dd>
                  <dt style={{ color: MUTED }}>Audio</dt>
                  <dd style={{ margin: 0 }}>{sel.audio}</dd>
                  <dt style={{ color: MUTED }}>Hashtags</dt>
                  <dd style={{ margin: 0, overflowWrap: "anywhere" }}>{sel.hashtags}</dd>
                  <dt style={{ color: MUTED }}>Tagged</dt>
                  <dd style={{ margin: 0, overflowWrap: "anywhere" }}>{sel.mentions}</dd>
                </dl>
                {sel.comm.length ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <h3 style={{ margin: 0, ...T.small, fontWeight: 600 }}>What people are saying</h3>
                    {sel.comm.map((m, i) => (
                      <span key={i} style={{ ...T.small, padding: "8px 12px", borderRadius: "14px 14px 14px 4px", background: "#F2F2F2" }}>
                        “{m.t}”
                      </span>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}

            {sel.text ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ margin: 0, ...T.small, fontWeight: 600 }}>Copy</h3>
                <p style={{ margin: 0, ...T.small, lineHeight: "20px", color: "#333333", whiteSpace: "pre-line" }}>{sel.text}</p>
              </div>
            ) : null}

            <a
              href={sel.link}
              target="_blank"
              rel="noopener noreferrer"
              className="si-btn"
              style={{
                alignSelf: "flex-start",
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 999,
                background: INK,
                color: "#FFFFFF",
                ...T.small,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              {sel.watchLabel} ↗
            </a>

            {similar.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ margin: 0, ...T.small, fontWeight: 600 }}>Compare with competitors</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                  {similar.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => open(c)}
                      aria-label={`Open ${c.brand} creative`}
                      style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}
                    >
                      {c.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img width={400} height={500}
                          src={c.image}
                          alt=""
                          loading="lazy"
                          style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: 14, display: "block" }}
                        />
                      ) : (
                        <span style={{ width: "100%", aspectRatio: "1 / 1", borderRadius: 14, background: BG, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", ...T.meta, color: MUTED }}>Image not captured</span>
                      )}
                      <span style={{ ...T.meta, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.brand}</span>
                      <span style={{ ...T.meta, color: MUTED, ...NUM }}>{c.engLabel}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
