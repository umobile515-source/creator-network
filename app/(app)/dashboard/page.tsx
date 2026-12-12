import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings, planOf } from "@/lib/settings";
import { completion } from "@/lib/completion";
import { ago, num, perWeek } from "@/lib/format";
import { Bars, Empty, Stat, StatusTag } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const u = await requireUser();
  const p = u.profile!;
  const since = new Date(Date.now() - 8 * 7 * 864e5);
  const [s, videos, pending, done, received, invites, given, stats, notes, ann] = await Promise.all([
    getSettings(),
    db.video.count({ where: { ownerId: u.id, removed: false } }),
    db.assignment.count({ where: { reviewerId: u.id, status: "PENDING" } }),
    db.assignment.count({ where: { reviewerId: u.id, status: "DONE" } }),
    db.feedback.findMany({ where: { video: { ownerId: u.id }, hidden: false }, select: { createdAt: true }, orderBy: { createdAt: "desc" } }),
    db.invite.count({ where: { toId: u.id, status: "PENDING" } }),
    db.feedback.findMany({ where: { reviewerId: u.id, createdAt: { gt: since } }, select: { createdAt: true } }),
    db.statSnapshot.findMany({ where: { userId: u.id }, orderBy: { date: "asc" }, take: 60 }),
    db.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 2 }),
  ]);
  const plan = planOf(s, u.plan);
  const comp = completion(u, p, videos, stats.length);
  const first = stats[0], last = stats[stats.length - 1];
  return (
    <>
      <section className="hero">
        <div>
          <h1>Hi {u.name.split(" ")[0]}</h1>
          <div className="meta">
            <span>{p.channelName}</span>
            <span>{u.creatorId}</span>
            <span>{p.category}</span>
            <span>{plan.name} plan</span>
            <span>Status: {u.status.toLowerCase()}</span>
            {p.channelVerified && <span>✓ verified channel</span>}
          </div>
          <p style={{ marginTop: 12 }}>
            <Link className="btn" href="/reviews">{pending ? `Continue reviewing (${pending})` : "Review videos to earn credits"}</Link>
          </p>
        </div>
        <div className="ring" style={{ ["--p" as string]: comp.pct }} role="img" aria-label={`Profile ${comp.pct}% complete`}>
          <div><span><b>{comp.pct}%</b>profile</span></div>
        </div>
      </section>
      {ann.map((a) => (
        <div className="banner" key={a.id}><b>{a.title}</b> <span className="small muted">{ago(a.createdAt)}</span><p style={{ margin: "4px 0 0" }}>{a.body}</p></div>
      ))}
      <div className="banner">
        <b>Give to get.</b> You have <b>{Math.max(0, u.reviewCredits)}</b> review credit{u.reviewCredits === 1 ? "" : "s"}. Each review you write earns 1 credit, and each credit sends one of your videos to one more reviewer.
        {u.reviewCredits <= 0 && " Start by reviewing other creators' videos, so yours get reviewed too."}
      </div>
      <div className="grid">
        <Stat value={Math.max(0, u.reviewCredits)} label="Review credits (reviews your videos can receive)" hot={u.reviewCredits <= 0} />
        <Stat value={videos} label={`Videos submitted (of ${plan.videos})`} />
        <Stat value={pending} label="Pending review assignments" hot={pending > 0} />
        <Stat value={done} label="Completed reviews" />
        <Stat value={received.length} label="Feedback received" />
        <Stat value={invites} label="Collaboration invitations" hot={invites > 0} />
        <Stat value={last ? num(last.subscribers) : "–"} label={first && last && first !== last ? `Subscribers (${last.subscribers - first.subscribers >= 0 ? "+" : ""}${num(last.subscribers - first.subscribers)})` : "Subscribers"} />
      </div>
      <div className="g2" style={{ marginTop: 20 }}>
        <div className="card">
          <h3>Weekly participation</h3>
          <p className="small muted">Reviews you wrote each week</p>
          <Bars data={perWeek(given.map((g) => g.createdAt))} label="Reviews written per week" />
          <p className="small muted" style={{ marginTop: 12 }}>Feedback you received each week</p>
          <Bars data={perWeek(received.map((g) => g.createdAt))} h={70} label="Feedback received per week" />
        </div>
        <div className="card">
          <h3>Channel growth</h3>
          {stats.length ? (
            <Bars data={stats.slice(-10).map((x) => ({ l: x.date.toISOString().slice(5, 10), v: x.subscribers }))} label="Subscribers over time" />
          ) : (
            <Empty>Connect YouTube or log a snapshot on the <Link href="/analytics">Analytics</Link> page.</Empty>
          )}
        </div>
      </div>
      <div className="g2" style={{ marginTop: 20 }}>
        <div className="card">
          <h3>Finish your profile</h3>
          {comp.missing.length ? (
            <ul className="small">{comp.missing.map((m) => <li key={m}>{m}</li>)}</ul>
          ) : (
            <p>Your profile is complete. Great work!</p>
          )}
          <Link href="/profile" className="btn sm ghost">Edit profile</Link>
        </div>
        <div className="card">
          <div className="sec" style={{ margin: "0 0 8px" }}><h3 style={{ margin: 0 }}>Latest notifications</h3><Link className="small" href="/notifications">See all</Link></div>
          {notes.length ? (
            <div className="list">{notes.map((n) => <Link key={n.id} href={n.link} className="row small" style={{ textDecoration: "none", color: "inherit" }}><span className="main">{n.text}</span><span className="muted">{ago(n.createdAt)}</span></Link>)}</div>
          ) : <Empty>Nothing yet.</Empty>}
        </div>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <h3>Membership</h3>
        <p>You are on the <b>{plan.name}</b> plan: {plan.features}. <StatusTag s={u.status} /></p>
        <Link href="/membership" className="btn sm ghost">Manage membership</Link>
      </div>
    </>
  );
}
