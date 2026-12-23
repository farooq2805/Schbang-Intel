"use client";

/**
 * The Ads screen's evidence blocks, one per evidence id the view model sends
 * (lib/insights/screens.ts adsDraft): always-on Google ads, Meta ad volume,
 * the hook a rival repeats in Google copy, and share of voice vs share of
 * search. Each block is the claim (in the kit's Evidence head) and one chart;
 * every number is read from the Dashboard view model.
 */
import type { Dashboard, EvidenceView, Item } from "@/lib/model/dashboard";
import { Evidence } from "../../kit/Evidence";
import { Bar, BarList, BrandName, Quote, type BarRow } from "./Bars";

type Open = (item: Item) => void;

/** "754 active ads" -> 754-style head of a versus label ("754"). */
const headOf = (s: string) => s.split(/\s+/)[0] ?? s;

/** Join names as "A", "A and B", "A, B and C". */
function and(xs: string[]): string {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Google: ads live this week and ads that have run 90+ days, per brand, as two sorted bar lists. */
function AlwaysOn({ d }: { d: Dashboard }) {
  const v = d.gads;
  if (!v || v.empty) return null;
  const on = v.brands.filter((b) => !b.empty);
  const none = v.brands.filter((b) => b.empty).map((b) => b.short);
  const rows = (f: (b: (typeof on)[number]) => number): BarRow[] => on.map((b) => ({ key: b.brand, name: b.short, logo: b.logo, me: b.me, value: f(b), label: String(f(b)) }));
  return (
    <>
      <div className="si-g12">
        <div className="si-span-6">
          <BarList rows={rows((b) => b.live)} title="Google ads live, last 7 days" showTitle />
        </div>
        <div className="si-span-6">
          <BarList rows={rows((b) => b.alwaysOn)} title="Google ads that have run 90+ days (always-on)" showTitle />
        </div>
      </div>
      <span className="si-t-meta si-muted">
        Counts of creatives in the sample, not spend. The sample stops at 30 per platform per brand.
        {none.length ? ` ${and(none)} ${none.length > 1 ? "show" : "shows"} no Google ads.` : ""}
      </span>
    </>
  );
}

/** Meta: active ads per brand, plus one picture of the leader's ad when we saved it. */
function MetaVolume({ d, open }: { d: Dashboard; open: Open }) {
  const ch = d.versus?.channels.find((c) => c.k === "meta");
  if (!ch || ch.empty) return null;
  const rows: BarRow[] = ch.cells.filter((c) => c.v != null).map((c) => ({ key: c.brand, name: c.short, logo: c.logo, me: c.me, value: c.v ?? 0, label: headOf(c.label) }));
  const top = ch.cells.find((c) => c.rank === 1 && !c.me);
  const pic = top ? d.board?.outExecution.find((o) => o.brand === top.brand && o.screen === "ads" && o.img?.startsWith("/demo/")) : undefined;
  const item = pic ? d.items.find((i) => i.image === pic.img) : undefined;
  const starred = d.comp.filter((c) => c.meta.trim().endsWith("*")).map((c) => c.short);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-5)", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 360px", minWidth: 0 }}>
        <BarList
          rows={rows}
          title="Active ads in the Meta Ad Library"
          showTitle
          foot={starred.length ? `${and(starred)}: ads that name the brand, found by keyword search, so retailer ads are included.` : undefined}
        />
      </div>
      {pic?.img ? (
        <figure style={{ margin: 0, flex: "0 1 200px", display: "flex", flexDirection: "column", gap: "var(--sp-2)", minWidth: 0 }}>
          {item ? (
            <button type="button" onClick={() => open(item)} aria-label={`Open ${pic.short}'s ad`} style={{ all: "unset", cursor: "pointer", borderRadius: "var(--radius-inner)" }}>
              <AdPicture src={pic.img} alt={`An ad from ${pic.short}`} />
            </button>
          ) : (
            <AdPicture src={pic.img} alt={`An ad from ${pic.short}`} />
          )}
          <figcaption className="si-t-meta si-muted">One of {pic.short}&apos;s ads</figcaption>
        </figure>
      ) : null}
    </div>
  );
}

function AdPicture({ src, alt }: { src: string; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" style={{ display: "block", width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: "var(--radius-inner)", border: "1px solid var(--border)" }} />
  );
}

