"use client";

/**
 * Google ad creatives: SERP-style text-ad cards, the "Search ad copy" panel,
 * the filterable creative gallery and its detail dialog.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GadCreativeView, GoogleAdsView } from "@/lib/model/dashboard";
import { PlayIcon } from "../CreativeCard";
import { BG, BORDER, BORDER_STRONG, BrandLogo, Button, Card, Chips, GRID4, GRID4_CLASS, H2, INK, LABEL, MUTED, NUM, Pill, R, SP, T } from "../ui";
import { FORMAT_COLORS } from "./heat";
import { YouTag } from "../kit";
import { IconTitle } from "../screens/ads/AdIntel";

const SERP_BLUE = "#1A0DAB";
const SERP_TEXT = "#4D5156";
const SERP_GREEN = "#202124";

const clamp = (lines: number) =>
  ({ display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden" }) as const;

/** A text ad drawn the way Google shows it on the results page. */
export function SerpAd({ c, compact = false }: { c: GadCreativeView; compact?: boolean }) {
  const url = c.dest ?? "";
  const host = url.split("/")[0];
  const path = url.split("/").slice(1).filter(Boolean);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compact ? 2 : 4, fontFamily: "Arial, Helvetica, sans-serif", minWidth: 0, textAlign: "left" }}>
      <span style={{ fontSize: compact ? 11 : 12, fontWeight: 700, color: SERP_GREEN }}>Sponsored</span>
      <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <BrandLogo src={c.logo} size={compact ? 18 : 26} />
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ fontSize: compact ? 12 : 14, color: SERP_GREEN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.short}</span>
          {host ? (
            <span style={{ fontSize: 12, color: SERP_TEXT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              https://{host}
              {path.length ? ` › ${path.join(" › ")}` : ""}
            </span>
          ) : null}
        </span>
      </span>
      <span style={{ fontSize: compact ? 15 : 20, lineHeight: compact ? "20px" : "26px", color: SERP_BLUE, ...clamp(2), overflowWrap: "anywhere" }}>
        {c.title || "(headline not shown)"}
      </span>
      {c.text ? (
        <span style={{ fontSize: compact ? 12 : 14, lineHeight: compact ? "17px" : "22px", color: SERP_TEXT, ...clamp(compact ? 3 : 3), overflowWrap: "anywhere" }}>{c.text}</span>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ search ad copy panel

/** Capture noise in a text ad (stray "=", "|", "_", cut-off "..."): 0 = clean. */
function junk(c: GadCreativeView): number {
  const t = `${c.title} ${c.text}`;
  return (t.match(/[=|_~]|\.\.\.|…|—_/g) ?? []).length + (c.title.length < 12 ? 2 : 0);
}

export function SearchCopy({ v, onOpen }: { v: GoogleAdsView; onOpen: (c: GadCreativeView) => void }) {
  const text = v.gallery.filter((c) => c.format === "TEXT" && c.title);
  const brands = v.brands.filter((b) => text.some((c) => c.brand === b.brand));
  const [brand, setBrand] = useState<string>("all");
  if (!text.length) return null;
  const per = brand === "all" ? 2 : 8;
  const shown = brands
    .filter((b) => brand === "all" || b.brand === brand)
    .flatMap((b) => {
      const mine = text.filter((c) => c.brand === b.brand);
      // cleanly captured copy first, then live, then longest served
      return [...mine].sort((a, z) => junk(a) - junk(z) || Number(z.live) - Number(a.live) || z.days - a.days).slice(0, per);
    });
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H2 title={<IconTitle icon="search">Search ad copy, as shoppers see it</IconTitle>} sub="Per brand: cleanly captured copy first, then live ads, then the longest served. Tap one to see every detail." />
      <Chips
        label="Brand"
        options={[{ key: "all", label: "All brands" }, ...brands.map((b) => ({ key: b.brand, label: b.short, logo: b.logo }))]}
        value={brand}
        onChange={setBrand}
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(320px, 100%), 1fr))", gap: SP.m }}>
        {shown.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onOpen(c)}
            aria-label={`Open ${c.short} search ad`}
            className="si-chip"
            style={{
              all: "unset",
              boxSizing: "border-box",
              cursor: "pointer",
              background: "#FFFFFF",
              border: `1px solid ${c.me ? INK : BORDER}`,
              borderRadius: R.m,
              padding: SP.l,
              display: "flex",
              flexDirection: "column",
              gap: SP.s,
              minWidth: 0,
            }}
          >
            <SerpAd c={c} />
            <span style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: "auto" }}>
              {c.live ? <Pill style={{ background: "#E8F7EE", color: "#0B5A23" }}>Live</Pill> : <Pill style={{ background: "#F2F2F2", color: MUTED }}>Ended {c.lastLabel}</Pill>}
              <Pill style={{ background: "#F2F2F2", color: INK }}>{c.daysLabel}</Pill>
              {c.variations > 1 ? <Pill style={{ background: "#F2F2F2", color: INK }}>{c.variations} variations</Pill> : null}
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ gallery

type Opt = { key: string; label: string; logo?: string };

export function Gallery({ v, onOpen, groupOf }: { v: GoogleAdsView; onOpen: (c: GadCreativeView) => void; groupOf?: (id: string) => string | undefined }) {
  const [brand, setBrand] = useState("all");
  const [plat, setPlat] = useState("all");
  const [fmt, setFmt] = useState("all");
  const [all, setAll] = useState(false);
  const list = useMemo(
    () =>
      v.gallery.filter(
        (c) =>
          (brand === "all" || c.brand === brand) &&
          (plat === "all" || c.platforms.includes(plat as GadCreativeView["platforms"][number])) &&
          (fmt === "all" || c.format === fmt),
      ),
    [v.gallery, brand, plat, fmt],
  );
  // pick rule (shown above): most days served, then widest surface coverage, then most variations
  const sorted = useMemo(
    () => {
      const shown = (c: GadCreativeView) => Number(Boolean(c.image || c.title)); // nothing captured goes last
      const out = [...list].sort((a, b) => shown(b) - shown(a) || b.days - a.days || b.platforms.length - a.platforms.length || b.variations - a.variations || a.id.localeCompare(b.id));
      if (!groupOf) return out;
      // One tile per distinct creative (same image or same headline and description).
      const seen = new Set<string>();
      return out.filter((c) => {
        const k = groupOf(c.id);
        if (!k) return true;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    },
    [list, groupOf],
  );
  const shown = all ? sorted : sorted.slice(0, 12);
  const brandOpts: Opt[] = [{ key: "all", label: "All brands" }, ...v.brands.filter((b) => !b.empty).map((b) => ({ key: b.brand, label: b.short, logo: b.logo }))];
  const platOpts: Opt[] = [{ key: "all", label: "All platforms" }, ...v.platforms.map((p) => ({ key: p.k, label: p.label }))];
  const fmtOpts: Opt[] = [{ key: "all", label: "All formats" }, ...v.formats.map((f) => ({ key: f.k, label: f.label }))];
  const row = (label: string, el: React.ReactNode) => (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
      <span style={{ ...LABEL, color: INK, width: 72, flex: "none" }}>{label}</span>
      {el}
    </div>
  );
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <H2 title={<IconTitle icon="content">Creative gallery</IconTitle>} sub={`${list.length} of ${v.gallery.length} creatives, most days served first, then widest reach across Search, YouTube and Shopping`} />
      <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        {row("Brand", <Chips label="Brand" options={brandOpts} value={brand} onChange={(k) => (setBrand(k), setAll(false))} />)}
        {row("Platform", <Chips label="Platform" options={platOpts} value={plat} onChange={(k) => (setPlat(k), setAll(false))} />)}
        {row("Format", <Chips label="Format" options={fmtOpts} value={fmt} onChange={(k) => (setFmt(k), setAll(false))} />)}
      </Card>
      {shown.length ? (
        <div style={GRID4} className={GRID4_CLASS}>
          {shown.map((c) => (
            <GalleryCard key={c.id} c={c} onOpen={onOpen} />
          ))}
        </div>
      ) : (
        <Card style={{ ...T.small, color: MUTED, textAlign: "center" }}>No creatives match these filters.</Card>
      )}
      {sorted.length > 12 ? (
        <Button light onClick={() => setAll((x) => !x)} style={{ alignSelf: "center" }}>
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </Button>
      ) : null}
    </section>
  );
}

function FormatTag({ c }: { c: GadCreativeView }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: R.pill, background: "rgba(255,255,255,0.94)", ...T.meta, fontWeight: 600, color: INK }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: FORMAT_COLORS[c.format] }} />
      {c.formatLabel}
    </span>
  );
}

