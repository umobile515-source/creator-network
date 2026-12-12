"use server";
import { after } from "next/server";
import { db } from "@/lib/db";
import { run, str, int, need } from "@/lib/action";
import { actionUser } from "@/lib/auth";
import { audit, notify, notifyMany } from "@/lib/notify";
import { getSettings, saveSettings, getCategories, type Plan } from "@/lib/settings";
import { expireOverdue, releaseAssignments } from "@/lib/matching";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";

const admin = () => actionUser({ roles: ["ADMIN"] });

export async function setStatusAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    const status = str(fd, "status", 20) as "APPROVED" | "REJECTED" | "SUSPENDED" | "BANNED" | "PENDING";
    need(["APPROVED", "REJECTED", "SUSPENDED", "BANNED", "PENDING"].includes(status), "Unknown status.");
    need(id !== a.id, "You cannot change your own status.");
    const reason = str(fd, "reason", 300) || null;
    const u = await db.user.update({ where: { id }, data: { status, statusReason: status === "APPROVED" ? null : reason } });
    if (status === "BANNED" || status === "SUSPENDED") {
      await releaseAssignments({ reviewerId: id }, "CANCELLED");
    }
    if (status === "BANNED") await db.session.deleteMany({ where: { userId: id } });
    const msg = { APPROVED: "Your account is approved. Welcome! You can now get review assignments.", REJECTED: "Your registration was not approved.", SUSPENDED: "Your account has been suspended.", BANNED: "Your account has been banned.", PENDING: "Your account is back under review." }[status];
    await notify(id, msg + (reason && status !== "APPROVED" ? ` Reason: ${reason}` : ""));
    if (status === "APPROVED") after(() => sendEmail(u.email, "Your Creator Network account is approved", [`Hi ${u.name},`, msg], { label: "Open my dashboard", url: env.appUrl + "/dashboard" }));
    await audit(a.id, "status_" + status.toLowerCase(), id, reason || undefined);
    return `${u.name} is now ${status.toLowerCase()}.`;
  });
}

export async function bulkApproveAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const pending = await db.user.findMany({ where: { status: "PENDING", emailVerified: { not: null }, profile: { isNot: null } }, select: { id: true } });
    await db.user.updateMany({ where: { id: { in: pending.map((p) => p.id) } }, data: { status: "APPROVED", statusReason: null } });
    await notifyMany(pending.map((p) => p.id), "Your account is approved. Welcome! You can now get review assignments.");
    await audit(a.id, "bulk_approve", undefined, String(pending.length));
    return `Approved ${pending.length} creators with confirmed emails.`;
  });
}

export async function setRoleAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    const role = str(fd, "role", 20) as "ADMIN" | "MODERATOR" | "CREATOR";
    need(["ADMIN", "MODERATOR", "CREATOR"].includes(role), "Unknown role.");
    need(id !== a.id || role === "ADMIN", "You cannot remove your own admin role.");
    const u = await db.user.update({ where: { id }, data: { role, ...(role !== "CREATOR" ? { status: "APPROVED" } : {}) } });
    await notify(id, role === "CREATOR" ? "Your staff role was removed." : `You are now a ${role === "ADMIN" ? "super admin" : "moderator"}.`);
    await audit(a.id, "role_" + role.toLowerCase(), id);
    return `${u.name} is now ${role.toLowerCase()}.`;
  });
}

export async function verifyEmailAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    await db.user.update({ where: { id }, data: { emailVerified: new Date() } });
    await audit(a.id, "verify_email", id);
    return "Email marked as confirmed.";
  });
}

export async function adjustCreditsAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    const delta = int(fd, "delta");
    need(Number.isFinite(delta) && Math.abs(delta) <= 100 && delta !== 0, "Enter a number between -100 and 100.");
    await db.user.update({ where: { id }, data: { reviewCredits: { increment: delta } } });
    await notify(id, delta > 0 ? `The admin gave you ${delta} review credit${delta > 1 ? "s" : ""}.` : "The admin adjusted your review credits.", "/videos");
    await audit(a.id, "credits", id, String(delta));
    return "Review credits adjusted.";
  });
}

export async function adjustPointsAction(fd: FormData) {
  await run(fd, "/admin?tab=creators", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    const delta = int(fd, "delta");
    need(Number.isFinite(delta) && Math.abs(delta) <= 1000 && delta !== 0, "Enter a number between -1000 and 1000.");
    await db.user.update({ where: { id }, data: { points: { increment: delta } } });
    await audit(a.id, "points", id, String(delta));
    return "Points adjusted.";
  });
}

