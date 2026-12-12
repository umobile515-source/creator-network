import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getCategories, getSettings, COUNTRIES } from "@/lib/settings";
import { registerAction } from "../actions";
import Submit from "@/components/Submit";
import GoogleButton from "@/components/GoogleButton";
import ChannelFields from "@/components/ChannelFields";
import { Options } from "@/components/ui";

export const metadata = { title: "Join" };
export const dynamic = "force-dynamic";

export default async function Register() {
  if (await getUser()) redirect("/dashboard");
  const [cats, s] = await Promise.all([getCategories(), getSettings()]);
  return (
    <>
      <style>{`#authbox{max-width:820px}`}</style>
      <h1>Join Creator Network</h1>
      <p className="muted">Grow through honest feedback and real collaboration. It takes about two minutes.</p>
      <GoogleButton label="Sign up with Google" />
      <form action={registerAction}>
        <fieldset>
          <legend>1. Your account</legend>
          <div className="f2">
            <label>Full name<input name="name" required maxLength={80} autoComplete="name" /></label>
            <label>Email address<input name="email" type="email" required autoComplete="email" /></label>
            <label>Password<input name="password" type="password" required minLength={8} autoComplete="new-password" /><small>At least 8 characters, with a letter and a number.</small></label>
            <label>Confirm password<input name="password2" type="password" required minLength={8} autoComplete="new-password" /></label>
            <label>Country<select name="country" required defaultValue=""><Options items={COUNTRIES} empty="Choose your country" /></select></label>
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
        <Submit>Create my account</Submit>
      </form>
      <p className="small" style={{ marginTop: 16 }}>Already have an account? <Link href="/login">Log in</Link></p>
    </>
  );
}
