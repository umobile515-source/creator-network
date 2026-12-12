import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { finishOnboardingAction } from "./actions";
import Submit from "@/components/Submit";

export const metadata = { title: "Welcome" };

export default async function Onboarding() {
  const u = await requireUser({ allow: "notonboarded" });
  const s = await getSettings();
  return (
    <>
      <style>{`#authbox{max-width:720px}`}</style>
      <h1>Welcome, {u.name.split(" ")[0]}!</h1>
      <div className="banner">
        Your Creator ID is <b style={{ fontSize: 20 }}>{u.creatorId}</b>. Keep it handy when you contact support.
        {u.status === "PENDING" && <p className="small" style={{ margin: "6px 0 0" }}>Your account is waiting for approval by the admin. You can set up your profile and add videos now; reviews start after approval.</p>}
      </div>
      <h2>How Creator Network works</h2>
      <ol className="steps">
        <li><div><b>Complete your profile.</b> Add the categories and languages you like to review, and say if you are open to collaboration.</div></li>
        <li><div><b>Review other creators first.</b> Open the Review queue: videos appear there automatically, and the next one opens after each review. You get up to {s.maxActive} videos at a time and have {s.dueHours} hours for each. Write honest feedback on what works and what to improve.</div></li>
        <li><div><b>Earn review credits.</b> Every good review you write earns 1 credit. Each credit sends one of your own videos to one more reviewer. The more you give, the more you get.</div></li>
        <li><div><b>Submit your videos.</b> Paste a YouTube link and say what kind of feedback you want.</div></li>
        <li><div><b>Read your feedback.</b> Other creators review your videos in rotation. Rate how helpful each review was.</div></li>
        <li><div><b>Collaborate.</b> Find partners in Discover, send invitations and join campaigns.</div></li>
      </ol>
      <div className="banner small">
        <b>Fair play rules:</b> never ask for or offer subscribes, likes, views or watch time. Watching, liking and subscribing are always your free choice and are never tracked or rewarded. Breaking this rule can get your account suspended.
      </div>
      <form action={finishOnboardingAction}><Submit>Go to my dashboard</Submit></form>
    </>
  );
}
