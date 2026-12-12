"use server";
import { db } from "@/lib/db";
import { run, str, int, need } from "@/lib/action";
import { actionUser, checkPassword, hashPassword, passwordProblem } from "@/lib/auth";
import { parseVideoUrl, policyProblem } from "@/lib/validate";
import { getVideoMeta, getMyChannel } from "@/lib/youtube";
import { refreshAccess, GOOGLE_YT } from "@/lib/google";
import { getCategories, getSettings, planOf, MIN_TEXT, FEEDBACK_TYPES, REPORT_REASONS, COLLAB_KINDS, COUNTRIES } from "@/lib/settings";
import { pullAssignments, releaseAssignments } from "@/lib/matching";
import { qualityPoints, helpfulPoints, MIN_WATCH_SECONDS } from "@/lib/matching-core";
import { notify, notifyMany, audit } from "@/lib/notify";
import { readChannelForm } from "@/lib/profile";
import { env, features } from "@/lib/env";
import { stripe } from "@/lib/stripe";

const clean = (...t: string[]) => {
  const p = policyProblem(...t);
  need(!p, p!);
};

/* ---------------- Videos ---------------- */

export async function addVideoAction(fd: FormData) {
  await run(fd, "/videos", async () => {
    const u = await actionUser();
    need(u.status !== "REJECTED", "Your registration was not approved.");
    const [s, cats] = await Promise.all([getSettings(), getCategories()]);
    const v = parseVideoUrl(str(fd, "url", 300));
    need(v, "Enter a valid YouTube video link, like https://www.youtube.com/watch?v=… or https://youtu.be/…");
    const plan = planOf(s, u.plan);
    const active = await db.video.count({ where: { ownerId: u.id, removed: false } });
    need(active < plan.videos, `Your ${plan.name} plan allows ${plan.videos} active videos. Remove one or upgrade your membership.`);
    const exists = await db.video.findUnique({ where: { ownerId_youtubeId: { ownerId: u.id, youtubeId: v.id } } });
    need(!exists || exists.removed, "You already submitted this video.");
    const category = str(fd, "category", 60);
    const feedbackType = str(fd, "feedbackType", 60);
    const language = str(fd, "language", 40);
    need(cats.includes(category), "Choose a video category.");
    need(FEEDBACK_TYPES.includes(feedbackType), "Choose the kind of feedback you want.");
    need(s.languages.includes(language), "Choose the video language.");
    const description = str(fd, "description", 1000);
    const audience = str(fd, "audience", 200);
    let title = str(fd, "title", 150);
    clean(title, description, audience);
    const meta = await getVideoMeta(v.id);
    need(meta.exists, "This video was not found on YouTube, or it is private. Use a public or unlisted video.");
    if (!title) title = meta.title || "";
    need(title.length >= 2, "We could not read the title from YouTube right now. Please type the video title.");
    const data = {
      url: v.url, isShort: v.short, title, category, description, audience, feedbackType, language,
      thumbnail: meta.thumbnail || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, ytChannel: meta.channelTitle, publishedAt: meta.publishedAt,
      removed: false,
    };
    if (exists) await db.video.update({ where: { id: exists.id }, data });
    else await db.video.create({ data: { ...data, ownerId: u.id, youtubeId: v.id } });
    const warn = meta.channelId && u.profile?.channelYtId && meta.channelId !== u.profile.channelYtId ? " Note: this video seems to belong to a different channel than yours." : "";
    return "Video submitted. It joins the review rotation" + (u.status === "APPROVED" ? " now." : " once your account is approved.") + warn;
  });
}

export async function removeVideoAction(fd: FormData) {
  await run(fd, "/videos", async () => {
    const u = await actionUser();
    const id = str(fd, "id", 40);
    const v = await db.video.findFirst({ where: { id, ownerId: u.id } });
    need(v, "Video not found.");
    await db.video.update({ where: { id }, data: { removed: true } });
    await releaseAssignments({ videoId: id }, "CANCELLED");
    return "Video removed from the rotation.";
  });
}

