import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { features } from "@/lib/env";
import { resendVerificationAction, logoutAction, verifyEmailToken } from "../actions";
import Submit from "@/components/Submit";

export const metadata = { title: "Confirm your email" };

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (token) {
    const ok = await verifyEmailToken(token);
    if (ok) redirect((await getUser()) ? "/onboarding?ok=Email+confirmed." : "/login?ok=Email+confirmed.+Please+log+in.");
    return (
      <>
        <h1>Link not valid</h1>
        <p>This confirmation link is invalid, already used or expired. Log in and ask for a new one.</p>
        <Link className="btn" href="/login">Log in</Link>
      </>
    );
  }
  const u = await getUser();
  if (!u) redirect("/login");
  if (u.emailVerified) redirect("/dashboard");
  return (
    <>
      <h1>Confirm your email</h1>
      <p>
        We sent a confirmation link to <b>{u.email}</b>. Open it to continue. Check your spam folder if you cannot find it.
      </p>
      {!features.email() && (
        <div className="banner small">Email sending is not set up on this server yet. The admin can confirm your account from the admin console.</div>
      )}
      <div className="acts">
        <form action={resendVerificationAction}><Submit>Send the email again</Submit></form>
        <form action={logoutAction}><Submit className="ghost">Log out</Submit></form>
      </div>
    </>
  );
}
