import type { SupabaseClient } from "@supabase/supabase-js";
import type { BrandRow, ClientRow, CreatorRow, SourceKey, TaggedPostRow, WebSnapshotRow } from "@/lib/model/rows";
import { apifyFromEnv, ApifyError, type ApifyRunner } from "./apify";
import { ACTOR_SOURCES } from "./actors";
import { creatorsInput } from "./actors/creators";
import type { HashtagHit } from "./actors/instagram-hashtag";
import { prospectUsernames, MAX_PROSPECTS_PER_RUN } from "./actors/prospects";
import { scanWebsite } from "./actors/website";
import type { Fetcher, UrlGuard } from "./http";
import { createMediaSaver, supabaseMediaStorage, type MediaSaver } from "./media";
import type { ActorSource, IngestContext, MediaRef } from "./types";
import { errMsg, mapLimit, normHandle, str } from "./util";

/**
 * Refresh orchestrator: runs each source for one client, records a run row per
 * source (admin run log + Apify cost), downloads images to Storage and upserts
 * the normalised rows. One failed source never stops the others and never
 * throws: its error is recorded on its run.
 *
 * Order: sources run as independent chains with small concurrency;
 * ig_profiles -> ig_posts (posts need follower counts) and
 * ig_tagged -> creators (creators come from the tagged posts) and
 * ig_hashtag -> prospects (prospects are the owners of this run's hashtag reels).
 */

// ---------------------------------------------------------------------------
// store interface (implemented over lib/data/supabase-store.ts below)
// ---------------------------------------------------------------------------

export interface RunResult {
  status: "succeeded" | "failed";
  items?: number;
  cost_usd?: number | null;
  error?: string | null;
  apify_run_id?: string | null;
}

export interface IngestStore {
  getClientWithBrands(slug: string): Promise<{ client: ClientRow; brands: BrandRow[] } | null>;
  upsertRows(table: string, rows: object[], onConflict: string): Promise<void>;
  startRun(clientId: string, source: SourceKey, apifyRunId?: string | null): Promise<{ id: string }>;
  finishRun(runId: string, result: RunResult): Promise<void>;
  /** username -> updated_at of creators already stored. */
  getCreatorsUpdatedAt?(usernames: string[]): Promise<Record<string, string>>;
  /** Latest follower count per brand id, for posts when ig_profiles is not part of this refresh. */
  getLatestFollowers?(brandIds: string[]): Promise<Record<string, number>>;
  /** Stored tagged-post owners, for creators when ig_tagged is not part of this refresh. */
  getTaggedOwners?(brandIds: string[]): Promise<string[]>;
  listClients?(): Promise<{ slug: string; active: boolean }[]>;
}

// ---------------------------------------------------------------------------
// options / results
// ---------------------------------------------------------------------------

export const ALL_SOURCES: SourceKey[] = [
  "ig_profiles",
  "ig_posts",
  "meta_ads",
  "google_ads",
  "ai_answers",
  "ig_tagged",
  "creators",
  "website",
  "serp",
  "trends",
  "ig_hashtag",
  "prospects",
];

/** Independent chains; sources inside a chain run in order. */
const CHAINS: SourceKey[][] = [
  ["ig_profiles", "ig_posts"],
  ["ig_tagged", "creators"],
  ["meta_ads"],
  ["google_ads"],
  ["ai_answers"],
  ["website"],
  ["serp"],
  ["trends"],
  ["ig_hashtag", "prospects"],
];

export const CREATOR_MAX_AGE_DAYS = 30;
export const MAX_CREATORS_PER_RUN = 100;

export interface RefreshOptions {
  sources?: SourceKey[];
  store?: IngestStore;
  /** null = no APIFY_TOKEN: Apify sources are recorded as failed. Default: from env. */
  apify?: ApifyRunner | null;
  /** null = images are not stored (image_path stays empty). Default: Supabase Storage. */
  media?: MediaSaver | null;
  now?: () => Date;
  /** Website scan injection (tests). */
  web?: { fetcher?: Fetcher; assertUrl?: UrlGuard; clock?: () => number };
  concurrency?: number;
  mediaConcurrency?: number;
  maxCreators?: number;
  maxProspects?: number;
  creatorMaxAgeDays?: number;
  log?: (msg: string) => void;
}