/* ---------------- Reviews ---------------- */

/** Tops up the queue and returns the next open assignment, so the next video opens on its own. */
async function nextReviewPath(userId: string) {
  await pullAssignments(userId);
  const next = await db.assignment.findFirst({ where: { reviewerId: userId, status: "PENDING", video: { removed: false, hidden: false } }, orderBy: { dueAt: "asc" }, select: { id: true } });
  return next ? `/reviews/${next.id}` : "/reviews";
}

export async function skipAction(fd: FormData) {
  await run(fd, "/reviews", async () => {
    const u = await actionUser();
    const a = await db.assignment.findFirst({ where: { id: str(fd, "id", 40), reviewerId: u.id, status: "PENDING" } });
    need(a, "Assignment not found.");
    await releaseAssignments({ id: a.id }, "SKIPPED");
    if (fd.get("next")) return { to: await nextReviewPath(u.id), msg: "Skipped. Here is the next video." };
    return "Assignment skipped. It goes back to the rotation for someone else.";
  });
}

export async function feedbackAction(fd: FormData) {
  const id = str(fd, "id", 40);
  await run(fd, "/reviews/" + id, async () => {
    const u = await actionUser({ approved: true });
    const s = await getSettings();
    const a = await db.assignment.findFirst({ where: { id, reviewerId: u.id }, include: { video: true } });
    need(a, "Assignment not found.");
    need(a.status === "PENDING", "This assignment is no longer open.");
    need(a.dueAt > new Date(), "This assignment has expired.");
    need(!a.video.removed && !a.video.hidden, "This video is no longer available.");
    const good = str(fd, "good", 3000);
    const improve = str(fd, "improve", 3000);
    const timestamps = str(fd, "timestamps", 1000);
    need(good.length >= s.minChars, `Write at least ${s.minChars} characters about what works.`);
    need(improve.length >= s.minChars, `Write at least ${s.minChars} characters about what to improve.`);
    need(good.toLowerCase() !== improve.toLowerCase(), "Write different text in each box.");
    clean(good, improve, timestamps);
    need(fd.get("honest") === "on", "Please confirm the feedback is your own honest opinion.");
    const r = Object.fromEntries(["hook", "value", "audio", "visual", "packaging"].map((k) => [k, int(fd, k)]));
    need(Object.values(r).every((n) => n >= 1 && n <= 5), "Give every area a score from 1 to 5.");
    // The in-app player reports how long it played. It only unlocks the form; points never depend on it.
    const watchedSecs = Math.max(0, Math.min(36000, int(fd, "watched") || 0));
    const elapsed = (Date.now() - +a.createdAt) / 1000;
    need(watchedSecs >= MIN_WATCH_SECONDS && elapsed >= MIN_WATCH_SECONDS, `Play the video in the app for at least ${MIN_WATCH_SECONDS} seconds before sending feedback.`);
    const recent = await db.feedback.findMany({ where: { reviewerId: u.id }, select: { good: true, improve: true }, orderBy: { createdAt: "desc" }, take: 20 });
    const norm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
    const duplicate = recent.some((f) => norm(f.good) === norm(good) || norm(f.improve) === norm(improve));
    const qp = qualityPoints({ good, improve, timestamps, duplicate });
    await db.$transaction([
      db.feedback.create({ data: { assignmentId: a.id, videoId: a.videoId, reviewerId: u.id, good, improve, timestamps, hook: r.hook, value: r.value, audio: r.audio, visual: r.visual, packaging: r.packaging, qualityPoints: qp, watchedSecs, creditEarned: qp > 0 } }),
      db.assignment.update({ where: { id: a.id }, data: { status: "DONE", doneAt: new Date() } }),
      // Give-to-get: every review that passes the quality check earns one review credit for the reviewer's own videos.
      db.user.update({ where: { id: u.id }, data: { points: { increment: qp }, reviewCredits: { increment: qp > 0 ? 1 : 0 } } }),
    ]);
    await notify(a.video.ownerId, `New feedback on “${a.video.title}”`, "/feedback");
    return { to: await nextReviewPath(u.id), msg: qp ? `Thank you! You earned 1 review credit (one more reviewer for your videos) and ${qp} point${qp > 1 ? "s" : ""}.` : "Your feedback was sent, but it looks very similar to earlier feedback, so it earned no credit or points." };
  });
}

