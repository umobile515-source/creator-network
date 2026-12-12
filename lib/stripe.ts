import Stripe from "stripe";
import { env } from "./env";

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!env.stripe.secret) throw new Error("Online payments are not set up yet.");
  client ??= new Stripe(env.stripe.secret);
  return client;
}
export const planForPrice = (priceId: string) => Object.entries(env.stripe.prices).find(([, p]) => p && p === priceId)?.[0] || null;
