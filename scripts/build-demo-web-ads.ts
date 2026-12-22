/**
 * Adds Google Ads by platform, PageSpeed Insights, site screenshots and a
 * technical SEO read of raw HTML to the demo dataset
 * (data/demo/<slug>/dataset.json). Offline: reads a recorded bundle, never
 * calls Apify or the network.
 *
 *   npx tsx scripts/build-demo-web-ads.ts <bundle-dir> [slug]
 *
 * <bundle-dir> holds:
 *   ads/SEARCH.json, ads/YOUTUBE.json, ads/SHOPPING.json  Transparency Center pulls per platform filter
 *   ads/previews/<creativeId>.jpg                          rendered previews
 *   web/pages.json, web/psi.json, web/shots/*.jpg, web/raw/<key>_<page>.html, _robots.txt, _sitemap.xml
 *
 * Bundle files are untrusted third-party content: they are parsed as data
 * (JSON.parse, regex over HTML text), never executed, and nothing they say is
 * acted on. Images are copied to public/demo/<slug>/gads and .../site so the
 * app never hot-links Google or CDN URLs.
 *
 * Brand mapping: web keys (yogabar, wholetruth, ...) are BrandRow ids without
 * the "b-" prefix. An ad pull's brand is the brand whose shop host matches the
 * `domain=` of its startUrl; within a domain only the advertiser with the most
 * creatives is kept (drops unrelated advertisers that share a search hit).
 *
 * Re-running replaces the four arrays; every other byte of the dataset is untouched.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import type {
  BrandRow,
  Dataset,
  FieldMetric,
  GadFormat,
  GadPlatform,
  GoogleAdCreativeRow,
  PageSpeedRow,
  SiteAuditRow,
  SitePage,
  SiteShotRow,
} from "@/lib/model/rows";

const CAPTURED_AT = "2026-12-22T09:00:00.000Z";
const PLATFORMS: GadPlatform[] = ["SEARCH", "YOUTUBE", "SHOPPING"];
/** Sites that refused automated capture (HTTP 403) in this bundle. */
const BLOCKED_STATUS = 403;

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
// Preview captures that are Google's "500. That's an error." page, not an ad
// (sha256 of the captured jpg). Such rows keep image_path null.
const ERROR_PREVIEW_SHA256 = new Set([
  "d6a68ffd2413522fae560040c739a803eac8a90ad295785ba971651e9b1d570a",
  "86e9594b6c46cf09cdb9f5dfbcd27cb47c5e4f25e46767bb3d13a33b8119cf25",
]);
const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const YT_WATCH = /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]+/;
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function hostOf(u: string): string {
  try {
    return new URL(u.includes("://") ? u : `https://${u}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function normUrl(u: string): string {
  return u.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "").toLowerCase();
}

// ---------------------------------------------------------------------------
// Google Ads
// ---------------------------------------------------------------------------

function buildCreatives(bundle: string, slug: string, root: string, brandByHost: Map<string, BrandRow>) {
  const seen = new Map<string, { raw: Raw; platforms: Set<GadPlatform>; domain: string }>();
  for (const p of PLATFORMS) {
    const file = path.join(bundle, "ads", `${p}.json`);
    if (!existsSync(file)) continue;
    const list = JSON.parse(readFileSync(file, "utf8")) as Raw[];
    for (const r of list) {
      const id = str(r.creativeId);
      if (!id) continue;
      const domain = (/[?&]domain=([^&]+)/.exec(str(r.startUrl))?.[1] ?? "").toLowerCase().replace(/^www\./, "");
      const cur = seen.get(id);
      if (cur) {
        cur.platforms.add(p);
        // Same creative under another filter: keep the widest served window.
        const a = cur.raw;
        if (str(r.firstShown) && str(r.firstShown) < str(a.firstShown)) a.firstShown = r.firstShown;
        if (str(r.lastShown) > str(a.lastShown)) a.lastShown = r.lastShown;
        a.numServedDays = Math.max(numOrNull(a.numServedDays) ?? 0, numOrNull(r.numServedDays) ?? 0);
      } else {
        seen.set(id, { raw: { ...r }, platforms: new Set([p]), domain });
      }
    }
  }

  // Majority advertiser per searched domain.
  const perDomain = new Map<string, Map<string, number>>();
  for (const { raw, domain } of seen.values()) {
    const m = perDomain.get(domain) ?? new Map<string, number>();
    m.set(str(raw.advertiserName), (m.get(str(raw.advertiserName)) ?? 0) + 1);
    perDomain.set(domain, m);
  }
  const ownerOf = new Map([...perDomain].map(([d, m]) => [d, [...m].sort((a, b) => b[1] - a[1])[0][0]]));

  const outDir = path.join(root, "public", "demo", slug, "gads");
  mkdirSync(outDir, { recursive: true });
  const rows: GoogleAdCreativeRow[] = [];
  const dropped = new Map<string, number>();
  let images = 0;
  for (const [id, { raw, platforms, domain }] of seen) {
    const brand = brandByHost.get(domain);
    const adv = str(raw.advertiserName);
    if (!brand || ownerOf.get(domain) !== adv) {
      dropped.set(adv, (dropped.get(adv) ?? 0) + 1);
      continue;
    }
    const vars = (Array.isArray(raw.variations) ? raw.variations : []) as Raw[];
    const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
    const headlines = uniq(vars.map((v) => str(v.headline)));
    const descriptions = uniq(vars.map((v) => str(v.description) || str(v.body)));
    const first = vars.find((v) => str(v.headline) || str(v.description) || str(v.body)) ?? vars[0] ?? {};
    const fmt = str(raw.format).toUpperCase();
    const src = path.join(bundle, "ads", "previews", `${id}.jpg`);
    let image_path: string | null = null;
    if (existsSync(src) && !ERROR_PREVIEW_SHA256.has(sha256(src))) {
      copyFileSync(src, path.join(outDir, `${id}.jpg`));
      image_path = `/demo/${slug}/gads/${id}.jpg`;
      images++;
    }
    rows.push({
      creative_id: id,
      brand_id: brand.id,
      advertiser_id: str(raw.advertiserId),
      advertiser_name: adv,
      format: (fmt === "IMAGE" || fmt === "VIDEO" ? fmt : "TEXT") as GadFormat,
      platforms: PLATFORMS.filter((p) => platforms.has(p)),
      first_shown: str(raw.firstShown),
      last_shown: str(raw.lastShown),
      served_days: numOrNull(raw.numServedDays) ?? 0,
      headline: str(first.headline).trim(),
      description: (str(first.description) || str(first.body)).trim(),
      headlines,
      descriptions,
      variations: vars.length,
      click_url: strOrNull(vars.find((v) => str(v.clickUrl))?.clickUrl),
      cta: strOrNull(vars.find((v) => str(v.cta))?.cta),
      // Only stable YouTube watch links: googlevideo.com playback URLs are signed,
      // expire within hours and carry the scraper's IP, so they are dropped.
      video_url: strOrNull(vars.find((v) => YT_WATCH.test(str(v.videoUrl)))?.videoUrl),
      image_path,
      library_url: str(raw.adLibraryUrl),
      captured_at: CAPTURED_AT,
    });
  }
  const sort = new Map([...brandByHost.values()].map((b) => [b.id, b.sort]));
  rows.sort(
    (a, b) => (sort.get(a.brand_id) ?? 0) - (sort.get(b.brand_id) ?? 0) || b.last_shown.localeCompare(a.last_shown) || a.creative_id.localeCompare(b.creative_id),
  );
  return { rows, images, dropped };
}

// ---------------------------------------------------------------------------
// PageSpeed Insights
// ---------------------------------------------------------------------------

function field(v: unknown): FieldMetric | null {
  const r = v as Raw | null;
  if (!r || typeof r !== "object" || numOrNull(r.percentile) == null) return null;
  return { p: r.percentile as number, category: str(r.category) };
}

function buildPageSpeed(
  bundle: string,
  pages: Record<string, Record<string, string>>,
  brandByKey: Map<string, BrandRow>,
  brandByHost: Map<string, BrandRow>,
): PageSpeedRow[] {
  const list = JSON.parse(readFileSync(path.join(bundle, "web", "psi.json"), "utf8")) as Raw[];
  const out: PageSpeedRow[] = [];
  for (const r of list) {
    const url = str(r.url);
    const host = hostOf(url);
    const brand = brandByHost.get(host);
    if (!brand) continue;
    const key = [...brandByKey].find(([, b]) => b.id === brand.id)?.[0] ?? "";
    const bp = pages[key] ?? {};
    const primary = hostOf(bp.home ?? "") === host;
    const page = (["home", "plp", "pdp"] as const).find((k) => bp[k] && normUrl(bp[k]) === normUrl(url)) ?? "home";
    const s = (r.scores ?? null) as Raw | null;
    const lab = (r.labMetrics ?? null) as Raw | null;
    const fd = (r.fieldData ?? null) as Raw | null;
    const ok = r.success === true;
    out.push({
      brand_id: brand.id,
      page,
      url,
      final_url: strOrNull(r.finalUrl),
      primary_domain: primary,
      strategy: str(r.strategy) === "desktop" ? "desktop" : "mobile",
      ok,
      error: ok ? null : strOrNull(r.error) ?? "Google did not return a result",
      perf: numOrNull(s?.performance),
      a11y: numOrNull(s?.accessibility),
      bp: numOrNull(s?.bestPractices),
      seo: numOrNull(s?.seo),
      lab: lab
        ? {
            fcp_ms: numOrNull(lab.fcpMs),
            lcp_ms: numOrNull(lab.lcpMs),
            cls: numOrNull(lab.cls),
            tbt_ms: numOrNull(lab.tbtMs),
            si_ms: numOrNull(lab.speedIndexMs),
            tti_ms: numOrNull(lab.ttiMs),
          }
        : null,
      field: fd
        ? {
            lcp_ms: field(fd.lcpMs),
            inp_ms: field(fd.inpMs),
            cls: field(fd.cls),
            fcp_ms: field(fd.fcpMs),
            ttfb_ms: field(fd.ttfbMs),
            overall: strOrNull(fd.overallCategory),
            origin_fallback: fd.originFallback === true,
          }
        : null,
      opportunities: ((Array.isArray(r.opportunities) ? r.opportunities : []) as Raw[]).map((o) => ({
        id: str(o.id),
        title: str(o.title),
        savings_ms: numOrNull(o.savingsMs),
        savings_bytes: numOrNull(o.savingsBytes),
        display: strOrNull(o.displayValue)?.replace(/\u00a0/g, " ") ?? null,
      })),
      failed_audits: ((Array.isArray(r.failedAudits) ? r.failedAudits : []) as Raw[]).map((a) => ({
        id: str(a.id),
        title: str(a.title),
        category: str(a.category),
      })),
      lighthouse_version: strOrNull(r.lighthouseVersion),
      captured_at: strOrNull(r.fetchedAt) ?? CAPTURED_AT,
    });
  }
  const sort = new Map([...brandByKey.values()].map((b) => [b.id, b.sort]));
  const pageOrder = { home: 0, plp: 1, pdp: 2 };
  out.sort(
    (a, b) =>
      (sort.get(a.brand_id) ?? 0) - (sort.get(b.brand_id) ?? 0) ||
      Number(b.primary_domain) - Number(a.primary_domain) ||
      pageOrder[a.page] - pageOrder[b.page] ||
      a.strategy.localeCompare(b.strategy),
  );
  return out;
}

// ---------------------------------------------------------------------------
// Screenshots
// ---------------------------------------------------------------------------

const PAGE_ORDER: SitePage[] = ["home", "plp", "search", "pdp"];

function buildShots(bundle: string, slug: string, root: string, pages: Record<string, Record<string, string>>, brandByKey: Map<string, BrandRow>) {
  const dir = path.join(bundle, "web", "shots");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.jpg$/i.test(f)) : [];
  const outDir = path.join(root, "public", "demo", slug, "site");
  mkdirSync(outDir, { recursive: true });
  const rows: SiteShotRow[] = [];
  let bytes = 0;
  for (const [key, brand] of brandByKey) {
    const bp = pages[key] ?? {};
    for (const page of PAGE_ORDER) {
      if (!bp[page]) continue;
      for (const device of ["desk", "mob"] as const) {
        const pick = (kind: "fold" | "full") => {
          const f = `${key}_${page}_${device}_${kind}.jpg`;
          if (!files.includes(f)) return null;
          copyFileSync(path.join(dir, f), path.join(outDir, f));
          bytes += statSync(path.join(dir, f)).size;
          return `/demo/${slug}/site/${f}`;
        };
        const fold_path = pick("fold");
        const full_path = pick("full");
        rows.push({ brand_id: brand.id, page, device, url: bp[page], fold_path, full_path, blocked: !fold_path && !full_path, captured_at: CAPTURED_AT });
      }
    }
  }
  return { rows, bytes };
}

// ---------------------------------------------------------------------------
// Technical SEO from raw HTML (regex over text; nothing is executed)
// ---------------------------------------------------------------------------

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  const body = tag.replace(/^<\s*[a-zA-Z0-9]+/, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(re)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function jsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Raw;
      const t = o["@type"];
      if (typeof t === "string") types.add(t);
      else if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && types.add(x));
      for (const [k, x] of Object.entries(o)) if (k !== "@context") walk(x);
    }
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]));
    } catch {
      for (const t of m[1].matchAll(/"@type"\s*:\s*"([^"]+)"/g)) types.add(t[1]);
    }
  }
  return [...types].sort();
}

function audit(html: string, robots: string | null, sitemap: string | null): Omit<SiteAuditRow, "brand_id" | "page" | "url" | "captured_at"> {
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd > 0 ? html.slice(0, headEnd) : html;
  const titleRaw = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const title = titleRaw != null ? decode(titleRaw) : null;
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const desc = metas.find((a) => (a.name ?? "").toLowerCase() === "description")?.content;
  const og = metas.filter((a) => (a.property ?? a.name ?? "").toLowerCase().startsWith("og:"));
  const robotsMeta = metas.find((a) => (a.name ?? "").toLowerCase() === "robots")?.content ?? "";
  const viewport = metas.find((a) => (a.name ?? "").toLowerCase() === "viewport")?.content ?? "";
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const pct = (n: number) => (imgs.length ? Math.round((n / imgs.length) * 100) : 0);
  const canonical = links.find((a) => (a.rel ?? "").toLowerCase().split(/\s+/).includes("canonical"))?.href;
  return {
    http_status: null, // fetched fine; the bundle does not record the status code
    blocked: false,
    title,
    title_len: title != null ? [...title].length : null,
    meta_desc: desc != null ? decode(desc) : null,
    meta_desc_len: desc != null ? [...decode(desc)].length : 0,
    h1_count: (html.match(/<h1\b/gi) ?? []).length,
    canonical: canonical ? decode(canonical) : null,
    og_count: og.length,
    og_image: og.some((a) => (a.property ?? a.name ?? "").toLowerCase() === "og:image" && !!a.content),
    twitter_card: metas.some((a) => (a.name ?? a.property ?? "").toLowerCase() === "twitter:card"),
    jsonld_types: jsonLdTypes(html),
    img_count: imgs.length,
    img_alt_pct: pct(imgs.filter((a) => (a.alt ?? "").trim().length > 0).length),
    lazy_img_pct: pct(imgs.filter((a) => (a.loading ?? "").toLowerCase() === "lazy").length),
    hreflang: links.filter((a) => a.hreflang != null).length,
    viewport_ok: /width\s*=\s*device-width/i.test(viewport),
    noindex: /noindex/i.test(robotsMeta),
    robots_has_sitemap: robots != null ? /^\s*sitemap\s*:/im.test(robots) : null,
    sitemap_ok: sitemap != null ? /<(urlset|sitemapindex)\b/i.test(sitemap) : null,
    script_count: (html.match(/<script\b/gi) ?? []).length,
    html_kb: Math.round(Buffer.byteLength(html, "utf8") / 1024),
  };
}

function blockedAudit(): Omit<SiteAuditRow, "brand_id" | "page" | "url" | "captured_at"> {
  return {
    http_status: BLOCKED_STATUS,
    blocked: true,
    title: null,
    title_len: null,
    meta_desc: null,
    meta_desc_len: null,
    h1_count: null,
    canonical: null,
    og_count: null,
    og_image: null,
    twitter_card: null,
    jsonld_types: [],
    img_count: null,
    img_alt_pct: null,
    lazy_img_pct: null,
    hreflang: null,
    viewport_ok: null,
    noindex: null,
    robots_has_sitemap: null,
    sitemap_ok: null,
    script_count: null,
    html_kb: null,
  };
}

function buildAudits(bundle: string, pages: Record<string, Record<string, string>>, brandByKey: Map<string, BrandRow>): SiteAuditRow[] {
  const dir = path.join(bundle, "web", "raw");
  const read = (f: string) => (existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), "utf8") : null);
  const rows: SiteAuditRow[] = [];
  for (const [key, brand] of brandByKey) {
    const bp = pages[key] ?? {};
    const robots = read(`${key}_robots.txt`);
    const sitemap = read(`${key}_sitemap.xml`);
    const anyHtml = (["home", "plp", "pdp"] as const).some((p) => read(`${key}_${p}.html`) != null);
    for (const page of ["home", "plp", "pdp"] as const) {
      if (!bp[page]) continue;
      const html = read(`${key}_${page}.html`);
      // No raw HTML for any page of the brand = the site refused the fetch.
      if (html == null && anyHtml) continue;
      const base = html != null ? audit(html, robots, sitemap) : blockedAudit();
      rows.push({ brand_id: brand.id, page, url: bp[page], ...base, captured_at: CAPTURED_AT });
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------

function main() {
  const [bundle, slug = "yogabar"] = process.argv.slice(2);
  if (!bundle) throw new Error("usage: tsx scripts/build-demo-web-ads.ts <bundle-dir> [slug]");
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset;

  const pages = JSON.parse(readFileSync(path.join(bundle, "web", "pages.json"), "utf8")) as Record<string, Record<string, string>>;
  const brandByKey = new Map<string, BrandRow>();
  for (const key of Object.keys(pages)) {
    const b = ds.brands.find((x) => x.id === `b-${key}`);
    if (b) brandByKey.set(key, b);
    else console.warn(`pages.json key ${key}: no brand b-${key}, skipped`);
  }
  const brandByHost = new Map<string, BrandRow>();
  for (const b of ds.brands) if (b.domain) brandByHost.set(b.domain.replace(/^www\./, "").toLowerCase(), b);
  for (const [key, b] of brandByKey) for (const u of Object.values(pages[key])) brandByHost.set(hostOf(u), b);

  const gads = buildCreatives(bundle, slug, root, brandByHost);
  const psi = buildPageSpeed(bundle, pages, brandByKey, brandByHost);
  const shots = buildShots(bundle, slug, root, pages, brandByKey);
  const audits = buildAudits(bundle, pages, brandByKey);

  // Splice into the file text so the existing rows keep their exact formatting
  // (the fixture was written by Python json.dump, indent=1). The blocks go
  // before "serpQueries" (or "runs"), outside the range build-demo-seo.ts rewrites.
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown, pad: string) => JSON.stringify(v, null, 1).replace(/\n/g, "\n" + pad);
  text = text.replace(/\n "googleAdCreatives": [\s\S]*?\n "siteAudits": [\s\S]*?,(?=\n "(?:serpQueries|runs)": )/, "");
  const blocks: [string, unknown][] = [
    ["googleAdCreatives", gads.rows],
    ["pageSpeed", psi],
    ["siteShots", shots.rows],
    ["siteAudits", audits],
  ];
  let at = text.indexOf('\n "serpQueries": ');
  if (at < 0) at = text.indexOf('\n "runs": ');
  if (at < 0) throw new Error("serpQueries / runs not found");
  text = text.slice(0, at) + "\n" + blocks.map(([k, v]) => ` "${k}": ${ind(v, " ")}`).join(",\n") + "," + text.slice(at);
  JSON.parse(text); // still valid
  writeFileSync(file, text);

  const by = (rows: { brand_id: string }[]) =>
    ds.brands.map((b) => `${b.short} ${rows.filter((r) => r.brand_id === b.id).length}`).join(", ");
  console.log(`${slug}: googleAdCreatives ${gads.rows.length} (${by(gads.rows)}), ${gads.images} preview images`);
  if (gads.dropped.size) console.log(`  dropped advertisers: ${[...gads.dropped].map(([a, n]) => `${a} (${n})`).join(", ")}`);
  console.log(`  pageSpeed ${psi.length} (${psi.filter((r) => r.ok).length} ok), siteShots ${shots.rows.length} (${shots.rows.filter((r) => r.blocked).length} blocked, ${(shots.bytes / 1e6).toFixed(1)} MB), siteAudits ${audits.length} (${audits.filter((r) => r.blocked).length} blocked)`);
}

main();
