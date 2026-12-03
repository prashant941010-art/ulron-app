import ical, { type VEvent } from "node-ical";
import { config, has } from "./config";

// Reads your Google Calendar through its private "Secret address in iCal format" (read-only, no login).
// New events are added with a one-tap "Add to Google Calendar" link (see eventLink below).
export type CalEvent = { title: string; start: string; end: string; allDay: boolean };
let cache: { at: number; events: CalEvent[] } | null = null;

const fmt = (d: Date, allDay: boolean) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: config.timeZone, weekday: "short", day: "numeric", month: "short",
    ...(allDay ? {} : { hour: "numeric", minute: "2-digit" }),
  }).format(d);

export async function getUpcomingEvents(days = 3): Promise<CalEvent[] | null> {
  if (!has.calendar()) return null;
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.events;
  const data = await ical.async.fromURL(config.icsUrl);
  const from = new Date(Date.now() - 2 * 3600_000), to = new Date(Date.now() + days * 86400_000);
  const out: { d: Date; e: CalEvent }[] = [];
  for (const item of Object.values(data)) {
    if (!item || item.type !== "VEVENT") continue;
    const ev = item as VEvent;
    const allDay = (ev.datetype as string) === "date";
    const title = typeof ev.summary === "string" ? ev.summary : (ev.summary as { val?: string })?.val || "(no title)";
    const dur = ev.end && ev.start ? +new Date(ev.end) - +new Date(ev.start) : 3600_000;
    const starts: Date[] = [];
    if (ev.rrule) {
      for (const d of ev.rrule.between(from, to, true)) {
        const key = d.toISOString().slice(0, 10);
        const ex = ev.exdate ? Object.entries(ev.exdate) : [];
        if (!ex.some(([k, v]) => k.startsWith(key) || +new Date(v as Date) === +d)) starts.push(new Date(d));
      }
    } else if (ev.start) starts.push(new Date(ev.start));
    for (const s of starts) {
      if (+s + dur < from.getTime() || s > to) continue; // keeps ongoing + all-day events of today
      out.push({ d: s, e: { title, start: fmt(s, allDay), end: fmt(new Date(+s + dur), allDay), allDay } });
    }
  }
  const events = out.sort((a, b) => +a.d - +b.d).slice(0, 15).map((x) => x.e);
  cache = { at: Date.now(), events };
  return events;
}

/** Google Calendar "create event" link. start/end like "2026-12-03T16:00" in the owner's time zone. */
export function eventLink(title: string, start: string, end: string, details = "Ultron ne add kiya") {
  const clean = (s: string) => s.replace(/[-:]/g, "").slice(0, 13) + "00";
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${clean(start)}/${clean(end)}`, ctz: config.timeZone, details });
  return `https://calendar.google.com/calendar/render?${q}`;
}
