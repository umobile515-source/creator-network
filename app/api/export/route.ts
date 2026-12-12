import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/notify";

// Formula-safe CSV: values starting with = + - @ are prefixed so spreadsheets do not run them.
const cell = (v: unknown) => {
  let s = v instanceof Date ? v.toISOString() : v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");

export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || u.role !== "ADMIN") return new NextResponse("Not allowed", { status: 403 });
  const type = req.nextUrl.searchParams.get("type") || "creators";
  let out = "";
  if (type === "creators") {
    const rows = await db.user.findMany({ include: { profile: true }, orderBy: { createdAt: "asc" } });
    out = csv(
      ["creator_id", "name", "email", "email_confirmed", "role", "status", "country", "language", "channel_name", "channel_url", "category", "channel_verified", "plan", "points", "joined"],
      rows.map((x) => [x.creatorId, x.name, x.email, !!x.emailVerified, x.role, x.status, x.country, x.language, x.profile?.channelName, x.profile?.channelUrl, x.profile?.category, x.profile?.channelVerified, x.plan, x.points, x.createdAt])
    );
  } else if (type === "videos") {
    const rows = await db.video.findMany({ include: { owner: true, _count: { select: { feedback: true } } } });
    out = csv(["video_id", "owner_creator_id", "title", "url", "category", "language", "feedback_type", "reviews", "removed", "hidden", "added"], rows.map((v) => [v.id, v.owner.creatorId, v.title, v.url, v.category, v.language, v.feedbackType, v._count.feedback, v.removed, v.hidden, v.createdAt]));
  } else if (type === "feedback") {
    const rows = await db.feedback.findMany({ include: { reviewer: true, video: { include: { owner: true } } } });
    out = csv(["feedback_id", "reviewer", "video_owner", "video", "hook", "value", "audio", "visual", "packaging", "what_works", "to_improve", "timestamps", "helpful", "quality_points", "helpful_points", "hidden", "date"],
      rows.map((f) => [f.id, f.reviewer.creatorId, f.video.owner.creatorId, f.video.title, f.hook, f.value, f.audio, f.visual, f.packaging, f.good, f.improve, f.timestamps, f.helpful, f.qualityPoints, f.helpfulPoints, f.hidden, f.createdAt]));
  } else if (type === "assignments") {
    const rows = await db.assignment.findMany({ include: { reviewer: true, video: { include: { owner: true } } } });
    out = csv(["assignment_id", "reviewer", "video_owner", "video", "status", "assigned", "due", "done"], rows.map((a) => [a.id, a.reviewer.creatorId, a.video.owner.creatorId, a.video.title, a.status, a.createdAt, a.dueAt, a.doneAt]));
  } else if (type === "reports") {
    const rows = await db.report.findMany({ include: { reporter: true } });
    out = csv(["report_id", "reporter", "target_type", "target_id", "reason", "details", "status", "resolution", "date"], rows.map((r) => [r.id, r.reporter.creatorId, r.targetType, r.targetId, r.reason, r.details, r.status, r.resolution, r.createdAt]));
  } else if (type === "stats") {
    const rows = await db.statSnapshot.findMany({ include: { user: true }, orderBy: { date: "asc" } });
    out = csv(["creator_id", "date", "subscribers", "views", "videos", "source"], rows.map((s) => [s.user.creatorId, s.date.toISOString().slice(0, 10), s.subscribers, s.views, s.videos, s.source]));
  } else return new NextResponse("Unknown export", { status: 400 });
  await audit(u.id, "export", type);
  return new NextResponse("﻿" + out, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="creator-network-${type}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
