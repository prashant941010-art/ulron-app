import { timingSafeEqual } from "node:crypto";
import { config } from "./config";

/** Returns an error Response if the request does not carry the right passcode, else null. */
export function checkPasscode(req: Request): Response | null {
  if (!config.passcode) {
    return Response.json({ error: "Server pe ULTRON_PASSCODE set nahi hai. Vercel → Settings → Environment Variables mein add karo, phir Redeploy." }, { status: 500 });
  }
  const got = Buffer.from(req.headers.get("x-ultron-passcode") || "");
  const want = Buffer.from(config.passcode);
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    return Response.json({ error: "Galat passcode." }, { status: 401 });
  }
  return null;
}
