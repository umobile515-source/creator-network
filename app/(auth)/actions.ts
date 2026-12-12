"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/lib/db";
import { run, str, need } from "@/lib/action";
import {
  actionUser, checkPassword, clientIp, endSession, getUser, hashPassword, initialRole, issueToken,
  newCreatorId, passwordProblem, startSession, useToken,
} from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { env, features } from "@/lib/env";
import { isEmail } from "@/lib/validate";
import { limited } from "@/lib/ratelimit";
import { readChannelForm } from "@/lib/profile";
import { getSettings, COUNTRIES } from "@/lib/settings";
import { audit, notifyMany } from "@/lib/notify";

async function sendVerification(userId: string, email: string, name: string) {
  const token = await issueToken(userId, "VERIFY_EMAIL");
  const url = `${env.appUrl}/verify-email?token=${token}`;
  const sent = await sendEmail(email, "Confirm your email for Creator Network", [`Hi ${name},`, "Please confirm your email address to finish creating your Creator Network account. The link works for 48 hours."], { label: "Confirm my email", url });
  return { sent, url };
}

async function tellAdminsAboutSignup(name: string, channel: string) {
  const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  await notifyMany(admins.map((a) => a.id), `New creator signed up: ${name} (${channel})`, "/admin?tab=creators&fst=PENDING");
}

export async function registerAction(fd: FormData) {
  await run(fd, "/register", async () => {
    need(!limited("reg:" + (await clientIp()), 8, 3600e3), "Too many sign-ups from your network. Try again later.");
    const s = await getSettings();
    const name = str(fd, "name", 80);
    const email = str(fd, "email", 200).toLowerCase();
    const password = String(fd.get("password") || "");
    const country = str(fd, "country", 60);
    const language = str(fd, "language", 40);
    need(name.length >= 2, "Enter your full name.");
    need(isEmail(email), "Enter a valid email address.");
    const pp = passwordProblem(password);
    need(!pp, pp!);
    need(password === String(fd.get("password2") || ""), "The two passwords do not match.");
    need(COUNTRIES.includes(country), "Choose your country.");
    need(s.languages.includes(language), "Choose your preferred language.");
    need(fd.get("agree") === "on", "Please accept the community rules.");
    need(!(await db.user.findUnique({ where: { email } })), "An account with this email already exists. Log in instead.");
    const ch = await readChannelForm(fd);
    const role = await initialRole(email);
    const user = await db.user.create({
      data: {
        email, name, country, language, role,
        passwordHash: await hashPassword(password),
        creatorId: await newCreatorId(),
        status: role === "ADMIN" || !s.requireApproval ? "APPROVED" : "PENDING",
        profile: {
          create: {
            channelUrl: ch.channelUrl, channelHandle: ch.channelHandle, channelYtId: ch.channelYtId, channelName: ch.channelName,
            category: ch.category, description: ch.description, channelCreated: ch.channelCreated,
            prefCategories: [ch.category], prefLanguages: [language],
          },
        },
      },
    });
    await audit(user.id, "register", user.creatorId);
    if (role !== "ADMIN") await tellAdminsAboutSignup(name, ch.channelName);
    // Send the email after the page has answered, so a slow email service never blocks sign-up.
    after(() => sendVerification(user.id, email, name).catch((e) => console.error("Verification email failed", e)));
    await startSession(user.id);
    return { to: "/verify-email", msg: "Account created. Check your inbox to confirm your email." };
  });
}

export async function loginAction(fd: FormData) {
  await run(fd, "/login", async () => {
    const email = str(fd, "email", 200).toLowerCase();
    const password = String(fd.get("password") || "");
    need(!limited("login:" + (await clientIp()) + ":" + email, 10, 15 * 60e3), "Too many attempts. Wait 15 minutes and try again.");
    const u = await db.user.findUnique({ where: { email } });
    const ok = u?.passwordHash ? await checkPassword(password, u.passwordHash) : false;
    need(u && ok, u && !u.passwordHash ? "This account uses Google sign-in. Press “Continue with Google”, or reset your password to add one." : "Wrong email or password.");
    need(u.status !== "BANNED", "This account has been banned. Contact the admin if you think this is a mistake.");
    if (env.adminEmail && u.email === env.adminEmail && u.role !== "ADMIN")
      await db.user.update({ where: { id: u.id }, data: { role: "ADMIN", status: "APPROVED" } });
    await startSession(u.id);
    // Give-to-get: members without credits start by reviewing other creators' videos.
    const start = u.status === "APPROVED" && u.onboarded && u.reviewCredits <= 0 ? "/reviews" : "/dashboard";
    return { to: start, msg: "Welcome back, " + u.name.split(" ")[0] + "." + (start === "/reviews" ? " Review these videos to earn credits for your own." : "") };
  });
}

export async function logoutAction() {
  await endSession();
  redirect("/login?ok=" + encodeURIComponent("You have logged out."));
}

export async function logoutEverywhereAction(fd: FormData) {
  await run(fd, "/profile", async () => {
    const u = await actionUser();
    await db.session.deleteMany({ where: { userId: u.id } });
    await endSession();
    return { to: "/login", msg: "You have logged out on all devices." };
  });
}

export async function resendVerificationAction(fd: FormData) {
  await run(fd, "/verify-email", async () => {
    const u = await getUser();
    if (!u) return { to: "/login" };
    if (u.emailVerified) return { to: "/dashboard" };
    need(!limited("verify:" + u.id, 3, 3600e3), "You asked for several emails already. Please wait a while and check your spam folder.");
    const { sent } = await sendVerification(u.id, u.email, u.name);
    return sent ? "We sent a new confirmation email." : "Email sending is not set up yet, so the link was written to the server log. Ask the admin to verify you.";
  });
}

export async function verifyEmailToken(token: string) {
  const userId = await useToken(token, "VERIFY_EMAIL");
  if (!userId) return false;
  await db.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
  return true;
}

export async function forgotPasswordAction(fd: FormData) {
  await run(fd, "/forgot-password", async () => {
    const email = str(fd, "email", 200).toLowerCase();
    need(isEmail(email), "Enter a valid email address.");
    need(!limited("reset:" + (await clientIp()), 5, 3600e3), "Too many requests. Try again later.");
    const u = await db.user.findUnique({ where: { email } });
    if (u && u.status !== "BANNED") {
      const token = await issueToken(u.id, "RESET_PASSWORD");
      after(() => sendEmail(email, "Reset your Creator Network password", [`Hi ${u.name},`, "Someone asked to reset your password. If it was you, use the button below within 1 hour. If not, you can ignore this email."], { label: "Choose a new password", url: `${env.appUrl}/reset-password?token=${token}` }));
    }
    return features.email()
      ? "If that email has an account, a reset link is on its way."
      : "If that email has an account, a reset link was created. Email sending is not set up yet, so ask the admin for help.";
  });
}

export async function resetPasswordAction(fd: FormData) {
  const token = str(fd, "token", 200);
  await run(fd, "/reset-password?token=" + encodeURIComponent(token), async () => {
    const password = String(fd.get("password") || "");
    const pp = passwordProblem(password);
    need(!pp, pp!);
    need(password === String(fd.get("password2") || ""), "The two passwords do not match.");
    const userId = await useToken(token, "RESET_PASSWORD");
    need(userId, "This reset link is invalid or has expired. Ask for a new one.");
    await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), emailVerified: new Date() } });
    await db.session.deleteMany({ where: { userId } });
    await audit(userId, "password_reset");
    return { to: "/login", msg: "Password changed. Log in with your new password." };
  });
}
