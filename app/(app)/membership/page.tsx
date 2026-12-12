import { requireUser } from "@/lib/auth";
import { getSettings, planOf } from "@/lib/settings";
import { env, features } from "@/lib/env";
import { fmtDate } from "@/lib/format";
import { billingPortalAction, checkoutAction, requestPlanAction } from "../actions";
import Submit from "@/components/Submit";
import { Ext, Tag } from "@/components/ui";

export const metadata = { title: "Membership" };

export default async function Membership() {
  const u = await requireUser();
  const s = await getSettings();
  const cur = planOf(s, u.plan);
  return (
    <>
      <h1>Membership</h1>
      <p>
        You are on the <b>{cur.name}</b> plan{u.planSince ? ` since ${fmtDate(u.planSince)}` : ""}.
        {u.planRequest && <> You asked for <b>{planOf(s, u.planRequest).name}</b>; the admin will activate it after payment.</>}
      </p>
      {u.stripeCustomerId && features.stripe() && (
        <form action={billingPortalAction} style={{ marginBottom: 16 }}><Submit className="ghost">Manage billing and cancel</Submit></form>
      )}
      <div className="grid">
        {s.plans.map((p) => {
          const online = features.stripe() && !!env.stripe.prices[p.id];
          const isCur = p.id === cur.id;
          return (
            <div className="card" key={p.id}>
              <h2>{p.name}</h2>
              <p style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{p.price ? `${s.payment.currency} ${p.price}` : "Free"}<span className="small muted">{p.price ? " / month" : ""}</span></p>
              <ul className="small">{p.features.split(";").map((f) => <li key={f}>{f.trim()}</li>)}</ul>
              {isCur ? <Tag kind="ok">current plan</Tag> : u.planRequest === p.id ? (
                <form action={requestPlanAction}><input type="hidden" name="plan" value={p.id} /><input type="hidden" name="cancel" value="1" /><Tag kind="wait">requested</Tag> <Submit className="sm ghost">Cancel request</Submit></form>
              ) : online ? (
                <form action={checkoutAction}><input type="hidden" name="plan" value={p.id} /><Submit>Subscribe</Submit></form>
              ) : (
                <form action={requestPlanAction}><input type="hidden" name="plan" value={p.id} /><Submit className={p.price ? "" : "ghost"}>{p.price ? "Request this plan" : "Switch to free"}</Submit></form>
              )}
            </div>
          );
        })}
      </div>
      {!features.stripe() && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>How to pay</h3>
          <p className="small">Payment method: {s.payment.provider}</p>
          {s.payment.instructions && <p className="small" style={{ whiteSpace: "pre-wrap" }}>{s.payment.instructions}</p>}
          {s.payment.checkoutUrl && <p><Ext href={s.payment.checkoutUrl}>Open the payment page</Ext></p>}
          <p className="small muted">After you pay, press “Request this plan”. Include your Creator ID ({u.creatorId}) as the payment reference.</p>
        </div>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>Memberships pay for platform features like more review slots. They never buy subscribers, views, likes or watch time.</p>
    </>
  );
}
