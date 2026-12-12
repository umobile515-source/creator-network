import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { exchangeCode, googleUser, GOOGLE_YT } from "@/lib/google";
import { getMyChannel } from "@/lib/youtube";
import { getUser, initialRole, newCreatorId, startSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/notify";

const go = (path: string, key?: "ok" | "err", msg?: string) =>
  NextResponse.redirect(env.appUrl + path + (key ? (path.includes("?") ? "&" : "?") + key + "=" + encodeURIComponent(msg!) : ""));

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const state = jar.get("cn_oauth")?.value;
  jar.delete("cn_oauth");
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return go("/login", "err", "Google sign-in was cancelled.");
  if (!state || sp.get("state") !== state || !sp.get("code")) return go("/login", "err", "Google sign-in expired. Please try again.");
  const wantsYt = state.endsWith(".yt");

  try {
    const tok = await exchangeCode(sp.get("code")!);
    const g = await googleUser(tok.access_token);
    if (!g.email_verified) return go("/login", "err", "Your Google email is not verified.");
    const email = g.email.toLowerCase();
    const current = await getUser();

    // Connecting YouTube for an account that is already logged in.
    if (wantsYt && current) {
      const other = await db.oAuthAccount.findUnique({ where: { provider_providerId: { provider: "google", providerId: g.sub } } });
      if (other && other.userId !== current.id) return go("/analytics", "err", "That Google account is linked to another Creator Network account.");
      await db.oAuthAccount.upsert({
        where: { provider_providerId: { provider: "google", providerId: g.sub } },
        create: { userId: current.id, provider: "google", providerId: g.sub, scope: tok.scope, refreshToken: tok.refresh_token },
        update: { scope: tok.scope, ...(tok.refresh_token ? { refreshToken: tok.refresh_token } : {}) },
      });
      if (!tok.scope.includes(GOOGLE_YT)) return go("/analytics", "err", "YouTube access was not granted, so we cannot read your channel.");
      const ch = await getMyChannel(tok.access_token);
      if (!ch?.id) return go("/analytics", "err", "This Google account has no YouTube channel.");
      const p = current.profile;
      const matches = !!p && (p.channelYtId ? p.channelYtId === ch.id : p.channelHandle === "channel/" + ch.id || (!!ch.handle && p.channelHandle.toLowerCase() === ch.handle.toLowerCase()));
      if (p) await db.profile.update({ where: { userId: current.id }, data: matches ? { channelYtId: ch.id, channelVerified: true } : { channelVerified: false } });
      if (matches && ch.subscribers != null) {
        const today = new Date(new Date().toISOString().slice(0, 10));
        await db.statSnapshot.upsert({
          where: { userId_date: { userId: current.id, date: today } },
          create: { userId: current.id, date: today, subscribers: ch.subscribers, views: BigInt(ch.views || 0), videos: ch.videos, source: "youtube" },
          update: { subscribers: ch.subscribers, views: BigInt(ch.views || 0), videos: ch.videos, source: "youtube" },
        });
      }
      await audit(current.id, "youtube_connected", ch.id);
      return go("/analytics", "ok", matches ? "YouTube connected and your channel is verified." : `Connected, but the Google channel (${ch.title}) is not the one on your profile.`);
    }

    // Normal Google sign-in or sign-up.
    let acct = await db.oAuthAccount.findUnique({ where: { provider_providerId: { provider: "google", providerId: g.sub } }, include: { user: true } });
    let user = acct?.user ?? (await db.user.findUnique({ where: { email } }));
    if (user?.status === "BANNED") return go("/login", "err", "This account has been banned.");
    if (!user) {
      const s = await getSettings();
      const role = await initialRole(email);
      user = await db.user.create({
        data: {
          email, name: (g.name || email.split("@")[0]).slice(0, 80), emailVerified: new Date(), role,
          creatorId: await newCreatorId(), status: role === "ADMIN" || !s.requireApproval ? "APPROVED" : "PENDING",
        },
      });
      await audit(user.id, "register_google", user.creatorId);
    } else if (!user.emailVerified) {
      user = await db.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
    }
    if (!acct) await db.oAuthAccount.create({ data: { userId: user.id, provider: "google", providerId: g.sub, scope: tok.scope, refreshToken: tok.refresh_token } });
    if (env.adminEmail && user.email === env.adminEmail && user.role !== "ADMIN")
      await db.user.update({ where: { id: user.id }, data: { role: "ADMIN", status: "APPROVED" } });
    await startSession(user.id);
    return go("/dashboard");
  } catch (e) {
    console.error(e);
    return go("/login", "err", "Google sign-in failed. Please try again.");
  }
}
