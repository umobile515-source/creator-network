import type { AssignmentStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { getSettings, planOf } from "./settings";
import { pickVideos, type Candidate } from "./matching-core";
import { notify } from "./notify";

/**
 * Ends pending assignments without a review (skipped, expired or cancelled) and gives the video owners
 * back the review credits they paid for them. Returns how many assignments were ended.
 */
export async function releaseAssignments(where: Prisma.AssignmentWhereInput, status: Exclude<AssignmentStatus, "PENDING" | "DONE">) {
  const list = await db.assignment.findMany({ where: { ...where, status: "PENDING" }, select: { id: true, creditUsed: true, video: { select: { ownerId: true } } } });
  if (!list.length) return 0;
  const refunds = new Map<string, number>();
  for (const a of list) if (a.creditUsed) refunds.set(a.video.ownerId, (refunds.get(a.video.ownerId) || 0) + 1);
  await db.$transaction([
    db.assignment.updateMany({ where: { id: { in: list.map((a) => a.id) }, status: "PENDING" }, data: { status, creditUsed: false } }),
    ...[...refunds].map(([id, n]) => db.user.update({ where: { id }, data: { reviewCredits: { increment: n } } })),
  ]);
  return list.length;
}

/** Marks overdue pending assignments as expired so the video goes back into rotation. */
export async function expireOverdue() {
  return releaseAssignments({ dueAt: { lt: new Date() } }, "EXPIRED");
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
      owner: { select: { plan: true, points: true, reviewCredits: true } },
      _count: { select: { assignments: { where: { status: { in: ["PENDING", "DONE"] } } } } },
    },
  });
  const cands: Candidate[] = videos.map((v) => ({
    id: v.id, ownerId: v.ownerId, category: v.category, language: v.language, createdAt: +v.createdAt,
    received: v._count.assignments, ownerPoints: v.owner.points, ownerCredits: v.owner.reviewCredits, target: planOf(s, v.owner.plan).target,
  }));
  const picks = pickVideos(cands, {
    id: reviewerId,
    language: me.language,
    category: me.profile?.category || "",
    prefCategories: me.profile?.prefCategories || [],
    prefLanguages: me.profile?.prefLanguages || [],
    lastOwnerId: history[0]?.video.ownerId,
    alreadyAssigned: new Set(history.map((h) => h.videoId)),
  }, need, s.fillWhenEmpty);
  if (!picks.length) return 0;
  const dueAt = new Date(Date.now() + s.dueHours * 3600e3);
  let made = 0;
  for (const p of picks) {
    // Spend the owner's credit only if they still have one (another reviewer may have just used it).
    const ok = await db.$transaction(async (tx) => {
      if (p.usesCredit) {
        const paid = await tx.user.updateMany({ where: { id: p.ownerId, reviewCredits: { gt: 0 } }, data: { reviewCredits: { decrement: 1 } } });
        if (!paid.count) return false;
      }
      const r = await tx.assignment.createMany({ data: [{ reviewerId, videoId: p.id, dueAt, creditUsed: p.usesCredit }], skipDuplicates: true });
      if (!r.count) throw new Error("duplicate"); // rolls back the credit
      return true;
    }).catch(() => false);
    if (ok) made++;
  }
  if (made) await notify(reviewerId, `You have ${made} new review assignment${made > 1 ? "s" : ""}.`, "/reviews");
  return made;
}