export interface SourceResult {
  source: SourceKey;
  status: "succeeded" | "failed" | "skipped";
  items: number;
  cost_usd: number | null;
  error: string | null;
  run_id: string | null;
  apify_run_id: string | null;
  images?: { saved: number; failed: number };
}

export interface RefreshResult {
  slug: string;
  client_id: string | null;
  captured_at: string;
  ok: boolean;
  error: string | null;
  sources: SourceResult[];
  cost_usd: number;
}

// ---------------------------------------------------------------------------

/** Rows map 1:1 onto table columns (kept as a hook for future schema drift). */
function toDbRow(_table: string, row: object): object {
  return row;
}

export async function refreshClient(slug: string, opts: RefreshOptions = {}): Promise<RefreshResult> {
  const now = opts.now ?? (() => new Date());
  const capturedAt = now().toISOString();
  const log = opts.log ?? ((m: string) => console.log(`[ingest] ${m}`));
  const base: RefreshResult = { slug, client_id: null, captured_at: capturedAt, ok: false, error: null, sources: [], cost_usd: 0 };

  let deps: ResolvedDeps;
  try {
    deps = await resolveDeps(opts);
  } catch (e) {
    return { ...base, error: errMsg(e) };
  }
  const { store, apify, media } = deps;

  let found: Awaited<ReturnType<IngestStore["getClientWithBrands"]>>;
  try {
    found = await store.getClientWithBrands(slug);
  } catch (e) {
    return { ...base, error: `load client: ${errMsg(e)}` };
  }
  if (!found) return { ...base, error: `client ${slug} not found` };
  const { client, brands } = found;
  const wanted = new Set(opts.sources?.length ? opts.sources : ALL_SOURCES);
  const ctx: IngestContext = { client, brands, capturedAt, followersByBrand: {} };
  let taggedThisRun: TaggedPostRow[] | null = null;
  const results: SourceResult[] = [];

  const result = (source: SourceKey, r: Partial<SourceResult>): SourceResult => ({
    source,
    status: "skipped",
    items: 0,
    cost_usd: null,
    error: null,
    run_id: null,
    apify_run_id: null,
    ...r,
  });

  async function finish(runId: string, r: RunResult) {
    try {
      await store.finishRun(runId, r);
    } catch (e) {
      log(`${slug}: could not record run ${runId}: ${errMsg(e)}`);
    }
  }

  async function saveMedia(source: SourceKey, refs: MediaRef[]) {
    if (!refs.length || !media) return { saved: 0, failed: 0 };
    let saved = 0;
    let failed = 0;
    await mapLimit(refs, opts.mediaConcurrency ?? 6, async (ref) => {
      try {
        const req = { client: client.slug, source, id: ref.id, url: ref.url };
        if (media.saveHashed && ref.field === "image_path") {
          // The hash lets insights fold repeats of one creative (catalogue ads share an image).
          const { url, hash } = await media.saveHashed(req);
          ref.row[ref.field] = url;
          ref.row.image_hash = hash;
        } else {
          ref.row[ref.field] = await media.save(req);
        }
        saved++;
      } catch (e) {
        failed++;
        log(`${slug}/${source}: image ${ref.id}: ${errMsg(e)}`);
      }
    });
    return { saved, failed };
  }

  /** One Apify-backed source: run -> normalise -> images -> upsert -> record. */
  async function runActorSource<T extends object>(
    src: ActorSource<T>,
    input: Record<string, unknown> | null,
    after?: (rows: T[]) => void,
  ): Promise<SourceResult> {
    if (!input) return result(src.source, { error: "nothing to scrape for this client" });
    let run: { id: string };
    try {
      run = await store.startRun(client.id, src.source, null);
    } catch (e) {
      return result(src.source, { status: "failed", error: `start run: ${errMsg(e)}` });
    }
    if (!apify) {
      const error = "APIFY_TOKEN is not set";
      await finish(run.id, { status: "failed", error });
      return result(src.source, { status: "failed", error, run_id: run.id });
    }
    let apifyRunId: string | null = null;
    let cost: number | null = null;
    try {
      const out = await apify.runActor(src.actorId, input, {
        timeoutSecs: src.timeoutSecs,
        memoryMbytes: src.memoryMbytes,
        ...(src.maxItems ? { maxItems: src.maxItems } : {}),
        ...(src.maxTotalChargeUsd ? { maxTotalChargeUsd: src.maxTotalChargeUsd } : {}),
      });
      apifyRunId = out.runId;
      cost = out.costUsd;
      const { rows, media: refs, extra } = src.normalise(out.items, ctx);
      const images = await saveMedia(src.source, refs);
      if (rows.length && src.table) await store.upsertRows(src.table, rows.map((r) => toDbRow(src.table, r)), src.onConflict);
      for (const x of extra ?? []) if (x.rows.length) await store.upsertRows(x.table, x.rows.map((r) => toDbRow(x.table, r)), x.onConflict);
      after?.(rows);
      const note = images.failed ? `${images.failed} of ${refs.length} images not saved` : null;
      await finish(run.id, { status: "succeeded", items: rows.length, cost_usd: cost, error: note, apify_run_id: apifyRunId });
      log(`${slug}/${src.source}: ${rows.length} rows from ${out.items.length} items${cost != null ? `, $${cost.toFixed(3)}` : ""}`);
      return result(src.source, {
        status: "succeeded",
        items: rows.length,
        cost_usd: cost,
        error: note,
        run_id: run.id,
        apify_run_id: apifyRunId,
        images: refs.length ? images : undefined,
      });
    } catch (e) {
      if (e instanceof ApifyError && e.runId) apifyRunId = e.runId;
      const error = errMsg(e);
      await finish(run.id, { status: "failed", error, cost_usd: cost, apify_run_id: apifyRunId });
      log(`${slug}/${src.source} failed: ${error}`);
      return result(src.source, { status: "failed", error, run_id: run.id, apify_run_id: apifyRunId, cost_usd: cost });
    }
  }

  async function runWebsite(): Promise<SourceResult> {
    const targets = brands.filter((b) => b.website || b.domain);
    if (!targets.length) return result("website", { error: "no brand websites" });
    let run: { id: string };
    try {
      run = await store.startRun(client.id, "website", null);
    } catch (e) {
      return result("website", { status: "failed", error: `start run: ${errMsg(e)}` });
    }
    const rows: WebSnapshotRow[] = [];
    const errors: string[] = [];
    await mapLimit(targets, 3, async (b) => {
      try {
        const row = await scanWebsite(b, { ...opts.web, capturedAt });
        if (row) rows.push(row);
      } catch (e) {
        errors.push(`${b.name}: ${errMsg(e)}`);
      }
    });
    try {
      if (rows.length) await store.upsertRows("web_snapshots", rows.map((r) => toDbRow("web_snapshots", r)), "brand_id,captured_at");
    } catch (e) {
      errors.push(`upsert: ${errMsg(e)}`);
      rows.length = 0;
    }
    const status = rows.length ? "succeeded" : "failed";
    const error = errors.length ? errors.join("; ").slice(0, 2000) : null;
    await finish(run.id, { status, items: rows.length, cost_usd: 0, error });
    return result("website", { status, items: rows.length, cost_usd: 0, error, run_id: run.id });
  }

  async function creatorUsernames(): Promise<string[]> {
    const own = new Set(brands.map((b) => normHandle(b.ig_handle)).filter(Boolean));
    let owners: string[];
    if (taggedThisRun) owners = taggedThisRun.map((t) => t.owner_username);
    else owners = store.getTaggedOwners ? await store.getTaggedOwners(brands.map((b) => b.id)) : [];
    // Most-tagging creators first.
    const freq = new Map<string, number>();
    for (const o of owners.map(normHandle).filter((o) => o && !own.has(o))) freq.set(o, (freq.get(o) ?? 0) + 1);
    let names = [...freq.keys()].sort((a, b) => freq.get(b)! - freq.get(a)! || a.localeCompare(b));
    if (store.getCreatorsUpdatedAt && names.length) {
      const updated = await store.getCreatorsUpdatedAt(names);
      const lower = Object.fromEntries(Object.entries(updated).map(([k, v]) => [k.toLowerCase(), v]));
      const cutoff = now().getTime() - (opts.creatorMaxAgeDays ?? CREATOR_MAX_AGE_DAYS) * 86_400_000;
      names = names.filter((n) => {
        const t = Date.parse(str(lower[n]));
        return !Number.isFinite(t) || t < cutoff;
      });
    }
    return names.slice(0, opts.maxCreators ?? MAX_CREATORS_PER_RUN);
  }

  /** Owners of this run's hashtag reels that are not tracked brands, stored creators or tagged-post owners. */
  async function prospectNames(hits: HashtagHit[]): Promise<string[]> {
    const exclude = new Set(brands.map((b) => normHandle(b.ig_handle)).filter(Boolean));
    const tagged = taggedThisRun
      ? (taggedThisRun as TaggedPostRow[]).map((t) => t.owner_username)
      : store.getTaggedOwners
        ? await store.getTaggedOwners(brands.map((b) => b.id))
        : [];
    for (const o of tagged) exclude.add(normHandle(o));
    const owners = [...new Set(hits.map((h) => h.owner))].filter((o) => o && !exclude.has(o));
    if (store.getCreatorsUpdatedAt && owners.length) {
      for (const u of Object.keys(await store.getCreatorsUpdatedAt(owners))) exclude.add(normHandle(u));
    }
    return prospectUsernames(hits, exclude, opts.maxProspects ?? MAX_PROSPECTS_PER_RUN);
  }

  async function runSource(source: SourceKey): Promise<SourceResult> {
    try {
      switch (source) {
        case "website":
          return await runWebsite();
        case "creators": {
          const names = await creatorUsernames();
          if (!names.length) return result("creators", { error: "no creators due for refresh" });
          return await runActorSource<CreatorRow>(ACTOR_SOURCES.creators as ActorSource<CreatorRow>, creatorsInput(names));
        }
        case "ig_posts": {
          if (!wanted.has("ig_profiles") && store.getLatestFollowers) {
            ctx.followersByBrand = { ...(await store.getLatestFollowers(brands.map((b) => b.id))), ...ctx.followersByBrand };
          }
          const src = ACTOR_SOURCES.ig_posts;
          return await runActorSource(src, src.buildInput(client, brands));
        }
        case "ig_profiles": {
          const src = ACTOR_SOURCES.ig_profiles;
          return await runActorSource(src, src.buildInput(client, brands), (rows) => {
            for (const r of rows as { brand_id: string; followers: number }[]) ctx.followersByBrand![r.brand_id] = r.followers;
          });
        }
        case "ig_hashtag": {
          const src = ACTOR_SOURCES.ig_hashtag;
          return await runActorSource(src, src.buildInput(client, brands), (rows) => {
            ctx.hashtagHits = rows as HashtagHit[];
          });
        }
        case "prospects": {
          if (!ctx.hashtagHits) return result("prospects", { error: "needs ig_hashtag in the same refresh" });
          const names = await prospectNames(ctx.hashtagHits);
          if (!names.length) return result("prospects", { error: "no new creators in the hashtag reels" });
          return await runActorSource(ACTOR_SOURCES.prospects, { usernames: names });
        }
        case "ig_tagged": {
          const src = ACTOR_SOURCES.ig_tagged;
          return await runActorSource(src, src.buildInput(client, brands), (rows) => {
            taggedThisRun = rows as TaggedPostRow[];
          });
        }
        default: {
          const src = ACTOR_SOURCES[source];
          if (!src) return result(source, { status: "failed", error: `unknown source ${source}` });
          return await runActorSource(src, src.buildInput(client, brands));
        }
      }
    } catch (e) {
      return result(source, { status: "failed", error: errMsg(e) });
    }
  }

  const chains = CHAINS.map((c) => c.filter((s) => wanted.has(s))).filter((c) => c.length);
  await mapLimit(chains, opts.concurrency ?? 3, async (chain) => {
    for (const s of chain) results.push(await runSource(s));
  });
  results.sort((a, b) => ALL_SOURCES.indexOf(a.source) - ALL_SOURCES.indexOf(b.source));
  return {
    ...base,
    client_id: client.id,
    ok: results.every((r) => r.status !== "failed"),
    sources: results,
    cost_usd: Math.round(results.reduce((s, r) => s + (r.cost_usd ?? 0), 0) * 10_000) / 10_000,
  };
}

