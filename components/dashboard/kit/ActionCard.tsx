"use client";

import { ArrowRight, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ActionView, Level } from "@/lib/model/dashboard";
import { IconTile } from "../icons";
import { scrollToEvidence } from "./scroll";
import { StageChip } from "./StageChip";

export interface ActionCardProps {
  action: ActionView;
  n?: number; // 1-3, the priority order
  showStage?: boolean; // true on Overview
  link?: { label: string; onClick: () => void }; // "See the evidence" on a screen, "Open Ads" on Overview
}

const LEVEL_WORD: Record<Level, string> = { low: "low", medium: "medium", high: "high" };

/**
 * One action, top to bottom: the action itself (verb first), the proof pair,
 * then Finding, Why, Where and Measure, then one line of impact, effort and
 * time. The step-by-step and the leverage sit behind "How".
 */
export function ActionCard({ action: a, n, showStage, link }: ActionCardProps) {
  const [open, setOpen] = useState(false);
  const titleId = `act-${a.id}`;
  const hasProof = !!(a.proof.label && (a.proof.you || a.proof.them));
  return (
    <article className="si-k-card si-k-action" aria-labelledby={titleId} style={{ flex: "1 1 auto" }}>
      {showStage ? (
        <span>
          <StageChip stage={a.stage} />
        </span>
      ) : null}
      <div className="si-k-action-head">
        {n ? (
          <span className="si-k-n" aria-label={`Priority ${n}`}>
            {n}
          </span>
        ) : null}
        <h3 id={titleId} className="si-t-title">
          {a.title}
        </h3>
      </div>
      {hasProof ? (
        <div className="si-k-proof">
          <span className="si-k-proof-label si-t-meta si-muted">{a.proof.label}</span>
          {a.proof.you ? (
            <div>
              <span className="si-t-meta si-muted">{a.proof.youLabel ?? "You"}</span>
              <b className="si-t-title si-num">{a.proof.you}</b>
            </div>
          ) : null}
          {a.proof.them ? (
            <div>
              <span className="si-t-meta si-muted">{a.proof.themName || (a.proof.you ? "Rival" : "Today")}</span>
              <b className="si-t-title si-num">{a.proof.them}</b>
            </div>
          ) : null}
        </div>
      ) : null}
      <dl className="si-k-dl">
        <dt>Finding</dt>
        <dd>{a.finding}</dd>
        {a.why ? (
          <>
            <dt>Why</dt>
            <dd>{a.why}</dd>
          </>
        ) : null}
        <dt>Where</dt>
        <dd>{a.channel}</dd>
        <dt>Measure</dt>
        <dd>{a.measure}</dd>
      </dl>
      <p className="si-k-size si-t-meta" aria-label="Sizing">
        <span>
          Impact <b>{LEVEL_WORD[a.impact]}</b>
        </span>
        <span>
          Effort <b>{LEVEL_WORD[a.effort]}</b>
        </span>
        <span>
          Shows in <b>{a.timeToImpact}</b>
        </span>
      </p>
      <div className="si-k-action-foot">
        <details className="si-k-how" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>
            <ChevronRight aria-hidden="true" size={16} />
            How
          </summary>
          {open ? (
            <>
              <p className="si-t-body">{a.how}</p>
              <p className="si-t-meta si-muted">Lever: {a.leverageLabel}</p>
            </>
          ) : null}
        </details>
        {link ? (
          <button type="button" className="si-k-link" onClick={link.onClick}>
            {link.label}
            <ArrowRight aria-hidden="true" size={16} />
          </button>
        ) : null}
      </div>
    </article>
  );
}

/**
 * "What to do": up to 3 action cards side by side (stacked below 1100 px),
 * with the one line that says whose judgement the sizing is.
 */
export function WhatToDo({
  actions,
  title = "What to do",
  onEvidence,
  onOpen,
  showStage,
  titles,
}: {
  actions: ActionView[];
  title?: string;
  onEvidence?: (evidenceId: string) => void;
  onOpen?: (a: ActionView) => void;
  showStage?: boolean;
  /** Screen labels for the Overview's "Open <screen>" links. */
  titles?: Partial<Record<ActionView["screen"], string>>;
}) {
  const shown = actions.slice(0, 3);
  if (!shown.length) return null;
  const go = onEvidence ?? scrollToEvidence;
  const span = shown.length === 3 ? "si-span-4" : shown.length === 2 ? "si-span-6" : "si-span-12";
  return (
    <section className="si-section" aria-labelledby="si-what-to-do">
      <div className="si-section-head">
        <IconTile name="move" size={28} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id="si-what-to-do" className="si-t-title">
            {title}
          </h2>
          <span className="si-t-meta si-muted">Impact and effort are Schbang&apos;s judgement.</span>
        </div>
      </div>
      <div className="si-g12">
        {shown.map((a, i) => {
          const link = onOpen
            ? { label: `Open ${titles?.[a.screen] ?? "the screen"}`, onClick: () => onOpen(a) }
            : a.evidenceId
              ? { label: "See the evidence", onClick: () => go(a.evidenceId!) }
              : undefined;
          return (
            <div key={a.id} className={span} style={{ display: "flex" }}>
              <ActionCard action={a} n={i + 1} showStage={showStage} link={link} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
