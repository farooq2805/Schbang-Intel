"use client";

/**
 * The client dashboard shell (prototype sidebar + topbar + footer + screen
 * switch + detail modal). Screens live in ./screens and receive ScreenProps.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { Dashboard, Item } from "@/lib/model/dashboard";
import DetailModal from "./DetailModal";
import type { GoOpts, LockedInfo, ScreenKey, ScreenProps } from "./types";
import { DEFAULT_THEME, INK, Live, MUTED, ORANGE, ThemeContext, type Theme } from "./ui";
import OverviewScreen from "./screens/Overview";
import ContentScreen from "./screens/Content";
import AdsScreen from "./screens/Ads";
import AiScreen from "./screens/Ai";
import CompetitorsScreen from "./screens/Competitors";
import InfluencersScreen from "./screens/Influencers";
import WebScreen from "./screens/Web";
import PlanScreen from "./screens/Plan";
import LockedScreen from "./screens/Locked";

export const SCHBANG_MARK = "/schbang_mark.png";

type NavKey = Exclude<ScreenKey, "locked">;

/** Sidebar order, labels and dot colours (prototype NAV). */
export const NAV: { key: NavKey; label: string; dot: string }[] = [
  { key: "overview", label: "Overview", dot: "#F8E800" },
  { key: "content", label: "Social content", dot: "#F80060" },
  { key: "ads", label: "Ads: Meta & Google", dot: "#FF6428" },
  { key: "ai", label: "AI visibility", dot: "#01D5F2" },
  { key: "comp", label: "Competitors", dot: "#43EF18" },
  { key: "infl", label: "Influencers", dot: "#7C3AED" },
  { key: "web", label: "Website & business", dot: "#EFB9E2" },
  { key: "plan", label: "Growth plan", dot: "#FFFFFF" },
];

export const TITLES: Record<NavKey, string> = Object.fromEntries(NAV.map((n) => [n.key, n.label])) as Record<NavKey, string>;

/** "Connect to unlock" features (prototype LOCKED). */
export const LOCKED: LockedInfo[] = [
  {
    key: "sentiment",
    title: "Sentiment & CSAT",
    what: "What people say in comments, reviews and Reddit: positive vs negative share, top complaints, top praise, by product.",
    src: "Apify comment and Reddit scrapers, tagged by Claude",
  },
  {
    key: "market",
    title: "Marketplace ratings",
    what: "Ratings, review velocity and price on Amazon, Flipkart and Blinkit for every SKU vs competitors.",
    src: "Apify Amazon and Flipkart review scrapers",
  },
];

const SCREENS: Record<ScreenKey, ComponentType<ScreenProps>> = {
  overview: OverviewScreen,
  content: ContentScreen,
  ads: AdsScreen,
  ai: AiScreen,
  comp: CompetitorsScreen,
  infl: InfluencersScreen,
  web: WebScreen,
  plan: PlanScreen,
  locked: LockedScreen,
};

function badges(d: Dashboard): Partial<Record<NavKey, string>> {
  const n = (x: number) => (x > 0 ? String(x) : "");
  return {
    comp: n(d.comp.filter((c) => !c.me).length),
    infl: n(d.creators.length),
    plan: n(d.plan?.rows?.length ?? 0),
  };
}

function LockIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

const NAV_BTN = {
  fontFamily: "inherit",
  fontStyle: "inherit",
  lineHeight: "inherit",
  fontSize: 14,
  textAlign: "left" as const,
  minHeight: 44,
  padding: "10px 12px",
  borderRadius: 12,
  border: "none",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: 10,
};

