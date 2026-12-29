"use client";

/**
 * Evidence blocks of the Influencers screen: who talks about each brand
 * (creator type, plays, paid), the creators who already post for you and a
 * rival, and the first good-fit creators. Sized to the kit's four type steps;
 * category colours are the neutral series, never a brand hue.
 */
import type { CreatorView, InflRow, Leg, ProspectView } from "@/lib/model/dashboard";
import { YouTag } from "../../kit";
import { IconExternal, Pic } from "../../goodfit/parts";
import { Avatar, BrandLogo, SERIES } from "../../ui";

/** Creator type is categorical: one neutral series colour per type, in legend order. */
export function categoryColours(leg: Leg[]): Map<string, string> {
  return new Map(leg.map((l, i) => [l.k, SERIES[i] ?? "#BDBDBD"]));
}

const PROFILE: React.CSSProperties = {
  flex: "none",
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  minHeight: 44,
  padding: "0 var(--sp-3)",
  borderRadius: "var(--radius-chip)",
  border: "1px solid var(--border-strong)",
  background: "#FFFFFF",
  color: "var(--ink)",
  textDecoration: "none",
  fontWeight: 600,
};

function ProfileLink({ href, who }: { href: string; who: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="si-chip si-tap si-t-meta" aria-label={`${who} on Instagram (new tab)`} style={PROFILE}>
      Profile <IconExternal size={14} />
    </a>
  );
}

/** E1: each brand's tagged posts by creator type, with plays and paid posts beside them. */
export function CategoriesEvidence({ rows, leg, clientBrand }: { rows: InflRow[]; leg: Leg[]; clientBrand: string }) {
  const col = categoryColours(leg);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
      <ul aria-label="Tagged posts by creator type, by brand" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
        {rows.map((r, i) => {
          const me = r.brand === clientBrand;
          const n = r.cats.reduce((s, z) => s + (Number(z.p) || 0), 0);
          return (
            <li key={r.brand} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--sp-2) var(--sp-3)", padding: "var(--sp-3) 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <span style={{ flex: "1 0 150px", maxWidth: 200, display: "inline-flex", alignItems: "center", gap: "var(--sp-2)", minWidth: 0 }}>
                <BrandLogo src={r.logo} size={24} />
                <span className="si-t-body" style={{ fontWeight: me ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {r.short}
                </span>
                {me ? <YouTag /> : null}
              </span>
              <span style={{ order: 3, flex: "100 1 240px", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <span
                  role="img"
                  aria-label={r.cats.map((z) => `${z.k} ${z.p} of ${n}`).join(", ")}
                  style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "var(--rival-track)", gap: 1 }}
                >
                  {r.cats.map((z) => (Number(z.p) ? <span key={z.k} title={`${z.k}: ${z.p} of ${n}`} style={{ width: z.w, background: col.get(z.k) ?? "#BDBDBD" }} /> : null))}
                </span>
                {r.topCat ? (
                  <span className="si-t-meta si-muted si-num">
                    Mostly {r.topCat.toLowerCase()}, {r.topCatN} of {r.n}
                  </span>
                ) : null}
              </span>
              <span style={{ order: 2, flex: "0 0 auto", display: "flex", gap: "var(--sp-3)", marginLeft: "auto" }}>
                <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", minWidth: 56 }}>
                  <b className="si-t-body si-num">{r.plays}</b>
                  <span className="si-t-meta si-muted">plays</span>
                </span>
                <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", minWidth: 56 }}>
                  <b className="si-t-body si-num" style={{ fontWeight: r.paid ? 600 : 400, color: r.paid ? "var(--ink)" : "var(--muted)" }}>
                    {r.paid}
                  </b>
                  <span className="si-t-meta si-muted">paid posts</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="si-t-meta" style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-1) var(--sp-3)" }}>
        {leg.map((l) => (
          <span key={l.k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: col.get(l.k) }} />
            {l.k}
          </span>
        ))}
        <span className="si-muted">Creator type is read from each creator&apos;s bio and caption. Paid = disclosed as a paid partnership.</span>
      </div>
    </div>
  );
}

/** E2: creators who tag you and a rival (the claim counts only these); the rest sit in More detail. */
export function SharedEvidence({ shared }: { shared: CreatorView[] }) {
  const mine = shared.filter((c) => c.tagsClient);
  const rows = (mine.length ? mine : shared).slice().sort((a, b) => Number(b.tagsClient) - Number(a.tagsClient) || b.playsN - a.playsN);
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
      {rows.map((c, i) => (
        <li key={c.u} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--sp-2) var(--sp-3)", padding: "var(--sp-3) 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
          <Avatar ini={c.ini} av={c.av} src={c.pic} size={40} />
          <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 200px", minWidth: 0 }}>
            <b className="si-t-body">{c.u}</b>
            <span className="si-t-meta si-muted si-num">
              {c.fol} followers, {c.plays} plays, {c.cat.toLowerCase()}
            </span>
          </span>
          <span className="si-t-meta" style={{ flex: "1 1 160px", fontWeight: 600 }}>
            Tags {c.brands}
            {c.tagsClient ? null : <span className="si-muted" style={{ fontWeight: 400 }}>, not you</span>}
          </span>
          <ProfileLink href={c.link} who={c.u} />
        </li>
      ))}
    </ul>
  );
}

export const GOOD_FIT_PREVIEW = 6;

/** E3: the first good-fit creators by fit score, compact; the full list with filters sits in More detail. */
export function GoodFitPreview({ prospects }: { prospects: ProspectView[] }) {
  const list = prospects.filter((p) => !p.alsoSeen).slice(0, GOOD_FIT_PREVIEW);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
      <ul className="si-g12" style={{ listStyle: "none", margin: 0, padding: 0, gap: "var(--gap-cards)" }}>
        {list.map((p) => (
          <li
            key={p.u}
            className="si-span-4"
            style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)", padding: "var(--sp-3)", borderRadius: "var(--radius-inner)", background: "var(--bg)", minWidth: 0 }}
          >
            <Pic p={p} size={40} />
            <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 }}>
              <b className="si-t-body" style={{ overflowWrap: "anywhere" }}>
                @{p.u}
              </b>
              <span className="si-t-meta si-muted si-num" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {p.followersLabel} followers, {p.niche.toLowerCase()}
              </span>
            </span>
            <span title="Fit score out of 100 (estimate)" style={{ flex: "none", display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <b className="si-t-title si-num">{p.fit}</b>
              <span className="si-t-meta si-muted">fit</span>
            </span>
          </li>
        ))}
      </ul>
      <span className="si-t-meta si-muted">Fit is a score out of 100 built from each creator&apos;s own posts, an estimate. None of them has posted about you yet.</span>
    </div>
  );
}
