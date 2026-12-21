import { ADMIN_COOKIE, serializeCookie } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** POST /api/admin/logout: clears the session cookie. No body. */
export async function POST(req: Request) {
  const secure = process.env.NODE_ENV === "production" || new URL(req.url).protocol === "https:";
  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": serializeCookie(ADMIN_COOKIE, "", { maxAge: 0, secure }), "Cache-Control": "no-store" } },
  );
}
