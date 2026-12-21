import { handleCronRequest } from "@/lib/ingest/cron";

/**
 * GET /api/cron/refresh: weekly refresh of every active client (Vercel Cron,
 * see vercel.json). Requires `Authorization: Bearer $CRON_SECRET`; bills Apify.
 */
export const maxDuration = 300;

export async function GET(req: Request) {
  return handleCronRequest(req);
}
