import { db } from "./db";

export type Plan = { id: string; name: string; price: number; target: number; videos: number; features: string };
export type Settings = {
  requireApproval: boolean;
  maxActive: number; // pending review assignments a creator may hold at once
  dueHours: number; // hours to finish an assignment
  minChars: number; // minimum characters for each feedback box
  fillWhenEmpty: boolean; // when no video with credits is waiting, still hand out videos from members without credits (uses no credits)
  languages: string[];
  plans: Plan[];
  payment: { provider: string; currency: string; instructions: string; checkoutUrl: string };
};

export const DEFAULT_CATEGORIES = [
  "Gaming", "Education", "Tech", "Music", "Vlogs", "Comedy", "Food & Cooking", "Travel", "Beauty & Fashion",
  "Fitness & Health", "Finance", "Kids & Family", "News & Commentary", "Science", "Sports", "Art & DIY", "Other",
];

export const DEFAULTS: Settings = {
  requireApproval: true,
  maxActive: 3,
  dueHours: 72,
  minChars: 10,
  fillWhenEmpty: true,
  languages: ["English", "Urdu", "Hindi", "Arabic", "Bengali", "Spanish", "Portuguese", "French", "German", "Indonesian", "Turkish", "Russian", "Japanese", "Other"],
  plans: [
    { id: "free", name: "Community", price: 0, target: 3, videos: 3, features: "3 peer reviews per video; 3 active videos; listed in Discover" },
    { id: "pro", name: "Creator Pro", price: 9, target: 6, videos: 10, features: "6 peer reviews per video; 10 active videos; campaign creation" },
    { id: "studio", name: "Studio", price: 19, target: 10, videos: 30, features: "10 peer reviews per video; 30 active videos; featured in Showcase" },
  ],
  payment: { provider: "Manual (bank transfer or payment link)", currency: "USD", instructions: "", checkoutUrl: "" },
};

export const FEEDBACK_TYPES = ["General impression", "Hook and retention", "Storytelling", "Audio quality", "Editing and visuals", "Title and thumbnail", "SEO and description"];
export const DIMENSIONS = [
  ["hook", "Hook (first 30 seconds)"],
  ["value", "Content value"],
  ["audio", "Audio"],
  ["visual", "Editing and visuals"],
  ["packaging", "Title and thumbnail"],
] as const;
export const COUNTRIES = ["Pakistan", "India", "Bangladesh", "Nepal", "Sri Lanka", "United States", "United Kingdom", "Canada", "Australia", "United Arab Emirates", "Saudi Arabia", "Qatar", "Nigeria", "Kenya", "South Africa", "Egypt", "Turkey", "Indonesia", "Malaysia", "Philippines", "Brazil", "Mexico", "Spain", "France", "Germany", "Italy", "Netherlands", "Japan", "South Korea", "Other"];
export const REPORT_REASONS = ["Spam or self-promotion", "Asks for subscribes, likes or views", "Abusive or hateful", "Low-effort or copied feedback", "Inappropriate content", "Impersonation or fake channel", "Other"];
export const COLLAB_KINDS = ["Video collaboration", "Shoutout proposal (mention each other in a video)", "Feedback partner", "Guest appearance", "Shared series", "Skill swap (editing, thumbnails, music)"];

/** Minimum characters for any text a member writes (messages, descriptions). */
export const MIN_TEXT = 10;

export async function getSettings(): Promise<Settings> {
  const row = await db.setting.findUnique({ where: { key: "main" } });
  const v = (row?.value || {}) as Partial<Settings>;
  return { ...DEFAULTS, ...v, payment: { ...DEFAULTS.payment, ...(v.payment || {}) } };
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings();
  const value = { ...cur, ...patch };
  await db.setting.upsert({ where: { key: "main" }, create: { key: "main", value }, update: { value } });
  return value;
}

export async function getCategories(): Promise<string[]> {
  const rows = await db.category.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] });
  if (rows.length) return rows.map((r) => r.name);
  await db.category.createMany({ data: DEFAULT_CATEGORIES.map((name, sort) => ({ name, sort })), skipDuplicates: true });
  return DEFAULT_CATEGORIES;
}

export function planOf(s: Settings, id: string | null | undefined): Plan {
  return s.plans.find((p) => p.id === id) || s.plans[0];
}
