"use client";

import type { Item, OutlierView } from "@/lib/model/dashboard";
import { UNUSUAL_NOTE } from "@/lib/insights/outliers";
import { exemplarItem } from "./exemplarItem";

const KIND: Record<OutlierView["kind"], string> = { copy: "Copy", "double-down": "Double down", fix: "Fix" };

/** One outlier card: image (4:5), one badge (the multiple), brand · value · date, the learn line and the kind word. */
function OutlierCard({ o, onOpen, showChannel }: { o: OutlierView; onOpen: (it: Item) => void; showChannel?: boolean }) {
  const e = o.item;
  // A question is open to the client, not owned by it. A text card already shows its number in large type.
  // A search can be open to no tracked brand while a marketplace or publisher holds its top 3, so it is not called "open".
  const who = o.isClient ? (o.channel === "search" ? "No tracked brand in the top 3" : o.channel === "ai" ? "Open to you" : "Yours") : e.brand;
  const caption = [who, e.img ? e.num : null, e.date].filter(Boolean).join(" · ");
  return (
    <li className="v3-card v3-out" data-me={o.isClient ? "true" : undefined} data-claim-item="true" data-outlier={o.id}>
      <button type="button" className="v3-out-media" data-type={e.img ? undefined : "true"} onClick={() => onOpen(exemplarItem(e))} data-exemplar-id={e.id} data-hash={e.hash ?? undefined} aria-label={`${[who, e.num, e.date].filter(Boolean).join(" · ")}, ${o.multipleLabel}`}>
        {e.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.img} alt="" loading="lazy" />
        ) : (
          o.channel === "ai" ? (
            // A question every engine answers without you: the question is the item; the badge says the rest.
            <span className="v3-out-type" aria-hidden="true">
              <span className="v3-label">Asked of every engine</span>
              <span className="v3-out-q">“{e.title}”</span>
            </span>
          ) : (
            <span className="v3-out-type" aria-hidden="true">
              <b>{e.num.split(" ")[0]}</b>
              <span className="v3-label">{e.num.split(" ").slice(1).join(" ")}</span>
              <span className="v3-copy v3-strong">{e.title}</span>
            </span>
          )
        )}
        <span className="v3-badge">{o.multipleLabel}</span>
      </button>
      <div className="v3-out-body">
        <span className="v3-out-kind">
          {KIND[o.kind]}
          {showChannel ? <span className="v3-label" style={{ fontWeight: 400 }}> · {o.channel === "meta" ? "Meta ad" : o.channel === "google" ? "Google ad" : o.channel === "tagged" ? "Creator post" : o.channel === "posts" ? "Instagram post" : o.channel}</span> : null}
        </span>
        <span className="v3-label" style={{ color: "var(--ink)" }}>{caption}</span>
        <p className="v3-out-learn v3-label">{o.flags.includes("unusual") ? UNUSUAL_NOTE : o.learn}</p>
      </div>
    </li>
  );
}

/** The outlier strip: the rule line, then <= 3 cards. Omitted when there is nothing to call and no too-few line. */
export function OutlierStrip({ outliers, rule, tooFew, onOpen, showChannel }: { outliers: OutlierView[]; rule: string | null | undefined; tooFew?: string[]; onOpen: (it: Item) => void; showChannel?: boolean }) {
  if (!outliers.length && !tooFew?.length) return null;
  return (
    <>
      {rule ? <p className="v3-rule v3-label">{rule}</p> : null}
      {outliers.length ? (
        <ul className="v3-row3 v3-out-strip">
          {outliers.slice(0, 3).map((o) => (
            <OutlierCard key={o.id} o={o} onOpen={onOpen} showChannel={showChannel} />
          ))}
        </ul>
      ) : null}
      {tooFew?.length ? <p className="v3-label" style={{ margin: 0 }}>{tooFew.join(" ")}</p> : null}
    </>
  );
}
