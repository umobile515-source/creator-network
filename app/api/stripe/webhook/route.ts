import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { stripe, planForPrice } from "@/lib/stripe";
import { notify, audit } from "@/lib/notify";

// Stripe calls this URL when a member pays, changes or cancels. It turns plans on and off automatically.
export async function POST(req: NextRequest) {
  if (!env.stripe.secret || !env.stripe.webhookSecret) return new NextResponse("Stripe not configured", { status: 400 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") || "", env.stripe.webhookSecret);
  } catch {
    return new NextResponse("Bad signature", { status: 400 });
  }

  const applySub = async (sub: Stripe.Subscription) => {
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const user = await db.user.findFirst({ where: { OR: [{ stripeCustomerId: customer }, ...(sub.metadata?.userId ? [{ id: sub.metadata.userId }] : [])] } });
    if (!user) return;
    const active = ["active", "trialing", "past_due"].includes(sub.status);
    const plan = active ? planForPrice(sub.items.data[0]?.price.id || "") || sub.metadata?.plan || "free" : "free";
    if (plan !== user.plan || (active ? sub.id : null) !== user.stripeSubId) {
      await db.user.update({ where: { id: user.id }, data: { plan, planSince: new Date(), planRequest: null, stripeCustomerId: customer, stripeSubId: active ? sub.id : null } });
      await notify(user.id, active ? "Your paid membership is active. Thank you!" : "Your paid membership has ended. You are on the free plan.", "/membership");
      await audit(null, "stripe_plan", user.id, `${plan} (${sub.status})`);
    }
  };

  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.subscription) await applySub(await stripe().subscriptions.retrieve(typeof s.subscription === "string" ? s.subscription : s.subscription.id));
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await applySub(event.data.object as Stripe.Subscription);
      break;
  }
  return NextResponse.json({ received: true });
}
