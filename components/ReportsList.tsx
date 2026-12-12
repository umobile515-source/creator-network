import { db } from "@/lib/db";
import { ago } from "@/lib/format";
import { resolveReportAction, hideAction } from "@/app/(app)/moderation/actions";
import Submit from "./Submit";
import { Empty, Ext, StatusTag, Tag } from "./ui";

/** Report queue shared by the moderation and admin consoles. */
export default async function ReportsList({ status, back }: { status: "OPEN" | "ALL"; back: string }) {
  const reports = await db.report.findMany({
    where: status === "OPEN" ? { status: "OPEN" } : {},
    include: { reporter: { include: { profile: true } }, resolvedBy: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const ids = (t: string) => reports.filter((r) => r.targetType === t).map((r) => r.targetId);
  const [users, videos, fbs, camps] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids("USER") } }, include: { profile: true } }),
    db.video.findMany({ where: { id: { in: ids("VIDEO") } }, include: { owner: { include: { profile: true } } } }),
    db.feedback.findMany({ where: { id: { in: ids("FEEDBACK") } }, include: { reviewer: { include: { profile: true } } } }),
    db.campaign.findMany({ where: { id: { in: ids("CAMPAIGN") } } }),
  ]);
  if (!reports.length) return <Empty>No reports in this view.</Empty>;
  return (
    <div className="list">
      {reports.map((r) => {
        let what: React.ReactNode = "Removed item";
        let hidden: boolean | null = null;
        if (r.targetType === "USER") {
          const x = users.find((u) => u.id === r.targetId);
          if (x) what = <>Creator <b>{x.profile?.channelName || x.name}</b> ({x.creatorId}, {x.status.toLowerCase()}) · <Ext href={x.profile?.channelUrl || ""}>channel</Ext></>;
        } else if (r.targetType === "VIDEO") {
          const x = videos.find((v) => v.id === r.targetId);
          if (x) { hidden = x.hidden; what = <>Video <b>{x.title}</b> by {x.owner.profile?.channelName} · <Ext href={x.url}>open</Ext></>; }
        } else if (r.targetType === "FEEDBACK") {
          const x = fbs.find((f) => f.id === r.targetId);
          if (x) { hidden = x.hidden; what = <>Feedback by <b>{x.reviewer.profile?.channelName}</b>: “{x.good.slice(0, 140)}” / “{x.improve.slice(0, 140)}”</>; }
        } else {
          const x = camps.find((c) => c.id === r.targetId);
          if (x) { hidden = x.hidden; what = <>Campaign <b>{x.title}</b>: {x.description.slice(0, 160)}</>; }
        }
        return (
          <div className="row" key={r.id}>
            <div className="main">
              <StatusTag s={r.status} /> <Tag kind="bad">{r.reason}</Tag> <span className="small muted">from {r.reporter.profile?.channelName || r.reporter.name} · {ago(r.createdAt)}</span>
              <p className="small">{what}</p>
              {r.details && <p className="small"><b>Details:</b> {r.details}</p>}
              {r.resolution && <p className="small muted">Resolution by {r.resolvedBy?.name}: {r.resolution}</p>}
            </div>
            <div className="acts" style={{ flexDirection: "column", alignItems: "stretch" }}>
              {hidden !== null && (
                <form action={hideAction}>
                  <input type="hidden" name="_back" value={back} />
                  <input type="hidden" name="type" value={r.targetType} />
                  <input type="hidden" name="id" value={r.targetId} />
                  <input type="hidden" name="hide" value={hidden ? "0" : "1"} />
                  <input type="hidden" name="reason" value={r.reason} />
                  <Submit className="sm ghost">{hidden ? "Unhide content" : "Hide content"}</Submit>
                </form>
              )}
              <form action={resolveReportAction} className="acts">
                <input type="hidden" name="_back" value={back} />
                <input type="hidden" name="id" value={r.id} />
                {r.status === "OPEN" ? (
                  <>
                    <input name="resolution" placeholder="Note (optional)" style={{ minWidth: 180 }} />
                    <Submit className="sm" name="status" value="RESOLVED">Resolve</Submit>
                    <Submit className="sm ghost" name="status" value="DISMISSED">Dismiss</Submit>
                  </>
                ) : (
                  <Submit className="sm ghost" name="status" value="OPEN">Reopen</Submit>
                )}
              </form>
            </div>
          </div>
        );
      })}
    </div>
  );
}
