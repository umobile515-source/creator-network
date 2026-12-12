import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIMENSIONS } from "@/lib/settings";
import { ago } from "@/lib/format";
import { rateFeedbackAction } from "../actions";
import Submit from "@/components/Submit";
import ReportButton from "@/components/ReportButton";
import { Empty, HBars, Thumb } from "@/components/ui";

export const metadata = { title: "Feedback received" };

export default async function FeedbackPage() {
  const u = await requireUser();
  const videos = await db.video.findMany({
    where: { ownerId: u.id },
    include: { feedback: { where: { hidden: false }, orderBy: { createdAt: "desc" }, include: { reviewer: { include: { profile: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  const withFb = videos.filter((v) => v.feedback.length);
  return (
    <>
      <h1>Feedback received</h1>
      <p className="muted">Rate each review. Helpful ratings give the reviewer points and help us spot low-effort feedback.</p>
      {!withFb.length && <Empty>No feedback yet. Submit videos and keep reviewing others; the rotation will reach your videos.</Empty>}
      {withFb.map((v) => {
        const avg = (k: string) => v.feedback.reduce((s, f) => s + (f as any)[k], 0) / v.feedback.length;
        return (
          <section className="card" key={v.id} style={{ marginBottom: 20 }}>
            <div className="vid">
              <Thumb src={v.thumbnail} short={v.isShort} />
              <div className="main">
                <h2>{v.title}</h2>
                <p className="small muted">{v.feedback.length} reviews{v.removed ? " · removed from rotation" : ""}</p>
              </div>
            </div>
            <div style={{ maxWidth: 520, margin: "12px 0" }}>
              <HBars rows={DIMENSIONS.map(([k, l]) => ({ l, v: avg(k), max: 5, t: avg(k).toFixed(1) }))} />
            </div>
            <div className="list">
              {v.feedback.map((f) => (
                <div className="row" key={f.id}>
                  <div className="main">
                    <b>{f.reviewer.profile?.channelName || f.reviewer.name}</b> <span className="small muted">{ago(f.createdAt)}</span>
                    <p className="small"><b>What works:</b> {f.good}</p>
                    <p className="small"><b>To improve:</b> {f.improve}</p>
                    {f.timestamps && <p className="small"><b>Timestamps:</b> {f.timestamps}</p>}
                    <p className="small muted">Hook {f.hook} · Value {f.value} · Audio {f.audio} · Editing {f.visual} · Packaging {f.packaging}</p>
                  </div>
                  <div className="acts" style={{ flexDirection: "column", alignItems: "flex-end" }}>
                    <form action={rateFeedbackAction} className="stars" aria-label="How helpful was this feedback?">
                      <input type="hidden" name="id" value={f.id} />
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Submit key={n} name="helpful" value={String(n)} className={"sm" + (f.helpful === n ? "" : " ghost")}>{`${n}★`}</Submit>
                      ))}
                    </form>
                    <span className="small muted">{f.helpful ? `You rated ${f.helpful}/5` : "How helpful was it?"}</span>
                    <ReportButton type="FEEDBACK" target={f.id} back="/feedback" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
