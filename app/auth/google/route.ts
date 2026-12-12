import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "crypto";
import { features, env } from "@/lib/env";
import { googleAuthUrl } from "@/lib/google";

// Starts Google sign-in. ?connect=youtube asks for read-only YouTube access to verify the channel and read stats.
export async function GET(req: NextRequest) {
  if (!features.google()) return NextResponse.redirect(env.appUrl + "/login?err=" + encodeURIComponent("Google sign-in is not set up yet."));
  const yt = req.nextUrl.searchParams.get("connect") === "youtube";
  const state = randomBytes(16).toString("base64url") + (yt ? ".yt" : "");
  const res = NextResponse.redirect(googleAuthUrl(state, yt));
  res.cookies.set("cn_oauth", state, { httpOnly: true, secure: env.isProd, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
