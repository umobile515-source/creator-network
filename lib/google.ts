import { env } from "./env";

export const GOOGLE_BASIC = "openid email profile";
export const GOOGLE_YT = "https://www.googleapis.com/auth/youtube.readonly";
export const googleRedirect = () => env.appUrl + "/auth/google/callback";

export function googleAuthUrl(state: string, withYoutube: boolean) {
  const p = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: googleRedirect(),
    response_type: "code",
    scope: withYoutube ? GOOGLE_BASIC + " " + GOOGLE_YT : GOOGLE_BASIC,
    state,
    prompt: withYoutube ? "consent" : "select_account",
    access_type: withYoutube ? "offline" : "online",
    include_granted_scopes: "true",
  });
  return "https://accounts.google.com/o/oauth2/v2/auth?" + p;
}

export async function exchangeCode(code: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.google.clientId, client_secret: env.google.clientSecret, redirect_uri: googleRedirect(), grant_type: "authorization_code" }),
  });
  if (!r.ok) throw new Error("Google sign-in failed. Please try again.");
  return (await r.json()) as { access_token: string; refresh_token?: string; scope: string; id_token?: string };
}

export async function refreshAccess(refreshToken: string): Promise<string | null> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: env.google.clientId, client_secret: env.google.clientSecret, grant_type: "refresh_token" }),
  });
  if (!r.ok) return null;
  return (await r.json()).access_token || null;
}

export async function googleUser(accessToken: string) {
  const r = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + accessToken } });
  if (!r.ok) throw new Error("Could not read your Google profile.");
  return (await r.json()) as { sub: string; email: string; email_verified: boolean; name?: string };
}
