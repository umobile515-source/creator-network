import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { getCategories, getSettings, COUNTRIES } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { disconnectGoogleAction, passwordAction, profileAction } from "../actions";
import { logoutEverywhereAction } from "../../(auth)/actions";
import Submit from "@/components/Submit";
import ChannelFields from "@/components/ChannelFields";
import { Options, Tag } from "@/components/ui";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const u = await requireUser();
  const p = u.profile!;
  const [s, cats, google, sessions] = await Promise.all([
    getSettings(),
    getCategories(),
    db.oAuthAccount.findFirst({ where: { userId: u.id, provider: "google" } }),
    db.session.count({ where: { userId: u.id, expiresAt: { gt: new Date() } } }),
  ]);
  return (
    <>
      <h1>Profile</h1>
      <p className="muted">Creator ID <b>{u.creatorId}</b> · member since {fmtDate(u.createdAt)} · {Math.max(0, u.points)} community points {p.channelVerified ? <Tag kind="ok">verified channel</Tag> : <Tag>channel not verified</Tag>}</p>
      <form action={profileAction}>
        <fieldset>
          <legend>About you</legend>
          <div className="f2">
            <label>Full name<input name="name" required maxLength={80} defaultValue={u.name} /></label>
            <label>Email address<input value={u.email} disabled readOnly /><small>Contact the admin to change your email.</small></label>
            <label>Country<select name="country" defaultValue={u.country}><Options items={COUNTRIES} empty="Choose your country" /></select></label>
            <label>Preferred language<select name="language" defaultValue={u.language}><Options items={s.languages} /></select></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Your channel</legend>
          <ChannelFields categories={cats} p={p} />
        </fieldset>
        <fieldset>
          <legend>Review preferences</legend>
          <p className="small muted">We use these to match you with videos you can review well.</p>
          <p className="small"><b>Categories you like to review</b></p>
          <div className="f2">{cats.map((c) => <label className="chk" key={c}><input type="checkbox" name="prefCategories" value={c} defaultChecked={p.prefCategories.includes(c)} /><span>{c}</span></label>)}</div>
          <p className="small"><b>Languages you understand</b></p>
          <div className="f2">{s.languages.map((c) => <label className="chk" key={c}><input type="checkbox" name="prefLanguages" value={c} defaultChecked={p.prefLanguages.includes(c)} /><span>{c}</span></label>)}</div>
        </fieldset>
        <fieldset>
          <legend>Collaboration</legend>
          <label className="chk"><input type="checkbox" name="openCollab" defaultChecked={p.openCollab} /><span>I am open to collaboration invitations</span></label>
          <label>What kind of collaboration are you looking for?<input name="collabNote" maxLength={500} defaultValue={p.collabNote} /></label>
          <label>Contact for accepted collaborators (optional)<input name="contact" maxLength={200} defaultValue={p.contact} placeholder="e.g. Instagram handle or business email" /><small>Only shown to creators whose invitation you accepted, or who accepted yours.</small></label>
        </fieldset>
        <Submit>Save profile</Submit>
      </form>

      <div className="g2" style={{ marginTop: 28 }}>
        <div className="card">
          <h2>{u.passwordHash ? "Change password" : "Set a password"}</h2>
          <form action={passwordAction}>
            {u.passwordHash && <label>Current password<input name="current" type="password" required autoComplete="current-password" /></label>}
            <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
            <label>Confirm new password<input name="password2" type="password" required minLength={8} autoComplete="new-password" /></label>
            <Submit>Save password</Submit>
          </form>
        </div>
        <div className="card">
          <h2>Sign-in and security</h2>
          {features.google() && (
            google ? (
              <form action={disconnectGoogleAction}><p>Google is connected.</p><Submit className="ghost sm" confirm="Disconnect Google from your account?">Disconnect Google</Submit></form>
            ) : (
              <p>Google is not connected. <a className="btn sm ghost" href="/auth/google?connect=youtube">Connect Google and YouTube</a></p>
            )
          )}
          <p className="small">You are logged in on {sessions} device{sessions === 1 ? "" : "s"}.</p>
          <form action={logoutEverywhereAction}><Submit className="warn sm" confirm="Log out on every device, including this one?">Log out on all devices</Submit></form>
        </div>
      </div>
    </>
  );
}
