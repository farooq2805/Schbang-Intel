"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

export interface MoreDetailProps {
  items: string[]; // names of what is inside, shown in the summary
  children: ReactNode; // rendered only when open
  id?: string;
}

/**
 * The one closed disclosure at the end of a screen's evidence. The summary
 * names what is inside, so nothing feels hidden; the content mounts on open.
 */
export function MoreDetail({ items, children, id }: MoreDetailProps) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <details id={id} className="si-k-more" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <ChevronRight aria-hidden="true" size={20} />
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="si-t-body" style={{ fontWeight: 600 }}>
            More detail: {items.length} more
          </span>
          <span className="si-t-meta si-muted">{items.join(", ")}</span>
        </span>
      </summary>
      {open ? <div className="si-k-more-body">{children}</div> : null}
    </details>
  );
}