export async function rateFeedbackAction(fd: FormData) {
  await run(fd, "/feedback", async () => {
    const u = await actionUser();
    const f = await db.feedback.findFirst({ where: { id: str(fd, "id", 40), video: { ownerId: u.id } } });
    need(f, "Feedback not found.");
    const n = int(fd, "helpful");
    need(n >= 1 && n <= 5, "Choose a rating from 1 to 5.");
    const hp = f.hidden ? 0 : helpfulPoints(n);
    await db.$transaction([
      db.feedback.update({ where: { id: f.id }, data: { helpful: n, helpfulPoints: hp } }),
      db.user.update({ where: { id: f.reviewerId }, data: { points: { increment: hp - f.helpfulPoints } } }),
    ]);
    if (f.helpful == null && hp > 0) await notify(f.reviewerId, `A creator found your feedback helpful (+${hp} points)`, "/reviews");
    return "Thanks for rating this feedback.";
  });
}

/* ---------------- Collaboration ---------------- */

export async function inviteAction(fd: FormData) {
  await run(fd, "/discover", async () => {
    const u = await actionUser({ approved: true });
    const to = await db.user.findUnique({ where: { id: str(fd, "to", 40) }, include: { profile: true } });
    need(to && to.id !== u.id && to.status === "APPROVED" && to.profile, "Creator not found.");
    need(to.profile.openCollab, "This creator is not open to collaboration right now.");
    const kind = str(fd, "kind", 60);
    need(COLLAB_KINDS.includes(kind), "Choose the kind of collaboration.");
    const message = str(fd, "message", 1000);
    need(message.length >= MIN_TEXT, `Write a short message (at least ${MIN_TEXT} characters) about your idea.`);
    clean(message);
    const open = await db.invite.count({ where: { fromId: u.id, toId: to.id, status: "PENDING" } });
    need(!open, "You already have a pending invitation with this creator.");
    const today = await db.invite.count({ where: { fromId: u.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
    need(today < 10, "You can send up to 10 invitations a day.");
    await db.invite.create({ data: { fromId: u.id, toId: to.id, kind, message } });
    await notify(to.id, `${u.profile?.channelName || u.name} invited you to collaborate`, "/collab");
    return "Invitation sent.";
  });
}

export async function replyInviteAction(fd: FormData) {
  await run(fd, "/collab", async () => {
    const u = await actionUser();
    const i = await db.invite.findFirst({ where: { id: str(fd, "id", 40), toId: u.id, status: "PENDING" } });
    need(i, "Invitation not found.");
    const status = fd.get("status") === "ACCEPTED" ? "ACCEPTED" : "DECLINED";
    await db.invite.update({ where: { id: i.id }, data: { status, respondedAt: new Date() } });
    await notify(i.fromId, `${u.profile?.channelName || u.name} ${status === "ACCEPTED" ? "accepted" : "declined"} your invitation`, "/collab");
    return status === "ACCEPTED" ? "Accepted. You can now see each other's contact details." : "Invitation declined.";
  });
}

export async function campaignAction(fd: FormData) {
  await run(fd, "/collab", async () => {
    const u = await actionUser({ approved: true });
    const s = await getSettings();
    need(planOf(s, u.plan).id !== "free" || u.role !== "CREATOR", "Creating campaigns is part of the Creator Pro and Studio plans.");
    const cats = await getCategories();
    const title = str(fd, "title", 120);
    const description = str(fd, "description", 2000);
    const category = str(fd, "category", 60);
    need(title.length >= 4, "Enter a campaign title.");
    need(description.length >= MIN_TEXT, `Describe the campaign in at least ${MIN_TEXT} characters.`);
    need(cats.includes(category), "Choose a category.");
    clean(title, description);
    const slots = Math.max(0, Math.min(500, int(fd, "slots") || 0));
    const d = str(fd, "deadline", 20);
    const deadline = d ? new Date(d) : null;
    need(!deadline || (!isNaN(+deadline) && deadline > new Date()), "The deadline must be in the future.");
    await db.campaign.create({ data: { ownerId: u.id, title, description, category, slots, deadline } });
    return "Campaign created.";
  });
}

export async function joinCampaignAction(fd: FormData) {
  await run(fd, "/collab", async () => {
    const u = await actionUser({ approved: true });
    const c = await db.campaign.findUnique({ where: { id: str(fd, "id", 40) }, include: { _count: { select: { members: true } } } });
    need(c && !c.hidden, "Campaign not found.");
    if (fd.get("leave")) {
      await db.campaignMember.deleteMany({ where: { campaignId: c.id, userId: u.id } });
      return "You left the campaign.";
    }
    need(!c.closed && (!c.deadline || c.deadline > new Date()), "This campaign is closed.");
    need(c.ownerId !== u.id, "You run this campaign.");
    need(!c.slots || c._count.members < c.slots, "This campaign is full.");
    await db.campaignMember.upsert({ where: { campaignId_userId: { campaignId: c.id, userId: u.id } }, create: { campaignId: c.id, userId: u.id }, update: {} });
    await notify(c.ownerId, `${u.profile?.channelName || u.name} joined your campaign “${c.title}”`, "/collab");
    return "You joined the campaign.";
  });
}

export async function closeCampaignAction(fd: FormData) {
  await run(fd, "/collab", async () => {
    const u = await actionUser();
    const c = await db.campaign.findFirst({ where: { id: str(fd, "id", 40), ownerId: u.id } });
    need(c, "Campaign not found.");
    await db.campaign.update({ where: { id: c.id }, data: { closed: !c.closed } });
    return c.closed ? "Campaign reopened." : "Campaign closed.";
  });
}

/* ---------------- Analytics ---------------- */

export async function snapshotAction(fd: FormData) {
  await run(fd, "/analytics", async () => {
    const u = await actionUser();
    const d = str(fd, "date", 10);
    const date = new Date(d);
    need(/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(+date) && date <= new Date(), "Enter a valid date (not in the future).");
    const subscribers = int(fd, "subscribers");
    const views = int(fd, "views");
    const videos = int(fd, "videos");
    need(subscribers >= 0 && views >= 0, "Enter your subscriber and view counts.");
    const data = { subscribers, views: BigInt(views), videos: videos >= 0 ? videos : null, source: "manual" };
    await db.statSnapshot.upsert({ where: { userId_date: { userId: u.id, date } }, create: { userId: u.id, date, ...data }, update: data });
    return "Snapshot saved.";
  });
}

export async function deleteSnapshotAction(fd: FormData) {
  await run(fd, "/analytics", async () => {
    const u = await actionUser();
    await db.statSnapshot.deleteMany({ where: { id: str(fd, "id", 40), userId: u.id } });
    return "Snapshot deleted.";
  });
}

export async function refreshYoutubeAction(fd: FormData) {
  await run(fd, "/analytics", async () => {
    const u = await actionUser();
    need(features.google(), "Google is not set up on this server yet.");
    const acct = await db.oAuthAccount.findFirst({ where: { userId: u.id, provider: "google", scope: { contains: GOOGLE_YT }, refreshToken: { not: null } } });
    need(acct, "Connect your YouTube channel first.");
    const token = await refreshAccess(acct.refreshToken!);
    need(token, "Google access has expired. Press “Connect YouTube” again.");
    const ch = await getMyChannel(token);
    need(ch?.id, "Could not read your channel from YouTube.");
    need(!u.profile?.channelYtId || u.profile.channelYtId === ch.id, "The connected Google channel is not the one on your profile.");
    need(ch.subscribers != null, "Your subscriber count is hidden on YouTube, so we cannot read it.");
    const date = new Date(new Date().toISOString().slice(0, 10));
    const data = { subscribers: ch.subscribers, views: BigInt(ch.views || 0), videos: ch.videos ?? null, source: "youtube" };
    await db.statSnapshot.upsert({ where: { userId_date: { userId: u.id, date } }, create: { userId: u.id, date, ...data }, update: data });
    return "Channel numbers updated from YouTube.";
  });
}

/* ---------------- Profile ---------------- */

export async function profileAction(fd: FormData) {
  await run(fd, "/profile", async () => {
    const u = await actionUser();
    const s = await getSettings();
    const cats = await getCategories();
    const name = str(fd, "name", 80);
    const country = str(fd, "country", 60);
    const language = str(fd, "language", 40);
    need(name.length >= 2, "Enter your full name.");
    need(COUNTRIES.includes(country), "Choose your country.");
    need(s.languages.includes(language), "Choose your preferred language.");
    const ch = await readChannelForm(fd, u.id);
    const contact = str(fd, "contact", 200);
    const collabNote = str(fd, "collabNote", 500);
    clean(contact, collabNote);
    const prefCategories = fd.getAll("prefCategories").map(String).filter((c) => cats.includes(c));
    const prefLanguages = fd.getAll("prefLanguages").map(String).filter((c) => s.languages.includes(c));
    const changedChannel = u.profile?.channelUrl !== ch.channelUrl;
    await db.user.update({
      where: { id: u.id },
      data: {
        name, country, language,
        profile: {
          update: {
            channelUrl: ch.channelUrl, channelHandle: ch.channelHandle, channelName: ch.channelName, category: ch.category,
            description: ch.description, channelCreated: ch.channelCreated, contact, collabNote, openCollab: fd.get("openCollab") === "on",
            prefCategories, prefLanguages,
            ...(changedChannel ? { channelYtId: ch.channelYtId, channelVerified: false } : {}),
          },
        },
      },
    });
    return "Profile saved.";
  });
}

export async function passwordAction(fd: FormData) {
  await run(fd, "/profile", async () => {
    const u = await actionUser();
    const pw = String(fd.get("password") || "");
    if (u.passwordHash) need(await checkPassword(String(fd.get("current") || ""), u.passwordHash), "Your current password is wrong.");
    const pp = passwordProblem(pw);
    need(!pp, pp!);
    need(pw === String(fd.get("password2") || ""), "The two passwords do not match.");
    await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(pw) } });
    await audit(u.id, "password_change");
    return "Password saved.";
  });
}

