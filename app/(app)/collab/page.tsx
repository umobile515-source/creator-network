import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCategories, getSettings, planOf } from "@/lib/settings";
import { ago, fmtDate } from "@/lib/format";
import { campaignAction, closeCampaignAction, joinCampaignAction, replyInviteAction } from "../actions";
import Submit from "@/components/Submit";
import ReportButton from "@/components/ReportButton";
import { Empty, Ext, Options, StatusTag, Tag } from "@/components/ui";

export const metadata = { title: "Collaborate" };

export default async function Collab() {
  const u = await requireUser();
  const [s, cats, inc, sent, camps] = await Promise.all([
    getSettings(),
    getCategories(),
    db.invite.findMany({ where: { toId: u.id }, include: { from: { include: { profile: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.invite.findMany({ where: { fromId: u.id }, include: { to: { include: { profile: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.campaign.findMany({
      where: { hidden: false, OR: [{ owner: { status: "APPROVED" } }, { ownerId: u.id }] },
      include: { owner: { include: { profile: true } }, members: { include: { user: { include: { profile: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  ]);
  const canCreate = u.status === "APPROVED" && (planOf(s, u.plan).id !== "free" || u.role !== "CREATOR");
  return (
    <>
      <h1>Collaborate</h1>
      <div className="g2">
        <div>
          <h2>Invitations received</h2>
          {inc.length ? (
            <div className="list">
              {inc.map((i) => (
                <div className="row" key={i.id}>
                  <div className="main">
                    <b>{i.from.profile?.channelName}</b> <span className="small muted">{ago(i.createdAt)} · {i.kind}</span>
                    <p>{i.message}</p>
                    {i.status === "ACCEPTED" && (
                      <p className="small">Contact: {i.from.profile?.contact || "not shared"} · <Ext href={i.from.profile?.channelUrl || ""}>Channel</Ext></p>
                    )}
                  </div>
                  <div className="acts">
                    {i.status === "PENDING" ? (
                      <form action={replyInviteAction} className="acts">
                        <input type="hidden" name="id" value={i.id} />
                        <Submit className="sm" name="status" value="ACCEPTED">Accept</Submit>
                        <Submit className="sm ghost" name="status" value="DECLINED">Decline</Submit>
                      </form>
                    ) : <StatusTag s={i.status} />}
                    <ReportButton type="USER" target={i.fromId} back="/collab" />
                  </div>
                </div>
              ))}
            </div>
          ) : <Empty>No invitations yet.</Empty>}
          <h2 style={{ marginTop: 24 }}>Invitations sent</h2>
          {sent.length ? (
            <div className="list">
              {sent.map((i) => (
                <div className="row" key={i.id}>
                  <div className="main">
                    <b>{i.to.profile?.channelName}</b> <span className="small muted">{ago(i.createdAt)}</span>
                    <p className="small">{i.message}</p>
                    {i.status === "ACCEPTED" && <p className="small">Contact: {i.to.profile?.contact || "not shared"}</p>}
                  </div>
                  <StatusTag s={i.status} />
                </div>
              ))}
            </div>
          ) : <Empty>Find partners in Discover and invite them.</Empty>}
        </div>
        <div>
          <h2>Campaigns</h2>
          <p className="small muted">Campaigns gather creators around a shared theme, like a collab series or a topic week.</p>
          {canCreate ? (
            <details className="inline card" style={{ marginBottom: 12 }}>
              <summary>Start a campaign</summary>
              <form action={campaignAction} style={{ marginTop: 10 }}>
                <label>Title<input name="title" required maxLength={120} /></label>
                <label>Description<textarea name="description" required minLength={10} maxLength={2000} /></label>
                <div className="f2">
                  <label>Category<select name="category"><Options items={cats} /></select></label>
                  <label>Places (0 = unlimited)<input name="slots" type="number" min={0} max={500} defaultValue={0} /></label>
                  <label>Deadline (optional)<input name="deadline" type="date" /></label>
                </div>
                <Submit>Create campaign</Submit>
              </form>
            </details>
          ) : u.status === "APPROVED" ? <p className="small">Creating campaigns is part of the Creator Pro and Studio plans. Anyone can join.</p> : null}
          {camps.length ? (
            <div className="list">
              {camps.map((c) => {
                const joined = c.members.some((m) => m.userId === u.id);
                const own = c.ownerId === u.id;
                const ended = c.closed || (c.deadline && c.deadline < new Date());
                const full = c.slots > 0 && c.members.length >= c.slots;
                return (
                  <div className="row" key={c.id}>
                    <div className="main">
                      <b>{c.title}</b> {ended && <Tag>closed</Tag>}
                      <br />
                      <span className="small muted">by {c.owner.profile?.channelName} · {c.category}{c.deadline ? " · ends " + fmtDate(c.deadline) : ""} · {c.members.length}{c.slots ? "/" + c.slots : ""} joined</span>
                      <p className="small">{c.description}</p>
                      {(own || joined) && c.members.length > 0 && <p className="small">Members: {c.members.map((m) => m.user.profile?.channelName).join(", ")}</p>}
                    </div>
                    <div className="acts">
                      {own ? (
                        <form action={closeCampaignAction}><input type="hidden" name="id" value={c.id} /><Submit className="sm ghost">{c.closed ? "Reopen" : "Close"}</Submit></form>
                      ) : joined ? (
                        <form action={joinCampaignAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="leave" value="1" /><Submit className="sm ghost">Leave</Submit></form>
                      ) : !ended && !full && u.status === "APPROVED" ? (
                        <form action={joinCampaignAction}><input type="hidden" name="id" value={c.id} /><Submit className="sm">Join</Submit></form>
                      ) : full ? <Tag>full</Tag> : null}
                      {!own && <ReportButton type="CAMPAIGN" target={c.id} back="/collab" />}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <Empty>No campaigns yet.</Empty>}
        </div>
      </div>
    </>
  );
}
