"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

const CSS = `
.si-mp{border-top:1px solid var(--border)}
.si-mp:first-child{border-top:none}
.si-mp>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:var(--sp-2);min-height:44px;font-size:var(--fs-body);line-height:var(--lh-body);font-weight:600}
.si-mp>summary::-webkit-details-marker{display:none}
.si-mp>summary svg{flex:none;transition:transform 200ms ease-out}
.si-mp[open]>summary svg{transform:rotate(90deg)}
.si-mp-body{padding:var(--sp-2) 0 var(--sp-4)}
@media (hover:hover){.si-mp>summary:hover{text-decoration:underline;text-underline-offset:4px}}
@media (prefers-reduced-motion:reduce){.si-mp>summary svg{transition:none}}
`;

/**
 * One named part inside a screen's More detail: closed until asked for, so
 * opening More detail shows a short list of names, not every chart at once.
 * The part mounts only when open.
 */
export function MorePart({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="si-mp" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <ChevronRight aria-hidden="true" size={16} />
        {name}
      </summary>
      {open ? <div className="si-mp-body">{children}</div> : null}
    </details>
  );
}

/** The list of parts; renders the style sheet once. */
export function MoreParts({ names, parts, labels }: { names: string[]; parts: Record<string, ReactNode>; labels?: (name: string) => string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", margin: "calc(-1 * var(--sp-3)) 0" }}>
      <style>{CSS}</style>
      {names.map((n) => (
        <MorePart key={n} name={labels ? labels(n) : n}>
          {parts[n]}
        </MorePart>
      ))}
    </div>
  );
}
