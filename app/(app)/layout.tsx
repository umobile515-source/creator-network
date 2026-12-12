import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { logoutAction } from "../(auth)/actions";
import NavLinks, { type NavItem } from "@/components/NavLinks";
import Flash from "@/components/Flash";
import Logo from "@/components/Logo";
import Submit from "@/components/Submit";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const [pending, unread, openReports] = await Promise.all([
    db.assignment.count({ where: { reviewerId: u.id, status: "PENDING" } }),
    db.notification.count({ where: { userId: u.id, createdAt: { gt: u.notifSeenAt } } }),
    u.role !== "CREATOR" ? db.report.count({ where: { status: "OPEN" } }) : Promise.resolve(0),
  ]);
  const items: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/videos", label: "My videos" },
    { href: "/reviews", label: "Review queue", badge: pending },
    { href: "/feedback", label: "Feedback received" },
    { href: "/discover", label: "Discover" },
    { href: "/collab", label: "Collaborate" },
    { href: "/analytics", label: "Analytics" },
    { href: "/membership", label: "Membership" },
    { href: "/profile", label: "Profile" },
    { href: "/notifications", label: "Notifications", badge: unread },
  ];
  if (u.role !== "CREATOR") items.push({ sep: "Staff" }, { href: "/moderation", label: "Moderation", badge: openReports });
  if (u.role === "ADMIN") items.push({ href: "/admin", label: "Admin console" });
  return (
    <div className="app">
      <aside className="side">
        <Link className="brand" href="/dashboard" style={{ color: "#fff" }}>
          <Logo /> Creator Network
        </Link>
        <NavLinks items={items} />
        <div className="who">
          <b>{u.profile?.channelName || u.name}</b>
          {u.creatorId} · {u.role === "ADMIN" ? "Super admin" : u.role === "MODERATOR" ? "Moderator" : "Creator"}
          <form action={logoutAction}>
            <Submit className="sm">Log out</Submit>
          </form>
        </div>
      </aside>
      <main>
        <header className="top">
          <span className="small muted">Signed in as {u.email}</span>
          <div className="acts">
            <Link className="bell" href="/notifications" aria-label={`Notifications, ${unread} unread`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" /></svg>
              {unread ? <span className="pill">{unread}</span> : null}
            </Link>
            <form action={logoutAction}>
              <Submit className="ghost sm">Log out</Submit>
            </form>
          </div>
        </header>
        <div className="view">
          {u.status === "PENDING" && <div className="banner">Your account is waiting for admin approval. You can edit your profile and add videos; reviews and collaboration start once you are approved.</div>}
          {u.status === "SUSPENDED" && <div className="banner bad">Your account is suspended{u.statusReason ? `: ${u.statusReason}` : ""}. You can read your data but cannot take part until the admin lifts it.</div>}
          {u.status === "REJECTED" && <div className="banner bad">Your registration was not approved{u.statusReason ? `: ${u.statusReason}` : ""}. Update your profile and contact the admin if you think this is a mistake.</div>}
          <Suspense><Flash /></Suspense>
          {children}
        </div>
      </main>
    </div>
  );
}
