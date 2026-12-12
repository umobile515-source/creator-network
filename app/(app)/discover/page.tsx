import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCategories, getSettings, planOf, COLLAB_KINDS } from "@/lib/settings";
import { partnerScore, pointsTier } from "@/lib/matching-core";
import { inviteAction } from "../actions";
import Submit from "@/components/Submit";
import ReportButton from "@/components/ReportButton";
import { Empty, Ext, Options, Pop, Tabs, Tag, Thumb } from "@/components/ui";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Discover" };

type SP = { tab?: string; q?: string; cat?: string; lang?: string };

export default async function Discover({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = ["creators", "showcase", "suggested"].includes(sp.tab || "") ? sp.tab! : "suggested";
  const u = await requireUser();
  const [s, cats] = await Promise.all([getSettings(), getCategories()]);
  const q = (sp.q || "").trim().slice(0, 80);
  const cat = sp.cat || "";
  const lang = sp.lang || "";
  const back = `/discover?tab=${tab}`;

  const filters = (
    <form method="get" className="f2" action="/discover">
      <input type="hidden" name="tab" value={tab} />
      <label>Search<input name="q" defaultValue={q} placeholder="Name, channel or topic" /></label>
      <label>Category<select name="cat" defaultValue={cat}><Options items={cats} empty="All" /></select></label>
      <label>Language<select name="lang" defaultValue={lang}><Options items={s.languages} empty="All" /></select></label>
      <label>&nbsp;<button type="submit" className="full">Filter</button></label>
    </form>
  );

  if (tab === "showcase") {
    const where: Prisma.VideoWhereInput = {
      removed: false, hidden: false, owner: { status: "APPROVED" },
      ...(cat ? { category: cat } : {}), ...(lang ? { language: lang } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
    };
    const vids = await db.video.findMany({ where, include: { owner: { include: { profile: true } } }, orderBy: { createdAt: "desc" }, take: 120 });
    const rank = (v: (typeof vids)[number]) => (planOf(s, v.owner.plan).id === "studio" ? 10 : 0) + pointsTier(v.owner.points);
    vids.sort((a, b) => rank(b) - rank(a) || +b.createdAt - +a.createdAt);
    return (
      <>
        <h1>Discover</h1>
        <Tabs base="/discover" current={tab} tabs={[["suggested", "Suggested partners"], ["creators", "All creators"], ["showcase", "Video showcase"]]} />
        {filters}
        <p className="small muted">Browse videos by topic and open the ones that genuinely interest you. Nothing here is tracked or rewarded.</p>
        {vids.length ? (
          <div className="list">
            {vids.slice(0, 60).map((v) => (
              <div className="row" key={v.id}>
                <div className="vid">
                  <Thumb src={v.thumbnail} short={v.isShort} />
                  <div className="main">
                    <b>{v.title}</b>
                    <br />
                    <span className="small muted">{v.owner.profile?.channelName} · {v.category} · {v.language}</span>
                    {planOf(s, v.owner.plan).id === "studio" && <Tag kind="ok">featured</Tag>}
                    {pointsTier(v.owner.points) >= 2 && <Tag kind="ok">top reviewer</Tag>}
                    <br />
                    <Ext href={v.url}>Watch on YouTube</Ext>
                  </div>
                </div>
                {v.ownerId !== u.id && <ReportButton type="VIDEO" target={v.id} back={back} />}
              </div>
            ))}
          </div>
        ) : <Empty>No videos match.</Empty>}
      </>
    );
  }

  const profileWhere: Prisma.ProfileWhereInput = {
    ...(cat ? { category: cat } : {}),
    ...(tab === "suggested" ? { openCollab: true } : {}),
  };
  const and: Prisma.UserWhereInput[] = [];
  if (lang) and.push({ OR: [{ language: lang }, { profile: { prefLanguages: { has: lang } } }] });
  if (q)
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { profile: { channelName: { contains: q, mode: "insensitive" } } },
        { profile: { description: { contains: q, mode: "insensitive" } } },
        { profile: { collabNote: { contains: q, mode: "insensitive" } } },
      ],
    });
  const where: Prisma.UserWhereInput = { id: { not: u.id }, status: "APPROVED", profile: { is: profileWhere }, AND: and };
  const people = await db.user.findMany({
    where,
    include: {
      profile: true,
      stats: { orderBy: { date: "desc" }, take: 1 },
      _count: { select: { videos: { where: { removed: false } }, feedback: { where: { hidden: false } } } },
    },
    take: 300,
    orderBy: { points: "desc" },
  });
  const mySubs = (await db.statSnapshot.findFirst({ where: { userId: u.id }, orderBy: { date: "desc" } }))?.subscribers;
  const me = { id: u.id, category: u.profile!.category, language: u.language, prefCategories: u.profile!.prefCategories, prefLanguages: u.profile!.prefLanguages, subscribers: mySubs, openCollab: true };
  const scored = people.map((x) => ({
    x,
    score: partnerScore(me, { id: x.id, category: x.profile!.category, language: x.language, prefCategories: x.profile!.prefCategories, subscribers: x.stats[0]?.subscribers, openCollab: x.profile!.openCollab }) + pointsTier(x.points),
  }));
  if (tab === "suggested") scored.sort((a, b) => b.score - a.score);
  const sentTo = new Set((await db.invite.findMany({ where: { fromId: u.id, status: "PENDING" }, select: { toId: true } })).map((i) => i.toId));
  const canInvite = u.status === "APPROVED";
  return (
    <>
      <h1>Discover</h1>
      <Tabs base="/discover" current={tab} tabs={[["suggested", "Suggested partners"], ["creators", "All creators"], ["showcase", "Video showcase"]]} />
      {filters}
      {tab === "suggested" && <p className="small muted">Creators open to collaboration, ranked by shared category and language, similar channel size and how helpful their feedback is.</p>}
      {scored.length ? (
        <div className="grid">
          {scored.slice(0, 90).map(({ x }) => {
            const p = x.profile!;
            return (
              <div className="card" key={x.id}>
                <h3>{p.channelName} {p.channelVerified && <span title="Verified with Google">✓</span>}</h3>
                <p className="small muted">{x.name} · {x.country} · {x.language}</p>
                <Tag>{p.category}</Tag>
                {p.openCollab && <Tag kind="ok">open to collaborate</Tag>}
                {x.points > 0 && <Tag>{x.points} pts</Tag>}
                <p className="small">{p.description.slice(0, 160)}</p>
                {p.collabNote && <p className="small"><b>Looking for:</b> {p.collabNote}</p>}
                <p className="small">{x._count.videos} videos · {x._count.feedback} reviews given · {x.creatorId}</p>
                <p className="small"><Ext href={p.channelUrl}>Visit channel</Ext></p>
                <div className="acts">
                  {canInvite && p.openCollab && (sentTo.has(x.id) ? <Tag kind="wait">invitation sent</Tag> : (
                    <Pop label="Invite" title={`Invite ${p.channelName}`} className="btn sm">
                      <form action={inviteAction}>
                        <input type="hidden" name="to" value={x.id} />
                        <input type="hidden" name="_back" value={back} />
                        <label>Kind of collaboration<select name="kind"><Options items={COLLAB_KINDS} /></select></label>
                        <label>Your message<textarea name="message" required minLength={20} maxLength={1000} placeholder="Introduce yourself and your idea." /></label>
                        <Submit>Send invitation</Submit>
                      </form>
                      <p className="small muted">Click Invite again to close.</p>
                    </Pop>
                  ))}
                  <ReportButton type="USER" target={x.id} back={back} />
                </div>
              </div>
            );
          })}
        </div>
      ) : <Empty>No creators match yet.</Empty>}
    </>
  );
}