export async function disconnectGoogleAction(fd: FormData) {
  await run(fd, "/profile", async () => {
    const u = await actionUser();
    need(u.passwordHash, "Set a password first, so you can still log in without Google.");
    await db.oAuthAccount.deleteMany({ where: { userId: u.id, provider: "google" } });
    await db.profile.updateMany({ where: { userId: u.id }, data: { channelVerified: false } });
    return "Google disconnected.";
  });
}

/* ---------------- Membership ---------------- */

export async function requestPlanAction(fd: FormData) {
  await run(fd, "/membership", async () => {
    const u = await actionUser();
    const s = await getSettings();
    const plan = s.plans.find((p) => p.id === str(fd, "plan", 40));
    need(plan, "Plan not found.");
    if (fd.get("cancel")) {
      await db.user.update({ where: { id: u.id }, data: { planRequest: null } });
      return "Request cancelled.";
    }
    need(plan.id !== u.plan, "You are already on this plan.");
    if (plan.price === 0) {
      need(!u.stripeSubId, "Cancel your paid subscription from “Manage billing” first.");
      await db.user.update({ where: { id: u.id }, data: { plan: plan.id, planSince: new Date(), planRequest: null } });
      return "You are now on the free plan.";
    }
    await db.user.update({ where: { id: u.id }, data: { planRequest: plan.id } });
    const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    await notifyMany(admins.map((a) => a.id), `${u.name} asked for the ${plan.name} plan`, "/admin?tab=members");
    return "Request sent. The admin will activate your plan once payment is confirmed.";
  });
}

