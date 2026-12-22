/**
 * Round 8 demo data: shelf product images, the deep website audit and AI
 * chatbot market share. Offline: reads recorded bundles, never calls the network.
 *
 *   npx tsx scripts/build-demo-round8.ts <bundle5-dir> <bundle6-dir> [slug]
 *   (npm run demo:round8 -- <bundle5-dir> <bundle6-dir>)
 *
 * <bundle5-dir>/shelf_search.json  the shelf capture (only used to cross-check product ids)
 * <bundle6-dir>/shelf_img/_log.json + *.img   downloaded product images (platform, product_id, file)
 * <bundle6-dir>/web/pages.json, web/capture_log.json, web/raw/<brand>_<page>.html|robots.txt|sitemap*.xml
 * <bundle6-dir>/statcounter/meta.json, *.csv
 *
 * Writes:
 *   public/demo/<slug>/shelf/<platform>-<productId>.jpg  (240px, white background, JPEG q78)
 *   dataset.json  shelf[].image_path, siteDeepAudits[], aiPlatformShare[]
 *
 * Bundles are untrusted third-party content: parsed as data (regex / JSON.parse),
 * never executed; text inside them (including robots.txt comments addressed to
 * "agents") is never acted on. Existing siteAudits rows are not touched.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { AiPlatformShareRow, Dataset, ProductSchemaProps, SiteDeepAuditRow } from "@/lib/model/rows";
import { AI_CRAWLERS, isAllowed, parseRobots } from "@/lib/server/robots";
import { robotsSitemaps, sitemapInfo } from "@/lib/server/sitemap";

type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const readText = (p: string): string | null => (existsSync(p) ? readFileSync(p, "utf8") : null);

// ---------------------------------------------------------------------------
// 1. Shelf images
// ---------------------------------------------------------------------------

interface ImgLog {
  platform: string;
  product_id: string;
  url: string;
  file: string | null;
}

export const shelfImageName = (platform: string, productId: string) =>
  `${platform.toLowerCase()}-${productId}`.replace(/[^A-Za-z0-9_-]/g, "_") + ".jpg";

async function buildShelfImages(ds: Dataset, b6: string, slug: string, root: string) {
  const log = JSON.parse(readFileSync(path.join(b6, "shelf_img", "_log.json"), "utf8")) as ImgLog[];
  const outDir = path.join(root, "public", "demo", slug, "shelf");
  mkdirSync(outDir, { recursive: true });
  const done = new Map<string, string>(); // platform\0id -> /demo path
  const failed: string[] = [];
  let bytes = 0;
  for (const e of log) {
    const key = `${e.platform}\u0000${e.product_id}`;
    if (!e.file) {
      failed.push(`${e.platform}/${e.product_id} (not downloaded)`);
      continue;
    }
    const name = shelfImageName(e.platform, e.product_id);
    try {
      const buf = await sharp(path.join(b6, "shelf_img", e.file))
        .resize(240, 240, { fit: "contain", background: "#FFFFFF" })
        .flatten({ background: "#FFFFFF" })
        .jpeg({ quality: 78, mozjpeg: true })
        .toBuffer();
      writeFileSync(path.join(outDir, name), buf);
      bytes += buf.length;
      done.set(key, `/demo/${slug}/shelf/${name}`);
    } catch (err) {
      failed.push(`${e.platform}/${e.product_id} (${String(err).slice(0, 80)})`);
    }
  }
  let mapped = 0;
  for (const r of ds.shelf) {
    const p = r.product_id ? done.get(`${r.platform}\u0000${r.product_id}`) : undefined;
    r.image_path = p ?? null;
    if (p) mapped++;
  }
  return { files: done.size, bytes, failed, mapped, rows: ds.shelf.length };
}

// ---------------------------------------------------------------------------
// 2. Deep site audit
// ---------------------------------------------------------------------------

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const stripTags = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (tag: string, name: string): string | null => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? "") : null;
};
const tags = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};
/** Same site when the host equals or is a subdomain of the site's host. */
const sameSite = (host: string, site: string) => host === site || host.endsWith(`.${site}`);

