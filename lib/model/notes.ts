/**
 * Analyst notes: the parts of a client dashboard a Schbang strategist writes
 * or confirms by hand. Everything numeric that can be computed from scraped
 * data is computed (lib/insights); these notes hold judgement, positioning
 * and facts with no public API (financials). Stored as one jsonb column
 * (client_notes.notes) and edited in /admin.
 */
export interface ClientNotes {
  /** Overview hero. `accent` is shown in the client's primary colour after `title`. */
  headline: { badge: string; title: string; accent: string; body: string };
  /** Overview "Where you're winning / losing": big figure + sentence. */
  winning: { v: string; t: string }[];
  losing: { v: string; t: string }[];
  /** One-line positioning per brand, keyed by brand `name`. */
  positioning: Record<string, string>;
  /** Competitor deep-dive copy, keyed by competitor brand `name`. */
  profiles: Record<string, { better: string; borrow: string; weak: string; watch: string }>;
  /** Financial facts (RoC filings, press). Shown on Overview and Website & business. */
  finance: { l: string; v: string; s: string; tone: "good" | "bad" | "neutral" }[];
  /** "What the business data says" cards (Website & business). */
  webInsights: { h: string; p: string; tone: "good" | "bad" | "warn" }[];
  /** Extra analyst cards for the Social content insights (judgement calls the data can't make). */
  socialInsights?: { h: string; p: string; tone: "good" | "bad" | "warn" }[];
  /** Growth plan rows. */
  plan: { area: string; color: string; evidence: string; move: string; kpi: string; target: string; service: string }[];
  roadmap: { days: string; title: string; items: string[] }[];
  /** Fix suggestion per AI question the client loses, keyed by question text. */
  aiFixes: Record<string, string>;
  /** Free-form source line for the footer. */
  sources: string;
}
