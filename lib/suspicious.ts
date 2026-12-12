import { db } from "./db";
import { getSettings } from "./settings";
import { wordCount } from "./matching-core";

/** Finds accounts that show signs of low-effort or rule-breaking behaviour, for moderators to investigate. */
export async function suspiciousAccounts() {
  const s = await getSettings();
  const users = await db.user.findMany({
    where: { role: "CREATOR", status: { in: ["APPROVED", "PENDING", "SUSPENDED"] } },
    include: {
      profile: true,
      feedback: { select: { good: true, improve: true, qualityPoints: true, helpful: true, watchedSecs: true }, orderBy: { createdAt: "desc" }, take: 30 },
      assignments: { where: { status: "SKIPPED" }, select: { id: true } },
    },
  });
  const reportCounts = await db.report.groupBy({ by: ["targetUserId"], _count: true, where: { targetUserId: { not: null } } });
  const reps = new Map(reportCounts.map((r) => [r.targetUserId, r._count]));
  const urls = new Map<string, number>();
  for (const u of users) if (u.profile) urls.set(u.profile.channelUrl.toLowerCase(), (urls.get(u.profile.channelUrl.toLowerCase()) || 0) + 1);
  const out: { user: (typeof users)[number]; why: string[] }[] = [];
  for (const u of users) {
    const why: string[] = [];
    const r = reps.get(u.id) || 0;
    if (r >= 2) why.push(`${r} reports`);
    const fb = u.feedback;
    if (fb.length >= 3) {
      const avgWords = fb.reduce((a, f) => a + wordCount(f.good) + wordCount(f.improve), 0) / fb.length;
      if (avgWords < s.minWords * 2.5) why.push("very short feedback");
      const zero = fb.filter((f) => f.qualityPoints === 0).length;
      if (zero >= 2) why.push(`${zero} reviews repeat earlier text`);
      const rated = fb.filter((f) => f.helpful != null);
      if (rated.length >= 3 && rated.reduce((a, f) => a + (f.helpful || 0), 0) / rated.length <= 2) why.push("creators rate their feedback unhelpful");
      const quick = fb.filter((f) => f.watchedSecs > 0 && f.watchedSecs < 75).length;
      if (quick >= 3) why.push(`${quick} reviews sent right after the 1-minute unlock`);
    }
    if (u.assignments.length >= 5) why.push(`skipped ${u.assignments.length} assignments`);
    if (u.profile && (urls.get(u.profile.channelUrl.toLowerCase()) || 0) > 1) why.push("duplicate channel link");
    if (why.length || u.flagged) out.push({ user: u, why });
  }
  return out;
}
