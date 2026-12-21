/**
 * Creatives: every Instagram post, Meta ad and Google display ad the client
 * page can show as a card (Creatives screen, detail modal, social screen).
 * Port of gen/app.py ("creatives") plus the per-post enrichment of
 * gen/enrich.py (plays, theme, comments, metrics, watchLabel...).
 * Pure: no I/O, no Date.now() (ages use dataset.asOf).
 */
import type { BrandRow, Dataset, GoogleAdRow, IgPostRow, MetaAdRow } from "@/lib/model/rows";
import type { Dashboard, Item, Metric } from "@/lib/model/dashboard";
import { commas, dayMon, dayMonYear, daysBetween, kfmt } from "./format";

// ---------------------------------------------------------------- Python string semantics

/** Python str.isspace() characters (str.strip() / str.split() with no argument). */
const PY_WS = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const STRIP_RE = new RegExp(`^[${PY_WS}]+|[${PY_WS}]+$`, "g");
const SPLIT_RE = new RegExp(`[${PY_WS}]+`);

/** Python str.strip(). */
export function pyStrip(s: string): string {
  return s.replace(STRIP_RE, "");
}

/** Python str.split() (no separator): whitespace tokens, no empties. */
export function pySplit(s: string): string[] {
  return s.split(SPLIT_RE).filter(Boolean);
}

/** Python s[:n] (counts code points, not UTF-16 units). */
export function pySlice(s: string, n: number): string {
  const cps = Array.from(s);
  return cps.length <= n ? s : cps.slice(0, n).join("");
}

