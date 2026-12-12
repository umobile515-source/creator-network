import { resetPasswordAction } from "../actions";
import Submit from "@/components/Submit";

export const metadata = { title: "Choose a new password" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1>Choose a new password</h1>
      <form action={resetPasswordAction}>
        <input type="hidden" name="token" value={token} />
        <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" /><small>At least 8 characters, with a letter and a number.</small></label>
        <label>Confirm new password<input name="password2" type="password" required minLength={8} autoComplete="new-password" /></label>
        <Submit className="full">Save new password</Submit>
      </form>
    </>
  );
}
