import type { Profile, User } from "@prisma/client";

export function completion(u: User, p: Profile | null, videos: number, stats: number): { pct: number; missing: string[] } {
  const checks: [boolean, string][] = [
    [!!u.name, "Full name"],
    [!!u.country, "Country"],
    [!!u.language, "Language"],
    [!!p?.channelUrl, "Channel link"],
    [!!p?.category, "Category"],
    [(p?.description || "").length >= 40, "Longer channel description (40+ characters)"],
    [!!p?.channelCreated, "Channel creation date"],
    [!!p?.contact, "Contact for collaborators"],
    [(p?.prefCategories || []).length > 0, "Categories you like to review"],
    [!!p?.channelVerified, "Verified channel (connect YouTube)"],
    [videos > 0, "Your first video"],
    [stats > 0, "A channel stats snapshot"],
  ];
  return { pct: Math.round((checks.filter((c) => c[0]).length / checks.length) * 100), missing: checks.filter((c) => !c[0]).map((c) => c[1]) };
}
