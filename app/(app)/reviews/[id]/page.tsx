import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings, DIMENSIONS } from "@/lib/settings";
import { ago } from "@/lib/format";
import { feedbackAction, skipAction } from "../../actions";
import Submit from "@/components/Submit";
import { Ext, Tag } from "@/components/ui";
import ReviewPlayer from "@/components/ReviewPlayer";
import { MIN_WATCH_SECONDS } from "@/lib/matching-core";

export const metadata = { title: "Write feedback" };

export default async function WriteFeedback({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const a = await db.assignment.findFirst({ where: { id, reviewerId: u.id }, include: { video: { include: { owner: { include: { profile: true } } } } } });
  if (!a) notFound();
  if (a.status !== "PENDING") redirect("/reviews?err=" + encodeURIComponent("This assignment is no longer open."));
  const s = await getSettings();
  const v = a.video;
  return (
    <>
      <h1>Write feedback</h1>
      <div className="card" style={{ marginBottom: 20 }}>
        <h2>{v.title}</h2>
        <p className="small muted">by {v.owner.profile?.channelName} · {v.category} · {v.language} · due {ago(a.dueAt)}</p>
        <Tag>Wants: {v.feedbackType}</Tag>
        {v.audience && <Tag>For: {v.audience}</Tag>}
        {v.description && <p>{v.description}</p>}
        <p className="small muted">Watch the video below. Write your feedback here in the app; you never need to comment, like or subscribe on YouTube. Points come from useful feedback, never from watch time. <Ext href={v.url}>Open on YouTube</Ext></p>
      </div>
      <form action={feedbackAction} className="card">
        <p className="small muted">You earn up to 5 points for detailed, specific feedback (timestamps help), and up to 3 more when the creator rates it helpful. Points move your own videos up the review queue and in Discover.</p>
        <input type="hidden" name="id" value={a.id} />
        <ReviewPlayer videoId={v.youtubeId} min={MIN_WATCH_SECONDS}>
        <h3>Scores (1 = needs work, 5 = excellent)</h3>
        {DIMENSIONS.map(([k, label]) => (
          <div className="rate" key={k} role="radiogroup" aria-label={label}>
            <span style={{ all: "unset" }}>{label}</span>
            <div className="opts">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n}>
                  <input type="radio" name={k} value={n} required aria-label={`${label}: ${n}`} />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        <label>What works well<textarea name="good" required minLength={s.minChars} maxLength={3000} placeholder="Be specific: which moments, choices or skills stood out?" /><small>At least {s.minChars} characters.</small></label>
        <label>What could be improved<textarea name="improve" required minLength={s.minChars} maxLength={3000} placeholder={`Focus on “${v.feedbackType}” if you can. Kind, clear and practical.`} /><small>At least {s.minChars} characters.</small></label>
        <label>Timestamps (optional)<input name="timestamps" maxLength={1000} placeholder="e.g. 0:45 audio dips, 2:10 great transition" /></label>
        <label className="chk"><input type="checkbox" name="honest" required /><span>This is my own honest opinion. I did not copy it or use a template.</span></label>
        <Submit>Send feedback</Submit>
        </ReviewPlayer>
      </form>
      <form action={skipAction} style={{ marginTop: 12 }}>
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="next" value="1" />
        <Submit className="ghost sm">Skip this video and show the next one</Submit>
      </form>
    </>
  );
}
