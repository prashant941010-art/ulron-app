import { config, has, nowText, tzOffset } from "./config";
import { getUpcomingEvents, eventLink } from "./calendar";
import { getYouTubeStats } from "./youtube";
import { getMarketHeadlines } from "./market";
import { askJSON, type Turn } from "./gemini";

export type BrainReply = { reply: string; event: { title: string; start: string; end: string; link: string } | null; remember: string };

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "What Ultron says out loud. Short, natural Hinglish." },
    event: {
      type: "object",
      description: "Only when the user asks to add/schedule something. Otherwise all three fields are empty strings.",
      properties: {
        title: { type: "string" },
        start: { type: "string", description: "YYYY-MM-DDTHH:mm in the owner's time zone, or empty" },
        end: { type: "string", description: "YYYY-MM-DDTHH:mm, or empty" },
      },
      required: ["title", "start", "end"],
    },
    remember: { type: "string", description: "A new long-term fact about the owner to remember, or empty string" },
  },
  required: ["reply", "event", "remember"],
};

async function safe<T>(f: () => Promise<T>): Promise<T | string> {
  try { return await f(); } catch (e) { return "ERROR: " + String((e as Error).message || e).slice(0, 160); }
}

/** Collects live context (calendar, YouTube, market, memory) and asks Gemini. */
export async function think(message: string, history: Turn[], memory: string[], opts: { market: boolean }): Promise<BrainReply> {
  const [events, yt, market] = await Promise.all([
    safe(() => getUpcomingEvents()),
    safe(() => getYouTubeStats()),
    opts.market ? safe(() => getMarketHeadlines()) : Promise.resolve(null),
  ]);
  const ctx = [
    `Current date & time: ${nowText()} (time zone ${config.timeZone}, UTC${tzOffset()}).`,
    `Owner's name: ${config.ownerName}.`,
    `Things you remember about the owner: ${memory.length ? memory.map((m) => "- " + m).join("\n") : "(nothing yet)"}`,
    `Google Calendar (next 3 days): ${!has.calendar() ? "NOT CONNECTED" : typeof events === "string" ? events : events && events.length ? "\n" + events.map((e) => `- ${e.start} → ${e.end}: ${e.title}`).join("\n") : "no events"}`,
    `YouTube channel: ${!has.youtube() ? "NOT CONNECTED" : typeof yt === "string" ? yt : yt ? JSON.stringify(yt) : "n/a"}`,
    market === null ? "" : `Latest market news headlines (from Google News, may be delayed): ${typeof market === "string" ? market : market.length ? "\n" + market.map((h) => "- " + h).join("\n") : "unavailable"}`,
  ].filter(Boolean).join("\n\n");

  const system = `You are ULTRON, ${config.ownerName}'s personal voice assistant (like Jarvis).
Speak natural Hinglish (Hindi written ONLY in Roman/English letters, never Devanagari, mixed with English), warm and confident. Your reply is read out loud, so:
- keep it short: 1-3 sentences, max ~60 words (a briefing may be up to ~90 words)
- no markdown, no bullet symbols, no emojis, no URLs
- say numbers simply (e.g. "14.4K subscribers")
Rules:
- Use ONLY the live data below for calendar, YouTube and market facts. If something is NOT CONNECTED or has an ERROR, say so briefly and tell the owner which setting to fix. Never invent events, stats, prices or news.
- For market questions, summarise the headlines only; never quote index levels or prices that are not in the headlines. Add "ye investment advice nahi hai" when talking about stocks.
- If the owner asks to add/schedule a meeting or reminder, fill "event" with title and start/end (default 30 minutes; if the time is ambiguous like "4 baje", pick the sensible one: work meetings in the daytime) and say you've prepared it and they just need to tap "Add to Calendar". Otherwise leave event fields empty.
- If the owner tells you something worth remembering long-term (name, preferences, goals, people), put a short fact in "remember", written in simple Hinglish and keeping their exact words for times and numbers (if they say "7 baje", write "7 baje", never guess AM or PM). Otherwise empty string.

LIVE DATA
${ctx}`;

  const out = await askJSON<{ reply: string; event?: { title?: string; start?: string; end?: string }; remember?: string }>(system, history, message, SCHEMA);
  const ev = out.event;
  const okTime = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s);
  return {
    reply: (out.reply || "").trim() || "Hmm, ek baar phir bolo?",
    event: ev && ev.title && okTime(ev.start) ? { title: ev.title, start: ev.start!, end: okTime(ev.end) ? ev.end! : ev.start!, link: eventLink(ev.title, ev.start!, okTime(ev.end) ? ev.end! : ev.start!) } : null,
    remember: (out.remember || "").trim(),
  };
}
