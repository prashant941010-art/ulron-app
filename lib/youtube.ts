import { config, has } from "./config";

// YouTube Data API v3 with a plain API key (public stats only, no login needed).
// Cost per refresh: channels.list 1 unit + playlistItems.list 1 unit + videos.list 1 unit (default quota: 10,000 units/day).
const API = "https://www.googleapis.com/youtube/v3";
let cache: { at: number; data: YouTubeStats } | null = null;

export type YouTubeStats = {
  title: string; subscribers: string; views: string; videos: string;
  latest: { title: string; views: string; published: string }[];
};

async function yt(path: string, params: Record<string, string>) {
  const url = `${API}/${path}?${new URLSearchParams({ ...params, key: config.ytKey })}`;
  const r = await fetch(url, { cache: "no-store" });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || `YouTube API ${r.status}`);
  return j;
}

export async function getYouTubeStats(): Promise<YouTubeStats | null> {
  if (!has.youtube()) return null;
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.data;
  const handle = config.ytHandle.startsWith("@") ? config.ytHandle : `@${config.ytHandle}`;
  const ch = await yt("channels", { part: "snippet,statistics,contentDetails", forHandle: handle });
  const c = ch.items?.[0];
  if (!c) throw new Error(`Channel nahi mila: ${handle}`);
  const uploads = c.contentDetails?.relatedPlaylists?.uploads;
  let latest: YouTubeStats["latest"] = [];
  if (uploads) {
    const pl = await yt("playlistItems", { part: "snippet", playlistId: uploads, maxResults: "5" });
    const ids = (pl.items || []).map((i: { snippet: { resourceId: { videoId: string } } }) => i.snippet.resourceId.videoId).join(",");
    if (ids) {
      const vids = await yt("videos", { part: "snippet,statistics", id: ids });
      latest = (vids.items || []).map((v: { snippet: { title: string; publishedAt: string }; statistics: { viewCount?: string } }) => ({
        title: v.snippet.title, views: v.statistics.viewCount || "0", published: v.snippet.publishedAt.slice(0, 10),
      }));
    }
  }
  const s = c.statistics || {};
  const data = {
    title: c.snippet?.title || handle,
    subscribers: s.hiddenSubscriberCount ? "hidden" : s.subscriberCount || "0",
    views: s.viewCount || "0", videos: s.videoCount || "0", latest,
  };
  cache = { at: Date.now(), data };
  return data;
}
