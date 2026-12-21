import { test } from "node:test";
import assert from "node:assert/strict";
import type { BrandRow } from "@/lib/model/rows";
import type { Fetcher } from "../http";
import { analyseHomepage, detectMartech, homepageUrl, scanWebsite } from "./website";

const brand = (o: Partial<BrandRow> = {}): BrandRow => ({
  id: "b1", client_id: "c1", name: "Acme", short: "Acme", is_client: true, sort: 0, ig_handle: "acme",
  website: "https://www.acme.test", domain: "acme.test", meta_page_name: null, meta_page_id: null, aliases: [], logo_path: null, ...o,
});

const HTML = `<html><head>
<script src="https://cdn.shopify.com/s/files/theme.js"></script>
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script>
<script>window.clevertap = {}; fbq('init', '123');</script>
<SCRIPT src="https://www.clarity.ms/tag/x"></SCRIPT>
<script src="https://cdn.judge.me/widget.js"></script>
</head><body><img src="a.jpg"><IMG src="b.jpg"><picture><img src="c.jpg"></picture><p>imgs are fun</p></body></html>`;

test("analyseHomepage counts tags and detects martech", () => {
  const a = analyseHomepage(HTML);
  assert.equal(a.script_tags, 5);
  assert.equal(a.image_tags, 3);
  assert.deepEqual(a.martech.map((m) => m.name), ["Shopify", "CleverTap", "Microsoft Clarity", "Judge.me", "Google Tag Manager", "Meta Pixel"]);
  assert.deepEqual(detectMartech("<html>plain</html>"), []);
  assert.equal(homepageUrl(brand({ website: null, domain: "acme.test" })), "https://acme.test/");
  assert.equal(homepageUrl(brand({ website: null, domain: null })), null);
});

function fakeFetch(routes: Record<string, () => Response>, seen: string[]): Fetcher {
  return (async (input: string | URL, init?: RequestInit, timeoutMs?: number) => {
    assert.ok(timeoutMs && timeoutMs > 0, "deadline set");
    assert.equal(init?.redirect, "manual");
    const u = String(input);
    seen.push(u);
    const r = routes[u];
    return r ? r() : new Response("nope", { status: 404 });
  }) as Fetcher;
}

test("scanWebsite: redirect, html stats, Shopify products, SSRF guard on each hop", async () => {
  const products = (n: number, year: string) => ({ products: Array.from({ length: n }, () => ({ created_at: `${year}-05-01T00:00:00+05:30` })) });
  const seen: string[] = [];
  const guarded: string[] = [];
  let t = 1000;
  const row = await scanWebsite(brand(), {
    capturedAt: "2026-12-21T00:00:00.000Z",
    clock: () => (t += 250),
    assertUrl: async (raw) => (guarded.push(raw), new URL(raw)),
    fetcher: fakeFetch(
      {
        "https://www.acme.test/": () => new Response(null, { status: 301, headers: { location: "https://shop.acme.test/" } }),
        "https://shop.acme.test/": () => new Response(HTML, { headers: { "content-type": "text/html" } }),
        "https://shop.acme.test/products.json?limit=250&page=1": () => Response.json(products(250, "2024")),
        "https://shop.acme.test/products.json?limit=250&page=2": () => Response.json(products(10, "2025")),
      },
      seen,
    ),
  });
  assert.ok(row);
  assert.equal(row.url, "https://www.acme.test/");
  assert.equal(row.script_tags, 5);
  assert.equal(row.image_tags, 3);
  assert.equal(row.html_kb, Math.round(Buffer.byteLength(HTML) / 1000));
  assert.equal(row.response_ms, 250);
  assert.equal(row.products_count, 260);
  assert.deepEqual(row.products_by_year, { "2024": 250, "2025": 10 });
  assert.deepEqual(guarded, seen, "every request was guarded");
});

test("scanWebsite: blocked URL and HTTP errors throw", async () => {
  await assert.rejects(
    scanWebsite(brand(), { capturedAt: "x", assertUrl: async () => { throw new Error("blocked"); }, fetcher: fakeFetch({}, []) }),
    /blocked/,
  );
  await assert.rejects(scanWebsite(brand(), { capturedAt: "x", assertUrl: async (r) => new URL(r), fetcher: fakeFetch({}, []) }), /HTTP 404/);
  const noShop = await scanWebsite(brand(), {
    capturedAt: "x",
    assertUrl: async (r) => new URL(r),
    fetcher: fakeFetch({ "https://www.acme.test/": () => new Response("<html><img></html>") }, []),
  });
  assert.equal(noShop?.products_count, null);
});
