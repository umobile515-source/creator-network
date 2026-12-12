import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { expireOverdue, pullAssignments } from "@/lib/matching";
import { ago, fmtDate } from "@/lib/format";
import { pullAction, skipAction } from "../actions";
import Submit from "@/components/Submit";
import { Empty, Ext, StatusTag, Tag, Thumb } from "@/components/ui";

export const metadata = { title: "Review queue" };

export default async function Reviews() {
  const u = await requireUser();
  await expireOverdue();
  // Hand out videos straight away, so reviewing is the first thing a member can do.
  if (u.status === "APPROVED" && !(await db.assignment.count({ where: { reviewerId: u.id, status: "PENDING" } }))) await pullAssignments(u.id);
  const [s, pending, hist] = await Promise.all([
    getSettings(),
    db.assignment.findMany({ where: { reviewerId: u.id, status: "PENDING" }, include: { video: { include: { owner: { include: { profile: true } } } } }, orderBy: { dueAt: "asc" } }),
    db.assignment.findMany({ where: { reviewerId: u.id, status: { not: "PENDING" } }, include: { video: { include: { owner: { include: { profile: true } } } } }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  const can = u.status === "APPROVED";
  return (
    <>
      <h1>Review queue</h1>
      <div className="sec" style={{ marginTop: 0 }}>
        <p className="muted" style={{ maxWidth: 680 }}>
          <b>Give to get:</b> every review you write earns 1 credit, and each credit sends one of your own videos to another reviewer ({Math.max(0, u.reviewCredits)} credit{u.reviewCredits === 1 ? "" : "s"} now).
          The rotation picks videos with the fewest reviews, matches your categories and languages, and never gives you your own videos or the same video twice.
          Feedback is the only task. Liking, subscribing or watch time is never required or tracked.
        </p>
        <form action={pullAction}>
          <Submit className="" >{`Get new assignments`}</Submit>
        </form>
      </div>
      {!can && <div className="banner">Assignments start after your account is approved.</div>}
      {pending.length ? (
        <div className="list">
          {pending.map((a) => {
            const v = a.video;
            const gone = v.removed || v.hidden;
            return (
              <div className="row" key={a.id}>
                <div className="vid">
                  <Thumb src={v.thumbnail} short={v.isShort} />
                  <div className="main">
                    <b>{gone ? "This video is no longer available" : v.title}</b>
                    <br />
                    <span className="small muted">by {v.owner.profile?.channelName} · {v.category} · {v.language}</span>
                    <br />
                    <Tag>Wants: {v.feedbackType}</Tag>
                    {v.audience && <Tag>For: {v.audience}</Tag>}
                    <Tag kind="wait">due {ago(a.dueAt)}</Tag>
                    {v.description && <p className="small">{v.description}</p>}
                    {!gone && <Ext href={v.url}>Open on YouTube</Ext>}
                  </div>
                </div>
                <div className="acts">
                  {!gone && can && <Link className="btn sm" href={`/reviews/${a.id}`}>Write feedback</Link>}
                  <form action={skipAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <Submit className="sm ghost">{gone ? "Remove" : "Skip"}</Submit>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty>{can ? `No pending assignments. Press “Get new assignments” to receive up to ${s.maxActive}.` : "Nothing to review yet."}</Empty>
      )}
      <div className="sec"><h2>History</h2></div>
      {hist.length ? (
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Video</th><th>Creator</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {hist.map((a) => (
                <tr key={a.id}>
                  <td data-l="Video">{a.video.removed ? "Removed video" : a.video.title}</td>
                  <td data-l="Creator">{a.video.owner.profile?.channelName}</td>
                  <td data-l="Status"><StatusTag s={a.status} /></td>
                  <td data-l="Date">{fmtDate(a.doneAt || a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No completed reviews yet.</Empty>
      )}
    </>
  );
}
