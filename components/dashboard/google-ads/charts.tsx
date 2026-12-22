"use client";

/**
 * Visual blocks of the Google Ads section: platform x brand heat matrix,
 * format mix, always-on vs burst, launch timeline, offer / hook analysis,
 * gaps vs competitors and prescriptive action cards. Everything is read from
 * `GoogleAdsView`; no brand names are written here.
 */
import { useState } from "react";
import type { Action, GadBrandTotals, GadTheme, GoogleAdsView } from "@/lib/model/dashboard";
import {
  BAD,
  BG,
  BORDER,
  BrandLogo,
  Card,
  Chips,
  H2,
  INK,
  LABEL,
  Legend,
  MUTED,
  NUM,
  Pill,
  R,
  SP,
  ScrollTable,
  StackBar,
  T,
  useTheme,
} from "../ui";
import { FORMAT_COLORS, heat } from "./heat";
import { ActionCard, YouTag, readableOn } from "../kit";
import { IconTitle } from "../screens/ads/AdIntel";

const CAP = 30;

function BrandCell({ b, sub }: { b: { logo: string; short: string; me: boolean }; sub?: string }) {
  return (
    <span data-sticky style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0, overflow: "hidden", background: "#FFFFFF" }}>
      <span className="si-gad-logo" style={{ display: "flex", flex: "none" }}>
        <BrandLogo src={b.logo} size={28} />
      </span>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <b style={{ ...T.small, fontWeight: b.me ? 700 : 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.short}</b>
          {b.me ? <YouTag /> : null}
        </span>
        {sub ? <span style={{ ...T.meta, fontSize: 11, color: MUTED }}>{sub}</span> : null}
      </span>
    </span>
  );
}


// ------------------------------------------------------------------ platform matrix

export function PlatformMatrix({ v }: { v: GoogleAdsView }) {
  const cols = "minmax(104px, 1.4fr) repeat(4, minmax(48px, 1fr))";
  const maxLive = Math.max(1, ...v.brands.map((b) => b.live));
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H2 title={<IconTitle icon="layers">Who shows up where on Google</IconTitle>} sub="Creatives found under each platform filter. Darker means more; 30+ hit the sample cap; live means shown in the last 7 days." />
      <style>{"@media (max-width:560px){.si-gad-mx .si-gad-logo{display:none !important}}"}</style>
      <ScrollTable label="Google ads by platform and brand" minWidth={300}>
        <div role="table" className="si-gad-mx" style={{ display: "grid", gridTemplateColumns: cols, gap: 6, alignItems: "stretch" }}>
          <span style={{ ...LABEL }}>Brand</span>
          {v.platforms.map((p) => (
            <span key={p.k} style={{ ...LABEL, fontSize: 11, textAlign: "center", whiteSpace: "nowrap" }}>
              {p.label}
            </span>
          ))}
          <span style={{ ...LABEL, fontSize: 11, textAlign: "center" }}>Live</span>
          {v.brands.map((b) => (
            <MatrixRow key={b.brand} b={b} maxLive={maxLive} />
          ))}
        </div>
      </ScrollTable>
    </Card>
  );
}

