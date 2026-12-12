import Link from "next/link";
import { forgotPasswordAction } from "../actions";
import Submit from "@/components/Submit";

export const metadata = { title: "Forgot password" };

export default function Forgot() {
  return (
    <>
      <h1>Forgot your password?</h1>
      <p className="muted">Enter your email and we will send you a link to choose a new one.</p>
      <form action={forgotPasswordAction}>
        <label>Email address<input name="email" type="email" required autoComplete="email" /></label>
        <Submit className="full">Send reset link</Submit>
      </form>
      <p className="small" style={{ marginTop: 16 }}><Link href="/login">Back to log in</Link></p>
    </>
  );
}
