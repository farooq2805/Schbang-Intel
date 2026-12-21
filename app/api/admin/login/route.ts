import { handleLogin } from "./login";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handleLogin(req);
}
