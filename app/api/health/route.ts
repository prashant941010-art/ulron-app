import { checkPasscode } from "@/lib/auth";
import { config, has } from "@/lib/config";
import { askJSON, geminiError } from "@/lib/gemini";
import { getYouTubeStats } from "@/lib/youtube";
import { getUpcomingEvents } from "@/lib/calendar";
import { getMarketHeadlines } from "@/lib/market";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Check = { name: string; status: "ok" | "off" | "error"; detail: string };

// "Setup check" button: tests every connection once and reports what to fix.
export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  const checks: Check[] = [];

  // Gemini (required) – uses 1 request of your daily quota
  if (!has.gemini()) checks.push({ name: "Gemini (dimaag)", status: "error", detail: "GEMINI_API_KEY missing" });
  else {
    try {
      const r = await askJSON<{ ok: string }>("Reply with JSON only.", [], 'Return {"ok":"yes"}', { type: "object", properties: { ok: { type: "string" } }, required: ["ok"] });
      checks.push({ name: "Gemini (dimaag)", status: "ok", detail: `model ${config.geminiModel} → ${r.ok}` });
    } catch (e) { checks.push({ name: "Gemini (dimaag)", status: "error", detail: geminiError(e) }); }
  }

  // ElevenLabs (optional) – checks the voice id without spending credits
  if (!has.voice()) checks.push({ name: "ElevenLabs (voice)", status: "off", detail: "Not set – phone ki built-in voice use hogi" });
  else {
    const r = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(config.elevenVoice)}`, { headers: { "xi-api-key": config.elevenKey } });
    const j = await r.json().catch(() => ({}));
    checks.push(r.ok
      ? { name: "ElevenLabs (voice)", status: "ok", detail: `voice "${j.name || config.elevenVoice}" · model ${config.elevenModel}` }
      : { name: "ElevenLabs (voice)", status: "error", detail: `${r.status}: ${(j?.detail?.message || j?.detail?.status || JSON.stringify(j)).toString().slice(0, 160)}` });
  }

  // YouTube (optional)
  if (!has.youtube()) checks.push({ name: "YouTube", status: "off", detail: "YOUTUBE_API_KEY / YOUTUBE_HANDLE not set" });
  else {
    try { const s = await getYouTubeStats(); checks.push({ name: "YouTube", status: "ok", detail: `${s?.title}: ${s?.subscribers} subscribers` }); }
    catch (e) { checks.push({ name: "YouTube", status: "error", detail: String((e as Error).message).slice(0, 160) }); }
  }

  // Calendar (optional)
  if (!has.calendar()) checks.push({ name: "Google Calendar", status: "off", detail: "GOOGLE_CALENDAR_ICS_URL not set" });
  else {
    try { const ev = await getUpcomingEvents(); checks.push({ name: "Google Calendar", status: "ok", detail: `${ev?.length ?? 0} events in the next 3 days` }); }
    catch (e) { checks.push({ name: "Google Calendar", status: "error", detail: String((e as Error).message).slice(0, 160) }); }
  }

  // Market news (no key)
  const news = await getMarketHeadlines();
  checks.push(news.length ? { name: "Market news", status: "ok", detail: `${news.length} headlines` } : { name: "Market news", status: "error", detail: "Google News feed load nahi hua" });

  return Response.json({ checks });
}
