"use server";
import { db } from "@/lib/db";
import { run, str, need } from "@/lib/action";
import { actionUser } from "@/lib/auth";
import { readChannelForm } from "@/lib/profile";
import { COUNTRIES } from "@/lib/settings";
import { notifyMany } from "@/lib/notify";

/** Google sign-ups land here to add the channel details email sign-ups gave on the form. */
export async function completeProfileAction(fd: FormData) {
  await run(fd, "/onboarding/profile", async () => {
    const u = await actionUser();
    need(!u.profile, "Your profile already exists.");
    const name = str(fd, "name", 80);
    const country = str(fd, "country", 60);
    const language = str(fd, "language", 40);
    need(name.length >= 2, "Enter your full name.");
    need(COUNTRIES.includes(country), "Choose your country.");
    const ch = await readChannelForm(fd, u.id);
    need(ch.languages.includes(language), "Choose your preferred language.");
    need(fd.get("agree") === "on", "Please accept the community rules.");
    await db.user.update({
      where: { id: u.id },
      data: {
        name, country, language,
        profile: {
          create: {
            channelUrl: ch.channelUrl, channelHandle: ch.channelHandle, channelYtId: ch.channelYtId, channelName: ch.channelName,
            category: ch.category, description: ch.description, channelCreated: ch.channelCreated, prefCategories: [ch.category], prefLanguages: [language],
          },
        },
      },
    });
    if (u.role !== "ADMIN") {
      const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
      await notifyMany(admins.map((a) => a.id), `New creator signed up: ${name} (${ch.channelName})`, "/admin?tab=creators&fst=PENDING");
    }
    return { to: "/onboarding" };
  });
}

export async function finishOnboardingAction(fd: FormData) {
  await run(fd, "/onboarding", async () => {
    const u = await actionUser();
    await db.user.update({ where: { id: u.id }, data: { onboarded: true } });
    return u.status === "APPROVED" ? { to: "/reviews", msg: "Welcome! Start by reviewing these videos to earn credits for your own." } : { to: "/dashboard", msg: "Welcome to Creator Network!" };
  });
}