export async function checkoutAction(fd: FormData) {
  await run(fd, "/membership", async () => {
    const u = await actionUser();
    const planId = str(fd, "plan", 40);
    const price = env.stripe.prices[planId];
    need(features.stripe() && price, "Online payment is not set up for this plan yet.");
    const st = stripe();
    let customer = u.stripeCustomerId;
    if (!customer) {
      customer = (await st.customers.create({ email: u.email, name: u.name, metadata: { userId: u.id, creatorId: u.creatorId } })).id;
      await db.user.update({ where: { id: u.id }, data: { stripeCustomerId: customer } });
    }
    const session = await st.checkout.sessions.create({
      mode: "subscription",
      customer,
      line_items: [{ price, quantity: 1 }],
      client_reference_id: u.id,
      metadata: { userId: u.id, plan: planId },
      subscription_data: { metadata: { userId: u.id, plan: planId } },
      success_url: `${env.appUrl}/membership?ok=${encodeURIComponent("Payment received. Your plan will be active in a moment.")}`,
      cancel_url: `${env.appUrl}/membership?err=${encodeURIComponent("Payment cancelled.")}`,
    });
    need(session.url, "Could not start checkout.");
    return { to: session.url };
  });
}

export async function billingPortalAction(fd: FormData) {
  await run(fd, "/membership", async () => {
    const u = await actionUser();
    need(features.stripe() && u.stripeCustomerId, "No billing account yet.");
    const p = await stripe().billingPortal.sessions.create({ customer: u.stripeCustomerId, return_url: env.appUrl + "/membership" });
    return { to: p.url };
  });
}

