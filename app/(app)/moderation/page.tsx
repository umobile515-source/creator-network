import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ago } from "@/lib/format";
import { suspiciousAccounts } from "@/lib/suspicious";
import { escalateAction, flagAction, hideAction } from "./actions";
import ReportsList from "@/components/ReportsList";
import Submit from "@/components/Submit";
import { Empty, Ext, Tabs, Tag, Thumb } from "@/components/ui";

export const metadata = { title: "Moderation" };

function HideForm({ type, id, hidden, back }: { type: string; id: string; hidden: boolean; back: string }) {
  return (
    <form action={hideAction} className="acts">
      <input type="hidden" name="_back" value={back} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="hide" value={hidden ? "0" : "1"} />
      {!hidden && <input name="reason" placeholder="Reason" maxLength={200} style={{ maxWidth: 200 }} />}
      <Submit className={"sm" + (hidden ? " ghost" : " warn")}>{hidden ? "Unhide" : "Hide"}</Submit>
    </form>
  );
}

export default async function Moderation({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string }> }) {
  const u = await requireRole("ADMIN", "MODERATOR");
  const sp = await searchParams;
  const tab = sp.tab || "reports";
  const back = "/moderation?tab=" + tab;
  let body: React.ReactNode = null;

  if (tab === "reports") {
    const all = sp.view === "all";
    body = (
      <>
        <div className="acts" style={{ marginBottom: 12 }}>
          <a className={"btn sm" + (all ? " ghost" : "")} href="/moderation?tab=reports">Open</a>
          <a className={"btn sm" + (all ? "" : " ghost")} href="/moderation?tab=reports&view=all">All</a>
        </div>
        <ReportsList status={all ? "ALL" : "OPEN"} back={back + (all ? "&view=all" : "")} />
      </>
    );
  } else if (tab === "feedback") {
    const fb = await db.feedback.findMany({ include: { reviewer: { include: { profile: true } }, video: { include: { owner: { include: { profile: true } } } } }, orderBy: { createdAt: "desc" }, take: 80 });
    body = fb.length ? (
      <div className="list">
        {fb.map((f) => (
          <div className="row" key={f.id}>
            <div className="main">
              <b>{f.reviewer.profile?.channelName}</b> → {f.video.owner.profile?.channelName} <span className="small muted">{ago(f.createdAt)} · {f.qualityPoints} quality pts{f.helpful ? ` · rated ${f.helpful}/5` : ""}</span> {f.hidden && <Tag kind="bad">hidden</Tag>}
              <p className="small"><b>Works:</b> {f.good}<br /><b>Improve:</b> {f.improve}</p>
            </div>
            <HideForm type="FEEDBACK" id={f.id} hidden={f.hidden} back={back} />
          </div>
        ))}
      </div>
    ) : <Empty>No feedback yet.</Empty>;
  } else if (tab === "videos") {
    const vids = await db.video.findMany({ where: { removed: false }, include: { owner: { include: { profile: true } } }, orderBy: { createdAt: "desc" }, take: 80 });
    body = vids.length ? (
      <div className="list">
        {vids.map((v) => (
          <div className="row" key={v.id}>
            <div className="vid">
              <Thumb src={v.thumbnail} short={v.isShort} />
              <div className="main">
                <b>{v.title}</b> {v.hidden && <Tag kind="bad">hidden</Tag>}
                <br /><span className="small muted">{v.owner.profile?.channelName} · {v.category} · {ago(v.createdAt)}{v.ytChannel ? ` · YouTube channel: ${v.ytChannel}` : ""}</span>
                {v.description && <p className="small">{v.description}</p>}
                <Ext href={v.url}>Open</Ext>
              </div>
            </div>
            <HideForm type="VIDEO" id={v.id} hidden={v.hidden} back={back} />
          </div>
        ))}
      </div>
    ) : <Empty>No submissions yet.</Empty>;
  } else if (tab === "accounts") {
    const list = await suspiciousAccounts();
    body = list.length ? (
      <div className="list">
        {list.map(({ user: x, why }) => (
          <div className="row" key={x.id}>
            <div className="main">
              <b>{x.profile?.channelName || x.name}</b> <span className="small muted">{x.creatorId} · {x.email} · {x.status.toLowerCase()} · {x.points} pts</span> {x.flagged && <Tag kind="bad">flagged</Tag>}
              <p className="small">{why.map((w) => <Tag key={w} kind="wait">{w}</Tag>)}</p>
              {x.flagNote && <p className="small muted">Note: {x.flagNote}</p>}
              {x.profile && <Ext href={x.profile.channelUrl}>Channel</Ext>}
            </div>
            <form action={flagAction} className="acts">
              <input type="hidden" name="id" value={x.id} />
              <input type="hidden" name="on" value={x.flagged ? "0" : "1"} />
              {!x.flagged && <input name="note" placeholder="Note for the admin" maxLength={300} style={{ maxWidth: 220 }} />}
              <Submit className="sm ghost">{x.flagged ? "Remove flag" : "Flag for admin"}</Submit>
            </form>
          </div>
        ))}
      </div>
    ) : <Empty>No suspicious accounts right now.</Empty>;
  } else if (tab === "escalate") {
    const mine = await db.escalation.findMany({ where: u.role === "ADMIN" ? {} : { moderatorId: u.id }, orderBy: { createdAt: "desc" }, take: 30 });
    body = (
      <div className="g2">
        <form action={escalateAction} className="card">
          <h2>Report a problem to the admin</h2>
          <label>Subject<input name="subject" required maxLength={150} /></label>
          <label>Creator ID (optional)<input name="creatorId" placeholder="CN-XXXXXX" maxLength={20} /></label>
          <label>Details<textarea name="details" required maxLength={3000} /></label>
          <Submit>Send to admin</Submit>
        </form>
        <div>
          <h2>Sent</h2>
          {mine.length ? <div className="list">{mine.map((e) => <div className="row" key={e.id}><div className="main"><b>{e.subject}</b> {e.closed ? <Tag kind="ok">closed</Tag> : <Tag kind="wait">open</Tag>} <span className="small muted">{ago(e.createdAt)}</span><p className="small">{e.details}</p></div></div>)}</div> : <Empty>Nothing sent yet.</Empty>}
        </div>
      </div>
    );
  }
  return (
    <>
      <h1>Moderation</h1>
      <Tabs base="/moderation" current={tab} tabs={[["reports", "Reports"], ["feedback", "Feedback"], ["videos", "Submissions"], ["accounts", "Suspicious accounts"], ["escalate", "Escalate to admin"]]} />
      {body}
    </>
  );
}
