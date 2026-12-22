"use client";

/**
 * Creator niches to tap (Influencers screen): niches found in the creators we
 * hold, ranked by opportunity (fit with the client's category, discounted by
 * how many creators already work with a rival). Top three as full cards with
 * example creators and a content idea, the rest as a ranked list. Reads
 * Dashboard.niches (lib/insights/niches.ts); the formula is shown on screen.
 */
import type { NicheCreator, NicheFinder, NicheView } from "@/lib/model/social-intel";
import { IconTile, SectionIcon } from "../../icons";
import { BG, BORDER, BrandLogo, Card, GOOD, GOOD_BG, H3, INK, LABEL, MUTED, NUM, R, SP, T, useTheme } from "../../ui";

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
        <b style={{ ...T.small, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{c.t}</b>
        <span style={{ ...T.meta, color: MUTED, ...NUM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {c.followersLabel} followers · {c.erLabel === "not measured" ? "ER not measured" : `${c.erLabel} ER`}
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
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.small, color: GOOD, fontWeight: 600 }}>
        <SectionIcon name="good" size={16} />
        No competitor works this niche yet
      </span>
    );
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
      {n.rivals.map((r) => (
        <span key={r.brand} title={`${r.short}: ${r.n} tagged posts or mentions by creators in this niche`} style={{ display: "inline-flex", alignItems: "center", gap: 4, ...T.meta, fontWeight: 600 }}>
          <BrandLogo src={r.logo} size={20} />
          {r.short} <b style={NUM}>{r.n}</b>
        </span>
      ))}
    </div>
  );
}

function NicheCard({ n, rank, client }: { n: NicheView; rank: number; client: string }) {
  const theme = useTheme();
  return (
    <Card as="article" pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: SP.s }}>
        <span aria-hidden="true" style={{ flex: "none", width: 32, height: 32, borderRadius: 8, background: INK, color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center", ...T.title, ...NUM }}>
          {rank}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: "1 1 auto" }}>
          <H3>{n.label}</H3>
          <Verdict v={n.verdict} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SP.s }}>
        {[
          { l: "Creators found", v: String(n.creators) },
          { l: "Median followers", v: n.medianFollowersLabel },
          { l: "Median ER", v: n.medianErLabel === "not measured" ? "–" : n.medianErLabel },
        ].map((s) => (
          <div key={s.l} style={{ background: BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px`, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            <span style={{ ...LABEL }}>{s.l}</span>
            <b style={{ ...T.title, ...NUM }}>{s.v}</b>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: SP.m }}>
        <Meter label="Fit" v={n.fit} color={theme.primary} hint="See the formula below" />
        <Meter label="Opportunity" v={n.opportunity} color={INK} hint="Fit, discounted for rivals already there and small samples" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ ...LABEL }}>
          Rivals already here: {n.saturation}% of its creators tag one{n.clientN ? ` · ${client} tagged ${n.clientN}×` : ""}
        </span>
        <Rivals n={n} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...LABEL }}>Creators to start with</span>
        {n.examples.map((c) => (
          <CreatorRow key={c.t} c={c} />
        ))}
      </div>
      <div style={{ marginTop: "auto", display: "flex", gap: SP.s, alignItems: "flex-start", padding: SP.m, borderRadius: R.s, background: "#FFF8E6" }}>
        <SectionIcon name="idea" size={16} style={{ marginTop: 1 }} />
        <span style={{ ...T.small }}>
          <b>Content idea: </b>
          {n.idea}
        </span>
      </div>
    </Card>
  );
}

function RankList({ niches, start }: { niches: NicheView[]; start: number }) {
  const theme = useTheme();
  if (!niches.length) return null;
  const cols = "28px minmax(180px, 1.6fr) 70px minmax(110px, 1fr) minmax(110px, 1fr) minmax(140px, 1.2fr)";
  return (
    <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <H3>The other niches</H3>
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
    </Card>
  );
}

export default function CreatorNiches({ v, client }: { v: NicheFinder | undefined; client: string }) {
  if (!v || v.empty) return null;
  const top = v.niches.slice(0, 3);
  const rest = v.niches.slice(3);
  return (
    <section aria-labelledby="si-niches-h" style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.m }}>
        <IconTile name="discover" size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id="si-niches-h" style={{ margin: 0, ...T.h2 }}>
            Creator niches to tap
          </h2>
          <span style={{ ...T.small, color: MUTED }}>
            {v.niches.length} niches found in {v.pool} creators, ranked by opportunity: a strong fit with your category and few rivals already there
          </span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: SP.m, alignItems: "stretch" }}>
        {top.map((n, i) => (
          <NicheCard key={n.k} n={n} rank={i + 1} client={client} />
        ))}
      </div>
      <RankList niches={rest} start={top.length + 1} />
      <details style={{ padding: `${SP.m}px ${SP.l}px`, borderRadius: R.m, background: "#EDEBE6" }}>
        <summary style={{ ...T.small, fontWeight: 700, cursor: "pointer" }}>How niches are found and scored</summary>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, marginTop: SP.s, ...T.meta, color: MUTED }}>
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
            <span key={x}>· {x}</span>
          ))}
        </div>
      </details>
    </section>
  );
}
