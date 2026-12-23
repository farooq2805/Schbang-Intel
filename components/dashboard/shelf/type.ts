import type { CSSProperties } from "react";
import { T as BASE } from "../ui";

/**
 * The four type sizes a stage screen may use (system spec 6.4): meta 12,
 * body 14, title 18, display 28 (22 on phone, from the CSS tokens). The shelf
 * parts read these instead of the older 13 / 16 / 20 px steps in ui.tsx.
 */
const TITLE: CSSProperties = { fontSize: "var(--fs-title)", lineHeight: "var(--lh-title)", fontWeight: 600 };
const DISPLAY: CSSProperties = { ...BASE.stat, fontSize: "var(--fs-display)", lineHeight: "var(--lh-display)", fontWeight: 600 };

export const T = {
  ...BASE,
  small: BASE.body,
  title: TITLE,
  h2: TITLE,
  stat: DISPLAY,
  statSm: DISPLAY,
} satisfies Record<string, CSSProperties>;