function MatrixRow({ b, maxLive }: { b: GadBrandTotals; maxLive: number }) {
  const cell = { borderRadius: R.s, minHeight: 52, display: "flex", alignItems: "center", justifyContent: "center", ...T.title, ...NUM } as const;
  return (
    <>
      <BrandCell b={b} sub={b.empty ? undefined : `${b.display} ads, ${b.medDays}d median`} />
      {b.empty ? (
        <span
          style={{
            gridColumn: "span 4",
            border: "1.5px dashed #C9C9C9",
            borderRadius: R.s,
            minHeight: 52,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: SP.s,
            ...T.small,
            color: MUTED,
            padding: `0 ${SP.m}px`,
            textAlign: "center",
          }}
        >
          <b style={{ color: INK }}>0 ads found</b>, an open lane
        </span>
      ) : (
        <>
          {b.byPlatform.map((p) => (
            <span key={p.k} title={`${b.short}: ${p.display} under ${p.label}`} style={{ ...cell, ...heat(p.n / CAP) }}>
              {p.display}
            </span>
          ))}
          <span style={{ ...cell, ...heat(b.live / maxLive) }}>{b.live}</span>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ format mix

export function FormatMix({ v }: { v: GoogleAdsView }) {
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
      <H2 title={<IconTitle icon="image">Format mix</IconTitle>} sub="Text (search) vs image vs video, share of each brand's creatives" />
      <Legend items={v.formats.map((f) => ({ k: `${f.label} (${f.n})`, c: `background: ${FORMAT_COLORS[f.k]}` }))} />
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        {v.brands.map((b) => (
          <div key={b.brand} style={{ display: "flex", alignItems: "center", gap: SP.m, minWidth: 0 }}>
            <span style={{ width: 148, flex: "none", minWidth: 0 }}>
              <BrandCell b={b} />
            </span>
            {b.empty ? (
              <span style={{ ...T.meta, color: MUTED, flex: 1 }}>No Google ads found</span>
            ) : (
              <StackBar
                h={22}
                style={{ minWidth: 80 }}
                segs={b.byFormat
                  .filter((f) => f.n > 0)
                  .map((f) => ({ k: f.label, p: `${f.n}`, w: `${(f.n / b.n) * 100}%`, c: `background: ${FORMAT_COLORS[f.k]}` }))}
              />
            )}
            <span style={{ width: 68, flex: "none", ...T.meta, color: MUTED, ...NUM, textAlign: "right" }}>
              {b.empty ? "" : b.byFormat.map((f) => f.n).join(" / ")}
            </span>
          </div>
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>Numbers: text / image / video</span>
    </Card>
  );
}

// ------------------------------------------------------------------ always-on vs burst

export function Longevity({ v }: { v: GoogleAdsView }) {
  const L = v.longevity;
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
      <H2 title={<IconTitle icon="time">Always-on vs burst</IconTitle>} sub="How long each creative has been served" />
      <Legend items={L.buckets.map((b, i) => ({ k: b.label, c: L.rows[0]?.segs[i]?.c ?? "" }))} />
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        {L.rows.map((r) => {
          const n = r.counts.reduce((a, x) => a + x, 0);
          return (
            <div key={r.brand} style={{ display: "flex", alignItems: "center", gap: SP.m, minWidth: 0 }}>
              <span style={{ width: 148, flex: "none", minWidth: 0 }}>
                <BrandCell b={r} />
              </span>
              {n ? (
                <StackBar h={22} style={{ minWidth: 80 }} segs={r.segs.filter((s) => (s.n ?? 0) > 0)} />
              ) : (
                <span style={{ ...T.meta, color: MUTED, flex: 1 }}>No Google ads found</span>
              )}
              <span style={{ width: 68, flex: "none", display: "flex", flexDirection: "column", alignItems: "flex-end", ...NUM }}>
                {n ? (
                  <>
                    <b style={{ ...T.small, fontWeight: 700 }}>{r.alwaysOnPct}</b>
                    <span style={{ ...T.meta, color: MUTED }}>always-on</span>
                  </>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>{L.note}</span>
    </Card>
  );
}

// ------------------------------------------------------------------ timeline

export function LaunchTimeline({ v }: { v: GoogleAdsView }) {
  const tl = v.timeline;
  const cols = `minmax(112px, 1.3fr) repeat(${tl.months.length}, minmax(44px, 1fr))`;
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H2 title={<IconTitle icon="move">Launch timeline</IconTitle>} sub="New creatives by the month Google first showed them" />
      <style>{"@media (max-width:560px){.si-gad-tl .si-gad-logo{display:none !important}}"}</style>
      <ScrollTable label="Google ad launches by month" minWidth={760}>
        <div className="si-gad-tl" style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "center" }}>
          <span />
          {tl.months.map((m) => (
            <span key={m.k} style={{ ...T.meta, color: MUTED, textAlign: "center", whiteSpace: "nowrap", fontSize: 11 }}>
              {m.label}
            </span>
          ))}
          {tl.rows.map((r) => (
            <TimelineRow key={r.brand} r={r} max={tl.max} />
          ))}
        </div>
      </ScrollTable>
      <span style={{ ...T.meta, color: MUTED }}>{tl.note} &ldquo;Earlier&rdquo; = before the 12 months shown.</span>
    </Card>
  );
}

function TimelineRow({ r, max }: { r: GoogleAdsView["timeline"]["rows"][number]; max: number }) {
  return (
    <>
      <BrandCell b={r} />
      {r.counts.map((c, i) => {
        const size = c ? Math.max(c >= 3 ? 22 : 10, 10 + Math.round((c / Math.max(1, max)) * 26)) : 4;
        return (
          <span key={i} title={`${c}`} style={{ height: 40, display: "flex", alignItems: "center", justifyContent: "center", borderLeft: i === 1 ? `1px dashed ${BORDER}` : undefined }}>
            <span
              style={{
                width: size,
                height: size,
                borderRadius: "50%",
                background: c ? r.color : "#E6E6E6",
                border: r.me && c ? `1px solid ${INK}` : undefined,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                fontWeight: 700,
                color: c ? readableOn(r.color) : INK,
                ...NUM,
              }}
            >
              {c >= 3 ? c : ""}
            </span>
          </span>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------ hooks

export function HookAnalysis({ v }: { v: GoogleAdsView }) {
  const theme = useTheme();
  const [sel, setSel] = useState<string>(v.themes[0]?.k ?? "");
  const th = v.themes.find((t) => t.k === sel) ?? v.themes[0];
  const brands = v.brands.filter((b) => !b.empty);
  if (!th) return null;
  const cols = `minmax(140px, 1.4fr) repeat(${brands.length}, minmax(64px, 1fr))`;
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H2 title={<IconTitle icon="price">Offers and hooks in the ad copy</IconTitle>} sub="Share of each brand's ads (with copy) that use the hook. Tap a hook for real examples." />
      <Chips
        label="Hook"
        options={v.themes.map((t) => ({ key: t.k, label: `${t.label} (${t.total})` }))}
        value={th.k}
        onChange={setSel}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.l }}>
        <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
          {th.byBrand
            .filter((b) => b.label !== "no ads")
            .map((b) => (
              <div key={b.brand} style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                <BrandLogo src={b.logo} size={22} />
                <span style={{ width: 92, ...T.small, fontWeight: b.me ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.short}</span>
                <span style={{ flex: 1, height: 14, borderRadius: 7, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: 14, width: b.w, borderRadius: 7, background: b.me ? theme.primary : b.color, border: b.me && b.pct ? `1px solid ${INK}` : undefined }} />
                </span>
                <b style={{ width: 40, textAlign: "right", ...T.small, ...NUM }}>{b.label}</b>
              </div>
            ))}
        </div>
        <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
          {th.examples.length ? (
            th.examples.map((e, i) => (
              <span key={i} style={{ ...T.small, padding: "8px 12px", borderRadius: "14px 14px 14px 4px", background: BG, overflowWrap: "anywhere" }}>
                <b>{e.short}:</b> &ldquo;{e.t}&rdquo;
              </span>
            ))
          ) : (
            <span style={{ ...T.small, color: MUTED }}>No brand uses this hook yet: an open lane.</span>
          )}
        </div>
      </div>
      <ScrollTable label="Hooks by brand" minWidth={520}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4 }}>
          <span style={LABEL}>Hook</span>
          {brands.map((b) => (
            <span key={b.brand} style={{ ...LABEL, textAlign: "center", color: b.me ? INK : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {b.short}
            </span>
          ))}
          {v.themes.map((t) => (
            <HookRow key={t.k} t={t} brands={brands} on={t.k === th.k} onPick={() => setSel(t.k)} />
          ))}
        </div>
      </ScrollTable>
    </Card>
  );
}

function HookRow({ t, brands, on, onPick }: { t: GadTheme; brands: GadBrandTotals[]; on: boolean; onPick: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={on}
        style={{ all: "unset", cursor: "pointer", ...T.small, fontWeight: on ? 700 : 500, padding: "6px 0", textDecoration: on ? "underline" : undefined }}
      >
        {t.label}
      </button>
      {brands.map((b) => {
        const x = t.byBrand.find((y) => y.brand === b.brand);
        const p = x?.pct ?? 0;
        return (
          <span
            key={b.brand}
            style={{
              ...heat(p / 100),
              borderRadius: 6,
              minHeight: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              ...T.meta,
              fontWeight: 600,
              ...NUM,
              outline: b.me ? `2px solid ${INK}` : undefined,
              outlineOffset: -2,
            }}
          >
            {p ? `${p}%` : "–"}
          </span>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------ gaps

interface GapRow {
  k: string;
  label: string;
  me: number;
  best: number;
  bestShort: string;
  unit: string;
  bestLabel?: string; // "30+" when the rival hit the sample cap
}

/** Where the client trails its best rival, from the view's numbers. */
export function gapRows(v: GoogleAdsView): GapRow[] {
  const me = v.brands.find((b) => b.me);
  const rivals = v.brands.filter((b) => !b.me && !b.empty);
  if (!me || !rivals.length) return [];
  const out: GapRow[] = [];
  const add = (k: string, label: string, f: (b: GadBrandTotals) => number, unit = "", show?: (b: GadBrandTotals) => string) => {
    const best = [...rivals].sort((a, b) => f(b) - f(a))[0];
    if (f(me) < f(best)) out.push({ k, label, me: f(me), best: f(best), bestShort: best.short, unit, bestLabel: show?.(best) });
  };
  add("live", "Ads live now", (b) => b.live);
  add("always", "Always-on ads (90+ days)", (b) => b.alwaysOn);
  v.platforms.forEach((p, i) => add(p.k, `Under ${p.label} filter`, (b) => b.byPlatform[i].n, "", (b) => b.byPlatform[i].display));
  v.formats.forEach((f, i) => add(f.k, `${f.label} creatives`, (b) => b.byFormat[i].n));
  for (const t of v.themes) {
    const mine = t.byBrand.find((x) => x.me)?.pct ?? 0;
    const best = t.byBrand.filter((x) => !x.me).sort((a, b) => b.pct - a.pct)[0];
    if (best && best.pct - mine >= 20) out.push({ k: t.k, label: `"${t.label}" in copy`, me: mine, best: best.pct, bestShort: best.short, unit: "%" });
  }
  // biggest relative gaps first, at most 9 (a 3 x 3 grid)
  return out.sort((a, b) => (b.best - b.me) / Math.max(1, b.best) - (a.best - a.me) / Math.max(1, a.best)).slice(0, 9);
}

export function Gaps({ v }: { v: GoogleAdsView }) {
  const theme = useTheme();
  const rows = gapRows(v);
  const me = v.brands.find((b) => b.me);
  if (!rows.length || !me) return null;
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H2 title={<IconTitle icon="risk">{`Where ${me.short} trails on Google`}</IconTitle>} sub="You vs the best competitor on each measure" />
      <Legend
        items={[
          { k: me.short, c: `background: ${theme.primary}; border: 1px solid ${INK}` },
          { k: "Best competitor", c: "background: #4A4A4A" },
        ]}
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: `${SP.m}px ${SP.xl}px` }}>
        {rows.map((r) => {
          const max = Math.max(r.best, 1);
          return (
            <div key={r.k} style={{ display: "flex", flexDirection: "column", gap: 6, padding: `${SP.s}px 0`, borderTop: `1px solid ${BORDER}`, minWidth: 0 }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: SP.s, ...T.small }}>
                <b style={{ minWidth: 0 }}>{r.label}</b>
                <Pill style={{ background: "#FDECEC", color: BAD }}>
                  −{r.best - r.me}
                  {r.bestLabel?.endsWith("+") ? "+" : ""}
                  {r.unit}
                </Pill>
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                <span style={{ flex: 1, height: 12, borderRadius: 6, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: 12, borderRadius: 6, width: `${(r.me / max) * 100}%`, background: theme.primary, boxShadow: `inset 0 0 0 1px ${INK}` }} />
                </span>
                <b style={{ width: 124, ...T.meta, ...NUM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {r.me}
                  {r.unit} {me.short}
                </b>
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                <span style={{ flex: 1, height: 12, borderRadius: 6, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: 12, borderRadius: 6, width: "100%", background: "#4A4A4A" }} />
                </span>
                <span style={{ width: 124, ...T.meta, color: MUTED, ...NUM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {r.bestLabel ?? r.best}
                  {r.unit} {r.bestShort}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ actions

export function Actions({ items }: { items: Action[] }) {
  if (!items.length) return null;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <H2 title={<IconTitle icon="move">Moves on Google</IconTitle>} sub="The gap, the step, the number it should move" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: SP.m }}>
        {items.map((a, i) => (
          <ActionCard key={i} n={i + 1} title={a.title} why={a.why} proof={a.proof} do={a.do} outcome={a.outcome} impact={a.impact} effort={a.effort} />
        ))}
      </div>
    </section>
  );
}
