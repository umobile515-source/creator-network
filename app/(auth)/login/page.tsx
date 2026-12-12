import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { loginAction } from "../actions";
import Submit from "@/components/Submit";
import GoogleButton from "@/components/GoogleButton";

export const metadata = { title: "Log in" };

export default async function Login() {
  if (await getUser()) redirect("/dashboard");
  return (
    <>
      <h1>Log in</h1>
      <p className="muted">Welcome back. Log in to see your dashboard, reviews and feedback.</p>
      <GoogleButton />
      <form action={loginAction}>
        <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <Submit className="full">Log in</Submit>
      </form>
      <p className="small" style={{ marginTop: 16 }}>
        <Link href="/forgot-password">Forgot your password?</Link>
      </p>
      <p className="small">New here? <Link href="/register">Create your creator profile</Link></p>
    </>
  );
}