/* ---------------- Reports & notifications ---------------- */

export async function reportAction(fd: FormData) {
  await run(fd, "/dashboard", async () => {
    const u = await actionUser();
    const type = str(fd, "type", 20) as "USER" | "VIDEO" | "FEEDBACK" | "CAMPAIGN";
    const targetId = str(fd, "target", 40);
    const reason = str(fd, "reason", 80);
    need(REPORT_REASONS.includes(reason), "Choose a reason.");
    const details = str(fd, "details", 1500);
    let owner: string | null = null;
    if (type === "USER") owner = (await db.user.findUnique({ where: { id: targetId } }))?.id ?? null;
    else if (type === "VIDEO") owner = (await db.video.findUnique({ where: { id: targetId } }))?.ownerId ?? null;
    else if (type === "FEEDBACK") owner = (await db.feedback.findUnique({ where: { id: targetId } }))?.reviewerId ?? null;
    else if (type === "CAMPAIGN") owner = (await db.campaign.findUnique({ where: { id: targetId } }))?.ownerId ?? null;
    need(owner, "We could not find what you are reporting.");
    need(owner !== u.id, "You cannot report your own content.");
    const dup = await db.report.findFirst({ where: { reporterId: u.id, targetType: type, targetId, status: "OPEN" } });
    need(!dup, "You already reported this. A moderator will look at it.");
    await db.report.create({ data: { reporterId: u.id, targetType: type, targetId, targetUserId: owner, reason, details } });
    const staff = await db.user.findMany({ where: { role: { in: ["ADMIN", "MODERATOR"] } }, select: { id: true } });
    await notifyMany(staff.map((s) => s.id), `New report: ${reason}`, "/moderation");
    return "Report sent. Thank you for keeping the community safe.";
  });
}

export async function markSeenAction(fd: FormData) {
  await run(fd, "/notifications", async () => {
    const u = await actionUser();
    await db.user.update({ where: { id: u.id }, data: { notifSeenAt: new Date() } });
    return "All notifications marked as read.";
  });
}