function GalleryCard({ c, onOpen }: { c: GadCreativeView; onOpen: (c: GadCreativeView) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(c)}
      aria-label={`Open ${c.short} ${c.formatLabel.toLowerCase()} ad`}
      className="si-card"
      style={{
        all: "unset",
        boxSizing: "border-box",
        cursor: "pointer",
        background: "#FFFFFF",
        border: `1px solid ${BORDER}`,
        borderRadius: R.m,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      <span style={{ position: "relative", aspectRatio: "4 / 3", background: c.image ? "#EFEDE8" : "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", borderBottom: `1px solid ${BORDER}`, overflow: "hidden" }}>
        {c.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img width={400} height={500} src={c.image} alt={c.title ? `${c.short} ad: ${c.title}` : `${c.short} ad preview`} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
        ) : (
          <span style={{ padding: SP.m, width: "100%", boxSizing: "border-box", alignSelf: "flex-start", paddingTop: 36 }}>
            {c.title || c.text ? <SerpAd c={c} compact /> : <span style={{ ...T.meta, color: MUTED }}>Preview not captured</span>}
          </span>
        )}
        {c.format === "VIDEO" && c.image ? (
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 44, height: 44, borderRadius: "50%", background: "rgba(255,255,255,0.94)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 12px rgba(0,0,0,0.25)" }}>
            <PlayIcon size={20} color={INK} />
          </span>
        ) : null}
        <span style={{ position: "absolute", left: 8, top: 8, display: "flex", gap: 4 }}>
          <FormatTag c={c} />
          {c.live ? <span style={{ padding: "2px 8px", borderRadius: R.pill, background: "#0B5A23", color: "#FFFFFF", ...T.meta, fontWeight: 600 }}>Live</span> : null}
        </span>
      </span>
      <span style={{ padding: SP.m, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <BrandLogo src={c.logo} size={18} />
          <b style={{ ...T.meta, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.short}</b>
          {c.me ? <YouTag /> : null}
        </span>
        <span style={{ ...T.meta, color: MUTED, ...NUM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {c.daysLabel}, {c.platformLabels.join(", ")}
        </span>
      </span>
    </button>
  );
}

// ------------------------------------------------------------------ detail dialog

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function GadModal({ c, onClose }: { c: GadCreativeView | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const isOpen = c !== null;
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const app = document.getElementById("top");
    const wasInert = app?.hasAttribute("inert") ?? false;
    app?.setAttribute("inert", "");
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
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (!wasInert) app?.removeAttribute("inert");
      prev?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!c) return null;
  const titleId = `gad-modal-${c.id}`;
  const facts: [string, string][] = [
    ["Days live", c.daysLabel],
    ["First shown", c.firstLabel],
    ["Last shown", c.live ? `${c.lastLabel} (live)` : c.lastLabel],
    ["Format", c.formatLabel],
    ["Platform filters", c.platformLabels.join(", ")],
    ["Variations", String(c.variations)],
  ];
  if (c.cta) facts.push(["Call to action", c.cta]);
  if (c.dest) facts.push(["Landing page", c.dest]);
  const link = {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 44,
    padding: "0 16px",
    borderRadius: 999,
    ...T.small,
    fontWeight: 600,
    textDecoration: "none",
  } as const;
  // Portal to <body>: the app root (#top) is made inert while open, so the dialog must live outside it.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="si-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(11,10,11,0.72)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-sora), Sora, system-ui, sans-serif", color: INK }}
    >
      <div ref={boxRef} className="si-modal" style={{ background: "#FFFFFF", width: "100%", maxWidth: 960, overflow: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column" }}>
        <div style={{ position: "sticky", top: 0, zIndex: 3, minHeight: 72, display: "flex", alignItems: "center", gap: 12, padding: "12px 16px 12px 24px", background: "#FFFFFF", borderBottom: `1px solid ${BORDER}` }}>
          <BrandLogo src={c.logo} size={40} />
          <div style={{ display: "flex", flexDirection: "column", flex: "1 1 auto", minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, ...T.title }}>
              {c.brand}
            </h2>
            <span style={{ ...T.meta, color: MUTED }}>
              Google {c.formatLabel.toLowerCase()} ad on {c.platformLabels.join(", ")}
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="si-chip"
            style={{ fontFamily: "inherit", width: 44, height: 44, borderRadius: "50%", border: `1px solid ${BORDER_STRONG}`, background: "#FFFFFF", color: INK, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 360px", background: c.image ? "#EFEDE8" : BG, display: "flex", alignItems: "center", justifyContent: "center", padding: c.image ? 0 : SP.xl, minHeight: 260, position: "relative" }}>
            {c.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img width={400} height={500} src={c.image} alt={c.title || `${c.short} ad preview`} style={{ width: "100%", height: "auto", maxHeight: 520, objectFit: "contain", display: "block" }} />
            ) : (
              <div style={{ background: "#FFFFFF", borderRadius: R.m, padding: SP.l, width: "100%", maxWidth: 520, boxShadow: "0 1px 6px rgba(32,33,36,0.18)" }}>
                <SerpAd c={c} />
              </div>
            )}
            {c.format === "VIDEO" && c.image ? (
              <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 64, height: 64, borderRadius: "50%", background: "rgba(255,255,255,0.94)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PlayIcon size={28} color={INK} />
              </span>
            ) : null}
          </div>
          <div style={{ flex: "1 1 340px", padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
            {c.title ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={LABEL}>Headline</span>
                <b style={{ ...T.title, overflowWrap: "anywhere" }}>{c.title}</b>
              </div>
            ) : null}
            {c.text ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={LABEL}>Description</span>
                <span style={{ ...T.small, color: "#333333", overflowWrap: "anywhere" }}>{c.text}</span>
              </div>
            ) : null}
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "max-content minmax(0, 1fr)", gap: "8px 16px", background: BG, borderRadius: R.m, padding: SP.l }}>
              {facts.map(([l, val]) => (
                <div key={l} style={{ display: "contents" }}>
                  <dt style={{ ...T.meta, color: MUTED, paddingTop: 1 }}>{l}</dt>
                  <dd style={{ margin: 0, ...T.small, fontWeight: 600, ...NUM, overflowWrap: "anywhere" }}>{val}</dd>
                </div>
              ))}
            </dl>
            <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
              <a href={c.link} target="_blank" rel="noopener noreferrer" className="si-btn" style={{ ...link, background: INK, color: "#FFFFFF" }}>
                View in Google Ads Transparency ↗
              </a>
              {c.video ? (
                <a href={c.video} target="_blank" rel="noopener noreferrer" className="si-chip" style={{ ...link, background: "#FFFFFF", color: INK, border: `1px solid ${BORDER_STRONG}` }}>
                  Watch on YouTube ↗
                </a>
              ) : null}
            </div>
            <span style={{ ...T.meta, color: MUTED }}>No spend or impressions: Google does not publish them for these ads.</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
