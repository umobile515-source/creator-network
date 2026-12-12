// Sets up categories and default settings, and creates the super admin from ADMIN_EMAIL / ADMIN_PASSWORD.
// Run "npm run db:seed". Add "-- --demo" to also create sample creators and videos for testing.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { DEFAULT_CATEGORIES, DEFAULTS } from "../lib/settings";

const db = new PrismaClient();
const cid = () => "CN-" + Array.from(randomBytes(6), (b) => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[b % 32]).join("");

async function main() {
  await db.category.createMany({ data: DEFAULT_CATEGORIES.map((name, sort) => ({ name, sort })), skipDuplicates: true });
  await db.setting.upsert({ where: { key: "main" }, create: { key: "main", value: DEFAULTS as any }, update: {} });

  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || "";
  if (email && pw) {
    const hash = await bcrypt.hash(pw, 12);
    await db.user.upsert({
      where: { email },
      create: {
        email, name: "Platform Admin", passwordHash: hash, role: "ADMIN", status: "APPROVED", emailVerified: new Date(), creatorId: cid(), onboarded: true, country: "Other",
        profile: { create: { channelUrl: "https://www.youtube.com/@creatornetwork-admin", channelHandle: "@creatornetwork-admin", channelName: "Creator Network Team", category: "Other", description: "Official Creator Network admin account." } },
      },
      update: { role: "ADMIN", status: "APPROVED", emailVerified: new Date() },
    });
    console.log("Super admin ready:", email);
  } else console.log("Tip: set ADMIN_EMAIL and ADMIN_PASSWORD to create the super admin here, or just register with ADMIN_EMAIL.");

  if (process.argv.includes("--demo")) {
    const hash = await bcrypt.hash("Demo12345", 12);
    const demo = [
      ["Sara Khan", "Education", "Urdu", "Pakistan", "learnwithsara"],
      ["Ravi Patel", "Tech", "Hindi", "India", "ravitechtalks"],
      ["Maya Lopez", "Food & Cooking", "Spanish", "Mexico", "mayacocina"],
      ["Tom Reed", "Gaming", "English", "United Kingdom", "tomplaysdaily"],
      ["Aisha Noor", "Education", "English", "United Arab Emirates", "aishaexplains"],
      ["Bilal Ahmed", "Tech", "Urdu", "Pakistan", "bilalbuilds"],
    ] as const;
    const vids = ["dQw4w9WgXcQ", "jNQXAC9IVRw", "9bZkp7q19f0", "kJQP7kiw5Fk", "OPf0YbXqDm0", "fJ9rUzIMcZQ"];
    for (const [i, [name, cat, lang, country, handle]] of demo.entries()) {
      const email = handle + "@demo.creator.network";
      const u = await db.user.upsert({
        where: { email },
        update: {},
        create: {
          email, name, passwordHash: hash, emailVerified: new Date(), status: "APPROVED", onboarded: true, creatorId: cid(), country, language: lang,
          profile: { create: { channelUrl: "https://www.youtube.com/@" + handle, channelHandle: "@" + handle, channelName: name.split(" ")[0] + "'s Channel", category: cat, description: `Demo channel about ${cat.toLowerCase()} in ${lang}.`, prefCategories: [cat], prefLanguages: [lang, "English"], collabNote: "Looking for collab videos and feedback partners." } },
        },
      });
      await db.video.upsert({
        where: { ownerId_youtubeId: { ownerId: u.id, youtubeId: vids[i] } },
        update: {},
        create: { ownerId: u.id, youtubeId: vids[i], url: "https://www.youtube.com/watch?v=" + vids[i], title: `Demo video ${i + 1}`, category: cat, language: lang, feedbackType: "General impression", thumbnail: `https://i.ytimg.com/vi/${vids[i]}/mqdefault.jpg` },
      });
    }
    console.log("Demo creators created. Password for all: Demo12345 (e.g. learnwithsara@demo.creator.network)");
  }
}

main().finally(() => db.$disconnect());
