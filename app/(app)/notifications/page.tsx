import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ago } from "@/lib/format";
import { markSeenAction } from "../actions";
import Submit from "@/components/Submit";
import { Empty, Tag } from "@/components/ui";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const u = await requireUser();
  const [list, ann] = await Promise.all([
    db.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <div className="sec" style={{ marginTop: 0 }}>
        <h1 style={{ margin: 0 }}>Notifications</h1>
        <form action={markSeenAction}><Submit className="ghost sm">Mark all as read</Submit></form>
      </div>
      {list.length ? (
        <div className="list">
          {list.map((n) => (
            <Link key={n.id} href={n.link} className="row" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="main">{n.createdAt > u.notifSeenAt && <Tag kind="wait">new</Tag>} {n.text}</span>
              <span className="small muted">{ago(n.createdAt)}</span>
            </Link>
          ))}
        </div>
      ) : <Empty>No notifications yet.</Empty>}
      {ann.length > 0 && (
        <>
          <div className="sec"><h2>Announcements</h2></div>
          <div className="list">
            {ann.map((a) => (
              <div className="row" key={a.id}><div className="main"><b>{a.title}</b> <span className="small muted">{ago(a.createdAt)}</span><p style={{ whiteSpace: "pre-wrap" }}>{a.body}</p></div></div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
