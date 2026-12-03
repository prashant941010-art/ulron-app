// Free market headlines from the Google News RSS feed (no key needed).
// Gemini only summarises these headlines; it is told never to invent prices.
const FEED = "https://news.google.com/rss/search?q=Sensex+Nifty+stock+market+today&hl=en-IN&gl=IN&ceid=IN:en";
let cache: { at: number; items: string[] } | null = null;

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export async function getMarketHeadlines(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 15 * 60_000) return cache.items;
  try {
    const r = await fetch(FEED, { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Ultron personal assistant)" } });
    if (!r.ok) return [];
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<\/item>/g)].map((m) => decode(m[1]).trim()).slice(0, 8);
    cache = { at: Date.now(), items };
    return items;
  } catch {
    return [];
  }
}

export const wantsMarket = (text: string) => /market|share|stock|nifty|sensex|briefing|trading|बाज़ार|शेयर/i.test(text);
