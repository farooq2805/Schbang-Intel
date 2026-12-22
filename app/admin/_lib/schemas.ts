import { z } from "zod";
import type { ClientNotes } from "@/lib/model/notes";
import type { SourceKey } from "@/lib/model/rows";

/** zod schemas for every admin route body. Safe to import from client components. */

export const SOURCES = [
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
] as const satisfies readonly SourceKey[];

export const SOURCE_LABELS: Record<SourceKey, string> = {
  ig_profiles: "Instagram profiles",
  ig_posts: "Instagram posts",
  meta_ads: "Meta ads",
  google_ads: "Google ads",
  ai_answers: "AI answers",
  ig_tagged: "Tagged posts",
  creators: "Creators",
  website: "Website",
  serp: "Google search (SEO)",
  trends: "Google Trends",
  ig_hashtag: "Hashtag reels",
  prospects: "Good-fit creators",
};

export const ENGINES = ["chatgpt", "perplexity", "gemini"] as const;
export const MAX_COMPETITORS = 6;

export const SlugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "Lowercase letters, digits and hyphens; must start with a letter or digit.");

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB colour.");
const optHex = z.union([hex, z.literal("")]).optional();
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const LoginSchema = z.object({ password: z.string().min(1).max(512) });

export const BrandFormSchema = z.object({
  id: z.string().max(64).optional(),
  name: z.string().trim().min(1, "Name is required").max(120),
  short: z.string().trim().min(1, "Short name is required").max(60),
  ig_handle: optText(60).transform((v) => (v ? v.replace(/^@/, "") : null)),
  website: z
    .union([z.string().trim().url("Website must be a full URL").max(300), z.literal("")])
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  domain: optText(200).transform((v) => (v ? v.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") : null)),
  meta_page_name: optText(200),
  aliases: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
});
export type BrandForm = z.input<typeof BrandFormSchema>;

export const ClientFormSchema = z.object({
  /** Slug of the client being edited (absent for a new client). Renames are not supported. */
  originalSlug: SlugSchema.optional(),
  name: z.string().trim().min(1, "Name is required").max(120),
  slug: SlugSchema,
  country: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, "Two-letter country code, e.g. IN"),
  category: optText(80),
  active: z.boolean().default(true),
  colors: z.object({ primary: hex, accent: hex, tint: optHex, border: optHex }),
  ai_questions: z.array(z.string().trim().min(3).max(300)).max(30),
  ai_engines: z.array(z.enum(ENGINES)).min(1, "Pick at least one engine"),
  client: BrandFormSchema,
  competitors: z.array(BrandFormSchema).max(MAX_COMPETITORS, `At most ${MAX_COMPETITORS} competitors`),
});
export type ClientForm = z.input<typeof ClientFormSchema>;

export const RefreshSchema = z.object({
  slug: SlugSchema,
  sources: z.array(z.enum(SOURCES)).min(1).optional(),
});

export const TokenSchema = z.object({ slug: SlugSchema });

// ---------------------------------------------------------------------------
// ClientNotes (lib/model/notes.ts)
// ---------------------------------------------------------------------------

const s = (max = 2000) => z.string().max(max);
const tone3 = z.enum(["good", "bad", "neutral"]);
const tone3w = z.enum(["good", "bad", "warn"]);

export const NotesSchema = z.object({
  headline: z.object({ badge: s(120), title: s(300), accent: s(300), body: s(3000) }),
  winning: z.array(z.object({ v: s(60), t: s(500) })).max(12),
  losing: z.array(z.object({ v: s(60), t: s(500) })).max(12),
  positioning: z.record(z.string(), s(500)),
  profiles: z.record(z.string(), z.object({ better: s(), borrow: s(), weak: s(), watch: s() })),
  finance: z.array(z.object({ l: s(120), v: s(60), s: s(300), tone: tone3 })).max(20),
  webInsights: z.array(z.object({ h: s(200), p: s(), tone: tone3w })).max(20),
  socialInsights: z.array(z.object({ h: s(200), p: s(), tone: tone3w })).max(20).optional(),
  plan: z
    .array(
      z.object({
        area: s(120),
        color: s(20),
        evidence: s(),
        move: s(),
        kpi: s(300),
        target: s(300),
        service: s(200),
      }),
    )
    .max(30),
  roadmap: z.array(z.object({ days: s(40), title: s(200), items: z.array(s(500)).max(20) })).max(10),
  aiFixes: z.record(z.string(), s()),
  sources: s(3000),
}) satisfies z.ZodType<ClientNotes>;

export const NotesBodySchema = z.object({ slug: SlugSchema, notes: NotesSchema });

/** Readable one-line summary of a zod error. */
export function zodMessage(e: z.ZodError): string {
  return e.issues
    .slice(0, 5)
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}
