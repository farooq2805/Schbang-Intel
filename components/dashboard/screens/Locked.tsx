"use client";

// "Connect to unlock" screen (prototype lockS). The Shell passes the copy in `lock`.
import type { ScreenProps } from "../types";
import { Card, DarkPanel, H3, INK, LABEL, MUTED_ON_DARK, ORANGE, R, SCREEN, SCREEN_CLASS, SP, T } from "../ui";

/** The items a module adds, read from its own description ("…: a, b, c, by product." -> ["a", "b", "c, by product"]). */
export function lockedItems(what: string): { items: string[]; by: string } {
  const i = what.indexOf(":");
  if (i < 0) return { items: [], by: "" };
  const items = what
    .slice(i + 1)
    .replace(/\.\s*$/, "")
    .split(/,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  // a trailing "by product" qualifies every item, so it goes into the heading, not the list
  const by = items.length > 1 && /^by\s/i.test(items[items.length - 1]) ? items.pop()! : "";
  return { items, by };
}

export default function LockedScreen({ d, lock }: ScreenProps) {
  if (!lock) return null;
  const { items, by } = lockedItems(lock.what);
  const mailto = `mailto:?subject=${encodeURIComponent(`Schbang Intel: connect ${lock.title} for ${d.client.name}`)}`;
  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <DarkPanel style={{ gap: SP.m }}>
        <span style={{ ...LABEL, color: MUTED_ON_DARK }}>Not connected yet</span>
        <p style={{ margin: 0, ...T.title, fontWeight: 400, color: "#FFFFFF", maxWidth: "65ch" }}>{lock.what}</p>
        <span style={{ ...T.small, color: MUTED_ON_DARK }}>
          <span style={{ color: "#FFFFFF", fontWeight: 600 }}>Data source:</span> {lock.src}
        </span>
      </DarkPanel>
      <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <H3>{items.length ? `What this module adds${by ? `, ${by}` : ""}` : "Switch this module on"}</H3>
        {items.length ? (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
            {items.map((x) => (
              <li key={x} style={{ ...T.body, display: "flex", gap: SP.s, alignItems: "baseline" }}>
                <span aria-hidden="true" style={{ flex: "none", width: 6, height: 6, borderRadius: "50%", background: INK, transform: "translateY(-2px)" }} />
                {x.charAt(0).toUpperCase() + x.slice(1)}
              </li>
            ))}
          </ul>
        ) : null}
        <a
          href={mailto}
          className="si-cta si-tap"
          style={{
            alignSelf: "flex-start",
            display: "inline-flex",
            alignItems: "center",
            minHeight: 40,
            padding: "8px 16px",
            borderRadius: R.pill,
            background: ORANGE,
            color: INK,
            ...T.small,
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          Ask your Schbang team to connect it
        </a>
      </Card>
    </div>
  );
}
