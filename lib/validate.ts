// URL parsing and community-policy checks shared by forms and tests.

export function parseChannelUrl(raw: string): { url: string; handle: string } | null {
  const s = (raw || "").trim();
  const m = s.match(
    /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._-]{3,30}|channel\/UC[A-Za-z0-9_-]{22}|c\/[A-Za-z0-9._-]+|user\/[A-Za-z0-9._-]+)\/?(?:[?#].*)?$/
  );
  return m ? { url: "https://www.youtube.com/" + m[1], handle: m[1] } : null;
}

export function parseVideoUrl(raw: string): { id: string; url: string; short: boolean } | null {
  const s = (raw || "").trim();
  const m =
    s.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)([A-Za-z0-9_-]{11})(?:[?&#/].*)?$/) ||
    s.match(/^(?:https?:\/\/)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?&#/].*)?$/);
  return m ? { id: m[1], url: "https://www.youtube.com/watch?v=" + m[1], short: /shorts\//.test(s) } : null;
}

// Phrases that signal subscriber/like/view exchanges, which break YouTube's fake engagement policy.
const BANNED = [
  /\bsub\s*(4|for|2)\s*sub\b/i,
  /\bsub\s*back\b/i,
  /\bsubscribe\s*(back|to\s*me|my\s*channel)\b/i,
  /\blike\s*(4|for|2)\s*like\b/i,
  /\bview\s*(4|for|2)\s*view\b/i,
  /\bwatch\s*(4|for|2)\s*watch\b/i,
  /\b(f4f|l4l|s4s)\b/i,
  /\bwatch\s*time\s*(exchange|swap)\b/i,
];

export function policyProblem(...texts: string[]): string | null {
  const t = texts.join(" \n ");
  for (const re of BANNED)
    if (re.test(t))
      return "Please remove requests to exchange subscribes, likes, views or watch time. YouTube does not allow this and neither do we.";
  return null;
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