/** The hook the client trails on in Google copy: share of each brand's ads that use it, and real lines that do. */
function Hooks({ d }: { d: Dashboard }) {
  const v = d.gads;
  if (!v || v.empty) return null;
  const act = v.actions.find((a) => a.topic?.startsWith("gads:hook:") && !!a.proof && Number.parseFloat(a.proof.them) > Number.parseFloat(a.proof.us));
  const th = act ? v.themes.find((t) => `gads:hook:${t.k}` === act.topic) : undefined;
  if (!th) return null;
  const rows: BarRow[] = th.byBrand.filter((b) => b.label !== "no ads").map((b) => ({ key: b.brand, name: b.short, logo: b.logo, me: b.me, value: b.pct, label: `${b.pct}%` }));
  const lead = th.byBrand.filter((b) => !b.me).sort((a, b) => b.pct - a.pct)[0];
  const ex = [...th.examples].sort((a, b) => Number(b.short === lead?.short) - Number(a.short === lead?.short)).slice(0, 2);
  return (
    <div className="si-g12">
      <div className="si-span-6">
        <BarList rows={rows} title={`Google ads that use “${th.label}”, share of each brand's ads with copy`} showTitle />
      </div>
      {ex.length ? (
        <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            What the lines say
          </span>
          {ex.map((e) => (
            <Quote key={e.short + e.t} who={e.short} text={e.t} meta="Google ad" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Share of voice against share of search, one row per brand, sorted by voice. */
function VoiceVsSearch({ d }: { d: Dashboard }) {
  const ms = d.board?.marketShare;
  const rows = ms?.sovVsSos ?? [];
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.flatMap((r) => [r.sov, r.sos]));
  const sorted = [...rows].sort((a, b) => b.sov - a.sov);
  // The first sentence of the basis is the block's source line; the caveats after it are shown here.
  const basis = ms?.sovBasis ?? "";
  const cut = basis.search(/[.!?](\s|$)/);
  const basisRest = cut >= 0 ? basis.slice(cut + 1).trim() : "";
  const line = (label: string, n: number, me: boolean) => (
    <span style={{ display: "grid", gridTemplateColumns: "52px minmax(0, 1fr) 44px", alignItems: "center", gap: "var(--sp-2)" }}>
      <span className="si-t-meta si-muted">{label}</span>
      <Bar value={n} max={max} me={me} />
      <b className="si-t-body si-num" style={{ fontWeight: 600, textAlign: "right" }}>
        {n}%
      </b>
    </span>
  );
  return (
    <>
      <span className="si-t-meta si-muted">
        Voice is your share of the ads and posts counted; search is your share of Google searches for the tracked brands&apos; names. Brands whose voice runs ahead of their search tend to grow
        (a published benchmark, not measured here).
      </span>
      <ul aria-label="Share of voice and share of search by brand" className="si-g12" style={{ listStyle: "none", margin: 0, padding: 0, rowGap: "var(--sp-4)" }}>
        {sorted.map((r) => (
          <li key={r.brand} className="si-span-6" aria-label={`${r.short}: voice ${r.sov}%, search ${r.sos}%, gap ${r.excessLabel}`} style={{ display: "flex", flexDirection: "column", gap: "var(--sp-1)", minWidth: 0 }}>
            <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--sp-2)" }}>
              <BrandName name={r.short} logo={r.logo} me={r.me} />
              <span className="si-t-meta si-muted si-num" style={{ whiteSpace: "nowrap" }}>
                Voice minus search: <b style={{ color: "var(--ink)" }}>{r.excessLabel}</b>
              </span>
            </span>
            {line("Voice", r.sov, r.me)}
            {line("Search", r.sos, r.me)}
          </li>
        ))}
      </ul>
      {basisRest ? <span className="si-t-meta si-muted">{basisRest}</span> : null}
    </>
  );
}

const ICON = { "ads.always-on": "time", "ads.meta-volume": "ads", "ads.hooks": "price", "ads.sov": "chart", "ads.proven": "content" } as const;

/** One evidence block by id; null when the id is unknown or its data is missing. */
export function AdsEvidence({ e, d, open }: { e: EvidenceView; d: Dashboard; open: Open }) {
  const body =
    e.id === "ads.always-on" ? (
      <AlwaysOn d={d} />
    ) : e.id === "ads.meta-volume" ? (
      <MetaVolume d={d} open={open} />
    ) : e.id === "ads.hooks" ? (
      <Hooks d={d} />
    ) : e.id === "ads.sov" ? (
      <VoiceVsSearch d={d} />
    ) : e.id === "ads.proven" ? (
      <Proven d={d} open={open} />
    ) : null;
  if (!body) return null;
  return (
    <Evidence ev={e} icon={ICON[e.id as keyof typeof ICON] ?? "chart"} >
      {body}
    </Evidence>
  );
}

/** The client's longest-running Meta ads (shown only when the view sends this block). */
function Proven({ d, open }: { d: Dashboard; open: Open }) {
  const own = d.items
    .filter((i) => i.src === "meta" && i.brand === d.client.name && (i.days ?? 0) > 0 && i.image?.startsWith("/demo/"))
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0))
    .slice(0, 4);
  if (!own.length) return null;
  return (
    <div className="si-g12">
      {own.map((it) => (
        <figure key={it.id} className="si-span-3" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
          <button type="button" onClick={() => open(it)} aria-label={`Open ad: ${it.title}`} style={{ all: "unset", cursor: "pointer" }}>
            <AdPicture src={it.image} alt="" />
          </button>
          <figcaption className="si-t-meta si-muted si-num">{it.days} days live</figcaption>
        </figure>
      ))}
    </div>
  );
}
