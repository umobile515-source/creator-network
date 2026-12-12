import { db } from "./db";
import { str, need } from "./action";
import { parseChannelUrl, policyProblem } from "./validate";
import { getChannelMeta } from "./youtube";
import { getCategories, getSettings, MIN_TEXT } from "./settings";

/** Reads and checks the channel fields shared by registration, Google sign-up and profile editing. */
export async function readChannelForm(fd: FormData, userId?: string) {
  const [cats, s] = await Promise.all([getCategories(), getSettings()]);
  const ch = parseChannelUrl(str(fd, "channelUrl", 300));
  need(ch, "Enter a valid YouTube channel link, like https://www.youtube.com/@yourname");
  const channelName = str(fd, "channelName", 100);
  need(channelName.length >= 2, "Enter your channel name.");
  const category = str(fd, "category", 60);
  need(cats.includes(category), "Choose a channel category.");
  const description = str(fd, "description", 1500);
  need(description.length >= MIN_TEXT, `Describe your channel in at least ${MIN_TEXT} characters.`);
  const p = policyProblem(description);
  need(!p, p!);
  const cd = str(fd, "channelCreated", 20);
  const channelCreated = cd ? new Date(cd) : null;
  need(!channelCreated || (!isNaN(+channelCreated) && channelCreated <= new Date()), "The channel creation date is not valid.");
  const dup = await db.profile.findFirst({ where: { channelUrl: { equals: ch.url, mode: "insensitive" }, NOT: userId ? { userId } : undefined } });
  need(!dup, "This channel is already registered by another account. If it is yours, contact the admin.");
  const meta = await getChannelMeta(ch.handle);
  need(meta.exists, "We could not find that channel on YouTube. Check the link and try again.");
  return {
    channelUrl: ch.url,
    channelHandle: ch.handle,
    channelYtId: meta.id ?? null,
    channelName,
    category,
    description,
    channelCreated: channelCreated ?? meta.publishedAt ?? null,
    languages: s.languages,
  };
}
