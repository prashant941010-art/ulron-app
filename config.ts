// All settings come from environment variables (.env.local locally, Vercel "Environment Variables" in production).
// Keys are only ever read on the server; nothing here is sent to the browser.
const v = (k: string) => (process.env[k] || "").trim();

export const config = {
  passcode: v("ULTRON_PASSCODE"),
  geminiKey: v("GEMINI_API_KEY"),
  geminiModel: v("GEMINI_MODEL") || "gemini-3.5-flash-lite",
  elevenKey: v("ELEVENLABS_API_KEY"),
  elevenVoice: v("ELEVENLABS_VOICE_ID"),
  elevenModel: v("ELEVENLABS_MODEL") || "eleven_flash_v2_5",
  ytKey: v("YOUTUBE_API_KEY"),
  ytHandle: v("YOUTUBE_HANDLE"),
  icsUrl: v("GOOGLE_CALENDAR_ICS_URL"),
  ownerName: v("OWNER_NAME") || "Boss",
  timeZone: v("TIME_ZONE") || "Asia/Kolkata",
};

export const has = {
  gemini: () => !!config.geminiKey,
  voice: () => !!config.elevenKey && !!config.elevenVoice,
  youtube: () => !!config.ytKey && !!config.ytHandle,
  calendar: () => !!config.icsUrl,
};

/** "Tuesday, 2 December 2026, 9:41 am" in the owner's time zone */
export function nowText(d = new Date()) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: config.timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(d);
}

/** UTC offset of the owner's time zone at date d, e.g. "+05:30" */
export function tzOffset(d = new Date()) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: config.timeZone, timeZoneName: "longOffset" })
    .formatToParts(d).find((p) => p.type === "timeZoneName")?.value || "GMT+00:00";
  const m = part.match(/GMT([+-]\d{2}):?(\d{2})?/);
  return m ? `${m[1]}:${m[2] || "00"}` : "+00:00";
}
