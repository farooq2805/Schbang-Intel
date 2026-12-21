/**
 * Website & business: the analyst's business insights (`webIns`) and the
 * `web` screen (finance tiles, homepage scan, martech stack). Port of the
 * WEBSITE & BUSINESS section of gen/app.py and `web_ins` in gen/enrich.py.
 */
import type { Dataset } from "@/lib/model/rows";
import type { Insight, StatTile, WebView } from "@/lib/model/dashboard";
import type { ClientNotes } from "@/lib/model/notes";
import { commas } from "./format";
import { clientBrand, pyFmt } from "./competitors";

const TONE_COLOR: Record<ClientNotes["webInsights"][number]["tone"], string> = {
  good: "#006C10",
  bad: "#DC3C3D",
  warn: "#FF6428",
};

/** Homepages loading more script tags than this are flagged as heavy for mobile. */
const HEAVY_SCRIPTS = 150;
/** Server responses under this many ms count as fast. */
const FAST_MS = 1000;

export function buildWebIns(ds: Dataset): Insight[] {
  return (ds.notes.webInsights ?? []).map((x) => ({ h: x.h, p: x.p, c: TONE_COLOR[x.tone] ?? TONE_COLOR.warn }));
}

export function buildWebView(ds: Dataset): WebView {
  const client = clientBrand(ds);
  const snap = ds.web.find((w) => w.brand_id === client.id);
  const domain = client.domain ?? (snap ? new URL(snap.url).hostname.replace(/^www\./, "") : "");
  const finance: StatTile[] = (ds.notes.finance ?? []).map((f) => ({ l: f.l, v: f.v, s: f.s, tone: f.tone }));
  const site: StatTile[] = [];
  if (snap) {
    if (snap.products_count != null) {
      // products added in the last full calendar year before the capture date
      const year = String(+ds.asOf.slice(0, 4) - 1);
      const added = snap.products_by_year?.[year];
      finance.push({
        l: `Products on ${domain}`,
        v: commas(snap.products_count),
        s: added != null ? `${added} added in ${year}` : "",
        tone: "neutral",
      });
    }
    const heavy = snap.script_tags > HEAVY_SCRIPTS;
    site.push(
      { l: "Script tags on homepage", v: commas(snap.script_tags), s: heavy ? "heavy for mobile" : "light enough for mobile", tone: heavy ? "bad" : "good" },
      { l: "Images on homepage", v: commas(snap.image_tags), s: "", tone: "neutral" },
      { l: "Homepage HTML", v: `${commas(snap.html_kb)} KB`, s: "before images and scripts", tone: "neutral" },
      {
        l: "Server response",
        v: `${pyFmt(snap.response_ms / 1000, 2)} s`,
        s: "from our test location",
        tone: snap.response_ms < FAST_MS ? "good" : "bad",
      },
    );
  }
  return { finance, site, martech: snap ? snap.martech.map((m) => ({ name: m.name, role: m.role })) : [], domain };
}

/** Dashboard keys owned by this module. */
export function buildWeb(ds: Dataset): { webIns: Insight[]; web: WebView } {
  return { webIns: buildWebIns(ds), web: buildWebView(ds) };
}