/* Memberships */
export async function setPlanAction(fd: FormData) {
  await run(fd, "/admin?tab=members", async () => {
    const a = await admin();
    const s = await getSettings();
    const id = str(fd, "id", 40);
    const plan = str(fd, "plan", 40);
    if (fd.get("deny")) {
      await db.user.update({ where: { id }, data: { planRequest: null } });
      await notify(id, "Your plan request was not approved. Contact the admin for details.", "/membership");
      return "Request declined.";
    }
    const p = s.plans.find((x) => x.id === plan);
    need(p, "Plan not found.");
    await db.user.update({ where: { id }, data: { plan, planSince: new Date(), planRequest: null } });
    await notify(id, `Your membership is now ${p.name}.`, "/membership");
    await audit(a.id, "plan", id, plan);
    return "Plan updated.";
  });
}

/* Assignments */
export async function expireNowAction(fd: FormData) {
  await run(fd, "/admin?tab=assign", async () => {
    await admin();
    return `${await expireOverdue()} overdue assignments returned to the rotation.`;
  });
}

export async function cancelAssignmentAction(fd: FormData) {
  await run(fd, "/admin?tab=assign", async () => {
    const a = await admin();
    const id = str(fd, "id", 40);
    await releaseAssignments({ id }, "CANCELLED");
    await audit(a.id, "cancel_assignment", id);
    return "Assignment cancelled.";
  });
}

/* Categories & announcements */
export async function categoryAction(fd: FormData) {
  await run(fd, "/admin?tab=content", async () => {
    const a = await admin();
    await getCategories();
    const del = str(fd, "delete", 60);
    if (del) {
      need((await db.category.count()) > 1, "Keep at least one category.");
      await db.category.delete({ where: { name: del } });
      await audit(a.id, "category_delete", del);
      return `Removed “${del}”. Existing profiles and videos keep their category.`;
    }
    const name = str(fd, "name", 60);
    need(name.length >= 2, "Enter a category name.");
    need(!(await db.category.findUnique({ where: { name } })), "That category exists already.");
    await db.category.create({ data: { name, sort: (await db.category.count()) } });
    await audit(a.id, "category_add", name);
    return `Added “${name}”.`;
  });
}

export async function announcementAction(fd: FormData) {
  await run(fd, "/admin?tab=content", async () => {
    const a = await admin();
    const del = str(fd, "delete", 40);
    if (del) {
      await db.announcement.delete({ where: { id: del } });
      return "Announcement deleted.";
    }
    const title = str(fd, "title", 150);
    const body = str(fd, "body", 3000);
    need(title.length >= 3 && body.length >= 3, "Add a title and a message.");
    await db.announcement.create({ data: { title, body, authorId: a.id } });
    const all = await db.user.findMany({ where: { status: "APPROVED" }, select: { id: true } });
    await notifyMany(all.map((u) => u.id), "Announcement: " + title, "/notifications");
    await audit(a.id, "announcement", title);
    return "Announcement published.";
  });
}

export async function closeEscalationAction(fd: FormData) {
  await run(fd, "/admin?tab=reports", async () => {
    await admin();
    const e = await db.escalation.findUniqueOrThrow({ where: { id: str(fd, "id", 40) } });
    await db.escalation.update({ where: { id: e.id }, data: { closed: !e.closed } });
    return e.closed ? "Escalation reopened." : "Escalation closed.";
  });
}

/* Settings */
export async function settingsAction(fd: FormData) {
  await run(fd, "/admin?tab=settings", async () => {
    const a = await admin();
    const s = await getSettings();
    const maxActive = int(fd, "maxActive"), dueHours = int(fd, "dueHours"), minChars = int(fd, "minChars");
    need(maxActive >= 1 && maxActive <= 20, "Active assignments must be between 1 and 20.");
    need(dueHours >= 12 && dueHours <= 720, "Hours to finish must be between 12 and 720.");
    need(minChars >= 20 && minChars <= 1000, "Minimum characters must be between 20 and 1000.");
    const languages = str(fd, "languages", 2000).split(",").map((x) => x.trim()).filter(Boolean);
    need(languages.length >= 1, "Add at least one language.");
    const plans: Plan[] = s.plans.map((p) => {
      const price = Number(fd.get(`price_${p.id}`));
      const target = int(fd, `target_${p.id}`);
      const videos = int(fd, `videos_${p.id}`);
      need(price >= 0 && target >= 1 && target <= 100 && videos >= 1 && videos <= 500, `Check the numbers for the ${p.name} plan.`);
      return { ...p, name: str(fd, `name_${p.id}`, 40) || p.name, price: p.id === "free" ? 0 : price, target, videos, features: str(fd, `features_${p.id}`, 400) || p.features };
    });
    await saveSettings({
      requireApproval: fd.get("requireApproval") === "on",
      fillWhenEmpty: fd.get("fillWhenEmpty") === "on",
      maxActive, dueHours, minChars, languages, plans,
      payment: { provider: str(fd, "provider", 100), currency: str(fd, "currency", 10).toUpperCase() || "USD", instructions: str(fd, "instructions", 2000), checkoutUrl: /^https:\/\//.test(str(fd, "checkoutUrl", 300)) ? str(fd, "checkoutUrl", 300) : "" },
    });
    await audit(a.id, "settings");
    return "Settings saved.";
  });
}
