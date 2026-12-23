"use client";

/**
 * The Competitors screen's evidence blocks (Consider): the proof line a rival
 * uses in its ads, what Reddit says about you, the rival to watch, and the
 * rival profile you pick. Ids and claims come from d.screens.comp
 * (lib/insights/screens.ts compDraft); every number from the view model.
 * Reddit is public opinion, never verified fact, and never shows usernames.
 */
import type { Dashboard, EvidenceView } from "@/lib/model/dashboard";
import { Evidence } from "../../kit/Evidence";
import { BrandLogo } from "../../ui";
import { BarList, Quote, type BarRow } from "../ads/Bars";

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

/** "Tested / certified" in Google ad copy: share of each brand's ads with copy, and lines that use it. */
function Proof({ d }: { d: Dashboard }) {
  const v = d.gads;
  const th = v && !v.empty ? v.themes.find((t) => t.k === "proof") : undefined;
  if (!th) return null;
  const rows: BarRow[] = th.byBrand.filter((b) => b.label !== "no ads").map((b) => ({ key: b.brand, name: b.short, logo: b.logo, me: b.me, value: b.pct, label: `${b.pct}%` }));
  const lead = th.byBrand.filter((b) => !b.me).sort((a, b) => b.pct - a.pct)[0];
  const ex = [...th.examples].sort((a, b) => Number(b.short === lead?.short) - Number(a.short === lead?.short)).slice(0, 2);
  return (
    <div className="si-g12">
      <div className="si-span-6">
        <BarList rows={rows} title={`Google ads with a “${th.label}” line, share of each brand's ads with copy`} showTitle />
      </div>
      {ex.length ? (
        <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            What the proof lines say
          </span>
          {ex.map((e) => (
            <Quote key={e.short + e.t} who={e.short} text={e.t} meta="Google ad" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Reddit, compact: themes by share of upvotes with net sentiment, and the loudest complaint in a shopper's words. */
function Reddit({ d }: { d: Dashboard }) {
  const r = d.reddit;
  if (!r || r.empty) return null;
  const themes = [...r.themes].sort((a, b) => b.upvotes - a.upvotes).slice(0, 5);
  const max = Math.max(1, ...themes.map((t) => t.share));
  const loud = [...r.themes].filter((t) => t.net < 0).sort((a, b) => b.upvotes - a.upvotes)[0];
  const q = loud?.quotes[0] ?? r.risk.quote;
  const onlyClient = r.notes.some((n) => /no rival comparison/i.test(n));
  return (
    <>
      <span>
        <span className="si-k-chip" data-state="none">
          Public opinion, not verified
        </span>
      </span>
      <div className="si-g12">
        <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)", minWidth: 0 }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            What the threads are about, share of upvotes
          </span>
          <ul aria-label="Reddit themes by share of upvotes" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
            {themes.map((t) => (
              <li
                key={t.k}
                aria-label={`${t.label}: ${t.shareLabel} of upvotes, net ${signed(t.net)}`}
                style={{ display: "grid", gridTemplateColumns: "minmax(112px, 1.2fr) minmax(0, 1fr) 40px 64px", alignItems: "center", gap: "var(--sp-3)", minHeight: 28 }}
              >
                <span className="si-t-body" style={{ fontWeight: t === loud ? 600 : 400, minWidth: 0 }}>
                  {t.label}
                </span>
                <span aria-hidden="true" style={{ height: 10, borderRadius: 5, background: "var(--rival-track)", overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: `${Math.max(2, Math.round((t.share / max) * 100))}%`, borderRadius: 5, background: "var(--rival)" }} />
                </span>
                <b className="si-t-body si-num" style={{ fontWeight: 600, textAlign: "right" }}>
                  {t.shareLabel}
                </b>
                <span className="si-t-meta si-num" style={{ textAlign: "right", color: t.net < 0 ? "var(--state-behind)" : t.net > 0 ? "var(--state-lead)" : "var(--muted)", fontWeight: 600 }}>
                  net {signed(t.net)}
                </span>
              </li>
            ))}
          </ul>
          <span className="si-t-meta si-muted">
            Net sentiment runs from −100 to +100, weighted by upvotes. Themes overlap, so shares do not add up to 100.
          </span>
        </div>
        <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)", minWidth: 0 }}>
          {q ? (
            <>
              <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
                {loud ? `The loudest complaint, ${loud.label.toLowerCase()}` : "The most upvoted complaint"}
              </span>
              <Quote who={q.community} text={q.text} meta={`${q.date}, ${q.upvotesLabel} upvotes`} />
            </>
          ) : null}
          <span className="si-t-meta si-muted">
            {r.capturedLabel}.{onlyClient ? ` Only ${r.brand} threads were captured, so there is no rival comparison yet.` : ""}
          </span>
        </div>
      </div>
    </>
  );
}

/** The rival to watch: who, the facts behind it, and the question it raises. */
function Threat({ d }: { d: Dashboard }) {
  const t = d.board?.threat;
  if (!t) return null;
  return (
    <div className="si-g12">
      <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)", minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
          {t.logo ? <BrandLogo src={t.logo} size={20} /> : null}
          <b className="si-t-body" style={{ fontWeight: 600 }}>
            {t.short}
          </b>
        </span>
        <ul className="si-t-body" style={{ margin: 0, paddingLeft: "var(--sp-5)", display: "flex", flexDirection: "column", gap: "var(--sp-1)" }}>
          {t.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
      {t.question ? (
        <div className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-1)", padding: "var(--sp-3) var(--sp-4)", borderRadius: "var(--radius-inner)", background: "var(--bg)" }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            The question for you
          </span>
          <p className="si-t-body" style={{ margin: 0 }}>
            {t.question}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Pick a rival: the analyst's four notes on that rival (in More detail, next to head to head). */
export function Profile({ d, rival, setRival }: { d: Dashboard; rival: string; setRival: (b: string) => void }) {
  const me = d.comp.find((c) => c.me);
  const clientShort = me?.short ?? d.client.short;
  const rivals = d.comp.filter((c) => !c.me);
  const cp = d.comp.find((c) => c.brand === rival);
  if (!rivals.length) return null;
  const notes = cp
    ? [
        { l: "What they do better", t: cp.better },
        { l: `What ${clientShort} can borrow`, t: cp.borrow },
        { l: "Their weak spot", t: cp.weak },
        { l: "Watch out for", t: cp.watch },
      ].filter((n) => n.t)
    : [];
  return (
    <>
      <div role="radiogroup" aria-label="Pick a rival" style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-2)" }}>
        {rivals.map((c) => {
          const on = c.brand === rival;
          return (
            <button
              key={c.brand}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setRival(c.brand)}
              className="si-t-body"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "var(--sp-2)",
                minHeight: 44,
                padding: "0 var(--sp-4) 0 var(--sp-2)",
                borderRadius: "var(--radius-chip)",
                border: `1px solid ${on ? "var(--ink)" : "var(--border-strong)"}`,
                background: on ? "var(--ink)" : "var(--surface)",
                color: on ? "#ffffff" : "var(--ink)",
                fontWeight: 600,
                cursor: "pointer",
                transition: "background-color 150ms ease-out, border-color 150ms ease-out",
              }}
            >
              <BrandLogo src={c.logo} size={28} />
              {c.short}
            </button>
          );
        })}
      </div>
      {cp ? (
        <>
          {cp.pos ? <span className="si-t-meta si-muted">{`${cp.short}, ${cp.handle}: ${cp.pos}`}</span> : null}
          {notes.length ? (
            <div className="si-g12">
              {notes.map((n) => (
                <div key={n.l} className="si-span-6" style={{ display: "flex", flexDirection: "column", gap: "var(--sp-1)", padding: "var(--sp-3) var(--sp-4)", borderRadius: "var(--radius-inner)", background: "var(--bg)" }}>
                  <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
                    {n.l}
                  </span>
                  <p className="si-t-body" style={{ margin: 0 }}>
                    {n.t}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <span className="si-t-body si-muted">Your Schbang team has not written notes on {cp.short} yet.</span>
          )}
        </>
      ) : null}
    </>
  );
}

const ICON = { "comp.proof": "rating", "comp.reddit": "chat", "comp.threat": "alert", "comp.profile": "creators" } as const;

/** One evidence block by id; null when the id is unknown or its data is missing. */
export function CompEvidence({ e, d }: { e: EvidenceView; d: Dashboard }) {
  const body =
    e.id === "comp.proof" ? (
      <Proof d={d} />
    ) : e.id === "comp.reddit" ? (
      <Reddit d={d} />
    ) : e.id === "comp.threat" ? (
      <Threat d={d} />
    ) : null;
  if (!body) return null;
  return (
    <Evidence ev={e} icon={ICON[e.id as keyof typeof ICON] ?? "chart"} >
      {body}
    </Evidence>
  );
}
