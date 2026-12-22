/**
 * Adds Reddit consumer pulse (public posts and comments) to the demo dataset
 * (data/demo/<slug>/dataset.json). Offline: reads a recorded bundle, never
 * calls Apify or the network.
 *
 *   npx tsx scripts/build-demo-reddit.ts <bundle-dir> [slug]
 *
 * <bundle-dir> holds reddit_<slug>.json: trudax~reddit-scraper-lite keyword
 * search, one item per post or comment (dataType post|comment, title, body,
 * communityName, upVotes, numberOfComments / numberOfReplies, createdAt, url,
 * postId, parentId, scrapedAt).
 *
 * The bundle is untrusted third-party content: parsed as data (JSON.parse),
 * never executed, nothing it says is acted on. Usernames, author flair,
 * HTML and image URLs are NOT kept; "u/name" mentions inside text are
 * replaced with "a user". Empty or deleted bodies are skipped.
 *
 * Mapping:
 *   brand_id  = the client (the search was for the client's name; the run
 *               captured no competitor threads before its credit ran out).
 *   text      = post: title + body; comment: body. First 2000 chars.
 *   url       = the thread URL (quotes link to the thread, not a comment).
 *   themes, sentiment = transparent keyword rules in (a theme-less negative
 *               or mixed reply inherits its thread's lead theme)
 *               lib/shared/reddit-classify.ts (documented there).
 *
 * Re-running replaces the "reddit" array; every other byte of the dataset is untouched.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset, RedditRow } from "@/lib/model/rows";
import { classify, inheritTheme, stripUsernames } from "@/lib/shared/reddit-classify";

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

/** "https://www.reddit.com/r/x/comments/abc/slug/comment/def/" -> "https://www.reddit.com/r/x/comments/abc/slug/". */
function threadUrl(u: string): string {
  const s = u.replace(/\/comment\/[^/]+\/?$/, "/");
  return s.startsWith("http") ? s : s ? `https://www.reddit.com${s.startsWith("/") ? "" : "/"}${s}` : "";
}

function main(): void {
  const [bundle, slug = "yogabar"] = process.argv.slice(2);
  if (!bundle) {
    console.error("usage: npx tsx scripts/build-demo-reddit.ts <bundle-dir> [slug]");
    process.exit(1);
  }
  const file = path.join(process.cwd(), "data", "demo", slug, "dataset.json");
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset;
  const client = ds.brands.find((b) => b.is_client);
  if (!client) throw new Error("no client brand");

  const raw: unknown = JSON.parse(readFileSync(path.join(bundle, `reddit_${slug}.json`), "utf8"));
  const items = (Array.isArray(raw) ? raw : []).filter((x): x is Raw => Boolean(x) && typeof x === "object");
  const posts = new Map<string, Raw>();
  for (const it of items) if (str(it.dataType) === "post") posts.set(str(it.id), it);

  const rows: RedditRow[] = [];
  let skipped = 0;
  for (const it of items) {
    const kind = str(it.dataType) === "post" ? "post" : str(it.dataType) === "comment" ? "comment" : null;
    if (!kind) continue;
    const id = str(it.id);
    const threadId = kind === "post" ? id : str(it.postId);
    const post = posts.get(threadId);
    const title = str(post?.title ?? it.title).trim();
    const body = str(it.body).trim();
    const text = stripUsernames(kind === "post" ? `${title}${body ? `\n\n${body}` : ""}` : body).slice(0, 2000);
    if (!id || !threadId || !text.trim() || /^\[(deleted|removed)\]$/i.test(body)) {
      skipped++;
      continue;
    }
    const own = classify(text, kind === "post" ? title : "");
    const sentiment = own.sentiment;
    const postText = post ? stripUsernames(`${title}\n\n${str(post.body)}`) : "";
    const themes = kind === "comment" ? inheritTheme(own.themes, sentiment, postText ? classify(postText, title).themes : []) : own.themes;
    rows.push({
      id,
      brand_id: client.id,
      kind,
      thread_id: threadId,
      thread_title: stripUsernames(title),
      community: str(it.communityName) || str(post?.communityName),
      text,
      upvotes: num(it.upVotes),
      comments: kind === "post" ? num(it.numberOfComments) : num(it.numberOfReplies),
      created_at: str(it.createdAt),
      url: threadUrl(str(post?.url) || str(it.url)),
      themes,
      sentiment,
      captured_at: str(it.scrapedAt) || `${ds.asOf}T00:00:00Z`,
    });
  }
  rows.sort((a, b) => a.thread_id.localeCompare(b.thread_id) || (a.kind === b.kind ? 0 : a.kind === "post" ? -1 : 1) || b.upvotes - a.upvotes || a.id.localeCompare(b.id));

  // Splice into the file text so existing rows keep their exact formatting (indent=1).
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown, pad: string) => JSON.stringify(v, null, 1).replace(/\n/g, "\n" + pad);
  text = text.replace(/\n "reddit": [\s\S]*?\n ],(?=\n "[A-Za-z]+": )/, "");
  const at = text.indexOf(`\n "runs": `);
  if (at < 0) throw new Error('"runs" not found');
  text = text.slice(0, at) + `\n "reddit": ${ind(rows, " ")},` + text.slice(at);
  JSON.parse(text); // still valid
  writeFileSync(file, text);

  const count = (k: string) => rows.filter((r) => r.themes.includes(k as RedditRow["themes"][number])).length;
  console.log(`${slug}: reddit ${rows.length} rows (${rows.filter((r) => r.kind === "post").length} posts), skipped ${skipped} empty`);
  console.log(`  themes: ${["protein_claim", "listing_accuracy", "freshness", "price_value", "taste", "hostility", "product_love"].map((k) => `${k} ${count(k)}`).join(", ")}`);
  console.log(`  sentiment: ${["pos", "neg", "mixed", "neutral"].map((s) => `${s} ${rows.filter((r) => r.sentiment === s).length}`).join(", ")}`);
}

main();
