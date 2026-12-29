"use client";

import type { ReactNode } from "react";
import type { StageKey } from "@/lib/model/dashboard";
import { STAGE_LABEL } from "./StageChip";

export interface AuditFrameProps {
  stage: StageKey | "all";
  title: string;
  /** Overview's meta word in place of the stage ("Audit summary"). */
  metaWord?: string;
  scope: string | null | undefined;
  verdict: string;
  children: ReactNode;
}

/**
 * The audit section template (v3 spec 3): meta line (title · stage word), the scope line, the verdict,
 * then the parts with one rhythm. No pill, no footer: How we know carries the sources.
 */
export function AuditFrame({ stage, title, metaWord, scope, verdict, children }: AuditFrameProps) {
  const word = metaWord ?? (stage === "all" ? "" : STAGE_LABEL[stage]);
  return (
    <div className="v3-frame">
      <header className="v3-head">
        <div className="v3-meta">
          <h1>
            {title}
            {word ? <span> · {word}</span> : null}
          </h1>
          {scope ? <p className="v3-scope v3-label">{scope}</p> : null}
        </div>
        {verdict ? <p className="v3-verdict">{verdict}</p> : null}
      </header>
      {children}
    </div>
  );
}

/** One titled part of the frame, on the paper. */
export function Part({ id, title, sub, children, label }: { id?: string; title: string; sub?: ReactNode; children: ReactNode; label?: string }) {
  return (
    <section className="v3-part" id={id} aria-label={label ?? title} tabIndex={id ? -1 : undefined} style={{ outline: "none" }}>
      <h2>{title}</h2>
      {sub ? <p className="v3-part-sub v3-label">{sub}</p> : null}
      {children}
    </section>
  );
}
