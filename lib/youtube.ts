import { env, features } from "./env";

export type VideoMeta = { title?: string; channelTitle?: string; channelId?: string; thumbnail?: string; publishedAt?: Date; description?: string; exists: boolean };

/**
 * Reads public video details. Uses the official YouTube Data API when YOUTUBE_API_KEY is set,
 * otherwise YouTube's public oEmbed endpoint (title, channel and thumbnail only).
 * Returns exists=true when the lookup could not run, so a network problem never blocks a creator.
 */
export async function getVideoMeta(id: string): Promise<VideoMeta> {
  try {
    if (features.youtube()) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${encodeURIComponent(id)}&key=${env.youtubeKey}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        const j = await r.json();
        const it = j.items?.[0];
        if (!it) return { exists: false };
        if (it.status?.privacyStatus === "private") return { exists: false };
        const sn = it.snippet || {};
        return {
          exists: true,
          title: sn.title,
          channelTitle: sn.channelTitle,
          channelId: sn.channelId,
          description: sn.description,
          thumbnail: sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
          publishedAt: sn.publishedAt ? new Date(sn.publishedAt) : undefined,
        };
      }
    }
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (r.status === 404 || r.status === 400 || r.status === 401) return { exists: false };
    if (!r.ok) return { exists: true };
    const j = await r.json();
    return { exists: true, title: j.title, channelTitle: j.author_name, thumbnail: j.thumbnail_url };
  } catch {
    return { exists: true };
  }
}

export type ChannelMeta = { exists: boolean; id?: string; title?: string; handle?: string; subscribers?: number; views?: number; videos?: number; publishedAt?: Date };

/** Checks a channel handle or id with the YouTube Data API. Without a key it cannot check, so it reports exists=true. */
export async function getChannelMeta(handle: string): Promise<ChannelMeta> {
  if (!features.youtube()) return { exists: true };
  let q = "";
  if (handle.startsWith("@")) q = "forHandle=" + encodeURIComponent(handle);
  else if (handle.startsWith("channel/")) q = "id=" + encodeURIComponent(handle.slice(8));
  else if (handle.startsWith("user/")) q = "forUsername=" + encodeURIComponent(handle.slice(5));
  else return { exists: true }; // legacy /c/ urls cannot be looked up directly
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${q}&key=${env.youtubeKey}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!r.ok) return { exists: true };
    const j = await r.json();
    const it = j.items?.[0];
    if (!it) return { exists: false };
    return channelFromItem(it);
  } catch {
    return { exists: true };
  }
}

export function channelFromItem(it: any): ChannelMeta {
  return {
    exists: true,
    id: it.id,
    title: it.snippet?.title,
    handle: it.snippet?.customUrl,
    publishedAt: it.snippet?.publishedAt ? new Date(it.snippet.publishedAt) : undefined,
    subscribers: it.statistics?.hiddenSubscriberCount ? undefined : Number(it.statistics?.subscriberCount ?? 0),
    views: Number(it.statistics?.viewCount ?? 0),
    videos: Number(it.statistics?.videoCount ?? 0),
  };
}

/** Reads the signed-in creator's own channel using their Google authorization (youtube.readonly). */
export async function getMyChannel(accessToken: string): Promise<ChannelMeta | null> {
  const r = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", {
    headers: { Authorization: "Bearer " + accessToken },
    cache: "no-store",
  });
  if (!r.ok) return null;
  const j = await r.json();
  return j.items?.[0] ? channelFromItem(j.items[0]) : null;
}
