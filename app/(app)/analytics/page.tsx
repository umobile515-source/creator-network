import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { GOOGLE_YT } from "@/lib/google";
import { num, perWeek } from "@/lib/format";
import { deleteSnapshotAction, refreshYoutubeAction, snapshotAction } from "../actions";
import Submit from "@/components/Submit";
import { Bars, Empty, Stat } from "@/components/ui";

export const metadata = { title: "Analytics" };

export default async function Analytics() {
  const u = await requireUser();
  const [stats, given, received, yt] = await Promise.all([
    db.statSnapshot.findMany({ where: { userId: u.id }, orderBy: { date: "asc" } }),
    db.feedback.findMany({ where: { reviewerId: u.id }, select: { createdAt: true, qualityPoints: true, helpfulPoints: true, helpful: true } }),
    db.feedback.findMany({ where: { video: { ownerId: u.id }, hidden: false }, select: { createdAt: true } }),
    db.oAuthAccount.findFirst({ where: { userId: u.id, provider: "google", scope: { contains: GOOGLE_YT } } }),
  ]);
  const first = stats[0], last = stats[stats.length - 1];
  const delta = (k: "subscribers" | "views") => (first && last && first !== last ? Number(last[k]) - Number(first[k]) : 0);
  const rated = given.filter((g) => g.helpful != null);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <h1>Analytics</h1>
      <div className="banner small">
        {features.google() ? (
          yt ? (
            <>Your YouTube channel is connected{u.profile?.channelVerified ? " and verified" : ""}. <form action={refreshYoutubeAction} style={{ display: "inline" }}><Submit className="sm">Update numbers from YouTube</Submit></form></>
          ) : (
            <>Connect your YouTube channel with Google (read-only) to verify it and load your subscriber and view counts automatically. <a className="btn sm" href="/auth/google?connect=youtube">Connect YouTube</a></>
          )
        ) : (
          <>Automatic channel numbers turn on when the admin sets up Google sign-in. Until then, log a snapshot from YouTube Studio each week.</>
        )}
      </div>
      <div className="grid">
        <Stat value={last ? num(last.subscribers) : "–"} label={`Subscribers${stats.length > 1 ? ` (${delta("subscribers") >= 0 ? "+" : ""}${num(delta("subscribers"))} since ${first.date.toISOString().slice(0, 10)})` : ""}`} />
        <Stat value={last ? num(last.views) : "–"} label={`Total views${stats.length > 1 ? ` (${delta("views") >= 0 ? "+" : ""}${num(delta("views"))})` : ""}`} />
        <Stat value={given.length} label="Feedback given" />
        <Stat value={received.length} label="Feedback received" />
        <Stat value={Math.max(0, u.points)} label="Community points" />
        <Stat value={rated.length ? (rated.reduce((s, g) => s + (g.helpful || 0), 0) / rated.length).toFixed(1) + "★" : "–"} label="Average helpfulness of your feedback" />
      </div>
      <div className="g2" style={{ marginTop: 20 }}>
        <div className="card">
          <h3>Subscribers</h3>
          {stats.length ? <Bars data={stats.slice(-10).map((x) => ({ l: x.date.toISOString().slice(5, 10), v: x.subscribers }))} h={140} label="Subscribers over time" /> : <Empty>No snapshots yet.</Empty>}
        </div>
        <div className="card">
          <h3>Feedback per week</h3>
          <p className="small muted">Given</p>
          <Bars data={perWeek(given.map((f) => f.createdAt))} h={70} label="Feedback given per week" />
          <p className="small muted">Received</p>
          <Bars data={perWeek(received.map((f) => f.createdAt))} h={70} label="Feedback received per week" />
        </div>
      </div>
      <div className="g2" style={{ marginTop: 20 }}>
        <div className="card">
          <h3>Log a snapshot</h3>
          <form action={snapshotAction}>
            <div className="f2">
              <label>Date<input type="date" name="date" required defaultValue={today} max={today} /></label>
              <label>Subscribers<input type="number" name="subscribers" min={0} required /></label>
              <label>Total views<input type="number" name="views" min={0} required /></label>
              <label>Public videos<input type="number" name="videos" min={0} /></label>
            </div>
            <Submit>Save snapshot</Submit>
          </form>
        </div>
        <div className="card">
          <h3>History</h3>
          {stats.length ? (
            <div className="scroll">
              <table>
                <thead><tr><th>Date</th><th>Subscribers</th><th>Views</th><th>Source</th><th></th></tr></thead>
                <tbody>
                  {stats.slice().reverse().map((x) => (
                    <tr key={x.id}>
                      <td>{x.date.toISOString().slice(0, 10)}</td><td>{num(x.subscribers)}</td><td>{num(x.views)}</td><td>{x.source}</td>
                      <td><form action={deleteSnapshotAction}><input type="hidden" name="id" value={x.id} /><Submit className="sm ghost">Delete</Submit></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>Nothing logged yet.</Empty>}
        </div>
      </div>
    </>
  );
}