function typesOf(n: Obj): string[] {
  const t = n["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string").map((x) => x.replace(/^https?:\/\/schema\.org\//, ""));
}

/** Every object node in a JSON-LD value (arrays, @graph, nested values). */
function walk(v: Json, out: Obj[] = [], depth = 0): Obj[] {
  if (depth > 12) return out;
  if (Array.isArray(v)) for (const x of v) walk(x, out, depth + 1);
  else if (isObj(v)) {
    out.push(v);
    for (const x of Object.values(v)) if (typeof x === "object") walk(x, out, depth + 1);
  }
  return out;
}

const has = (v: Json) =>
  v != null && v !== "" && !(Array.isArray(v) && v.length === 0) && !(isObj(v) && Object.keys(v).length === 0);

function productProps(p: Obj): ProductSchemaProps {
  const offers = (Array.isArray(p.offers) ? p.offers : [p.offers]).filter(isObj);
  const nested = offers.flatMap((o) => (Array.isArray(o.offers) ? o.offers : [o.offers]).filter(isObj));
  const allOffers = [...offers, ...nested];
  const anyOffer = (k: string[]) => allOffers.some((o) => k.some((kk) => has(o[kk])));
  return {
    name: has(p.name),
    image: has(p.image),
    description: has(p.description),
    sku: has(p.sku),
    brand: has(p.brand),
    offers_price: anyOffer(["price", "lowPrice"]),
    offers_price_currency: anyOffer(["priceCurrency"]),
    offers_availability: anyOffer(["availability"]),
    aggregate_rating: has(p.aggregateRating),
    review: has(p.review),
    gtin: ["gtin", "gtin8", "gtin12", "gtin13", "gtin14"].some((k) => has(p[k]) || allOffers.some((o) => has(o[k]))),
  };
}

interface SiteFiles {
  robots: string | null;
  robotsStatus: number | null;
  sitemap: string | null;
  sitemapStatus: number | null;
  children: (string | null)[];
}

function siteLevel(f: SiteFiles) {
  const out = {
    robots_txt_status: f.robotsStatus,
    robots_disallow_count: null as number | null,
    robots_sitemaps: null as number | null,
    robots_blocks_ai_bots: [] as string[],
    sitemap_status: f.sitemapStatus,
    sitemap_kind: null as "index" | "urlset" | null,
    sitemap_children: null as number | null,
    sitemap_url_count: null as number | null,
    sitemap_url_count_note: null as string | null,
  };
  if (f.robots) {
    const groups = parseRobots(f.robots);
    out.robots_disallow_count = groups.filter((g) => g.agents.includes("*")).flatMap((g) => g.rules).filter((r) => !r.allow).length;
    out.robots_sitemaps = robotsSitemaps(f.robots).length;
    out.robots_blocks_ai_bots = AI_CRAWLERS.filter((c) => !isAllowed(groups, c.token, "/")).map((c) => c.token).sort();
  }
  const sm = f.sitemap ? sitemapInfo(f.sitemap) : null;
  if (sm) {
    out.sitemap_kind = sm.kind;
    if (sm.kind === "urlset") {
      out.sitemap_url_count = sm.count;
      out.sitemap_url_count_note = "single sitemap";
    } else {
      out.sitemap_children = sm.count;
      const got = f.children.filter((c): c is string => c != null);
      if (got.length && got.length === sm.count) {
        out.sitemap_url_count = got.reduce((s, c) => s + (sitemapInfo(c)?.kind === "urlset" ? sitemapInfo(c)!.count : 0), 0);
        out.sitemap_url_count_note = `sum of ${sm.count} child sitemaps`;
      } else {
        out.sitemap_url_count_note = got.length ? `only ${got.length} of ${sm.count} child sitemaps fetched` : "child sitemaps not fetched";
      }
    }
  }
  return out;
}

function auditPage(html: string, url: string, siteHost: string): Omit<SiteDeepAuditRow, "brand_id" | "page" | "url" | "http_status" | "blocked" | "block_reason" | "source" | "captured_at" | keyof ReturnType<typeof siteLevel>> {
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd > 0 ? html.slice(0, headEnd) : html;
  const bodyStart = html.search(/<body\b/i);
  const body = bodyStart >= 0 ? html.slice(bodyStart) : html;

  // JSON-LD
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  let errors = 0;
  const nodes: Obj[] = [];
  for (const b of blocks) {
    try {
      walk(JSON.parse(b.trim()), nodes);
    } catch {
      try {
        walk(JSON.parse(decode(b).replace(/,\s*([}\]])/g, "$1").replace(/[\u0000-\u001f]+/g, " ")), nodes);
      } catch {
        errors++;
      }
    }
  }
  const typed = nodes.filter((n) => typesOf(n).length);
  const types = [...new Set(typed.flatMap(typesOf))].sort();
  const ofType = (...t: string[]) => typed.filter((n) => typesOf(n).some((x) => t.includes(x)));
  const products = ofType("Product", "ProductGroup");
  const product = products.length
    ? products.map(productProps).sort((a, b) => Object.values(b).filter(Boolean).length - Object.values(a).filter(Boolean).length)[0]
    : null;
  const orgs = ofType("Organization", "Corporation", "OnlineStore", "Brand").filter((n) => !typesOf(n).includes("Brand") || has(n.logo) || has(n.sameAs));
  const sameAs = Math.max(0, ...orgs.map((o) => (Array.isArray(o.sameAs) ? o.sameAs.length : has(o.sameAs) ? 1 : 0)));
  const websites = ofType("WebSite");
  const searchAction = websites.some((w) =>
    walk(w.potentialAction ?? null).some((a) => typesOf(a).includes("SearchAction")),
  );
  const micro = [...new Set(tags(html, "[a-z0-9]+").map((t) => attr(t, "itemtype")).filter((x): x is string => Boolean(x)).map((x) => x.replace(/^https?:\/\/schema\.org\//, "")))].sort();

  // on-page
  const titleM = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? stripTags(titleM[1]) : null;
  const metas = tags(head, "meta");
  const metaBy = (k: string, v: string) => metas.filter((m) => (attr(m, k) ?? "").toLowerCase() === v);
  const desc = metaBy("name", "description")[0];
  const descLen = desc ? (attr(desc, "content") ?? "").trim().length : 0;
  // Body only: some themes carry <h1> inside head templates that never render.
  // An h1 with no text but an image (a logo) reads "[image] <alt>".
  const h1s = [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => {
    const t = stripTags(m[1]);
    if (t) return t;
    const alt = tags(m[1], "img").map((i) => attr(i, "alt") ?? "").find((a) => a.trim());
    return alt ? `[image] ${alt.trim()}` : "";
  });
  const h2n = (body.match(/<h2\b/gi) ?? []).length;
  const text = stripTags(
    body
      .replace(/<(script|style|noscript|svg|template|nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " "),
  );
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  const imgs = tags(body, "img");
  const withAlt = imgs.filter((t) => (attr(t, "alt") ?? "").trim().length > 0).length;
  let internal = 0;
  let external = 0;
  for (const a of tags(body, "a")) {
    const href = attr(a, "href");
    if (!href || /^(#|mailto:|tel:|javascript:|sms:|whatsapp:)/i.test(href.trim())) continue;
    let h = "";
    try {
      h = new URL(href, url).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      continue;
    }
    if (sameSite(h, siteHost)) internal++;
    else external++;
  }
  const links = tags(head, "link");
  const rel = (t: string) => (attr(t, "rel") ?? "").toLowerCase().split(/\s+/);
  const canonTag = links.find((l) => rel(l).includes("canonical"));
  const canonical = canonTag ? attr(canonTag, "href") : null;
  const norm = (u: string) => {
    try {
      const x = new URL(u, url);
      return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/$/, "")}`.toLowerCase();
    } catch {
      return u;
    }
  };
  const hreflang = tags(html, "link").filter((l) => rel(l).includes("alternate") && attr(l, "hreflang")).length;
  const og = metas.filter((m) => (attr(m, "property") ?? "").toLowerCase().startsWith("og:"));
  const tw = metas.filter((m) => (attr(m, "name") ?? attr(m, "property") ?? "").toLowerCase().startsWith("twitter:"));
  const robotsMeta = metaBy("name", "robots")[0];
  const robotsContent = robotsMeta ? (attr(robotsMeta, "content") ?? "").trim() : null;
  const viewport = metaBy("name", "viewport")[0];

  // technical
  const scripts = tags(html, "script");
  const ext = scripts.map((s) => attr(s, "src")).filter((s): s is string => Boolean(s));
  const thirdHosts = [
    ...new Set(
      ext
        .map((s) => {
          try {
            return new URL(s, url).hostname.toLowerCase();
          } catch {
            return "";
          }
        })
        .filter((h) => h && !sameSite(h.replace(/^www\./, ""), siteHost)),
    ),
  ].sort();
  const headScripts = tags(head, "script");
  const rbJs = headScripts.filter((s) => attr(s, "src") && !/\s(async|defer)\b/i.test(s) && (attr(s, "type") ?? "").toLowerCase() !== "module").length;
  const rbCss = links.filter((l) => rel(l).includes("stylesheet") && !/print/i.test(attr(l, "media") ?? "")).length;
  const hints = tags(html, "link").filter((l) => rel(l).some((r) => r === "preconnect" || r === "dns-prefetch")).length;
  const htmlTag = tags(html, "html")[0] ?? "";

  return {
    jsonld_blocks: blocks.length,
    jsonld_types: types,
    jsonld_errors: errors,
    product,
    breadcrumb: ofType("BreadcrumbList").length > 0,
    faq: ofType("FAQPage").length > 0,
    organization: orgs.length > 0,
    organization_logo: orgs.some((o) => has(o.logo)),
    organization_same_as: orgs.length ? sameAs : null,
    website_search_action: searchAction,
    microdata_itemtypes: micro,
    title,
    title_len: title ? title.length : 0,
    meta_desc_len: descLen,
    h1_count: h1s.length,
    h1_text: h1s.slice(0, 3).map((h) => h.slice(0, 120)),
    h2_count: h2n,
    word_count: words,
    img_count: imgs.length,
    img_alt_pct: imgs.length ? Math.round((withAlt / imgs.length) * 100) : null,
    internal_links: internal,
    external_links: external,
    canonical,
    canonical_self: canonical ? norm(canonical) === norm(url) : null,
    hreflang,
    og_tags: og.length,
    og_image: og.some((m) => (attr(m, "property") ?? "").toLowerCase() === "og:image" && (attr(m, "content") ?? "").trim() !== ""),
    twitter_tags: tw.length,
    robots_meta: robotsContent,
    noindex: robotsContent ? /noindex/i.test(robotsContent) : false,
    html_kb: Math.round(Buffer.byteLength(html, "utf8") / 1024),
    script_count: scripts.length,
    external_scripts: ext.length,
    third_party_script_hosts: thirdHosts,
    render_blocking_css: rbCss,
    render_blocking_js: rbJs,
    preconnect_hints: hints,
    viewport_ok: viewport ? /width\s*=\s*device-width/i.test(attr(viewport, "content") ?? "") : false,
    https: url.startsWith("https://"),
    lang: attr(htmlTag, "lang"),
  };
}

interface CapLog {
  brand: string;
  name: string;
  file?: string;
  status: number | null;
  fetched_at?: string;
  reused_from?: string;
}

function buildDeepAudits(ds: Dataset, b6: string): SiteDeepAuditRow[] {
  const web = path.join(b6, "web");
  const pages = JSON.parse(readFileSync(path.join(web, "pages.json"), "utf8")) as Record<string, Record<string, string>>;
  const log = JSON.parse(readFileSync(path.join(web, "capture_log.json"), "utf8")) as CapLog[];
  const entry = (brand: string, name: string) => log.find((l) => l.brand === brand && l.name === name);
  const file = (brand: string, name: string) => readText(path.join(web, "raw", `${brand}_${name}`));
  const rows: SiteDeepAuditRow[] = [];
  for (const [key, urls] of Object.entries(pages)) {
    const brand = ds.brands.find((b) => b.id === `b-${key}`);
    if (!brand) {
      console.warn(`pages.json key ${key}: no brand b-${key}, skipped`);
      continue;
    }
    const siteHost = hostOf(urls.home ?? brand.website ?? "");
    const ok = (name: string) => {
      const e = entry(key, name);
      return e && (e.status === 200 || (e.status == null && e.reused_from)) ? file(key, name) : null;
    };
    const robotsE = entry(key, "robots.txt");
    const smE = entry(key, "sitemap.xml");
    const children: (string | null)[] = [];
    for (let i = 0; existsSync(path.join(web, "raw", `${key}_sitemap_${i}.xml`)); i++) children.push(ok(`sitemap_${i}.xml`));
    const site = siteLevel({
      robots: ok("robots.txt"),
      robotsStatus: robotsE?.status ?? null,
      sitemap: ok("sitemap.xml"),
      sitemapStatus: smE?.status ?? null,
      children,
    });
    for (const page of ["home", "plp", "pdp"] as const) {
      const url = urls[page];
      if (!url) continue;
      const e = entry(key, `${page}.html`);
      const html = ok(`${page}.html`);
      const at = e?.fetched_at ?? `${ds.asOf}T00:00:00Z`;
      const source = e?.reused_from
        ? `capture ${at.slice(0, 16).replace("T", " ")} UTC (earlier web bundle)`
        : `capture ${at.slice(0, 16).replace("T", " ")} UTC`;
      const challenge = e && e.status === 403 ? /Just a moment|cf-chl|challenge-platform/i.test(file(key, `${page}.html`) ?? "") : false;
      const base = { brand_id: brand.id, page, url, captured_at: at, source, ...site };
      if (!html) {
        const siteBlocked = log.some((l) => l.brand === key && l.status === 403);
        rows.push({
          ...base,
          http_status: e?.status ?? null,
          blocked: Boolean(e?.status === 403 || siteBlocked),
          block_reason: e
            ? e.status === 403
              ? `HTTP 403${challenge ? " bot challenge (Cloudflare 'Just a moment')" : ""}`
              : `HTTP ${e.status ?? "error"}`
            : siteBlocked
              ? "not requested: the site answered 403 to home, robots.txt and sitemap.xml"
              : "not captured",
          ...emptyPage(),
        });
        continue;
      }
      rows.push({ ...base, http_status: e?.status ?? null, blocked: false, block_reason: null, ...auditPage(html, url, siteHost) });
    }
  }
  return rows;
}

function emptyPage(): ReturnType<typeof auditPage> {
  return {
    jsonld_blocks: null, jsonld_types: [], jsonld_errors: null, product: null, breadcrumb: null, faq: null,
    organization: null, organization_logo: null, organization_same_as: null, website_search_action: null,
    microdata_itemtypes: [], title: null, title_len: null, meta_desc_len: null, h1_count: null, h1_text: [],
    h2_count: null, word_count: null, img_count: null, img_alt_pct: null, internal_links: null, external_links: null,
    canonical: null, canonical_self: null, hreflang: null, og_tags: null, og_image: null, twitter_tags: null,
    robots_meta: null, noindex: null, html_kb: null, script_count: null, external_scripts: null,
    third_party_script_hosts: [], render_blocking_css: null, render_blocking_js: null, preconnect_hints: null,
    viewport_ok: null, https: true, lang: null,
  };
}

// ---------------------------------------------------------------------------
// 3. AI chatbot market share (StatCounter)
// ---------------------------------------------------------------------------

interface ScMeta {
  captured_at: string;
  region: string;
  csv: { file: string; url: string }[];
  partial_months: string[];
}

function buildAiShare(b6: string): AiPlatformShareRow[] {
  const dir = path.join(b6, "statcounter");
  const metaText = readText(path.join(dir, "meta.json"));
  if (!metaText) return [];
  const meta = JSON.parse(metaText) as ScMeta;
  const byKey = new Map<string, AiPlatformShareRow>();
  for (const c of meta.csv) {
    const text = readText(path.join(dir, c.file));
    if (!text) continue;
    const lines = text.trim().split(/\r?\n/).map((l) => l.split(",").map((x) => x.replace(/^"|"$/g, "").trim()));
    const [head, ...data] = lines;
    for (const row of data) {
      const month = row[0];
      if (!/^\d{4}-\d{2}$/.test(month)) continue;
      head.slice(1).forEach((platform, i) => {
        const v = Number(row[i + 1]);
        if (!platform || platform === "Other" || !Number.isFinite(v)) return;
        // later files win for the same month (they are the newer read)
        byKey.set(`${month}\u0000${platform}`, {
          platform,
          share_pct: v,
          month,
          partial: meta.partial_months.includes(month),
          region: meta.region,
          source: "StatCounter Global Stats, AI chatbot market share",
          source_url: c.url,
          captured_at: meta.captured_at,
        });
      });
    }
  }
  return [...byKey.values()].sort((a, b) => a.month.localeCompare(b.month) || b.share_pct - a.share_pct);
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const [b5, b6, slug = "yogabar"] = process.argv.slice(2);
  if (!b5 || !b6) {
    console.error("usage: npx tsx scripts/build-demo-round8.ts <bundle5-dir> <bundle6-dir> [slug]");
    process.exit(1);
  }
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset;

  const raw = JSON.parse(readFileSync(path.join(b5, "shelf_search.json"), "utf8")) as { platform?: string; productId?: string }[];
  const ids = new Set(raw.map((r) => `${r.platform}\u0000${r.productId}`));
  const strays = ds.shelf.filter((r) => !ids.has(`${r.platform}\u0000${r.product_id}`)).length;

  const img = await buildShelfImages(ds, b6, slug, root);
  const deep = buildDeepAudits(ds, b6);
  const share = buildAiShare(b6);

  // Splice: shelf is rewritten (image_path added), the two new arrays go before "runs".
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown) => JSON.stringify(v, null, 1).replace(/\n/g, "\n ");
  for (const k of ["shelf", "siteDeepAudits", "aiPlatformShare"]) {
    text = text.replace(new RegExp(`\\n "${k}": \\[[\\s\\S]*?\\n \\],(?=\\n "[A-Za-z]+": )`), "");
    text = text.replace(new RegExp(`\\n "${k}": \\[\\],(?=\\n "[A-Za-z]+": )`), "");
  }
  const at = text.indexOf(`\n "runs": `);
  if (at < 0) throw new Error('"runs" not found');
  const blocks: [string, unknown][] = [
    ["shelf", ds.shelf],
    ["siteDeepAudits", deep],
    ["aiPlatformShare", share],
  ];
  text = text.slice(0, at) + "\n" + blocks.map(([k, v]) => ` "${k}": ${ind(v)}`).join(",\n") + "," + text.slice(at);
  JSON.parse(text);
  writeFileSync(file, text);

  console.log(`${slug}: shelf images ${img.files} files (${(img.bytes / 1e6).toFixed(2)} MB), ${img.mapped}/${img.rows} rows with image_path; ${strays} rows not in bundle`);
  if (img.failed.length) console.log(`  image failures: ${img.failed.join("; ")}`);
  console.log(`  siteDeepAudits ${deep.length} (${deep.filter((r) => r.blocked).length} blocked): ${deep.map((r) => `${r.brand_id}/${r.page}${r.blocked ? "(blocked)" : ""}`).join(", ")}`);
  console.log(`  aiPlatformShare ${share.length} rows, months ${[...new Set(share.map((r) => r.month))].join(", ")}`);
}

void main();
