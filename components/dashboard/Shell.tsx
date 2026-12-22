"use client";

/**
 * The client dashboard shell (prototype sidebar + topbar + footer + screen
 * switch + detail modal). Screens live in ./screens and receive ScreenProps.
 */
import { BrandRosterProvider } from "./icons";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from "react";
import type { Dashboard, Item } from "@/lib/model/dashboard";
import DetailModal from "./DetailModal";
import type { GoOpts, LockedInfo, ScreenKey, ScreenProps } from "./types";
import { DEFAULT_THEME, INK, Live, MUTED, ORANGE, T, ThemeContext, type Theme } from "./ui";
import OverviewScreen from "./screens/Overview";
import ContentScreen from "./screens/Content";
import AdsScreen from "./screens/Ads";
import ShelfScreen from "./screens/Shelf";
import AiScreen from "./screens/Ai";
import SeoScreen from "./screens/Seo";
import CompetitorsScreen from "./screens/Competitors";
import InfluencersScreen from "./screens/Influencers";
import WebScreen from "./screens/Web";
import PlanScreen from "./screens/Plan";
import LockedScreen from "./screens/Locked";

export const SCHBANG_MARK = "/schbang_mark.png";

type NavKey = Exclude<ScreenKey, "locked">;

/**
 * Sidebar order and labels. `dot` is kept for compatibility; the sidebar no
 * longer draws it. The growth plan is out of the client view (the moves on
 * each tab replace it); its screen is not reachable from the client view.
 */
export const NAV: { key: NavKey; label: string; dot: string }[] = [
  { key: "overview", label: "Overview", dot: "#F8E800" },
  { key: "content", label: "Social content", dot: "#F80060" },
  { key: "ads", label: "Ads: Meta & Google", dot: "#FF6428" },
  { key: "shelf", label: "E-com & quick commerce", dot: "#00B894" },
  { key: "ai", label: "AI visibility", dot: "#01D5F2" },
  { key: "seo", label: "SEO & search", dot: "#0EA5E9" },
  { key: "comp", label: "Competitors", dot: "#43EF18" },
  { key: "infl", label: "Influencers", dot: "#7C3AED" },
  { key: "web", label: "Website", dot: "#EFB9E2" },
];

export const TITLES: Record<NavKey, string> = { ...(Object.fromEntries(NAV.map((n) => [n.key, n.label])) as Record<NavKey, string>), plan: "Growth plan" };

/** "Connect to unlock" features (prototype LOCKED). */
export const LOCKED: LockedInfo[] = [
  {
    key: "sentiment",
    title: "Sentiment & CSAT",
    what: "What people say in Instagram comments and marketplace reviews, for you and every rival: positive vs negative share, top complaints, top praise, by product. (Reddit for your brand is already on Social content.)",
    src: "Apify comment and review scrapers, tagged by Claude",
  },
];

const SCREENS: Record<ScreenKey, ComponentType<ScreenProps>> = {
  overview: OverviewScreen,
  content: ContentScreen,
  ads: AdsScreen,
  shelf: ShelfScreen,
  ai: AiScreen,
  seo: SeoScreen,
  comp: CompetitorsScreen,
  infl: InfluencersScreen,
  web: WebScreen,
  plan: PlanScreen,
  locked: LockedScreen,
};

const BADGE_NOUN: Partial<Record<NavKey, [string, string]>> = {
  comp: ["competitor", "competitors"],
  infl: ["creator", "creators"],
  plan: ["plan row", "plan rows"],
};

function badges(d: Dashboard): Partial<Record<NavKey, string>> {
  const n = (x: number) => (x > 0 ? String(x) : "");
  return {
    comp: n(d.comp.filter((c) => !c.me).length),
    infl: n(d.creators.length),
    plan: n(d.plan?.rows?.length ?? 0),
  };
}

function badgeLabel(k: NavKey, v: string): string {
  const noun = BADGE_NOUN[k];
  if (!noun) return v;
  return `${v} ${v === "1" ? noun[0] : noun[1]}`;
}

function LockIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}

const NAV_BTN = {
  fontFamily: "inherit",
  fontStyle: "inherit",
  fontSize: 14,
  lineHeight: "20px",
  textAlign: "left" as const,
  minHeight: 44,
  padding: "12px",
  borderRadius: 12,
  border: "none",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: 12,
};

const SECTION_LABEL = { fontSize: 12, lineHeight: "16px", fontWeight: 600, color: "#A3A3A3" };

const NAV_KEYS = new Set<string>(NAV.map((n) => n.key));

/** Read the screen from the URL (?s=<screen>, ?s=locked&m=<lock key>). Unknown values fall back to Overview. */
function readUrl(): { screen: ScreenKey; lock: string | null } {
  const q = new URLSearchParams(window.location.search);
  const s = q.get("s");
  if (s === "locked") {
    const m = q.get("m");
    const hit = LOCKED.find((l) => l.key === m) ?? LOCKED[0];
    return { screen: "locked", lock: hit.key };
  }
  if (s && NAV_KEYS.has(s)) return { screen: s as ScreenKey, lock: null };
  return { screen: "overview", lock: null };
}

