import type { BrandRow, WebSnapshotRow } from "@/lib/model/rows";
import { fetchPublic, fetchPublicFinal, readCapped, type Fetcher, type UrlGuard } from "../http";
import { errMsg, isObj, list, obj, str } from "../util";

/**
 * Website snapshot (no Apify): one direct fetch of the brand's homepage,
 * counting <script>/<img> tags, HTML size and response time, plus martech
 * detection by signature and, for Shopify stores, the product count from the
 * public /products.json. Every URL passes the SSRF guard (fetchPublic).
 */

export interface MartechSignature {
  name: string;
  role: string;
  patterns: RegExp[];
}

/** Order = display order. Patterns run against the raw homepage HTML. */
export const MARTECH: MartechSignature[] = [
  { name: "Shopify", role: "Store", patterns: [/cdn\.shopify\.com/i, /Shopify\.theme/, /\.myshopify\.com/i] },
  { name: "WooCommerce", role: "Store", patterns: [/woocommerce/i, /wc-ajax/i] },
  { name: "Magento", role: "Store", patterns: [/Magento_/, /mage\/cookies/i] },
  { name: "CleverTap", role: "Engagement and push", patterns: [/clevertap/i, /wzrkt\.com/i] },
  { name: "MoEngage", role: "Engagement and push", patterns: [/moengage/i, /moe-?sdk/i] },
  { name: "WebEngage", role: "Engagement and push", patterns: [/webengage/i] },
  { name: "Klaviyo", role: "Email and SMS", patterns: [/klaviyo/i] },
  { name: "Microsoft Clarity", role: "Heatmaps", patterns: [/clarity\.ms/i, /\bclarity\s*\(\s*["']/] },
  { name: "Hotjar", role: "Heatmaps", patterns: [/hotjar/i] },
  { name: "Judge.me", role: "Reviews", patterns: [/judge\.me/i, /judgeme/i] },
  { name: "Yotpo", role: "Reviews", patterns: [/yotpo/i] },
  { name: "LimeChat", role: "WhatsApp commerce", patterns: [/limechat/i] },
  { name: "Interakt", role: "WhatsApp commerce", patterns: [/interakt/i] },
  { name: "Gorgias", role: "Support chat", patterns: [/gorgias/i] },
  { name: "Freshchat", role: "Support chat", patterns: [/freshchat|wchat\.freshchat/i] },
  { name: "GoKwik", role: "Checkout", patterns: [/gokwik/i] },
  { name: "Shiprocket Checkout", role: "Checkout", patterns: [/fastrr|shiprocket/i] },
  { name: "Razorpay", role: "Payments", patterns: [/razorpay/i] },
  { name: "Google Tag Manager", role: "Tracking", patterns: [/googletagmanager\.com\/gtm\.js/i, /['"]GTM-[A-Z0-9]{4,}['"]/, /GTM DataLayer/i] },
  { name: "Google Analytics 4", role: "Analytics", patterns: [/gtag\/js\?id=G-/i, /gtag\(\s*['"]config['"]\s*,\s*['"]G-/] },
  { name: "Google Ads", role: "Ads tracking", patterns: [/gtag\/js\?id=AW-/i, /['"]AW-\d{6,}/, /googleadservices\.com/i] },
  { name: "Meta Pixel", role: "Ads tracking", patterns: [/connect\.facebook\.net\/[^"']*fbevents\.js/i, /fbq\(\s*['"]init['"]/] },
  { name: "Google Merchant reviews", role: "Reviews", patterns: [/merchantwidget\.js/i] },
];

export function detectMartech(html: string): { name: string; role: string }[] {
  return MARTECH.filter((m) => m.patterns.some((p) => p.test(html))).map(({ name, role }) => ({ name, role }));
}

export function analyseHomepage(html: string) {
  return {
    script_tags: (html.match(/<script\b/gi) ?? []).length,
    image_tags: (html.match(/<img\b/gi) ?? []).length,
    martech: detectMartech(html),
  };
}

export interface WebsiteScanOptions {
  fetcher?: Fetcher;
  assertUrl?: UrlGuard;
  /** Monotonic-ish clock in ms, for response time. */
  clock?: () => number;
  capturedAt: string;
  maxHtmlBytes?: number;
  /** Max /products.json pages of 250 (default 20 = 5,000 products). */
  maxProductPages?: number;
}

export function homepageUrl(brand: BrandRow): string | null {
  const raw = str(brand.website).trim() || (brand.domain ? `https://${brand.domain.trim()}` : "");
  if (!raw) return null;
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).toString();
  } catch {
    return null;
  }
}

/** Count Shopify products (and per created_at year) from /products.json. Null when unavailable. */
export async function shopifyProducts(
  origin: string,
  o: Pick<WebsiteScanOptions, "fetcher" | "assertUrl" | "maxProductPages">,
): Promise<{ count: number; byYear: Record<string, number> } | null> {
  let count = 0;
  const byYear: Record<string, number> = {};
  const pages = o.maxProductPages ?? 20;
  for (let page = 1; page <= pages; page++) {
    const res = await fetchPublic(`${origin}/products.json?limit=250&page=${page}`, {
      ...o,
      timeoutMs: 15_000,
      headers: { Accept: "application/json" },
    });
    if (!res.ok || !/json/i.test(res.headers.get("content-type") ?? "")) {
      await res.body?.cancel().catch(() => undefined);
      return page === 1 ? null : { count, byYear };
    }
    const body = JSON.parse(new TextDecoder().decode(await readCapped(res, 10 * 1024 * 1024))) as unknown;
    const products = list(obj(body).products).filter(isObj);
    for (const p of products) {
      count++;
      const y = str(p.created_at).slice(0, 4);
      if (/^\d{4}$/.test(y)) byYear[y] = (byYear[y] ?? 0) + 1;
    }
    if (products.length < 250) break;
  }
  return { count, byYear: Object.fromEntries(Object.entries(byYear).sort(([a], [b]) => a.localeCompare(b))) };
}

/** Scan one brand's homepage. Throws on fetch failure (refresh records the error). */
export async function scanWebsite(brand: BrandRow, o: WebsiteScanOptions): Promise<WebSnapshotRow | null> {
  const url = homepageUrl(brand);
  if (!url) return null;
  const clock = o.clock ?? (() => performance.now());
  const t0 = clock();
  const { response: res, url: finalUrl } = await fetchPublicFinal(url, {
    fetcher: o.fetcher,
    assertUrl: o.assertUrl,
    timeoutMs: 20_000,
    headers: { Accept: "text/html" },
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  const bytes = await readCapped(res, o.maxHtmlBytes ?? 8 * 1024 * 1024);
  const responseMs = Math.round(clock() - t0);
  const html = new TextDecoder().decode(bytes);
  const page = analyseHomepage(html);
  let products: Awaited<ReturnType<typeof shopifyProducts>> = null;
  if (page.martech.some((m) => m.name === "Shopify")) {
    try {
      products = await shopifyProducts(new URL(finalUrl).origin, o);
    } catch (e) {
      console.warn(`[ingest] products.json for ${brand.name}: ${errMsg(e)}`);
    }
  }
  return {
    brand_id: brand.id,
    captured_at: o.capturedAt,
    url,
    html_kb: Math.round(bytes.byteLength / 1000),
    script_tags: page.script_tags,
    image_tags: page.image_tags,
    response_ms: responseMs,
    martech: page.martech,
    products_count: products?.count ?? null,
    products_by_year: products?.byYear ?? null,
  };
}