const SECTION_LABEL = { fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", color: "#8A8A8A" };

export default function Shell({ d }: { d: Dashboard }) {
  const [screen, setScreen] = useState<ScreenKey>("overview");
  const [lock, setLock] = useState<string | null>(null);
  const [initial, setInitial] = useState<GoOpts | undefined>(undefined);
  const [seq, setSeq] = useState(0); // bumps on every navigation so screens remount with `initial`
  const [selId, setSelId] = useState<string | null>(null);
  const first = useRef(true);

  const theme: Theme = useMemo(
    () => ({
      primary: d.client?.colors?.primary || DEFAULT_THEME.primary,
      accent: d.client?.colors?.accent || DEFAULT_THEME.accent,
    }),
    [d.client?.colors?.primary, d.client?.colors?.accent],
  );

  const go = useCallback((k: ScreenKey, opts?: GoOpts) => {
    setScreen(k);
    if (k !== "locked") setLock(null);
    setInitial(opts);
    setSelId(null);
    setSeq((s) => s + 1);
  }, []);

  const openLocked = useCallback((key: string) => {
    setScreen("locked");
    setLock(key);
    setInitial(undefined);
    setSelId(null);
    setSeq((s) => s + 1);
  }, []);

  const open = useCallback((item: Item) => setSelId(item.id), []);
  const close = useCallback(() => setSelId(null), []);

  // Scroll to top on every screen switch (not on first render).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [seq]);

  const lockInfo = LOCKED.find((l) => l.key === lock) ?? LOCKED[0];
  const title = screen === "locked" ? lockInfo.title : TITLES[screen];
  const sel = selId ? (d.items.find((i) => i.id === selId) ?? null) : null;
  const bdg = badges(d);
  const Screen = SCREENS[screen];
  const client = d.client;

  return (
    <ThemeContext.Provider value={theme}>
      <div
        id="top"
        style={{ fontFamily: "var(--font-sora), Sora, system-ui, sans-serif", color: INK, background: "#F6F5F2", minHeight: "100vh", display: "flex", flexWrap: "wrap" }}
      >
        <aside
          className="si-aside"
          style={{
            flex: "1 1 240px",
            maxWidth: 260,
            background: INK,
            color: "#FFFFFF",
            padding: "22px 16px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: 22,
            borderRadius: "0 28px 28px 0",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 6px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SCHBANG_MARK} alt="Schbang" style={{ width: 30, height: 30 }} />
            <span style={{ fontFamily: "var(--font-montserrat), Montserrat, Sora, sans-serif", fontWeight: 700, fontSize: 19 }}>schbang</span>
            <span
              style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: "#262626", color: "#D4D4D4" }}
            >
              INTEL
            </span>
          </div>

          <div
            style={{ background: "#1A1A1A", border: "1px solid #2B2B2B", borderRadius: 18, padding: 12, display: "flex", alignItems: "center", gap: 10 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={client.logo} alt={client.name} style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <b style={{ fontSize: 14 }}>{client.name}</b>
              <span style={{ fontSize: 11, color: "#A3A3A3", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                intel.schbang.com/{client.slug}
              </span>
            </div>
          </div>

          <nav aria-label="Dashboard" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ ...SECTION_LABEL, padding: "0 10px 4px" }}>INSIGHTS</span>
            {NAV.map((n) => {
              const cur = screen === n.key;
              return (
                <button
                  key={n.key}
                  type="button"
                  onClick={() => go(n.key)}
                  aria-current={cur ? "page" : undefined}
                  style={{
                    ...NAV_BTN,
                    ...(cur ? { background: "#FFFFFF", color: INK, fontWeight: 700 } : { background: "transparent", color: "#E5E5E5", fontWeight: 400 }),
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: "50%", flex: "none", background: n.dot }} />
                  <span style={{ flex: "1 1 auto" }}>{n.label}</span>
                  <span style={{ fontSize: 11, color: "#8A8A8A" }}>{bdg[n.key] ?? ""}</span>
                </button>
              );
            })}
            <span style={{ ...SECTION_LABEL, padding: "14px 10px 4px" }}>CONNECT TO UNLOCK</span>
            {LOCKED.map((l) => {
              const cur = screen === "locked" && lock === l.key;
              return (
                <button
                  key={l.key}
                  type="button"
                  onClick={() => openLocked(l.key)}
                  aria-current={cur ? "page" : undefined}
                  style={{ ...NAV_BTN, ...(cur ? { background: "#262626", color: "#FFFFFF" } : { background: "transparent", color: "#8A8A8A" }) }}
                >
                  <LockIcon />
                  <span>{l.title}</span>
                </button>
              );
            })}
          </nav>

          <a
            href="#top"
            style={{
              marginTop: "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 48,
              borderRadius: 999,
              background: ORANGE,
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: 14,
              textDecoration: "none",
            }}
          >
            Talk to your Schbang team
          </a>
        </aside>

        <main
          className="si-main"
          style={{ flex: "999 1 560px", minWidth: 0, padding: "26px 32px 48px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 24 }}
        >
          <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 320px" }}>
              <span style={{ fontSize: 12, color: MUTED }}>Schbang Intel · {client.name}</span>
              <h1 style={{ margin: 0, fontSize: 30, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.03em" }}>{title}</h1>
            </div>
            <Live>Live · pulled {client.asOfLabel} via Apify</Live>
          </header>

          <Screen key={`${screen}-${lock ?? ""}-${seq}`} d={d} go={go} open={open} initial={initial} lock={screen === "locked" ? lockInfo : undefined} />

          <footer
            style={{ borderTop: "1px solid #E6E6E6", paddingTop: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12, color: MUTED }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SCHBANG_MARK} alt="" style={{ width: 18, height: 18 }} />
            <span style={{ flex: "1 1 0", minWidth: 0 }}>Schbang Intel, prepared by Schbang. {client.sources}</span>
          </footer>
        </main>

        <DetailModal item={sel} items={d.items} open={open} onClose={close} />
      </div>
    </ThemeContext.Provider>
  );
}
