/**
 * Scroll an evidence block into view and move focus to it (the block carries
 * tabIndex={-1}). Smooth unless the visitor asked for reduced motion.
 */
export function scrollToEvidence(id: string): void {
  if (typeof document === "undefined") return;
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
}