// ---------------------------------------------------------------------------
// all clients (cron)
// ---------------------------------------------------------------------------

export interface RefreshAllResult {
  clients: RefreshResult[];
  /** Active clients not started because the time budget ran out. */
  skipped: string[];
  error: string | null;
}

/** Refresh every active client, one after the other, until `budgetMs` is spent. */
export async function refreshAllClients(opts: RefreshOptions & { budgetMs?: number; clock?: () => number } = {}): Promise<RefreshAllResult> {
  const clock = opts.clock ?? Date.now;
  const start = clock();
  let deps: ResolvedDeps;
  try {
    deps = await resolveDeps(opts);
  } catch (e) {
    return { clients: [], skipped: [], error: errMsg(e) };
  }
  if (!deps.store.listClients) return { clients: [], skipped: [], error: "store cannot list clients" };
  let slugs: string[];
  try {
    slugs = (await deps.store.listClients()).filter((c) => c.active).map((c) => c.slug);
  } catch (e) {
    return { clients: [], skipped: [], error: `list clients: ${errMsg(e)}` };
  }
  const out: RefreshResult[] = [];
  const skipped: string[] = [];
  for (const slug of slugs) {
    if (opts.budgetMs != null && clock() - start > opts.budgetMs) {
      skipped.push(slug);
      continue;
    }
    out.push(await refreshClient(slug, { ...opts, ...deps }));
  }
  return { clients: out, skipped, error: null };
}

