import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import Logo from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function Home() {
  const u = await getUser();
  if (u) redirect("/dashboard");
  const creators = await db.user.count({ where: { status: "APPROVED" } }).catch(() => 0);
  return (
    <div className="landing">
      <header>
        <Link className="brand" href="/">
          <Logo /> Creator Network
        </Link>
        <div className="acts">
          <Link className="btn ghost" href="/login">Log in</Link>
          <Link className="btn" href="/register">Join free</Link>
        </div>
      </header>
      <section className="hero">
        <div>
          <h1>Grow your channel with honest feedback from real creators</h1>
          <p>Submit your videos, get constructive reviews from creators who match your topic and language, find collaboration partners and track your growth.</p>
          <div className="acts">
            <Link className="btn" href="/register">Create your creator profile</Link>
          </div>
          <p className="small">{creators.toLocaleString("en-US")} approved creators so far. Our first goal: 1,000.</p>
        </div>
      </section>
      <div className="grid">
        <div className="card"><h3>Rotating peer reviews</h3><p className="small">Each video is matched with reviewers who share your category and language. Videos with the fewest reviews go first, and nobody reviews their own work.</p></div>
        <div className="card"><h3>Constructive feedback</h3><p className="small">Reviewers rate the hook, value, audio, editing and packaging, and write what works and what to improve.</p></div>
        <div className="card"><h3>Real collaboration</h3><p className="small">Discover creators open to collaborating, send invitations and join campaigns.</p></div>
        <div className="card"><h3>Growth tracking</h3><p className="small">Connect your channel with Google to see subscribers and views over time.</p></div>
      </div>
      <div className="banner" style={{ marginTop: 24 }}>
        <b>Fair play promise.</b> Creator Network follows YouTube&apos;s policies. We never organise subscribe-for-subscribe, like swaps, paid views or watch-time exchanges, and we never ask for your YouTube password.
      </div>
    </div>
  );
}
