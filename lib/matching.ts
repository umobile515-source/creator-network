import { db } from "./db";
import { getSettings, planOf } from "./settings";
import { pickVideos, type Candidate } from "./matching-core";
import { notify } from "./notify";

/** Marks overdue pending assignments as expired so the video goes back into rotation. */
export async function expireOverdue() {
  const r = await db.assignment.updateMany({ where: { status: "PENDING", dueAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  return r.count;
}

/** Gives a creator new review assignments up to the active limit. Returns how many were created. */
export async function pullAssignments(reviewerId: string): Promise<number> {
  await expireOverdue();
  const s = await getSettings();
  const me = await db.user.findUniqueOrThrow({ where: { id: reviewerId }, include: { profile: true } });
  const pending = await db.assignment.count({ where: { reviewerId, status: "PENDING" } });
  const need = s.maxActive - pending;
  if (need <= 0) return 0;

  const history = await db.assignment.findMany({ where: { reviewerId }, select: { videoId: true, createdAt: true, video: { select: { ownerId: true } } }, orderBy: { createdAt: "desc" } });
  const videos = await db.video.findMany({
    where: { removed: false, hidden: false, ownerId: { not: reviewerId }, owner: { status: "APPROVED" } },
    select: {
      id: true, ownerId: true, category: true, language: true, createdAt: true,
      owner: { select: { plan: true, points: true } },
      _count: { select: { assignments: { where: { status: { in: ["PENDING", "DONE"] } } } } },
    },
  });
  const cands: Candidate[] = videos.map((v) => ({
    id: v.id, ownerId: v.ownerId, category: v.category, language: v.language, createdAt: +v.createdAt,
    received: v._count.assignments, ownerPoints: v.owner.points, target: planOf(s, v.owner.plan).target,
  }));
  const picks = pickVideos(cands, {
    id: reviewerId,
    language: me.language,
    category: me.profile?.category || "",
    prefCategories: me.profile?.prefCategories || [],
    prefLanguages: me.profile?.prefLanguages || [],
    lastOwnerId: history[0]?.video.ownerId,
    alreadyAssigned: new Set(history.map((h) => h.videoId)),
  }, need);
  if (!picks.length) return 0;
  const dueAt = new Date(Date.now() + s.dueHours * 3600e3);
  await db.assignment.createMany({ data: picks.map((p) => ({ reviewerId, videoId: p.id, dueAt })), skipDuplicates: true });
  await notify(reviewerId, `You have ${picks.length} new review assignment${picks.length > 1 ? "s" : ""}.`, "/reviews");
  return picks.length;
}
