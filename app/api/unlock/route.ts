import { checkPasscode } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Gate screen: only checks the passcode (uses no API quota).
export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  return Response.json({ ok: true });
}
