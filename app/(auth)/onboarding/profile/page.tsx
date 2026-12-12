import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCategories, getSettings, COUNTRIES } from "@/lib/settings";
import { completeProfileAction } from "../actions";
import { logoutAction } from "../../actions";
import Submit from "@/components/Submit";
import ChannelFields from "@/components/ChannelFields";
import { Options } from "@/components/ui";

export const metadata = { title: "Add your channel" };

export default async function CompleteProfile() {
  const u = await requireUser({ allow: "noprofile" });
  if (u.profile) redirect("/onboarding");
  const [cats, s] = await Promise.all([getCategories(), getSettings()]);
  return (
    <>
      <style>{`#authbox{max-width:820px}`}</style>
      <h1>Add your YouTube channel</h1>
      <p className="muted">You are signed in as {u.email}. Tell us about you and your channel to finish your creator profile.</p>
      <form action={completeProfileAction}>
        <fieldset>
          <legend>1. About you</legend>
          <div className="f2">
            <label>Full name<input name="name" required maxLength={80} defaultValue={u.name} /></label>
            <label>Country<select name="country" required defaultValue={u.country}><Options items={COUNTRIES} empty="Choose your country" /></select></label>
            <label>Preferred language<select name="language" required defaultValue=""><Options items={s.languages} empty="Choose a language" /></select></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>2. Your YouTube channel</legend>
          <ChannelFields categories={cats} />
        </fieldset>
        <label className="chk">
          <input type="checkbox" name="agree" required />
          <span>I will give honest, constructive feedback and will never ask for or offer subscribes, likes, views or watch time in exchange.</span>
        </label>
        <Submit>Save and continue</Submit>
      </form>
      <form action={logoutAction} style={{ marginTop: 12 }}><Submit className="ghost sm">Log out</Submit></form>
    </>
  );
}
