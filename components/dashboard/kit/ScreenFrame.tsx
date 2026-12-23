"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { StageKey } from "@/lib/model/dashboard";
import { Live } from "../ui";
import { StageChip } from "./StageChip";

/** What the Shell knows that every frame shows: the data date. Shell provides it. */
export const FrameMetaContext = createContext<{ asOf: string }>({ asOf: "" });

export interface ScreenFrameProps {
  stage: StageKey | "all";
  title: string;
  answer: string;
  source: string; // footer line
  children: ReactNode; // scorecard, what to do, evidence, more detail
}

/**
 * The one screen template: stage chip, title and the data date on one row, the
 * answer in display size under it, then the sections with one rhythm, then the
 * screen's source line. No dark panel: the answer sits on the page.
 */
export function ScreenFrame({ stage, title, answer, source, children }: ScreenFrameProps) {
  const { asOf } = useContext(FrameMetaContext);
  return (
    <div className="si-frame">
      <header className="si-frame-head">
        <div className="si-frame-top">
          <StageChip stage={stage} />
          <h1 className="si-t-title">{title}</h1>
          {asOf ? <Live>Data as of {asOf}, refreshed weekly</Live> : null}
        </div>
        {answer ? <p className="si-frame-answer si-t-display">{answer}</p> : null}
      </header>
      {children}
      {source ? (
        <footer>
          <p className="si-frame-foot si-t-meta">Source: {source}</p>
        </footer>
      ) : null}
    </div>
  );
}
