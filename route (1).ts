import { checkPasscode } from "@/lib/auth";
import { has } from "@/lib/config";
import { think } from "@/lib/brain";
import { geminiError, type Turn } from "@/lib/gemini";
import { wantsMarket } from "@/lib/market";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  if (!has.gemini()) return Response.json({ error: "GEMINI_API_KEY set nahi hai." }, { status: 500 });

  const body = await req.json().catch(() => ({}));
  const message = String(body.message || "").slice(0, 2000).trim();
  if (!message) return Response.json({ error: "Kuch bolo ya likho." }, { status: 400 });
  const history: Turn[] = Array.isArray(body.history)
    ? body.history.filter((t: Turn) => t && (t.role === "user" || t.role === "model") && typeof t.text === "string").slice(-10)
    : [];
  const memory: string[] = Array.isArray(body.memory) ? body.memory.map(String).slice(0, 50) : [];

  try {
    return Response.json(await think(message, history, memory, { market: wantsMarket(message) }));
  } catch (e) {
    return Response.json({ error: geminiError(e) }, { status: 502 });
  }
}