/** Write the screen into the URL, keeping every other query param (the access token `t` among them). */
function writeUrl(screen: ScreenKey, lock: string | null) {
  const url = new URL(window.location.href);
  if (screen === "overview") url.searchParams.delete("s");
  else url.searchParams.set("s", screen);
  if (screen === "locked" && lock) url.searchParams.set("m", lock);
  else url.searchParams.delete("m");
  if (url.href !== window.location.href) window.history.pushState(null, "", url.href);
}

export default function Shell({ d }: { d: Dashboard }) {
  const [screen, setScreen] = useState<ScreenKey>("overview");
  const [lock, setLock] = useState<string | null>(null);
  const [initial, setInitial] = useState<GoOpts | undefined>(undefined);
  const [seq, setSeq] = useState(0); // bumps on every navigation so screens remount with `initial`
  const [selId, setSelId] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false); // phone: the "Sections" sheet
  const first = useRef(true);
  const sheetBtn = useRef<HTMLButtonElement>(null);
  const navPanel = useRef<HTMLDivElement>(null);

  const theme: Theme = useMemo(
    () => ({
      primary: d.client?.colors?.primary || DEFAULT_THEME.primary,
      accent: d.client?.colors?.accent || DEFAULT_THEME.accent,
    }),
    [d.client?.colors?.primary, d.client?.colors?.accent],
  );

  const show = useCallback((k: ScreenKey, lockKey: string | null, opts?: GoOpts) => {
    setScreen(k);
    setLock(k === "locked" ? lockKey : null);
    setInitial(opts);
    setSelId(null);
    setSeq((s) => s + 1);
  }, []);

  const closeSheet = useCallback((restoreFocus: boolean) => {
    setSheet(false);
    if (restoreFocus) sheetBtn.current?.focus();
  }, []);

  const go = useCallback(
    (k: ScreenKey, opts?: GoOpts) => {
      const lockKey = k === "locked" ? LOCKED[0].key : null;
      show(k, lockKey, opts);
      writeUrl(k, lockKey);
      setSheet(false);
    },
    [show],
  );

  const openLocked = useCallback(
    (key: string) => {
      show("locked", key);
      writeUrl("locked", key);
      setSheet(false);
    },
    [show],
  );

  // Open the screen named in the URL, and follow Back / Forward.
  useEffect(() => {
    const sync = () => {
      const u = readUrl();
      show(u.screen, u.lock);
    };
    const u = readUrl();
    if (u.screen !== "overview") sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [show]);

  // Phone sheet: focus the first item on open, Escape closes and returns focus to the button.
  useEffect(() => {
    if (!sheet) return;
    navPanel.current?.querySelector<HTMLElement>("button, a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSheet(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet, closeSheet]);

  const open = useCallback((item: Item) => setSelId(item.id), []);
  const close = useCallback(() => setSelId(null), []);

  // Scroll to top on every screen switch (not on first render). On phones the
  // sticky top bar sits at y=0, so the page title lands right under it.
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
  const asOf = client.asOfLabel;
  const mailto = `mailto:?subject=${encodeURIComponent(`Schbang Intel: ${client.name}`)}`;
  // Sources the analyst note predates: keyword volumes and the digital shelf.
  const extraSources = [
    d.kw && !d.kw.empty ? "Google Keyword Planner (search volumes)" : "",
    d.shelf && !d.shelf.empty && d.shelf.byPlatform.length ? `${d.shelf.byPlatform.map((p) => p.label).join(", ")} (search results)` : "",
  ].filter(Boolean);
  // Authority comes from the source, not the tooling: drop scraper names from the client-facing line.
  const sourcesLine = [client.sources.replace(/\s*\(via [^)]*\)|\s+via Apify\b/gi, "").replace(/\.\s*$/, ""), ...extraSources].filter(Boolean).join("; ");

  return (
    <ThemeContext.Provider value={theme}>
    <BrandRosterProvider roster={d.client.roster ?? []}>
      <div
        id="top"
        className="si-root"
        style={
          {
            fontFamily: "var(--font-sora), Sora, system-ui, sans-serif",
            color: INK,
            background: "#F6F5F2",
            "--client-primary": theme.primary,
            "--client-accent": theme.accent,
          } as CSSProperties
        }
      >
        <a href="#si-content" className="si-skip">
          Skip to content
        </a>
        <aside className="si-aside" aria-label="Schbang Intel">
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 4px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SCHBANG_MARK} alt="Schbang" width={28} height={28} style={{ width: 28, height: 28, flex: "none" }} />
            <span
              className="si-wordmark-full"
              style={{ fontFamily: "var(--font-montserrat), Montserrat, Sora, sans-serif", fontWeight: 700, fontSize: 20, lineHeight: "24px" }}
            >
              schbang
            </span>
            <span
              className="si-wordmark-full"
              style={{ marginLeft: "auto", fontSize: 12, lineHeight: "16px", fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "#262626", color: "#D4D4D4" }}
            >
              Intel
            </span>
            <span
              className="si-topbar-client"
              style={{ alignItems: "center", gap: 8, minWidth: 0, flex: "1 1 auto", fontSize: 14, lineHeight: "20px", fontWeight: 600 }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{client.name}</span>
            </span>
            <button
              ref={sheetBtn}
              type="button"
              className="si-sections-btn"
              aria-expanded={sheet}
              aria-controls="si-navpanel"
              aria-label={sheet ? "Close sections menu" : "Sections menu"}
              onClick={() => (sheet ? closeSheet(true) : setSheet(true))}
              style={{
                fontFamily: "inherit",
                marginLeft: "auto",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 999,
                border: "1px solid #3A3A3A",
                background: sheet ? "#262626" : "transparent",
                color: "#FFFFFF",
                fontSize: 13,
                lineHeight: "18px",
                fontWeight: 600,
                cursor: "pointer",
                flex: "none",
              }}
            >
              <MenuIcon open={sheet} />
              Sections
            </button>
          </div>

          <div id="si-navpanel" ref={navPanel} className="si-navpanel" data-open={sheet ? "true" : undefined}>
            <div style={{ padding: "0 4px 16px", borderBottom: "1px solid #2B2B2B", display: "flex", alignItems: "center", gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={client.logo}
                alt=""
                width={40}
                height={40}
                style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", flex: "none" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <b style={{ fontSize: 14, lineHeight: "20px", fontWeight: 600 }}>{client.name}</b>
                <span style={{ fontSize: 12, lineHeight: "16px", color: "#A3A3A3" }}>Data as of {asOf}</span>
              </div>
            </div>

            <nav aria-label="Dashboard" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {NAV.map((n) => {
                const cur = screen === n.key;
                const b = bdg[n.key] ?? "";
                return (
                  <button
                    key={n.key}
                    type="button"
                    onClick={() => go(n.key)}
                    aria-current={cur ? "page" : undefined}
                    className={cur ? undefined : "si-nav"}
                    style={{
                      ...NAV_BTN,
                      ...(cur ? { background: "#FFFFFF", color: INK, fontWeight: 600 } : { background: "transparent", color: "#E5E5E5", fontWeight: 400 }),
                    }}
                  >
                    <span style={{ flex: "1 1 auto" }}>{n.label}</span>
                    {b ? (
                      <span
                        aria-label={badgeLabel(n.key, b)}
                        title={badgeLabel(n.key, b)}
                        style={{ fontSize: 12, lineHeight: "16px", fontVariantNumeric: "tabular-nums", color: cur ? MUTED : "#A3A3A3" }}
                      >
                        {b}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            <a
              href={mailto}
              className="si-cta"
              style={{
                marginTop: "auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                minHeight: 48,
                padding: "8px 16px",
                borderRadius: 999,
                background: ORANGE,
                color: INK,
                fontWeight: 600,
                fontSize: 14,
                lineHeight: "20px",
                textDecoration: "none",
                whiteSpace: "normal",
              }}
            >
              Talk to your Schbang team
            </a>

            <nav aria-label="Not connected yet" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ ...SECTION_LABEL, padding: "0 12px 4px" }}>Not connected yet</span>
              {LOCKED.map((l) => {
                const cur = screen === "locked" && lock === l.key;
                return (
                  <button
                    key={l.key}
                    type="button"
                    onClick={() => openLocked(l.key)}
                    aria-current={cur ? "page" : undefined}
                    className={cur ? undefined : "si-nav"}
                    style={{ ...NAV_BTN, fontSize: 13, minHeight: 40, padding: "8px 12px", ...(cur ? { background: "#262626", color: "#FFFFFF" } : { background: "transparent", color: "#A3A3A3" }) }}
                  >
                    <LockIcon />
                    <span>{l.title}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        <main className="si-main" id="si-content" tabIndex={-1} style={{ outline: "none" }}>
          <div className="si-main-inner">
            <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <h1 style={{ margin: 0, flex: "1 1 320px", ...T.h1 }}>{title}</h1>
              <Live>Data as of {asOf}, refreshed weekly</Live>
            </header>

            <Screen key={`${screen}-${lock ?? ""}-${seq}`} d={d} go={go} open={open} initial={initial} lock={screen === "locked" ? lockInfo : undefined} />

            <footer
              style={{
                borderTop: "1px solid #E6E6E6",
                paddingTop: 16,
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                alignItems: "center",
                fontSize: 12,
                lineHeight: "16px",
                color: MUTED,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={SCHBANG_MARK} alt="" width={16} height={16} style={{ width: 16, height: 16 }} />
              <span style={{ flex: "1 1 0", minWidth: 0 }}>Schbang Intel, prepared by Schbang. {sourcesLine ? `${sourcesLine}.` : ""}</span>
            </footer>
          </div>
        </main>
      </div>

      <DetailModal item={sel} items={d.items} open={open} onClose={close} />
    </BrandRosterProvider>
    </ThemeContext.Provider>
  );
}
