"use client";

/**
 * Good-fit influencers: creators the client has not worked with, surfaced by
 * the client's discovery hashtags (Dashboard.goodFit, lib/insights/prospects.ts).
 * The Influencers screen shows it in More detail (the evidence block shows the first six).
 *
 * Filters (niche, tier, no competitor ties) and sort, a grid of creator cards,
 * a detail drawer, a collapsed "Also seen" list and a shortlist kept in
 * component state with a sticky bar that copies the handles.
 */
import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Dashboard, ProspectView } from "@/lib/model/dashboard";
import { BAD, BORDER, CARD, CHIP_OFF, CHIP_ON, H2, H3, INK, InsightGrid, LABEL, MUTED, ORANGE, PANEL_PAD, R, SP, StatGrid, StatTile, T, sx } from "./ui";
import CreatorCard from "./goodfit/CreatorCard";
import { IconTile } from "./icons";
import CreatorDrawer from "./goodfit/CreatorDrawer";
import { GF_CSS, IconCheck, IconChevron, IconCopy, IconClose, NO_FILTER, Pic, applyFilter, hasCompetitorTie, type GfFilter, type GfSort } from "./goodfit/parts";

export const GOOD_FIT_ID = "good-fit";

const CHIP: CSSProperties = {
  fontFamily: "inherit",
  ...T.small,
  fontWeight: 600,
  minHeight: 40,
  padding: "8px 12px",
  borderRadius: R.pill,
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  cursor: "pointer",
};

function Chip({ on, onClick, children, ariaLabel }: { on: boolean; onClick: () => void; children: React.ReactNode; ariaLabel?: string }) {
  return (
    <button type="button" className={on ? "gf-chip-btn si-tap" : "gf-chip-btn si-chip"} aria-pressed={on} aria-label={ariaLabel} onClick={onClick} style={sx(CHIP, on ? CHIP_ON : CHIP_OFF)}>
      {children}
    </button>
  );
}
const Count = ({ n, on }: { n: number; on: boolean }) => (
  <span style={{ ...T.meta, fontWeight: 600, color: on ? "#BDBDBD" : MUTED, fontVariantNumeric: "tabular-nums" }}>{n}</span>
);
function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <span style={{ ...LABEL, minWidth: 52 }}>{label}</span>
      {children}
    </div>
  );
}

