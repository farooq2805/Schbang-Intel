"use client";

/**
 * Creator niches to tap (Influencers screen): niches found in the creators we
 * hold, ranked by opportunity (fit with the client's category, discounted by
 * how many creators already work with a rival). NicheTop is the evidence
 * block (top three, with example creators and a content idea); NicheRest sits
 * in More detail (the ranked rest and the formula). Reads Dashboard.niches
 * (lib/insights/niches.ts).
 */
import type { NicheCreator, NicheFinder, NicheView } from "@/lib/model/social-intel";
import { SectionIcon } from "../../icons";
import { BORDER, BrandLogo, GOOD, GOOD_BG, INK, LABEL, MUTED, NUM, R, SP, T, useTheme } from "../../ui";

const VERDICT: Record<NicheView["verdict"], { label: string; bg: string; fg: string }> = {
  tap: { label: "Tap first", bg: GOOD_BG, fg: GOOD },
  test: { label: "Worth a test", bg: "#F2F1ED", fg: INK },
  crowded: { label: "Crowded by rivals", bg: "#FBF1DC", fg: "#6B4A00" },
};

function Verdict({ v }: { v: NicheView["verdict"] }) {
  const s = VERDICT[v];
  return <span style={{ alignSelf: "flex-start", padding: "2px 8px", borderRadius: R.pill, background: s.bg, color: s.fg, ...T.meta, fontWeight: 700, whiteSpace: "nowrap" }}>{s.label}</span>;
}

function Meter({ label, v, color, hint }: { label: string; v: number; color: string; hint?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }} title={hint}>
      <span style={{ display: "flex", justifyContent: "space-between", ...T.meta }}>
        <span style={{ color: MUTED, fontWeight: 600 }}>{label}</span>
        <b style={NUM}>{v}</b>
      </span>
      <span style={{ display: "block", height: 8, borderRadius: 4, background: "#F0F0EE", overflow: "hidden" }}>
        <span style={{ display: "block", height: 8, width: `${Math.max(0, Math.min(100, v))}%`, background: color, borderRadius: 4 }} />
      </span>
    </div>
  );
}

function initials(c: NicheCreator): string {
  const src = (c.title || c.t).replace(/[^\p{L}\p{N} ]/gu, " ").trim();
  const w = src.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "@";
}

function CreatorRow({ c }: { c: NicheCreator }) {
  return (
    <a
      href={c.link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`@${c.t} on Instagram, ${c.followersLabel} followers`}
      style={{ display: "flex", alignItems: "center", gap: SP.s, padding: `${SP.xs}px 0`, color: INK, textDecoration: "none", minWidth: 0 }}
    >
      {c.pic ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.pic} alt="" width={36} height={36} loading="lazy" style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", flex: "none", border: `1px solid ${BORDER}` }} />
      ) : (
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: "50%", flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", background: "#E9E7E1", ...T.meta, fontWeight: 700 }}>
          {initials(c)}
        </span>
      )}
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
        <b className="si-t-body" style={{ fontWeight: 600, overflowWrap: "anywhere" }}>@{c.t}</b>
        <span style={{ ...T.meta, color: MUTED, ...NUM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {c.followersLabel} followers
        </span>
      </span>
      {c.rivalTags.length ? (
        <span title={`Already tags ${c.rivalTags.join(", ")}`} style={{ ...T.meta, color: "#6B4A00", background: "#FBF1DC", padding: "1px 6px", borderRadius: R.pill, whiteSpace: "nowrap" }}>
          works with {c.rivalTags[0]}
        </span>
      ) : c.source === "discovered" ? (
        <span style={{ ...T.meta, color: GOOD, background: GOOD_BG, padding: "1px 6px", borderRadius: R.pill, whiteSpace: "nowrap" }}>untapped</span>
      ) : null}
      <SectionIcon name="external" size={14} color={MUTED} />
    </a>
  );
}

function Rivals({ n }: { n: NicheView }) {
  if (!n.rivals.length) {
    return (
      <span className="si-t-meta" style={{ color: GOOD, fontWeight: 600 }}>
        No rival works this niche yet
      </span>
    );
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
      <span className="si-t-meta si-muted">Rivals already here, {n.saturation}% of its creators:</span>
      {n.rivals.map((r) => (
        <span key={r.brand} title={`${r.short}: ${r.n} tagged posts or mentions by creators in this niche`} style={{ display: "inline-flex", alignItems: "center", gap: 4, ...T.meta, fontWeight: 600 }}>
          <BrandLogo src={r.logo} size={20} />
          {r.short} <b style={NUM}>{r.n}</b>
        </span>
      ))}
    </div>
  );
}

