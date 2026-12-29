"use client";

import type { Exemplar, FindingView, Item } from "@/lib/model/dashboard";
import { exemplarItem } from "./exemplarItem";
import { VerdictChip } from "./VerdictChip";

/** A 56 px thumbnail with brand · number · date; opens the item. Tagged posts and text ads get a typographic tile. */
export function ExemplarThumb({ e, onOpen }: { e: Exemplar; onOpen: (it: Item) => void }) {
  return (
    <button type="button" className="v3-thumb" data-exemplar-id={e.id} data-hash={e.hash ?? undefined} data-me={e.me ? "true" : undefined} onClick={() => onOpen(exemplarItem(e))} aria-label={`${e.brand ? `${e.brand}, ` : ""}${e.title}, ${e.num}`}>
      {e.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.img} alt="" loading="lazy" width={56} height={56} />
      ) : (
        <span className="v3-thumb-ph" aria-hidden="true">
          {e.format ?? "Text"}
        </span>
      )}
      <span className="v3-thumb-cap">
        <span className="v3-label v3-strong" style={{ color: "var(--ink)" }}>
          {[e.brand || e.title, e.num].filter(Boolean).join(" · ")}
          {e.outlier ? <span className="v3-thumb-badge">{e.outlier.label}</span> : null}
        </span>
        {/* No picture: the words are the item (a text ad's headline, a creator's handle). */}
        {!e.img && e.brand && e.title ? <span className="v3-label v3-thumb-title">{e.kind === "google-ad" ? `“${e.title}”` : e.title}</span> : null}
        <span className="v3-label">{e.date || e.title}</span>
      </span>
    </button>
  );
}

const OPEN_LABEL: Record<string, string> = { "reddit-thread": "Open the thread", "google-ad": "Open in Ads Transparency", "ai-answer": "" };

/** A quoted item (an AI answer, a thread, an ad's full copy): the words themselves, then brand · number · date and the source link. */
export function ExemplarQuote({ e }: { e: Exemplar }) {
  const label = OPEN_LABEL[e.kind] ?? "Open the source";
  return (
    <figure className="v3-quote" data-exemplar-id={e.id} data-me={e.me ? "true" : undefined}>
      {e.kind === "ai-answer" ? <span className="v3-label">Asked: {e.title}</span> : null}
      <blockquote className="v3-copy">“{e.excerpt}”</blockquote>
      <figcaption className="v3-label">
        <span className="v3-strong" style={{ color: "var(--ink)" }}>
          {[e.brand, e.num].filter(Boolean).join(" · ")}
        </span>
        {e.date ? ` · ${e.date}` : ""}
        {e.link && label ? (
          <>
            {" · "}
            <a href={e.link} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

const KIND_WORD = { copy: "Copy", "double-down": "Double down", fix: "Fix" } as const;

/** The outlier items a finding shows (their multiple is on the thumbnail): "Outlier · Double down. Likely why: …", one line per brand. */
function learnLines(f: FindingView): string[] {
  // A search's thumbnail already names its #1 site; its multiple is enough.
  const xs = f.exemplars.slice(0, 4).filter((e) => e.outlier && e.kind !== "serp-result");
  const brands = [...new Set(xs.map((e) => e.brand))];
  return brands.slice(0, 2).map((b) => {
    const mine = xs.filter((e) => e.brand === b);
    const o = mine[0].outlier!;
    return `${brands.length > 1 ? `${b}: ` : ""}${mine.length === 2 ? "Both outliers" : mine.length > 2 ? `All ${mine.length} outliers` : "Outlier"} · ${KIND_WORD[o.kind]}. ${o.learn}`;
  });
}

/** What we found: chip, one sentence, up to 4 items. A count claim adds "See all N". */
/** Items the screen's proof visual already shows at full size: the finding links to it instead of repeating them. */
export interface ShownElsewhere {
  ids: string[];
  anchor: string; // element id of the proof
  label: string; // "See both first screens below"
}

export function FindingList({ findings, onOpen, onSeeAll, elsewhere }: { findings: FindingView[]; onOpen: (it: Item) => void; onSeeAll?: () => void; elsewhere?: ShownElsewhere }) {
  if (!findings.length) return null;
  return (
    <ul className="v3-findings">
      {findings.slice(0, 3).map((f) => (
        <li key={f.id} id={`finding-${f.id}`} className="v3-finding" data-finding={f.id} data-claim-item={f.exemplars.length ? "true" : undefined} tabIndex={-1}>
          <VerdictChip v={f.verdict} />
          <div className="v3-finding-body">
            <p className="v3-finding-text v3-copy">{f.text}</p>
            {f.exemplars.length && elsewhere && f.exemplars.every((e) => elsewhere.ids.includes(e.id)) ? (
              <button type="button" className="v3-more-link" style={{ alignSelf: "flex-start" }} onClick={() => document.getElementById(elsewhere.anchor)?.scrollIntoView({ block: "start" })}>
                {elsewhere.label} ↓
              </button>
            ) : f.exemplars.length ? (
              <ul className="v3-thumbs">
                {f.exemplars.slice(0, 4).map((e) => (
                  <li key={e.id} data-quote={e.excerpt ? "true" : undefined}>
                    {e.excerpt ? <ExemplarQuote e={e} /> : <ExemplarThumb e={e} onOpen={onOpen} />}
                  </li>
                ))}
                {f.more && f.more > f.exemplars.length && onSeeAll ? (
                  <li style={{ display: "flex" }}>
                    <button type="button" className="v3-more-link" onClick={onSeeAll}>
                      See all {f.more}
                    </button>
                  </li>
                ) : null}
              </ul>
            ) : null}
            {learnLines(f).map((l) => (
              <span key={l} className="v3-label v3-finding-learn">
                {l}
              </span>
            ))}
            {f.note ? <span className="v3-label">{f.note}</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
