import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { cache } from "react";
import type { Role, User, Profile } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";

export const SESSION_COOKIE = "cn_session";
const SESSION_DAYS = 30;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use a password with at least 8 characters.";
  if (pw.length > 200) return "That password is too long.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Use at least one letter and one number in your password.";
  return null;
}

/** Creates a session row and sets the login cookie. Call only from a server action or route handler. */
export async function startSession(userId: string) {
  const token = newToken();
  const h = await headers();
  await db.session.create({
    data: { id: sha256(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5), userAgent: h.get("user-agent")?.slice(0, 200) },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

/** Logs out: deletes the session row and clears the cookie. */
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export type CurrentUser = User & { profile: Profile | null };

export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: sha256(token) }, include: { user: { include: { profile: true } } } });
  if (!s || s.expiresAt < new Date()) return null;
  if (s.user.status === "BANNED") return null;
  return s.user;
});

/**
 * Page guard. Sends visitors to the right step: login, email verification, channel profile, onboarding.
 * `allow` lets the onboarding pages themselves skip later checks.
 */
export async function requireUser(opts: { allow?: "unverified" | "noprofile" | "notonboarded" } = {}): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  if (!u.emailVerified && opts.allow !== "unverified") redirect("/verify-email");
  if (!u.profile && !["unverified", "noprofile"].includes(opts.allow || "")) redirect("/onboarding/profile");
  if (u.profile && !u.onboarded && !opts.allow) redirect("/onboarding");
  return u;
}

export async function requireRole(...roles: Role[]) {
  const u = await requireUser();
  if (!roles.includes(u.role)) redirect("/dashboard?err=" + encodeURIComponent("You do not have access to that page."));
  return u;
}

/** For server actions: returns the user or throws a friendly error. */
export async function actionUser(opts: { approved?: boolean; roles?: Role[] } = {}) {
  const u = await getUser();
  if (!u) redirect("/login");
  if (!u.emailVerified) redirect("/verify-email");
  if (opts.roles && !opts.roles.includes(u.role)) throw new Error("You do not have permission to do that.");
  if (opts.approved && u.status !== "APPROVED") throw new Error("Your account must be approved first.");
  if (u.status === "SUSPENDED" && !opts.roles) throw new Error("Your account is suspended. Contact the admin.");
  return u;
}

export const isStaff = (u: { role: Role }) => u.role === "ADMIN" || u.role === "MODERATOR";

/** Short public ID like CN-7K2Q9M. */
export async function newCreatorId(): Promise<string> {
  const abc = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  for (let i = 0; i < 10; i++) {
    const id = "CN-" + Array.from(randomBytes(6), (b) => abc[b % abc.length]).join("");
    if (!(await db.user.findUnique({ where: { creatorId: id } }))) return id;
  }
  throw new Error("Could not create a Creator ID. Try again.");
}

/** Decides the role for a new account: ADMIN_EMAIL, or the very first account, becomes super admin. */
export async function initialRole(email: string): Promise<Role> {
  if (env.adminEmail && email === env.adminEmail) return "ADMIN";
  if (!env.adminEmail && (await db.user.count()) === 0) return "ADMIN";
  return "CREATOR";
}

export async function issueToken(userId: string, type: "VERIFY_EMAIL" | "RESET_PASSWORD") {
  const token = newToken();
  await db.token.deleteMany({ where: { userId, type, usedAt: null } });
  await db.token.create({
    data: { id: sha256(token), userId, type, expiresAt: new Date(Date.now() + (type === "VERIFY_EMAIL" ? 48 : 1) * 3600e3) },
  });
  return token;
}

export async function useToken(token: string, type: "VERIFY_EMAIL" | "RESET_PASSWORD") {
  const t = await db.token.findUnique({ where: { id: sha256(token || "") } });
  if (!t || t.type !== type || t.usedAt || t.expiresAt < new Date()) return null;
  await db.token.update({ where: { id: t.id }, data: { usedAt: new Date() } });
  return t.userId;
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}