/** Python str.title(). */
function pyTitle(s: string): string {
  return s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/** Python str() of a float: always shows a decimal ("3.7", "4.0"). */
export function pyFloatStr(v: number): string {
  return Number.isInteger(v) ? v.toFixed(1) : String(v);
}

/**
 * Python f"{v:.{dp}f}". Unlike format.ts `pyFixed`, rounds the exact binary
 * value (as Python does): 0.155 is 0.15499999... so it gives "0.15".
 * Number.prototype.toFixed is exact too, except that exact ties go up; Python
 * sends them to even.
 */
export function pyFmt(v: number, dp: number): string {
  if (!Number.isFinite(v)) return String(v);
  const long = Math.abs(v).toFixed(Math.min(100, dp + 60)); // exact decimal expansion of the double
  const tail = long.slice(long.length - 60);
  if (/^50*$/.test(tail)) {
    const m = 10 ** dp;
    const f = Math.floor(Math.abs(v) * m);
    return (Math.sign(v) * ((f % 2 === 0 ? f : f + 1) / m)).toFixed(dp);
  }
  return v.toFixed(dp);
}

/** Python f"{v:,.0f}". */
export function commas0(v: number): string {
  return commas(Number(pyFmt(v, 0)));
}

// ---------------------------------------------------------------- brands

export function brandById(ds: Dataset): Map<string, BrandRow> {
  return new Map(ds.brands.map((b) => [b.id, b]));
}

export function brandsInOrder(ds: Dataset): BrandRow[] {
  return [...ds.brands].sort((a, b) => a.sort - b.sort);
}

// ---------------------------------------------------------------- classifiers (gen/app.py, gen/enrich.py)

const RECIPE_KEYS = ["ingredients", "recipe", "whipped up", "smoothie", "air fryer", "airfryer", "bowl"];

/** Content theme of an Instagram post (enrich.py `theme`). */
export function postTheme(p: Pick<IgPostRow, "caption" | "owner_username">, handle: string | null): string {
  const c = p.caption.toLowerCase();
  const owner = p.owner_username || handle || "";
  if (owner !== (handle ?? "") || c.includes("collab") || p.caption.includes(" × ")) return "Creator / partner collab";
  if (RECIPE_KEYS.some((k) => c.includes(k))) return "Recipe / how-to";
  if (["marathon", "motoverse", "fest", "pit stop", "ahmedabad", "that’s a wrap", "that's a wrap"].some((k) => c.includes(k))) return "Event recap";
  if (["christmas", "santa", "elf", "xmas"].some((k) => c.includes(k))) return "Festive";
  if (["launch", "introducing", "new "].some((k) => c.includes(k))) return "Product launch";
  if (["sled", "athlete", "volleyball", "sport", "gym", "race", "naruto"].some((k) => c.includes(k))) return "Sport & fandom";
  return "Brand / lifestyle";
}

/** The dish or gadget a recipe caption is about, for copy ("air-fryer"); null when none is named. */
const TOPIC_KEYS = ["air fryer", "airfryer", "smoothie", "bowl"];
export function recipeTopic(caption: string): string | null {
  const c = caption.toLowerCase();
  const k = TOPIC_KEYS.find((x) => c.includes(x));
  if (!k) return null;
  return k === "air fryer" || k === "airfryer" ? "air-fryer" : k;
}

const QUESTION_RE = /^(how|which|can|do|is|where|what|kya|kab|plz|please mention)(?![\p{L}\p{N}_])/u;
const COMPLAINT = ["order", "deliver", "refund", "respond", "messages", "worst", "shame", "boycott", "fake", "issue", "not received", "stop ordering", "shitty", "scam", "complain"];
const PRAISE = ["😍", "🔥", "❤", "👏", "🙌", "😋", "🤤", "love", "amazing", "superb", "genius", "brilliant", "best", "nice", "tasty", "yum", "great", "awesome", "wow"];

export type CommentTheme = "Praise" | "Question" | "Complaint" | "Other";

/** Comment classifier (enrich.py `ctheme`); null for an empty comment. */
export function commentTheme(t: string): CommentTheme | null {
  const l = pyStrip(t.toLowerCase());
  if (!l) return null;
  if (COMPLAINT.some((k) => l.includes(k))) return "Complaint";
  if (l.includes("?") || QUESTION_RE.test(l)) return "Question";
  if (PRAISE.some((k) => l.includes(k))) return "Praise";
  return "Other";
}

/** Caption tags for a post (app.py `why_post`). */
export function postTags(p: Pick<IgPostRow, "caption" | "type">): string[] {
  const c = p.caption.toLowerCase();
  const t: string[] = [];
  if (p.type === "Video") t.push("Reel");
  if (p.type === "Sidecar") t.push("Carousel");
  if (p.caption.includes("@") && (p.caption.includes("×") || c.includes(" x ") || c.includes("collab") || c.includes("introducing"))) t.push("Creator collab");
  if (c.includes("ingredients") || c.includes("recipe")) t.push("Recipe");
  if (["marathon", "motoverse", "fest", "pulled up", "ahmedabad", "wrap"].some((k) => c.includes(k))) t.push("On-ground event");
  if (["christmas", "santa", "elf", "diwali", "xmas", "winter"].some((k) => c.includes(k))) t.push("Festive");
  if (c.includes("protein")) t.push("Protein-led");
  if (c.includes("giveaway") || pySplit(c).includes("win")) t.push("Giveaway");
  return t.slice(0, 4);
}

const GRAMS_RE = /\p{Nd}+[\t\n\v\f\r\x1c-\x1f \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]?g(?![\p{L}\p{N}_])/u;

/** Copy tags for a Meta ad (app.py `why_ad`). */
export function adTags(a: Pick<MetaAdRow, "title" | "body">): string[] {
  const t = `${a.title} ${a.body}`.toLowerCase();
  const words = pySplit(t);
  const out: string[] = [];
  if (GRAMS_RE.test(t) || t.includes("protein")) out.push("Protein claim");
  if (t.includes("₹") || words.includes("rs") || t.includes("/-")) out.push("Price-led");
  if ((t.includes("%") && t.includes("off")) || t.includes("code")) out.push("Discount");
  if ((t.includes("new") && (t.includes("launch") || t.includes("introducing"))) || t.includes("introducing")) out.push("New launch");
  if (t.includes("no added sugar") || t.includes("no junk") || t.includes("clean")) out.push("Clean label");
  if (["kya", "isme", "hai ", "matlab"].some((w) => t.includes(w))) out.push("Hinglish");
  if (t.includes("gut") || t.includes("bloat")) out.push("Gut health");
  return out.slice(0, 4);
}

// ---------------------------------------------------------------- formats

const META_FMT: Record<string, string> = { DPA: "Catalogue", DCO: "Dynamic", VIDEO: "Video", IMAGE: "Image", CAROUSEL: "Carousel" };
export function metaFormat(raw: string): string {
  return META_FMT[raw] ?? pyTitle(raw);
}

const COUNTRY: Record<string, string> = { IN: "India", US: "United States", GB: "United Kingdom", AE: "United Arab Emirates", SG: "Singapore", AU: "Australia" };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const IST_MIN = 330;

/** Posting time in IST: "Fri 11 Dec, 3:00 PM", weekday and hour. */
export function istTime(iso: string): { posted: string; dow: string; hour: number } {
  const d = new Date(new Date(iso).getTime() + IST_MIN * 60_000);
  const h = d.getUTCHours();
  const h12 = h % 12 || 12;
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ymd = d.toISOString().slice(0, 10);
  const dow = DOW[d.getUTCDay()];
  return { posted: `${dow} ${dayMon(ymd)}, ${h12}:${mm} ${h < 12 ? "AM" : "PM"}`, dow, hour: h };
}

// ---------------------------------------------------------------- Instagram posts

function igItem(ds: Dataset, p: IgPostRow, i: number, b: BrandRow): Item {
  const prof = ds.igProfiles.find((x) => x.brand_id === b.id);
  const m = prof?.median_eng || 1;
  const eng = p.likes + p.comments;
  const x = eng / m;
  const followers = p.followers_at_capture;
  const er = `${pyFmt((eng / followers) * 100, 2)}%`;
  const kind = ({ Video: "Reel", Sidecar: "Carousel", Image: "Image" } as Record<string, string>)[p.type] ?? p.type;
  const plays = p.plays || 0;
  const hasPlays = Boolean(plays);
  const theme = postTheme(p, b.ig_handle);
  const ownerName = p.owner_username || b.ig_handle || "";
  const owner = `@${ownerName}`;
  const t = p.posted_at ? istTime(p.posted_at) : null;
  const posted = t ? t.posted : p.posted_at.slice(0, 10);
  const cms = p.latest_comments.map((c) => pyStrip(c.text ?? "")).filter(Boolean);
  const picked = cms.filter((c) => commentTheme(c) !== "Other").slice(0, 3);
  const comm = (picked.length ? picked : cms.slice(0, 3)).map((c) => ({ t: pySlice(c, 140) }));
  const vsMed = Number(pyFmt(x, 1));
  const playsLabel = hasPlays ? `${kfmt(plays)} plays` : "";

  const metrics: Metric[] = hasPlays ? [{ l: "Plays", v: kfmt(plays) }] : [{ l: "Slides", v: String(p.child_count) }];
  metrics.push({ l: "Likes", v: commas(p.likes) }, { l: "Comments", v: commas(p.comments) }, { l: "Engagement rate", v: er });
  if (hasPlays) {
    metrics.push(
      { l: "Plays vs followers", v: `${pyFmt((plays / followers) * 100, 0)}%` },
      { l: "Interactions per 1K plays", v: pyFmt((eng / plays) * 1000, 1) },
      { l: "Length", v: `${pyFmt(p.duration_s ?? 0, 0)} sec` },
    );
  }
  metrics.push({ l: "vs brand median", v: `${pyFmt(x, 1)}×` }, { l: "Posted", v: posted }, { l: "Posted by", v: owner });

  return {
    id: `p${i}`,
    src: "ig",
    brand: b.name,
    image: p.image_path,
    logo: b.logo_path ?? "",
    kind,
    kindKey: kind === "Reel" ? "reel" : kind === "Carousel" ? "carousel" : "image",
    title: pySlice(p.caption.split("\n")[0], 90) || "Instagram post",
    text: pySlice(p.caption, 420),
    date: p.posted_at.slice(0, 10),
    dateLabel: dayMon(p.posted_at.slice(0, 10)),
    eng,
    engLabel: hasPlays ? playsLabel : `${commas(eng)} interactions`,
    likes: p.likes,
    comments: p.comments,
    vsMed,
    vsLabel: `${pyFmt(x, 1)}× brand median`,
    top: x >= 1.5,
    er,
    link: p.url,
    linkLabel: "Open on Instagram",
    channel: "Instagram",
    tags: [theme, ...postTags(p).filter((t) => t !== "Creator collab").slice(0, 3)],
    metrics,
    plays,
    hasPlays,
    playsLabel,
    theme,
    owner,
    collab: ownerName !== (b.ig_handle ?? ""),
    posted,
    dow: t ? t.dow : "",
    hour: t ? t.hour : 0,
    hashtags: p.hashtags.slice(0, 6).map((h) => `#${h}`).join(" ") || "None",
    mentions: p.mentions.slice(0, 4).map((h) => `@${h}`).join(" ") || "None",
    audio: hasPlays ? p.music || "Original audio" : "",
    slides: p.child_count,
    comm,
    isIG: true,
    isVideo: hasPlays,
    watchLabel: hasPlays ? "Watch the reel on Instagram" : "View the post on Instagram",
  };
}

// ---------------------------------------------------------------- Meta ads

function metaItem(ds: Dataset, a: MetaAdRow, i: number, b: BrandRow): Item {
  const days = a.start_date ? daysBetween(a.start_date, ds.asOf) : null;
  const fmt = a.display_format ? metaFormat(a.display_format) : "";
  const plats = a.platforms.slice(0, 3).join(", ") + (a.platforms.length > 3 ? "…" : "");
  const item: Item = {
    id: `a${i}`,
    src: "meta",
    brand: b.name,
    image: a.image_path ?? "",
    logo: b.logo_path ?? "",
    kind: fmt || "Ad",
    kindKey: "ad",
    title: pySlice(a.title || a.body.split("\n")[0], 90) || "Meta ad",
    text: pySlice(a.body, 420),
    date: a.start_date ?? "",
    dateLabel: days !== null ? `Live ${days} days` : "",
    eng: days ?? 0,
    engLabel: days !== null ? `${days}d live` : "",
    top: (days ?? 0) >= 90,
    link: a.library_url,
    linkLabel: "View in Meta Ad Library",
    channel: "Meta ads",
    tags: adTags(a),
    metrics: [
      { l: "Format", v: fmt || "-" },
      { l: "Running since", v: a.start_date ? dayMonYear(a.start_date) : "-" },
      { l: "Days live", v: days !== null ? String(days) : "-" },
      { l: "Platforms", v: plats },
      { l: "Call to action", v: a.cta_text || "-" },
    ],
    isIG: false,
    isVideo: false,
    hasPlays: false,
    comm: [],
    watchLabel: "View in Meta Ad Library",
    hashtags: "",
    mentions: "",
    audio: "",
    theme: "",
  };
  if (days !== null) item.days = days;
  return item;
}

// ---------------------------------------------------------------- Google display ads

/** Display creatives shown per brand: the longest-served image ads. */
const GOOGLE_PICK_CLIENT = 8;
const GOOGLE_PICK_COMPETITOR = 4;

/**
 * The prototype picked each brand's longest-served image creatives (brands in
 * display order) and numbered them g0, g1, ...; creatives whose image could
 * not be saved are skipped but keep their number.
 */
export function googlePicks(ds: Dataset): { ad: GoogleAdRow; idx: number; brand: BrandRow }[] {
  const out: { ad: GoogleAdRow; idx: number; brand: BrandRow }[] = [];
  let idx = 0;
  for (const b of brandsInOrder(ds)) {
    const xs = ds.googleAds
      .filter((g) => g.brand_id === b.id && g.format.toUpperCase() === "IMAGE")
      .map((g, k) => ({ g, k }))
      .sort((p, q) => q.g.served_days - p.g.served_days || p.k - q.k)
      .slice(0, b.is_client ? GOOGLE_PICK_CLIENT : GOOGLE_PICK_COMPETITOR);
    for (const { g } of xs) out.push({ ad: g, idx: idx++, brand: b });
  }
  return out;
}

function googleItem(ds: Dataset, g: GoogleAdRow, i: number, b: BrandRow): Item {
  const days = g.served_days || 0;
  const first = g.first_shown.slice(0, 10);
  return {
    id: `g${i}`,
    src: "google",
    brand: b.name,
    image: g.image_path ?? "",
    logo: b.logo_path ?? "",
    kind: "Display",
    kindKey: "gad",
    title: `Google display ad · ${b.name}`,
    text: "",
    date: first,
    dateLabel: `${g.served_days} days served`,
    eng: days,
    engLabel: `${g.served_days}d served`,
    top: days >= 90,
    link: g.library_url,
    linkLabel: "View in Google Ads Transparency",
    channel: "Google ads",
    tags: ["Display", days >= 90 ? "Always-on" : "Burst"],
    metrics: [
      { l: "First shown", v: first },
      { l: "Last shown", v: g.last_shown.slice(0, 10) },
      { l: "Days served", v: String(g.served_days) },
      { l: "Region", v: COUNTRY[ds.client.country] ?? ds.client.country },
    ],
    isIG: false,
    isVideo: false,
    hasPlays: false,
    comm: [],
    watchLabel: "View in Google Ads Transparency",
    hashtags: "",
    mentions: "",
    audio: "",
    theme: "",
  };
}

// ---------------------------------------------------------------- builder

/** All creatives: Instagram posts, then Meta ads with a saved image, then Google display ads with a saved image. */
export function buildItems(ds: Dataset): Item[] {
  const byId = brandById(ds);
  const items: Item[] = [];
  ds.igPosts.forEach((p, i) => {
    const b = byId.get(p.brand_id);
    if (b) items.push(igItem(ds, p, i, b));
  });
  let ai = 0;
  for (const a of ds.metaAds) {
    const b = byId.get(a.brand_id);
    if (!a.image_path || !b) continue;
    items.push(metaItem(ds, a, ai++, b));
  }
  for (const { ad, idx, brand } of googlePicks(ds)) {
    if (ad.image_path) items.push(googleItem(ds, ad, idx, brand));
  }
  return items;
}

export function buildCreatives(ds: Dataset): Pick<Dashboard, "items"> {
  return { items: buildItems(ds) };
}
