/**
 * Backfills `image_hash` (SHA-1 hex of the image bytes) on a demo dataset's
 * creative rows by hashing the files served under public/. Live ingest writes
 * the hash when it stores the image (lib/ingest/media.ts); the demo store has
 * no ingest, so build-demo-refresh.ts calls this before it writes. Run alone to
 * backfill a served dataset in place:
 *
 *   npx tsx scripts/image-hash.ts [slug]
 *
 * The frozen golden fixture is never touched.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spliceKey } from "./dataset-file";

/** The dataset keys whose rows carry a creative image. */
export const HASHED_KEYS = ["metaAds", "googleAdCreatives", "igPosts", "igWeekPosts"] as const;

type HashRow = { image_path?: string | null; image_hash?: string | null };

/** Sets image_hash on every row whose image_path is a file under `pub`; rows without a file get null. */
export function withImageHashes<T extends HashRow>(rows: T[], pub: string): T[] {
  const cache = new Map<string, string | null>();
  const hashOf = (p: string): string | null => {
    if (cache.has(p)) return cache.get(p)!;
    const f = path.join(pub, p);
    const h = p.startsWith("/") && existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex") : null;
    cache.set(p, h);
    return h;
  };
  return rows.map((r) => ({ ...r, image_hash: r.image_path ? hashOf(r.image_path) : null }));
}

function main() {
  const slug = process.argv[2] ?? "yogabar";
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  if (file.includes("fixture")) throw new Error("the golden fixture is frozen");
  let text = readFileSync(file, "utf8");
  const ds = JSON.parse(text) as Record<string, HashRow[] | undefined>;
  const pub = path.join(root, "public");
  for (const k of HASHED_KEYS) {
    const rows = ds[k];
    if (!Array.isArray(rows) || !rows.length) continue;
    const next = withImageHashes(rows, pub);
    text = spliceKey(text, k, next);
    console.log(`${slug}: ${k} ${next.filter((r) => r.image_hash).length} of ${next.length} rows hashed`);
  }
  JSON.parse(text);
  writeFileSync(file, text);
}

if (process.argv[1] && /image-hash\.ts$/.test(process.argv[1])) main();
