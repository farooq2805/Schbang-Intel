"use client";

/**
 * Building blocks of the website audit: Lighthouse score ring, Core Web
 * Vitals zone track, pass/warn/fail dot, source tag and the full-page
 * screenshot viewer. Status colours follow Google's own bands
 * (good / needs improvement / poor); the client is marked with its colours.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { CheckState, MetricState, SourceTag } from "@/lib/model/dashboard";
import { BAD, BAD_BG, BORDER, GOOD, GOOD_BG, INK, MUTED, NUM, R, SP, SUBTLE, T, sx } from "../ui";

export const WARN = "#B54708";
export const WARN_BG = "#FEF0C7";
/** Fill colours of Google's bands (graphics only; text uses GOOD / WARN / BAD). */
export const BAND = { good: "#12B76A", ni: "#F79009", poor: "#F04438", na: "#D0D0D0" } as const;

export function lhBand(v: number | null): keyof typeof BAND {
  if (v === null) return "na";
  return v >= 90 ? "good" : v >= 50 ? "ni" : "poor";
}
export const BAND_TEXT: Record<MetricState, string> = { good: GOOD, ni: WARN, poor: BAD, na: MUTED };
export const BAND_LABEL: Record<MetricState, string> = { good: "Good", ni: "Needs work", poor: "Poor", na: "n/a" };

/** Lighthouse-style score ring. null renders "n/a". */
export function Ring({ v, label, size = 56 }: { v: number | null; label: string; size?: number }) {
  const band = lhBand(v);
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = v === null ? 0 : Math.max(0, Math.min(100, v)) / 100;
  return (
    <span
      role="img"
      aria-label={`${label}: ${v === null ? "not available" : `${v} of 100`}`}
      style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: SP.xs, minWidth: size }}
    >
      <span style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill={band === "na" ? "#F4F4F4" : `${BAND[band]}1A`} stroke="#EDEDED" strokeWidth={stroke} />
          {v !== null ? (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={BAND[band]}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${c * frac} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null}
        </svg>
        <span
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            ...NUM,
            fontSize: size >= 56 ? 16 : 13,
            fontWeight: 700,
            color: v === null ? MUTED : BAND_TEXT[band === "na" ? "na" : band],
          }}
        >
          {v === null ? "n/a" : v}
        </span>
      </span>
      <span style={{ ...T.meta, color: MUTED, whiteSpace: "nowrap" }}>{label}</span>
    </span>
  );
}

/** Pass / warn / fail / n.a. marker with a text alternative. */
export function StateDot({ state, size = 20 }: { state: CheckState; size?: number }) {
  const m = {
    pass: { bg: GOOD_BG, fg: GOOD, ch: "✓", t: "Pass" },
    warn: { bg: WARN_BG, fg: WARN, ch: "!", t: "Warning" },
    fail: { bg: BAD_BG, fg: BAD, ch: "✕", t: "Fail" },
    na: { bg: "#F2F2F2", fg: SUBTLE, ch: "–", t: "Not applicable" },
  }[state];
  return (
    <span
      role="img"
      aria-label={m.t}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: m.bg,
        color: m.fg,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 12,
        fontWeight: 700,
        flex: "none",
        lineHeight: 1,
      }}
    >
      {m.ch}
    </span>
  );
}

/** "Measured" / "Expert review, estimate" tag. */
export function SourceBadge({ source, label }: { source: SourceTag; label?: string }) {
  const est = source === "estimate";
  return (
    <span
      style={{
        ...T.meta,
        fontWeight: 600,
        padding: "2px 8px",
        borderRadius: R.pill,
        whiteSpace: "nowrap",
        background: est ? "#F2F0FF" : "#EEF4FF",
        color: est ? "#53389E" : "#1D3A7A",
        border: `1px dashed ${est ? "#B9A7F0" : "transparent"}`,
      }}
    >
      {label ?? (est ? "Expert review, estimate" : "Measured")}
    </span>
  );
}

