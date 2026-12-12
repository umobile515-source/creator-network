import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCategories, getSettings, planOf } from "@/lib/settings";
import { features } from "@/lib/env";
import { ago, fmtDate, perWeek } from "@/lib/format";
import {
  adjustCreditsAction, adjustPointsAction, announcementAction, bulkApproveAction, cancelAssignmentAction, categoryAction, closeEscalationAction,
  expireNowAction, setPlanAction, setRoleAction, setStatusAction, settingsAction, verifyEmailAction,
} from "./actions";
import ReportsList from "@/components/ReportsList";
import Submit from "@/components/Submit";
import { Bars, Empty, Ext, HBars, Options, Pop, Stat, StatusTag, Tabs, Tag } from "@/components/ui";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Admin console" };

type SP = { tab?: string; q?: string; fst?: string; page?: string };

export default async function Admin({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("ADMIN");
  const sp = await searchParams;
  const tab = sp.tab || "overview";
  const s = await getSettings();
  let body: React.ReactNode = null;

  if (tab === "overview") {
    const now = new Date();
    const [byStatus, total, videos, asgDone, asgAll, pend, over, openRep, reqs, esc, signups, fbWeek, cats] = await Promise.all([
      db.user.groupBy({ by: ["status"], _count: true }),
      db.user.count(),
      db.video.count({ where: { removed: false } }),
      db.assignment.count({ where: { status: "DONE" } }),
      db.assignment.count({ where: { status: { not: "CANCELLED" } } }),
      db.assignment.count({ where: { status: "PENDING" } }),
      db.assignment.count({ where: { status: "PENDING", dueAt: { lt: now } } }),
      db.report.count({ where: { status: "OPEN" } }),
      db.user.count({ where: { planRequest: { not: null } } }),
      db.escalation.count({ where: { closed: false } }),
      db.user.findMany({ where: { createdAt: { gt: new Date(Date.now() - 56 * 864e5) } }, select: { createdAt: true } }),
      db.feedback.findMany({ where: { createdAt: { gt: new Date(Date.now() - 56 * 864e5) } }, select: { createdAt: true } }),
      db.profile.groupBy({ by: ["category"], _count: true, orderBy: { _count: { category: "desc" } }, take: 8 }),
    ]);
    const cnt = (st: string) => byStatus.find((b) => b.status === st)?._count || 0;
    body = (
      <>
        <div className="grid">
          <Stat value={total} label="Registered creators (target 1,000)" />
          <Stat value={cnt("PENDING")} label="Awaiting approval" hot={cnt("PENDING") > 0} />
          <Stat value={cnt("APPROVED")} label="Approved" />
          <Stat value={cnt("SUSPENDED") + cnt("BANNED")} label="Suspended or banned" />
          <Stat value={videos} label="Active videos" />
          <Stat value={(asgAll ? Math.round((asgDone / asgAll) * 100) : 0) + "%"} label={`Assignment completion (${asgDone}/${asgAll})`} />
          <Stat value={pend} label={`Pending assignments (${over} overdue)`} hot={over > 0} />
          <Stat value={openRep} label="Open reports" hot={openRep > 0} />
          <Stat value={reqs} label="Plan requests" hot={reqs > 0} />
          <Stat value={esc} label="Open moderator escalations" hot={esc > 0} />
        </div>
        <div className="g2" style={{ marginTop: 20 }}>
          <div className="card"><h3>Progress to 1,000 creators</h3><HBars rows={[{ l: "Registered", v: total, max: 1000 }, { l: "Approved", v: cnt("APPROVED"), max: 1000 }]} /></div>
          <div className="card"><h3>Top categories</h3>{cats.length ? <HBars rows={cats.map((c) => ({ l: c.category, v: c._count }))} /> : <Empty>No creators yet.</Empty>}</div>
          <div className="card"><h3>Sign-ups per week</h3><Bars data={perWeek(signups.map((x) => x.createdAt))} label="Sign-ups per week" /></div>
          <div className="card"><h3>Feedback written per week</h3><Bars data={perWeek(fbWeek.map((x) => x.createdAt))} label="Feedback per week" /></div>
        </div>
        <div className="card" style={{ marginTop: 20 }}>
          <h3>Services</h3>
          <p className="small">
            Email: {features.email() ? <Tag kind="ok">on</Tag> : <Tag kind="bad">off</Tag>} Google sign-in: {features.google() ? <Tag kind="ok">on</Tag> : <Tag kind="bad">off</Tag>} YouTube Data API: {features.youtube() ? <Tag kind="ok">on</Tag> : <Tag kind="bad">off</Tag>} Stripe payments: {features.stripe() ? <Tag kind="ok">on</Tag> : <Tag kind="bad">off</Tag>}
          </p>
          <p className="small muted">Services marked off need keys in the server settings. The README explains each one step by step.</p>
        </div>
      </>
    );
  } else if (tab === "creators") {
    const q = (sp.q || "").trim().slice(0, 80);
    const page = Math.max(0, parseInt(sp.page || "0") || 0);
    const where: Prisma.UserWhereInput = {
      ...(sp.fst ? (sp.fst === "FLAGGED" ? { flagged: true } : sp.fst === "UNVERIFIED" ? { emailVerified: null } : { status: sp.fst as any }) : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { creatorId: { contains: q, mode: "insensitive" } }, { profile: { channelName: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [list, n] = await Promise.all([
      db.user.findMany({ where, include: { profile: true, _count: { select: { videos: { where: { removed: false } }, feedback: true } } }, orderBy: { createdAt: "desc" }, skip: page * 50, take: 50 }),
      db.user.count({ where }),
    ]);
    const link = (p: number) => `/admin?tab=creators&q=${encodeURIComponent(q)}&fst=${sp.fst || ""}&page=${p}`;
    body = (
      <>
        <form method="get" className="f2">
          <input type="hidden" name="tab" value="creators" />
          <label>Search<input name="q" defaultValue={q} placeholder="Name, email, channel or Creator ID" /></label>
          <label>Status<select name="fst" defaultValue={sp.fst || ""}>
            <option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="SUSPENDED">Suspended</option><option value="BANNED">Banned</option><option value="FLAGGED">Flagged by moderators</option><option value="UNVERIFIED">Email not confirmed</option>
          </select></label>
          <label>&nbsp;<button type="submit" className="full">Filter</button></label>
        </form>
        <div className="acts" style={{ marginBottom: 12 }}>
          <form action={bulkApproveAction}><Submit className="sm" confirm="Approve every pending creator who confirmed their email?">Approve all pending with confirmed email</Submit></form>
          <a className="btn sm ghost" href="/api/export?type=creators">Export creators (CSV)</a>
        </div>
        <p className="small muted">{n} creators</p>
        {list.length ? (
          <div className="list">
            {list.map((x) => (
              <div className="row" key={x.id}>
                <div className="main">
                  <b>{x.profile?.channelName || "(no channel yet)"}</b> <StatusTag s={x.status} /> {x.role !== "CREATOR" && <Tag kind="ok">{x.role.toLowerCase()}</Tag>} {x.flagged && <Tag kind="bad">flagged</Tag>} {!x.emailVerified && <Tag kind="wait">email not confirmed</Tag>}
                  <br />
                  <span className="small muted">{x.name} · {x.email} · {x.creatorId} · {x.country} · {x.language} · joined {fmtDate(x.createdAt)}</span>
                  <br />
                  <span className="small">{x.profile?.category} · {x._count.videos} videos · {x._count.feedback} reviews · {x.reviewCredits} credits · {x.points} pts · {planOf(s, x.plan).name}{x.profile ? <> · <Ext href={x.profile.channelUrl}>channel</Ext></> : null}{x.profile?.channelVerified ? " · verified" : ""}</span>
                  {x.flagNote && <p className="small">Moderator note: {x.flagNote}</p>}
                  {x.statusReason && <p className="small muted">Reason: {x.statusReason}</p>}
                </div>
                {x.id !== me.id && (
                  <div className="acts">
                    <form action={setStatusAction} className="acts">
                      <input type="hidden" name="id" value={x.id} />
                      {x.status !== "APPROVED" && <Submit className="sm" name="status" value="APPROVED">Approve</Submit>}
                      {x.status === "PENDING" && <Submit className="sm ghost" name="status" value="REJECTED">Reject</Submit>}
                    </form>
                    <Pop label="More" title={`Manage ${x.name}`}>
                      <form action={setStatusAction}>
                        <input type="hidden" name="id" value={x.id} />
                        <label>Reason (shown to the creator)<input name="reason" maxLength={300} /></label>
                        <div className="acts">
                          <Submit className="sm" name="status" value="APPROVED">Approve</Submit>
                          <Submit className="sm ghost" name="status" value="REJECTED">Reject</Submit>
                          <Submit className="sm warn" name="status" value="SUSPENDED">Suspend</Submit>
                          <Submit className="sm warn" name="status" value="BANNED" confirm="Ban this account? They will be logged out.">Ban</Submit>
                        </div>
                      </form>
                      <hr />
                      <form action={setRoleAction} className="acts">
                        <input type="hidden" name="id" value={x.id} />
                        <span className="small">Role:</span>
                        <Submit className="sm ghost" name="role" value="CREATOR">Creator</Submit>
                        <Submit className="sm ghost" name="role" value="MODERATOR">Moderator</Submit>
                        <Submit className="sm ghost" name="role" value="ADMIN" confirm="Give this person full admin rights?">Super admin</Submit>
                      </form>
                      <hr />
                      <form action={adjustPointsAction} className="acts">
                        <input type="hidden" name="id" value={x.id} />
                        <input name="delta" type="number" placeholder="+/- points" style={{ maxWidth: 140 }} />
                        <Submit className="sm ghost">Adjust points</Submit>
                      </form>
                      <form action={adjustCreditsAction} className="acts" style={{ marginTop: 10 }}>
                        <input type="hidden" name="id" value={x.id} />
                        <input name="delta" type="number" placeholder="+/- credits" style={{ maxWidth: 140 }} />
                        <Submit className="sm ghost">Adjust review credits</Submit>
                      </form>
                      {!x.emailVerified && (
                        <form action={verifyEmailAction} style={{ marginTop: 10 }}><input type="hidden" name="id" value={x.id} /><Submit className="sm ghost">Mark email as confirmed</Submit></form>
                      )}
                      <p className="small muted">Click More again to close.</p>
                    </Pop>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : <Empty>No creators match.</Empty>}
        <div className="pager">
          {page > 0 && <a className="btn sm ghost" href={link(page - 1)}>Previous</a>}
          {(page + 1) * 50 < n && <a className="btn sm ghost" href={link(page + 1)}>Next</a>}
        </div>
      </>
    );
  } else if (tab === "assign") {
    const list = await db.assignment.findMany({
      where: { status: "PENDING" },
      include: { reviewer: { include: { profile: true } }, video: { include: { owner: { include: { profile: true } } } } },
      orderBy: { dueAt: "asc" },
      take: 150,
    });
    const recent = await db.assignment.groupBy({ by: ["status"], _count: true, where: { createdAt: { gt: new Date(Date.now() - 30 * 864e5) } } });
    body = (
      <>
        <div className="grid" style={{ marginBottom: 16 }}>
          {["PENDING", "DONE", "SKIPPED", "EXPIRED", "CANCELLED"].map((st) => <Stat key={st} value={recent.find((r) => r.status === st)?._count || 0} label={`${st.toLowerCase()} (last 30 days)`} />)}
        </div>
        <div className="acts" style={{ marginBottom: 12 }}>
          <form action={expireNowAction}><Submit className="sm">Return overdue assignments to rotation</Submit></form>
          <a className="btn sm ghost" href="/api/export?type=assignments">Export assignments (CSV)</a>
        </div>
        <p className="small muted">Rules: give-to-get first (videos of members with review credits go out first; each review written earns 1 credit, each assignment of your video spends 1, unreviewed ones are refunded), {s.maxActive} active per creator, {s.dueHours} hours to finish, never own videos, fewest reviews first, then language, points tier and category match. Change these in Settings.</p>
        {list.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Reviewer</th><th>Video</th><th>Owner</th><th>Due</th><th></th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td data-l="Reviewer">{a.reviewer.profile?.channelName}</td>
                    <td data-l="Video">{a.video.title}</td>
                    <td data-l="Owner">{a.video.owner.profile?.channelName}</td>
                    <td data-l="Due">{a.dueAt < new Date() ? <Tag kind="bad">overdue</Tag> : ago(a.dueAt)}</td>
                    <td><form action={cancelAssignmentAction}><input type="hidden" name="id" value={a.id} /><Submit className="sm ghost">Cancel</Submit></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No pending assignments.</Empty>}
      </>
    );
  } else if (tab === "reports") {
    const escs = await db.escalation.findMany({ include: { moderator: true }, orderBy: [{ closed: "asc" }, { createdAt: "desc" }], take: 50 });
    const targets = await db.user.findMany({ where: { id: { in: escs.map((e) => e.targetUserId!).filter(Boolean) } }, include: { profile: true } });
    body = (
      <>
        <h2>Moderator escalations</h2>
        {escs.length ? (
          <div className="list" style={{ marginBottom: 24 }}>
            {escs.map((e) => {
              const t = targets.find((x) => x.id === e.targetUserId);
              return (
                <div className="row" key={e.id}>
                  <div className="main"><b>{e.subject}</b> {e.closed ? <Tag kind="ok">closed</Tag> : <Tag kind="wait">open</Tag>} <span className="small muted">from {e.moderator.name} · {ago(e.createdAt)}</span>{t && <p className="small">About: {t.profile?.channelName || t.name} ({t.creatorId}) <a href={`/admin?tab=creators&q=${t.creatorId}`}>manage</a></p>}<p className="small">{e.details}</p></div>
                  <form action={closeEscalationAction}><input type="hidden" name="id" value={e.id} /><Submit className="sm ghost">{e.closed ? "Reopen" : "Close"}</Submit></form>
                </div>
              );
            })}
          </div>
        ) : <Empty>No escalations.</Empty>}
        <h2>Open reports and complaints</h2>
        <ReportsList status="OPEN" back="/admin?tab=reports" />
      </>
    );
  } else if (tab === "members") {
    const [reqs, counts] = await Promise.all([
      db.user.findMany({ where: { planRequest: { not: null } }, include: { profile: true } }),
      db.user.groupBy({ by: ["plan"], _count: true }),
    ]);
    const paid = await db.user.findMany({ where: { plan: { not: "free" } }, include: { profile: true }, orderBy: { planSince: "desc" }, take: 100 });
    body = (
      <>
        <div className="grid" style={{ marginBottom: 16 }}>
          {s.plans.map((p) => <Stat key={p.id} value={counts.find((c) => c.plan === p.id)?._count || 0} label={`${p.name} members`} />)}
        </div>
        <h2>Plan requests</h2>
        {reqs.length ? (
          <div className="list">
            {reqs.map((x) => (
              <div className="row" key={x.id}>
                <div className="main"><b>{x.profile?.channelName || x.name}</b> <span className="small muted">{x.creatorId} · {x.email}</span><p className="small">Wants {planOf(s, x.planRequest).name} (now on {planOf(s, x.plan).name}). Check that payment with reference {x.creatorId} arrived.</p></div>
                <form action={setPlanAction} className="acts">
                  <input type="hidden" name="id" value={x.id} /><input type="hidden" name="plan" value={x.planRequest!} />
                  <Submit className="sm">Activate</Submit>
                  <Submit className="sm ghost" name="deny" value="1">Decline</Submit>
                </form>
              </div>
            ))}
          </div>
        ) : <Empty>No open requests.</Empty>}
        <h2 style={{ marginTop: 24 }}>Paid members</h2>
        {paid.length ? (
          <div className="list">
            {paid.map((x) => (
              <div className="row" key={x.id}>
                <div className="main"><b>{x.profile?.channelName || x.name}</b> <span className="small muted">{x.creatorId} · {planOf(s, x.plan).name} since {fmtDate(x.planSince)}{x.stripeSubId ? " · Stripe" : " · manual"}</span></div>
                <form action={setPlanAction} className="acts">
                  <input type="hidden" name="id" value={x.id} />
                  <select name="plan" defaultValue={x.plan} style={{ width: "auto" }}>{s.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                  <Submit className="sm ghost">Change plan</Submit>
                </form>
              </div>
            ))}
          </div>
        ) : <Empty>No paid members yet.</Empty>}
        <p className="small muted" style={{ marginTop: 12 }}>To give someone a plan who has not asked, use “Change plan” after searching for them, or ask them to press “Request this plan”.</p>
      </>
    );
  } else if (tab === "content") {
    const [cats, ann] = await Promise.all([getCategories(), db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 20 })]);
    body = (
      <div className="g2">
        <div className="card">
          <h2>Creator categories</h2>
          <form action={categoryAction} className="acts" style={{ marginBottom: 12 }}>
            <input name="name" placeholder="New category" maxLength={60} style={{ maxWidth: 240 }} />
            <Submit className="sm">Add</Submit>
          </form>
          <div className="list">
            {cats.map((c) => (
              <form action={categoryAction} key={c} className="row" style={{ padding: 8 }}>
                <span className="main">{c}</span>
                <input type="hidden" name="delete" value={c} />
                <Submit className="sm ghost" confirm={`Remove the category “${c}”?`}>Remove</Submit>
              </form>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Announcements</h2>
          <form action={announcementAction}>
            <label>Title<input name="title" required maxLength={150} /></label>
            <label>Message<textarea name="body" required maxLength={3000} /></label>
            <Submit>Publish to all approved creators</Submit>
          </form>
          <div className="list" style={{ marginTop: 16 }}>
            {ann.map((a) => (
              <div className="row" key={a.id}>
                <div className="main"><b>{a.title}</b> <span className="small muted">{ago(a.createdAt)}</span><p className="small">{a.body}</p></div>
                <form action={announcementAction}><input type="hidden" name="delete" value={a.id} /><Submit className="sm ghost">Delete</Submit></form>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  } else if (tab === "settings") {
    body = (
      <form action={settingsAction}>
        <fieldset>
          <legend>Accounts and reviews</legend>
          <label className="chk"><input type="checkbox" name="requireApproval" defaultChecked={s.requireApproval} /><span>New creators need admin approval before they can review and collaborate</span></label>
          <label className="chk"><input type="checkbox" name="fillWhenEmpty" defaultChecked={s.fillWhenEmpty} /><span>Give-to-get backup: when no member with review credits has a video waiting, still give reviewers other videos (this uses no credits). Turn off for strict give-to-get.</span></label>
          <div className="f2">
            <label>Active assignments per creator<input type="number" name="maxActive" min={1} max={20} defaultValue={s.maxActive} /></label>
            <label>Hours to finish an assignment<input type="number" name="dueHours" min={12} max={720} defaultValue={s.dueHours} /></label>
            <label>Minimum characters per feedback box<input type="number" name="minChars" min={20} max={1000} defaultValue={s.minChars} /></label>
          </div>
          <label>Languages (comma separated)<input name="languages" defaultValue={s.languages.join(", ")} /></label>
        </fieldset>
        <fieldset>
          <legend>Membership plans</legend>
          {s.plans.map((p) => (
            <div className="f2" key={p.id} style={{ borderBottom: "1px solid var(--line)", marginBottom: 12 }}>
              <label>Plan name ({p.id})<input name={`name_${p.id}`} defaultValue={p.name} /></label>
              <label>Monthly price<input type="number" step="0.01" min={0} name={`price_${p.id}`} defaultValue={p.price} disabled={p.id === "free"} /></label>
              <label>Reviews per video<input type="number" min={1} max={100} name={`target_${p.id}`} defaultValue={p.target} /></label>
              <label>Active videos<input type="number" min={1} max={500} name={`videos_${p.id}`} defaultValue={p.videos} /></label>
              <label style={{ gridColumn: "1/-1" }}>Features (separate with ;)<input name={`features_${p.id}`} defaultValue={p.features} /></label>
            </div>
          ))}
        </fieldset>
        <fieldset>
          <legend>Payment settings</legend>
          <p className="small muted">{features.stripe() ? "Stripe is connected: members pay online and plans switch on automatically. The settings below are used as a fallback." : "Stripe is not connected. Members pay you directly and you activate plans in the Memberships tab."}</p>
          <div className="f2">
            <label>Payment method shown to members<input name="provider" defaultValue={s.payment.provider} maxLength={100} /></label>
            <label>Currency<input name="currency" defaultValue={s.payment.currency} maxLength={10} /></label>
            <label>Payment page link (optional, https)<input name="checkoutUrl" defaultValue={s.payment.checkoutUrl} /></label>
          </div>
          <label>Payment instructions<textarea name="instructions" defaultValue={s.payment.instructions} maxLength={2000} placeholder="e.g. bank account details or mobile wallet number" /></label>
        </fieldset>
        <Submit>Save settings</Submit>
      </form>
    );
  } else if (tab === "export") {
    const logs = await db.auditLog.findMany({ include: { actor: true }, orderBy: { createdAt: "desc" }, take: 60 });
    body = (
      <>
        <div className="card" style={{ marginBottom: 20 }}>
          <h2>Export data</h2>
          <p className="small muted">CSV files open in Excel or Google Sheets. They contain personal data, so store them safely.</p>
          <div className="acts">
            {[["creators", "Creators"], ["videos", "Videos"], ["feedback", "Feedback"], ["assignments", "Assignments"], ["reports", "Reports"], ["stats", "Channel stats"]].map(([k, l]) => (
              <a key={k} className="btn sm ghost" href={`/api/export?type=${k}`}>{l}</a>
            ))}
          </div>
        </div>
        <h2>Activity log</h2>
        {logs.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>{logs.map((l) => <tr key={l.id}><td>{ago(l.createdAt)}</td><td>{l.actor?.name || "system"}</td><td>{l.action}</td><td className="small">{l.target}</td><td className="small">{l.details}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <Empty>No activity yet.</Empty>}
      </>
    );
  }

  return (
    <>
      <h1>Admin console</h1>
      <Tabs base="/admin" current={tab} tabs={[["overview", "Overview"], ["creators", "Creators"], ["assign", "Assignments"], ["reports", "Reports"], ["members", "Memberships"], ["content", "Categories and announcements"], ["settings", "Settings"], ["export", "Export and log"]]} />
      {body}
    </>
  );
}