/** `bare`: no section head or divider, for use inside a titled block (Influencers, More detail). */
export default function GoodFit({ d, bare }: { d: Dashboard; bare?: boolean }) {
  const g = d.goodFit;
  const [f, setF] = useState<GfFilter>(NO_FILTER);
  const [sel, setSel] = useState<string | null>(null);
  const [list, setList] = useState<string[]>([]);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const opener = useRef<HTMLElement | null>(null);

  const all = useMemo(() => g?.prospects ?? [], [g]);
  const main = useMemo(() => all.filter((p) => !p.alsoSeen), [all]);
  const aside = useMemo(() => all.filter((p) => p.alsoSeen), [all]);
  const shown = useMemo(() => applyFilter(main, f), [main, f]);
  const tieCount = useMemo(() => main.filter((p) => !hasCompetitorTie(p)).length, [main]);
  const filtered = f.niche !== "all" || f.tier !== "all" || f.noTies;

  // the drawer steps through what is on screen (or the Also seen list when opened from there)
  const navList = useMemo(() => (sel && aside.some((p) => p.u === sel) ? aside : shown), [sel, aside, shown]);
  const idx = navList.findIndex((p) => p.u === sel);
  const current = idx >= 0 ? navList[idx] : (all.find((p) => p.u === sel) ?? null);

  const open = useCallback((p: ProspectView, el: HTMLElement) => {
    opener.current = el;
    setSel(p.u);
  }, []);
  const close = useCallback(() => {
    setSel(null);
    const el = opener.current;
    if (el && document.contains(el)) requestAnimationFrame(() => el.focus());
  }, []);
  const step = useCallback(
    (delta: number) => {
      if (!navList.length) return;
      const i = idx < 0 ? 0 : (idx + delta + navList.length) % navList.length;
      setSel(navList[i].u);
    },
    [navList, idx],
  );
  const toggle = useCallback((u: string) => {
    setCopied("idle");
    setList((xs) => (xs.includes(u) ? xs.filter((x) => x !== u) : [...xs, u]));
  }, []);
  const copy = useCallback(async () => {
    const text = list.map((u) => `@${u}`).join(", ");
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
  }, [list]);

  const head = (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
      <H2 title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="discover" size={28} /><span>Good fit, not yet working with you</span></span>} sub={g?.source || "Creators found through the category’s Instagram hashtags"} />
      <span style={{ ...T.small, color: "#333333", maxWidth: "75ch" }}>
        Creators who post in the category but have not posted about {d.client.short}, ranked by a fit score out of 100 built from their own posts.
      </span>
    </div>
  );

  if (!g || g.empty) {
    return (
      <section id={GOOD_FIT_ID} aria-labelledby="gf-title" style={{ display: "flex", flexDirection: "column", gap: SP.l, scrollMarginTop: 72 }}>
        <span id="gf-title" hidden>
          Good fit, not yet working with you
        </span>
        {bare ? null : head}
        <div style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.s })}>
          <H3>No creator prospects yet</H3>
          <span style={{ ...T.small, color: MUTED, maxWidth: "70ch" }}>
            Add discovery hashtags for this client in admin and run a refresh. Creators found through those hashtags, who have not posted about
            any tracked brand, appear here with a fit score.
          </span>
        </div>
      </section>
    );
  }

  const sorts = g.filters.sorts as { k: GfSort; label: string }[];
  const shortlisted = list.map((u) => all.find((p) => p.u === u)).filter((p): p is ProspectView => !!p);

  return (
    <section
      id={GOOD_FIT_ID}
      aria-labelledby="gf-title"
      style={{ display: "flex", flexDirection: "column", gap: SP.l, scrollMarginTop: 72, ...(bare ? {} : { paddingTop: SP.xl, borderTop: "1px solid #E4E2DC" }) }}
    >
      <style>{GF_CSS}</style>
      <span id="gf-title" hidden>
        Good fit, not yet working with you
      </span>
      {bare ? null : head}

      <StatGrid>
        {g.stats.map((s) => (
          <StatTile key={s.l} label={s.l} value={s.v} sub={s.s} tone={s.tone} />
        ))}
      </StatGrid>

      {g.insights.length ? <InsightGrid items={g.insights} /> : null}

      <div style={sx(CARD, { padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m })}>
        <Group label="Niche">
          <Chip on={f.niche === "all"} onClick={() => setF({ ...f, niche: "all" })}>
            All <Count n={main.length} on={f.niche === "all"} />
          </Chip>
          {g.filters.niches.map((n) => (
            <Chip key={n.k} on={f.niche === n.k} onClick={() => setF({ ...f, niche: f.niche === n.k ? "all" : n.k })}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: n.dot, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)" }} />
              {n.label} <Count n={n.n} on={f.niche === n.k} />
            </Chip>
          ))}
        </Group>
        <Group label="Size">
          <Chip on={f.tier === "all"} onClick={() => setF({ ...f, tier: "all" })}>
            All
          </Chip>
          {g.filters.tiers.map((t) => (
            <Chip key={t.k} on={f.tier === t.k} onClick={() => setF({ ...f, tier: f.tier === t.k ? "all" : t.k })}>
              {t.label} <Count n={t.n} on={f.tier === t.k} />
            </Chip>
          ))}
          <span aria-hidden="true" style={{ width: 1, height: 24, background: BORDER }} />
          <Chip on={f.noTies} onClick={() => setF({ ...f, noTies: !f.noTies })}>
            {f.noTies ? <IconCheck size={14} /> : null}
            No competitor ties <Count n={tieCount} on={f.noTies} />
          </Chip>
        </Group>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s, paddingTop: SP.m, borderTop: "1px solid #F0F0F0" }}>
          <div role="group" aria-label="Sort creators" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <span style={{ ...LABEL, minWidth: 52 }}>Sort</span>
            {sorts.map((s) => (
              <button
                key={s.k}
                type="button"
                className={f.sort === s.k ? "gf-chip-btn si-tap" : "gf-chip-btn si-chip"}
                aria-pressed={f.sort === s.k}
                onClick={() => setF({ ...f, sort: s.k })}
                style={sx(CHIP, f.sort === s.k ? CHIP_ON : CHIP_OFF)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span style={{ flex: "1 1 auto" }} />
          <span aria-live="polite" style={{ ...T.meta, fontWeight: 400, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
            Showing {shown.length} of {main.length}
          </span>
          {filtered ? (
            <button
              type="button"
              onClick={() => setF({ ...NO_FILTER, sort: f.sort })}
              className="si-tap"
              style={{ fontFamily: "inherit", border: "none", background: "none", padding: "8px 4px", ...T.meta, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", color: INK }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {shown.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 272px), 1fr))", gap: SP.l }}>
          {shown.map((p) => (
            <CreatorCard key={p.u} p={p} onOpen={open} shortlisted={list.includes(p.u)} onToggle={toggle} />
          ))}
        </div>
      ) : (
        <div style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m })}>
          <span style={{ ...T.body, color: "#333333", flex: "1 1 260px" }}>No creators match these filters. Try another niche or size.</span>
          <button
            type="button"
            onClick={() => setF({ ...NO_FILTER, sort: f.sort })}
            className="si-btn si-tap"
            style={sx(CHIP, { background: INK, color: "#FFFFFF", border: `1px solid ${INK}`, padding: "8px 16px" })}
          >
            Clear filters
          </button>
        </div>
      )}

      {aside.length ? (
        <details className="gf-details" style={sx(CARD, { padding: 0 })}>
          <summary style={{ padding: "12px 16px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 12px", minHeight: 48 }}>
            <span className="gf-caret">
              <IconChevron />
            </span>
            <span style={{ ...T.body, fontWeight: 600 }}>Also seen ({aside.length})</span>
            <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}>Set aside: fit under 40, or little sign they post for this market</span>
          </summary>
          <ul style={{ margin: 0, padding: "0 8px 8px", listStyle: "none" }}>
            {aside.map((p) => (
              <li key={p.u} style={{ borderTop: "1px solid #F0F0F0" }}>
                <button
                  type="button"
                  className="gf-row si-row"
                  onClick={(e) => open(p, e.currentTarget)}
                  aria-label={`Open details for @${p.u}`}
                  style={{
                    all: "unset",
                    cursor: "pointer",
                    boxSizing: "border-box",
                    width: "100%",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "4px 12px",
                    padding: SP.m,
                    borderRadius: R.m,
                  }}
                >
                  <Pic p={p} size={36} />
                  <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 160px" }}>
                    <span style={{ ...T.small, fontWeight: 600 }}>@{p.u}</span>
                    <span style={{ ...T.meta, fontWeight: 400, color: MUTED }}>
                      {p.followersLabel} followers, {p.niche}
                    </span>
                  </span>
                  <span style={{ ...T.meta, fontWeight: 400, color: BAD, flex: "1 1 160px" }}>{p.alsoSeen}</span>
                  <span title="Fit score (estimate)" style={{ ...T.small, fontWeight: 700, fontVariantNumeric: "tabular-nums", minWidth: 56, textAlign: "right" }}>
                    {p.fit}
                    <span style={{ ...T.meta, color: MUTED, fontWeight: 600 }}>/100</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <details className="gf-details" style={{ ...T.meta, fontWeight: 400, color: MUTED }}>
        <summary className="si-tap" style={{ display: "inline-flex", alignItems: "center", gap: SP.s, fontWeight: 600, color: INK, minHeight: 32 }}>
          <span className="gf-caret">
            <IconChevron size={14} />
          </span>
          How the fit score works
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s, paddingTop: SP.s, maxWidth: "75ch" }}>
          <span>{g.method.fit}</span>
          <span>{g.method.er}</span>
          <span>Sizes: {g.method.tiers}.</span>
          <span>{g.method.excluded}</span>
        </div>
      </details>

      {shortlisted.length ? (
        <div
          className="gf-bar"
          role="region"
          aria-label="Shortlist"
          style={{
            position: "sticky",
            bottom: 16,
            zIndex: 20,
            alignSelf: "center",
            width: "min(100%, 720px)",
            background: INK,
            color: "#FFFFFF",
            borderRadius: R.l,
            padding: "8px 8px 8px 16px",
            display: "flex",
            flexWrap: "nowrap",
            alignItems: "center",
            gap: SP.s,
            boxShadow: "0 12px 32px -12px rgba(11,10,11,0.45)",
          }}
        >
          <span style={{ ...T.body, fontWeight: 600, whiteSpace: "nowrap" }}>Shortlist ({shortlisted.length})</span>
          <span aria-hidden="true" style={{ display: "flex", flex: "1 1 auto", minWidth: 0, overflow: "hidden", padding: 2 }}>
            {shortlisted.slice(0, 6).map((p, i) => (
              <span key={p.u} style={{ marginLeft: i ? -8 : 0, borderRadius: "50%", boxShadow: `0 0 0 2px ${INK}` }}>
                <Pic p={p} size={28} />
              </span>
            ))}
            {shortlisted.length > 6 ? <span style={{ ...T.meta, color: "#BDBDBD", alignSelf: "center", paddingLeft: SP.s }}>+{shortlisted.length - 6}</span> : null}
          </span>
          <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
            {copied === "ok" ? `${shortlisted.length} handles copied` : copied === "fail" ? "Copy was blocked by the browser" : ""}
          </span>
          <button
            type="button"
            onClick={copy}
            className="si-cta si-tap"
            style={sx(CHIP, { flex: "none", whiteSpace: "nowrap", background: ORANGE, color: INK, border: `1px solid ${ORANGE}` })}
          >
            {copied === "ok" ? <IconCheck size={16} /> : <IconCopy size={16} />}
            {copied === "ok" ? "Copied" : copied === "fail" ? "Copy blocked" : "Copy handles"}
          </button>
          <button
            type="button"
            aria-label="Clear shortlist"
            onClick={() => {
              setList([]);
              setCopied("idle");
            }}
            className="si-tap"
            style={sx(CHIP, { flex: "none", width: 40, padding: 0, justifyContent: "center", background: "#262626", color: "#FFFFFF", border: "1px solid #3A3A3A" })}
          >
            <IconClose size={16} />
          </button>
        </div>
      ) : null}

      <CreatorDrawer
        p={current}
        index={Math.max(0, idx)}
        total={navList.length}
        onClose={close}
        onStep={step}
        shortlisted={!!current && list.includes(current.u)}
        onToggle={toggle}
      />
    </section>
  );
}
