"use server";
import { db } from "@/lib/db";
import { run, str, need } from "@/lib/action";
import { actionUser } from "@/lib/auth";
import { audit, notify, notifyMany } from "@/lib/notify";
import { releaseAssignments } from "@/lib/matching";

const staff = () => actionUser({ roles: ["ADMIN", "MODERATOR"] });

/** Hide or show a video, feedback or campaign. Hiding feedback also takes back the points it earned. */
export async function hideAction(fd: FormData) {
  await run(fd, "/moderation", async () => {
    const m = await staff();
    const type = str(fd, "type", 20);
    const id = str(fd, "id", 40);
    const hide = fd.get("hide") === "1";
    const reason = str(fd, "reason", 200) || "Breaks community rules";
    if (type === "VIDEO") {
      const v = await db.video.update({ where: { id }, data: { hidden: hide, hiddenReason: hide ? reason : null } });
      if (hide) await releaseAssignments({ videoId: id }, "CANCELLED");
      await notify(v.ownerId, hide ? `A moderator hid your video “${v.title}”: ${reason}` : `Your video “${v.title}” is visible again.`, "/videos");
    } else if (type === "FEEDBACK") {
      const f = await db.feedback.findUniqueOrThrow({ where: { id } });
      if (f.hidden !== hide) {
        const pts = f.qualityPoints + f.helpfulPoints;
        await db.$transaction([
          db.feedback.update({ where: { id }, data: { hidden: hide, hiddenReason: hide ? reason : null } }),
          db.user.update({ where: { id: f.reviewerId }, data: { points: { increment: hide ? -pts : pts }, reviewCredits: { increment: f.creditEarned ? (hide ? -1 : 1) : 0 } } }),
        ]);
        await notify(f.reviewerId, hide ? `A moderator hid one of your reviews: ${reason}` : "One of your reviews is visible again.", "/reviews");
      }
    } else if (type === "CAMPAIGN") {
      const c = await db.campaign.update({ where: { id }, data: { hidden: hide } });
      await notify(c.ownerId, hide ? `A moderator hid your campaign “${c.title}”: ${reason}` : `Your campaign “${c.title}” is visible again.`, "/collab");
    } else throw new Error("Unknown content type.");
    await audit(m.id, hide ? "hide" : "unhide", `${type}:${id}`, reason);
    return hide ? "Content hidden." : "Content visible again.";
  });
}

export async function resolveReportAction(fd: FormData) {
  await run(fd, "/moderation", async () => {
    const m = await staff();
    const r = await db.report.findUnique({ where: { id: str(fd, "id", 40) } });
    need(r, "Report not found.");
    const status = fd.get("status") === "DISMISSED" ? "DISMISSED" : fd.get("status") === "OPEN" ? "OPEN" : "RESOLVED";
    const resolution = str(fd, "resolution", 500);
    await db.report.update({ where: { id: r.id }, data: { status, resolution: resolution || null, resolvedById: status === "OPEN" ? null : m.id, resolvedAt: status === "OPEN" ? null : new Date() } });
    if (status !== "OPEN") await notify(r.reporterId, `Your report was reviewed by a moderator (${status.toLowerCase()}).`, "/notifications");
    await audit(m.id, "report_" + status.toLowerCase(), r.id, resolution);
    return "Report updated.";
  });
}

export async function flagAction(fd: FormData) {
  await run(fd, "/moderation?tab=accounts", async () => {
    const m = await staff();
    const id = str(fd, "id", 40);
    const on = fd.get("on") === "1";
    await db.user.update({ where: { id }, data: { flagged: on, flagNote: on ? str(fd, "note", 300) || null : null } });
    await audit(m.id, on ? "flag" : "unflag", id);
    return on ? "Account flagged for the admin." : "Flag removed.";
  });
}

export async function escalateAction(fd: FormData) {
  await run(fd, "/moderation?tab=escalate", async () => {
    const m = await staff();
    const subject = str(fd, "subject", 150);
    const details = str(fd, "details", 3000);
    need(subject.length >= 4 && details.length >= 10, "Add a subject and some details.");
    const cid = str(fd, "creatorId", 20).toUpperCase();
    const target = cid ? await db.user.findUnique({ where: { creatorId: cid } }) : null;
    need(!cid || target, "No creator has that Creator ID.");
    await db.escalation.create({ data: { moderatorId: m.id, subject, details, targetUserId: target?.id } });
    const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    await notifyMany(admins.map((a) => a.id), `Moderator escalation: ${subject}`, "/admin?tab=reports");
    return "Sent to the admin.";
  });
}