/** One of the top niches, compact: the evidence block shows three side by side. */
function NicheTile({ n, rank, client }: { n: NicheView; rank: number; client: string }) {
  return (
    <article
      className="si-span-4"
      aria-labelledby={`si-niche-${n.k}`}
      style={{ display: "flex", flexDirection: "column", gap: "var(--sp-3)", padding: "var(--sp-4)", borderRadius: "var(--radius-inner)", background: "var(--bg)", minWidth: 0 }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--sp-2)" }}>
        <b className="si-t-body si-num" aria-hidden="true" style={{ flex: "none", width: 24, height: 24, borderRadius: 6, background: INK, color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          {rank}
        </b>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: "1 1 auto" }}>
          <b id={`si-niche-${n.k}`} className="si-t-body">
            {n.label}
          </b>
          <Verdict v={n.verdict} />
        </div>
      </div>
      <span className="si-t-meta si-num">
        {n.creators} creators, median {n.medianFollowersLabel} followers{n.medianErLabel === "not measured" ? "" : `, ${n.medianErLabel} engagement`}
        {n.clientN ? `. ${client} tagged ${n.clientN}×` : ""}
      </span>
      <Rivals n={n} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        {n.examples.map((c) => (
          <CreatorRow key={c.t} c={c} />
        ))}
      </div>
      <span className="si-t-meta" style={{ marginTop: "auto" }}>
        <b>Content idea: </b>
        {n.idea}
      </span>
    </article>
  );
}

function RankList({ niches, start }: { niches: NicheView[]; start: number }) {
  const theme = useTheme();
  if (!niches.length) return null;
  const cols = "28px minmax(180px, 1.6fr) 70px minmax(110px, 1fr) minmax(110px, 1fr) minmax(140px, 1.2fr)";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <div className="si-scroll" style={{ overflowX: "auto" }}>
        <div role="table" aria-label="Other creator niches" style={{ display: "flex", flexDirection: "column", minWidth: 720 }}>
          <div role="row" style={{ display: "grid", gridTemplateColumns: cols, gap: SP.m, ...LABEL, padding: `${SP.xs}px 0` }}>
            <span role="columnheader">#</span>
            <span role="columnheader">Niche</span>
            <span role="columnheader">Creators</span>
            <span role="columnheader">Fit</span>
            <span role="columnheader">Opportunity</span>
            <span role="columnheader">Rivals already there</span>
          </div>
          {niches.map((n, i) => (
            <div key={n.k} role="row" title={n.idea} style={{ display: "grid", gridTemplateColumns: cols, gap: SP.m, alignItems: "center", padding: `${SP.s}px 0`, borderTop: `1px solid ${BORDER}`, ...T.small }}>
              <b role="cell" style={NUM}>
                {start + i}
              </b>
              <span role="cell" style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <b>{n.label}</b>
                <Verdict v={n.verdict} />
              </span>
              <span role="cell" style={NUM}>
                {n.creators}
                <span style={{ ...T.meta, color: MUTED, display: "block" }}>median {n.medianFollowersLabel}</span>
              </span>
              <span role="cell">
                <Meter label="" v={n.fit} color={theme.primary} />
              </span>
              <span role="cell">
                <Meter label="" v={n.opportunity} color={INK} />
              </span>
              <span role="cell" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ ...T.meta, color: MUTED, ...NUM }}>{n.saturation}% of creators</span>
                <span style={{ display: "flex", gap: 4 }}>
                  {n.rivals.length ? n.rivals.map((r) => <BrandLogo key={r.brand} src={r.logo} size={18} alt={`${r.short} ${r.n}`} />) : <span style={{ ...T.meta, color: GOOD, fontWeight: 600 }}>none yet</span>}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** E: the top three niches by opportunity (Influencers evidence block). */
export function NicheTop({ v, client }: { v: NicheFinder | undefined; client: string }) {
  if (!v || v.empty) return null;
  return (
    <div className="si-g12" style={{ gap: "var(--gap-cards)" }}>
      {v.niches.slice(0, 3).map((n, i) => (
        <NicheTile key={n.k} n={n} rank={i + 1} client={client} />
      ))}
    </div>
  );
}

/** More detail: the other niches as a ranked list, then how niches are found and scored. */
export function NicheRest({ v }: { v: NicheFinder | undefined }) {
  if (!v || v.empty) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-4)" }}>
      <RankList niches={v.niches.slice(3)} start={4} />
      <div className="si-t-meta si-muted" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-1)" }}>
        <span>
          <b style={{ color: INK }}>Scoring. </b>
          {v.formula}
        </span>
        <span>
          <b style={{ color: INK }}>Assignment. </b>
          {v.method}
        </span>
        {v.niches.map((n) => (
          <span key={n.k}>
            <b style={{ color: INK }}>{n.label}:</b> words such as {n.rule}
          </span>
        ))}
        {v.notes.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
    </div>
  );
}
