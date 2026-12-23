"use client";

/**
 * Screenshot wall: one column per brand, page tabs (home / listing / search /
 * product page) and a device toggle. Fold images open the full-page capture
 * in a scrollable viewer. Brands that refused automated capture get an
 * explicit blocked tile, never an empty box.
 */
import { SectionIcon } from "../icons";
import { useCallback, useMemo, useState } from "react";
import type { SitePageKey, SiteScorecard, SiteShotView, SiteView } from "@/lib/model/dashboard";
import { BORDER, BrandLogo, CARD, INK, MUTED, NUM, PANEL_PAD, R, SP, SegTabs, SectionHead, T, sx, useTheme } from "../ui";
import { BAND, BAND_TEXT, ShotModal, lhBand } from "./parts";

type Dev = "desk" | "mob";

function pageScore(cards: SiteScorecard[], brand: string, page: SitePageKey, dev: Dev): number | null | undefined {
  const p = cards.find((c) => c.brand === brand)?.pages.find((x) => x.page === page);
  if (!p) return undefined;
  const s = dev === "desk" ? p.desktop : p.mobile;
  return s ? s.perf : null;
}

/**
 * `bare`: drawn inside a kit Evidence card (the claim is its title), so no card
 * of its own, no section head, and type on the kit sizes.
 */
export default function ShotWall({ site, bare = false }: { site: SiteView; bare?: boolean }) {
  const theme = useTheme();
  const [page, setPage] = useState<SitePageKey>(site.pages[0]?.k ?? "home");
  const [dev, setDev] = useState<Dev>("desk");
  const [sel, setSel] = useState<SiteShotView | null>(null);
  const close = useCallback(() => setSel(null), []);
  const shots = useMemo(() => site.shots.filter((s) => s.page === page && s.device === dev), [site.shots, page, dev]);
  const missing = useMemo(() => {
    const have = new Set(site.shots.filter((s) => s.page === page).map((s) => s.brand));
    return site.scorecards.filter((c) => !have.has(c.brand));
  }, [site.shots, site.scorecards, page]);
  if (!site.shots.length) return null;
  const colMin = bare ? (dev === "desk" ? 140 : 110) : dev === "desk" ? 300 : 160;
  const devTabs = (
    <SegTabs
      label="Device"
      value={dev}
      onChange={setDev}
      options={[
        { key: "desk", label: "Desktop" },
        { key: "mob", label: "Mobile" },
      ]}
    />
  );
  const pageTabs = <SegTabs label="Page" value={page} onChange={setPage} options={site.pages.map((p) => ({ key: p.k, label: p.label }))} />;
  const nameStyle = bare ? { fontSize: "var(--fs-body)", lineHeight: "var(--lh-body)", fontWeight: 600 } : { ...T.small, fontWeight: 700 };
  return (
    <section
      className={bare ? "si-we-shots" : undefined}
      style={bare ? { display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 } : sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 })}
    >
      {bare ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
          {pageTabs}
          {devTabs}
        </div>
      ) : (
        <>
          <SectionHead title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="attention" size={24} />Side by side: what shoppers see first</span>} sub="First screen of each site. Click a screenshot for the full page.">
            {devTabs}
          </SectionHead>
          {pageTabs}
        </>
      )}
      <div role="group" aria-label="Screenshots by brand">
        <div
          style={{ display: "grid", gridTemplateColumns: `repeat(${bare ? "auto-fit" : "auto-fill"}, minmax(min(${colMin}px, 100%), 1fr))`, gap: SP.l, alignItems: "start" }}
        >
          {shots.map((s) => {
            const score = pageScore(site.scorecards, s.brand, s.page, s.device);
            const band = lhBand(score ?? null);
            return (
              <figure
                key={`${s.brand}-${s.page}-${s.device}`}
                style={{ margin: 0, display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}
              >
                <figcaption style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                  <BrandLogo src={s.logo} size={24} />
                  <span style={{ ...nameStyle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.short}</span>
                  {s.me ? (
                    <span style={{ ...T.meta, fontWeight: 700, padding: "0 8px", borderRadius: R.pill, background: theme.primary, color: INK }}>
                      You
                    </span>
                  ) : null}
                  <span style={{ flex: 1 }} />
                  {score !== undefined && !bare ? (
                    <span
                      title={`Lighthouse performance, ${dev === "desk" ? "desktop" : "mobile"}`}
                      style={{
                        ...T.meta,
                        ...NUM,
                        fontWeight: 700,
                        color: BAND_TEXT[band],
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: BAND[band] }} />
                      {score === null ? "n/a" : score}
                      <span style={{ fontWeight: 500, color: MUTED }}>speed</span>
                    </span>
                  ) : null}
                </figcaption>
                {s.blocked || !s.fold ? (
                  <div
                    style={{
                      aspectRatio: dev === "desk" ? "1280 / 800" : "390 / 844",
                      borderRadius: R.m,
                      border: `1px dashed #BDBDBD`,
                      background: "#F3F2EE",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: SP.s,
                      padding: SP.m,
                      textAlign: "center",
                    }}
                  >
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" aria-hidden="true">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                    <span style={{ ...(bare ? { fontSize: "var(--fs-body)", lineHeight: "var(--lh-body)" } : T.small), fontWeight: 700 }}>Site blocks automated capture</span>
                    <span style={{ ...T.meta, color: MUTED }}>HTTP 403 on every page</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSel(s)}
                    aria-label={`${s.short}, ${s.pageLabel}, ${dev === "desk" ? "desktop" : "mobile"}: open full page`}
                    className="si-card"
                    style={{
                      position: "relative",
                      padding: 0,
                      border: s.me ? `2px solid ${INK}` : `1px solid ${BORDER}`,
                      borderRadius: R.m,
                      overflow: "hidden",
                      cursor: "zoom-in",
                      background: "#F4F4F4",
                      aspectRatio: dev === "desk" ? "1280 / 800" : "390 / 844",
                      display: "block",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img width={400} height={500}
                      src={s.fold}
                      alt=""
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", display: "block" }}
                    />
                    <span
                      style={{
                        position: "absolute",
                        right: 8,
                        bottom: 8,
                        ...T.meta,
                        fontWeight: 600,
                        padding: "4px 8px",
                        borderRadius: R.pill,
                        background: "rgba(11,10,11,0.8)",
                        color: "#FFFFFF",
                      }}
                    >
                      Full page
                    </span>
                  </button>
                )}
              </figure>
            );
          })}
          {missing.length ? (
            <div
              style={{
                aspectRatio: dev === "desk" ? "1280 / 800" : "390 / 844",
                marginTop: 32,
                borderRadius: R.m,
                border: `1px dashed ${BORDER}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: SP.m,
                textAlign: "center",
                ...T.meta,
                color: MUTED,
              }}
            >
              Not captured for {missing.map((m) => m.short).join(", ")}
            </div>
          ) : null}
        </div>
      </div>
      <ShotModal
        open={sel !== null}
        onClose={close}
        title={sel ? `${sel.short}: ${sel.pageLabel}` : ""}
        sub={sel ? `${sel.device === "desk" ? "Desktop" : "Mobile"}, ${sel.url}` : ""}
        src={sel?.full ?? sel?.fold ?? null}
        device={sel?.device ?? "desk"}
      />
    </section>
  );
}
