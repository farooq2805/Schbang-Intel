import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import type { DataStore } from "./store";

/**
 * Demo store: one JSON `Dataset` per client in `data/demo/<slug>/dataset.json`.
 * Server only (uses fs). Files are read once and cached per process.
 */

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

const ARRAY_KEYS = [
  "brands",
  "igProfiles",
  "igPosts",
  "metaAds",
  "googleAds",
  "aiAnswers",
  "taggedPosts",
  "creators",
  "web",
  "runs",
] as const satisfies readonly (keyof Dataset)[];

/** Dataset arrays added after the first fixture; they default to [] when a file has none. */
export const OPTIONAL_ARRAY_KEYS = [
  "serpQueries",
  "serpResults",
  "trendSeries",
  "trendRegions",
  "trendQueries",
  "prospects",
  "googleAdCreatives",
  "pageSpeed",
  "siteShots",
  "siteAudits",
  "keywordVolumes",
  "igWeekPosts",
  "igStories",
  "shelf",
  "reddit",
  "siteDeepAudits",
  "aiPlatformShare",
] as const satisfies readonly (keyof Dataset)[];

/** Fills the optional arrays (and client.seo_keywords / discovery_hashtags) with [] when absent. Mutates and returns `d`. */
export function withDatasetDefaults<T extends Record<string, unknown>>(d: T): T {
  const r = d as Record<string, unknown>;
  for (const k of OPTIONAL_ARRAY_KEYS) if (!Array.isArray(r[k])) r[k] = [];
  const c = r.client as Record<string, unknown> | undefined;
  if (c && typeof c === "object") {
    if (!Array.isArray(c.seo_keywords)) c.seo_keywords = [];
    if (!Array.isArray(c.discovery_hashtags)) c.discovery_hashtags = [];
  }
  return d;
}

/** Optional arrays whose rows carry a brand_id (checked when present). */
const BRAND_KEYED_OPTIONAL = ["googleAdCreatives", "pageSpeed", "siteShots", "siteAudits", "igWeekPosts", "igStories", "reddit", "siteDeepAudits"] as const;

export function demoRoot(): string {
  return path.join(process.cwd(), "data", "demo");
}

/** Throws with a readable message when `v` is not shaped like a Dataset. */
export function assertDataset(v: unknown, source = "dataset"): asserts v is Dataset {
  const fail = (msg: string): never => {
    throw new Error(`${source}: ${msg}`);
  };
  if (!v || typeof v !== "object") fail("not an object");
  const d = v as Record<string, unknown>;
  const client = d.client as Record<string, unknown> | undefined;
  if (!client || typeof client !== "object") fail("missing client");
  for (const k of ["id", "slug", "name"] as const) {
    if (typeof client![k] !== "string" || !client![k]) fail(`client.${k} must be a non-empty string`);
  }
  for (const k of ARRAY_KEYS) if (!Array.isArray(d[k])) fail(`${k} must be an array`);
  if (!d.notes || typeof d.notes !== "object") fail("missing notes");
  if (typeof d.asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)) fail("asOf must be YYYY-MM-DD");
  const brands = d.brands as { id?: unknown; client_id?: unknown; is_client?: unknown }[];
  if (brands.filter((b) => b.is_client === true).length !== 1) fail("exactly one brand must have is_client = true");
  const ids = new Set(brands.map((b) => b.id));
  for (const k of ["igProfiles", "igPosts", "metaAds", "googleAds", "taggedPosts", "web", ...BRAND_KEYED_OPTIONAL] as const) {
    for (const row of (d[k] ?? []) as { brand_id?: unknown }[]) {
      if (!ids.has(row.brand_id)) fail(`${k} row has unknown brand_id ${String(row.brand_id)}`);
    }
  }
}

export interface DemoStoreOptions {
  root?: string;
}

export function createDemoStore(opts: DemoStoreOptions = {}): DataStore {
  const root = opts.root ?? demoRoot();
  const cache = new Map<string, Promise<Dataset | null>>();

  async function read(slug: string): Promise<Dataset | null> {
    const file = path.join(root, slug, "dataset.json");
    let text: string;
    try {
      text = await readFile(/*turbopackIgnore: true*/ file, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
    const data: unknown = JSON.parse(text);
    if (data && typeof data === "object") withDatasetDefaults(data as Record<string, unknown>);
    assertDataset(data, file);
    return data;
  }

  async function getDataset(slug: string): Promise<Dataset | null> {
    if (!SLUG.test(slug)) return null;
    let p = cache.get(slug);
    if (!p) {
      p = read(slug);
      cache.set(slug, p);
      p.catch(() => cache.delete(slug));
    }
    return p;
  }

  async function listClients() {
    let dirs: string[];
    try {
      dirs = (await readdir(/*turbopackIgnore: true*/ root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
    const out = [];
    for (const slug of dirs.sort()) {
      const d = await getDataset(slug);
      if (d) out.push({ id: d.client.id, slug: d.client.slug, name: d.client.name, active: d.client.active });
    }
    return out;
  }

  return { listClients, getDataset };
}

let shared: DataStore | undefined;

/** Process-wide demo store reading `<cwd>/data/demo`. */
export function getDemoStore(): DataStore {
  return (shared ??= createDemoStore());
}
