import { checkPasscode } from "@/lib/auth";
import { config, has } from "@/lib/config";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Text -> speech with ElevenLabs. If voice is not configured or fails, the browser falls back to its built-in voice.
export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  if (!has.voice()) return Response.json({ error: "ElevenLabs set nahi hai (phone ki voice use hogi)." }, { status: 501 });
  const body = await req.json().catch(() => ({}));
  const text = String(body.text || "").slice(0, 600).trim();
  if (!text) return Response.json({ error: "empty" }, { status: 400 });

  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.elevenVoice)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": config.elevenKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: config.elevenModel, voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.2, speed: 1.05 } }),
  });
  if (!r.ok || !r.body) {
    const detail = await r.text().catch(() => "");
    return Response.json({ error: `ElevenLabs ${r.status}: ${detail.slice(0, 200)}` }, { status: 502 });
  }
  return new Response(r.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
