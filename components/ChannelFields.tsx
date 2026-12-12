import { Options } from "./ui";
import type { Profile } from "@prisma/client";

/** Channel fields used on registration, Google sign-up and profile pages. */
export default function ChannelFields({ categories, p }: { categories: string[]; p?: Partial<Profile> | null }) {
  return (
    <div className="f2">
      <label>
        YouTube channel link
        <input name="channelUrl" required defaultValue={p?.channelUrl} placeholder="https://www.youtube.com/@yourname" />
        <small>Copy it from your channel page. We never ask for your YouTube password.</small>
      </label>
      <label>Channel name<input name="channelName" required maxLength={100} defaultValue={p?.channelName} /></label>
      <label>
        Channel category
        <select name="category" required defaultValue={p?.category || ""}>
          <Options items={categories} empty="Choose a category" />
        </select>
      </label>
      <label>
        Channel creation date (optional)
        <input name="channelCreated" type="date" defaultValue={p?.channelCreated ? new Date(p.channelCreated).toISOString().slice(0, 10) : ""} />
      </label>
      <label style={{ gridColumn: "1/-1" }}>
        Channel description
        <textarea name="description" required minLength={20} maxLength={1500} defaultValue={p?.description} placeholder="What is your channel about, and who is it for?" />
      </label>
    </div>
  );
}