// ---------------------------------------------------------------------------
// default dependencies (Supabase + env)
// ---------------------------------------------------------------------------

interface ResolvedDeps {
  store: IngestStore;
  apify: ApifyRunner | null;
  media: MediaSaver | null;
}

async function resolveDeps(opts: RefreshOptions): Promise<ResolvedDeps> {
  let db: SupabaseClient | null = null;
  const needDb = !opts.store || opts.media === undefined;
  if (needDb) {
    const { getServerSupabase } = await import("@/lib/server/supabase");
    db = getServerSupabase();
  }
  const store = opts.store ?? (db ? await supabaseIngestStore(db) : null);
  if (!store) throw new Error("Supabase is not configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)");
  const apify = opts.apify === undefined ? apifyFromEnv() : opts.apify;
  const media = opts.media === undefined ? (db ? createMediaSaver({ storage: supabaseMediaStorage(db) }) : null) : opts.media;
  return { store, apify, media };
}

/** IngestStore over the Supabase store (runs, upserts) plus a few direct reads. */
export async function supabaseIngestStore(db: SupabaseClient): Promise<IngestStore> {
  const { createSupabaseStore, mapBrand } = await import("@/lib/data/supabase-store");
  const s = createSupabaseStore(db);
  const chunk = <T,>(xs: T[], n = 150) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
  return {
    async getClientWithBrands(slug) {
      const client = await s.getClientBySlug(slug);
      if (!client) return null;
      const { data, error } = await db.from("brands").select("*").eq("client_id", client.id).order("sort", { ascending: true });
      if (error) throw new Error(`load brands: ${error.message}`);
      return { client, brands: (data ?? []).map((r) => mapBrand(r)) };
    },
    upsertRows: (t, rows, c) => s.upsertRows(t, rows, c),
    startRun: (clientId, source, apifyRunId) => s.startRun(clientId, source, apifyRunId ?? null),
    finishRun: (id, r) => s.finishRun(id, r),
    listClients: () => s.listClients(),
    async getCreatorsUpdatedAt(usernames) {
      const out: Record<string, string> = {};
      for (const part of chunk(usernames)) {
        const { data, error } = await db.from("creators").select("username,updated_at").in("username", part);
        if (error) throw new Error(`load creators: ${error.message}`);
        for (const r of data ?? []) out[str(r.username)] = str(r.updated_at);
      }
      return out;
    },
    async getLatestFollowers(brandIds) {
      const out: Record<string, number> = {};
      for (const id of brandIds) {
        const { data } = await db
          .from("ig_profile_snapshots")
          .select("followers")
          .eq("brand_id", id)
          .order("captured_at", { ascending: false })
          .limit(1);
        if (data?.[0]) out[id] = Number(data[0].followers) || 0;
      }
      return out;
    },
    async getTaggedOwners(brandIds) {
      const out: string[] = [];
      for (const part of chunk(brandIds)) {
        const { data, error } = await db.from("tagged_posts").select("owner_username").in("brand_id", part).limit(5000);
        if (error) throw new Error(`load tagged owners: ${error.message}`);
        for (const r of data ?? []) out.push(str(r.owner_username));
      }
      return out;
    },
  };
}
