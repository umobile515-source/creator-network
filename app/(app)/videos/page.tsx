import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCategories, getSettings, planOf, FEEDBACK_TYPES } from "@/lib/settings";
import { ago } from "@/lib/format";
import { addVideoAction, removeVideoAction } from "../actions";
import Submit from "@/components/Submit";
import { Empty, Ext, Options, Tag, Thumb } from "@/components/ui";

export const metadata = { title: "My videos" };

export default async function Videos() {
  const u = await requireUser();
  const [s, cats, videos] = await Promise.all([
    getSettings(),
    getCategories(),
    db.video.findMany({
      where: { ownerId: u.id, removed: false },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { feedback: { where: { hidden: false } }, assignments: { where: { status: "PENDING" } } } } },
    }),
  ]);
  const plan = planOf(s, u.plan);
  const full = videos.length >= plan.videos;
  return (
    <>
      <h1>My videos</h1>
      <div className={"banner" + (u.reviewCredits <= 0 ? " bad" : "")}>
        You have <b>{Math.max(0, u.reviewCredits)}</b> review credit{u.reviewCredits === 1 ? "" : "s"}.{" "}
        {u.reviewCredits > 0
          ? `Your videos can be sent to ${u.reviewCredits} more reviewer${u.reviewCredits === 1 ? "" : "s"}.`
          : "Your videos wait in line until you earn credits."}{" "}
        Every review you write for another creator earns 1 credit. <a href="/reviews">Review videos now</a>
      </div>
      <div className="g2">
        <div className="card">
          <h2>Submit a video</h2>
          {full ? (
            <p>You have {videos.length} of {plan.videos} active videos on the {plan.name} plan. Remove one or upgrade to add more.</p>
          ) : (
            <form action={addVideoAction}>
              <label>Video link<input name="url" required placeholder="https://www.youtube.com/watch?v=…" /><small>Public or unlisted videos only. Shorts work too.</small></label>
              <label>Video title<input name="title" maxLength={150} placeholder="Leave empty to fetch it from YouTube" /></label>
              <div className="f2">
                <label>Video category<select name="category" required defaultValue={u.profile?.category}><Options items={cats} /></select></label>
                <label>Language<select name="language" required defaultValue={u.language}><Options items={s.languages} /></select></label>
                <label>Feedback you want<select name="feedbackType" required><Options items={FEEDBACK_TYPES} /></select></label>
                <label>Target audience<input name="audience" maxLength={200} placeholder="e.g. beginner guitar players" /></label>
              </div>
              <label>Description<textarea name="description" maxLength={1000} placeholder="What should reviewers know or focus on?" /></label>
              <Submit>Submit video</Submit>
            </form>
          )}
        </div>
        <div className="card">
          <h2>How reviews work</h2>
          <p className="small"><b>Give to get:</b> each review you write earns 1 credit. Each time one of your videos is sent to a reviewer, it uses 1 credit. If that reviewer skips or runs out of time, you get the credit back.</p>
          <p className="small">Each video can get up to <b>{plan.target}</b> peer reviews on your plan. Videos with the fewest reviews are offered first to creators who share your category and language.</p>
          <p className="small">Reviewers are asked for honest, written feedback. They are never asked to like, subscribe or watch for a set time, and that is never tracked.</p>
          <p className="small muted">{videos.length} of {plan.videos} active videos used.</p>
        </div>
      </div>
      <div className="sec"><h2>Your submitted videos</h2></div>
      {videos.length ? (
        <div className="list">
          {videos.map((v) => (
            <div className="row" key={v.id}>
              <div className="vid">
                <Thumb src={v.thumbnail} short={v.isShort} />
                <div className="main">
                  <b>{v.title}</b> {v.hidden && <Tag kind="bad">hidden by moderator{v.hiddenReason ? `: ${v.hiddenReason}` : ""}</Tag>}
                  <br />
                  <span className="small muted">{v.category} · {v.language} · wants {v.feedbackType.toLowerCase()} · added {ago(v.createdAt)}</span>
                  <br />
                  <Tag kind="ok">{v._count.feedback} of {plan.target} reviews</Tag>
                  {v._count.assignments > 0 && <Tag kind="wait">{v._count.assignments} in progress</Tag>}
                  <br />
                  <Ext href={v.url}>Open on YouTube</Ext>
                </div>
              </div>
              <form action={removeVideoAction}>
                <input type="hidden" name="id" value={v.id} />
                <Submit className="sm ghost" confirm="Remove this video from the review rotation?">Remove</Submit>
              </form>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No videos yet. Submit your first one above.</Empty>
      )}
    </>
  );
}