/** Small status pill (verdict, impact). */
export function StatusPill({ tone, children, style }: { tone: "good" | "warn" | "bad" | "neutral"; children: ReactNode; style?: CSSProperties }) {
  const c = {
    good: { background: GOOD_BG, color: GOOD },
    warn: { background: WARN_BG, color: WARN },
    bad: { background: BAD_BG, color: BAD },
    neutral: { background: "#F2F2F2", color: INK },
  }[tone];
  return <span style={sx({ ...T.meta, fontWeight: 700, padding: "2px 8px", borderRadius: R.pill, whiteSpace: "nowrap" }, c, style)}>{children}</span>;
}

/**
 * A metric's position on Google's three zones. `max` is the right edge of
 * the track (a bit past "poor"); values beyond it pin to the end.
 */
export function ZoneTrack({
  good,
  poor,
  max,
  marks,
  h = 10,
}: {
  good: number;
  poor: number;
  max: number;
  marks: { key: string; v: number; label: string; me: boolean; color: string; logo?: string }[];
  h?: number;
}) {
  const pos = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div style={{ padding: "0 16px", minWidth: 0 }}>
      <div style={{ position: "relative", height: 36, minWidth: 0 }}>
        <div
          style={{ position: "absolute", left: 0, right: 0, top: 13, height: h, display: "flex", borderRadius: h / 2, overflow: "hidden" }}
          aria-hidden="true"
        >
          <span style={{ width: pos(good), background: `${BAND.good}40` }} />
          <span style={{ width: `calc(${pos(poor)} - ${pos(good)})`, background: `${BAND.ni}40` }} />
          <span style={{ flex: 1, background: `${BAND.poor}40` }} />
        </div>
        {marks.map((m) => (
          <span
            key={m.key}
            title={m.label}
            aria-label={m.label}
            role="img"
            style={{
              position: "absolute",
              left: pos(m.v),
              top: m.me ? 2 : 6,
              transform: "translateX(-50%)",
              width: m.me ? 32 : 24,
              height: m.me ? 32 : 24,
              borderRadius: "50%",
              border: m.me ? `3px solid ${INK}` : `2px solid #FFFFFF`,
              boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
              background: m.logo ? `#fff url("${m.logo}") center/cover` : m.color,
              zIndex: m.me ? 2 : 1,
            }}
          />
        ))}
      </div>
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Full-page screenshot viewer: a scrollable column with the whole page. */
export function ShotModal({
  open,
  onClose,
  title,
  sub,
  src,
  device,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  src: string | null;
  device: "desk" | "mob";
  children?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !boxRef.current) return;
      const els = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="si-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(11,10,11,0.78)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: INK,
      }}
    >
      <div
        ref={boxRef}
        className="si-modal"
        style={{
          background: "#FFFFFF",
          width: device === "mob" ? "min(420px, 100%)" : "min(760px, 100%)",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: SP.m, padding: `${SP.m}px ${SP.l}px`, borderBottom: `1px solid ${BORDER}` }}>
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
            <span style={{ ...T.title, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
            {sub ? <span style={{ ...T.meta, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span> : null}
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="si-chip"
            style={{
              width: 40,
              height: 40,
              borderRadius: R.pill,
              border: `1px solid ${BORDER}`,
              background: "#FFFFFF",
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
              color: INK,
            }}
          >
            ×
          </button>
        </div>
        {children}
        <div
          style={{ overflowY: "auto", background: "#F2F2F2", padding: SP.m, display: "flex", justifyContent: "center" }}
          tabIndex={0}
          aria-label="Full page screenshot, scroll to see more"
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img width={400} height={500}
              src={src}
              alt={`${title}, full page`}
              style={{
                width: "100%",
                maxWidth: device === "mob" ? 300 : 560,
                height: "auto",
                display: "block",
                borderRadius: R.s,
                boxShadow: "0 1px 4px rgba(0,0,0,0.15)",
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
