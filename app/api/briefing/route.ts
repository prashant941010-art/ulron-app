import { checkPasscode } from "@/lib/auth";
import { has } from "@/lib/config";
import { think } from "@/lib/brain";
import { geminiError } from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Morning briefing: today's meetings + YouTube stats + market headlines in one spoken answer.
export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  if (!has.gemini()) return Response.json({ error: "GEMINI_API_KEY set nahi hai." }, { status: 500 });
  const body = await req.json().catch(() => ({}));
  const memory: string[] = Array.isArray(body.memory) ? body.memory.map(String).slice(0, 50) : [];
  const ask = "Mujhe aaj ki morning briefing do: 'Good morning' se shuru karo, aaj (aur kal subah) ki meetings, YouTube channel ka quick update (subscribers aur latest video ke views), aur market news ka 1-line summary. Max 90 words.";
  try {
    return Response.json(await think(ask, [], memory, { market: true }));
  } catch (e) {
    return Response.json({ error: geminiError(e) }, { status: 502 });
  }
}
