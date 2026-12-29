"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

/** Full data: closed, names what it holds, mounts on open with its own table of contents. */
export function FullData({ items, children, id = "full-data", title = "Full data", open: openProp, onToggle }: { items: string[]; children: ReactNode; id?: string; title?: string; open?: boolean; onToggle?: (o: boolean) => void }) {
  const [own, setOwn] = useState(false);
  const open = openProp ?? own;
  if (!items.length) return null;
  return (
    <details
      id={id}
      className="v3-closer"
      open={open}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOwn(o);
        onToggle?.(o);
      }}
    >
      <summary>
        <ChevronRight aria-hidden="true" size={18} />
        <span style={{ display: "flex", flexDirection: "column" }}>
          <span className="v3-copy v3-strong">{title}</span>
          <span className="v3-label">{items.length > 2 ? `${items.slice(0, 2).join("; ")}; and ${items.length - 2} more` : items.join("; ")}</span>
        </span>
      </summary>
      {open ? <div className="v3-closer-body">{children}</div> : null}
    </details>
  );
}

/** How we know: sources, rules and honesty notes; closed. */
export function HowWeKnow({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <details className="v3-closer" id="how-we-know">
      <summary>
        <ChevronRight aria-hidden="true" size={18} />
        <span style={{ display: "flex", flexDirection: "column" }}>
          <span className="v3-copy v3-strong">How we know</span>
          <span className="v3-label">Sources and rules</span>
        </span>
      </summary>
      <ul className="v3-how v3-label" style={{ paddingTop: "var(--sp-3)" }}>
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </details>
  );
}

/** The closing row: Full data and How we know side by side. */
export function Closers({ children }: { children: ReactNode }) {
  return <div className="v3-closers">{children}</div>;
}
