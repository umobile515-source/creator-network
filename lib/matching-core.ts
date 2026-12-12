// Pure matching rules, kept free of database code so they are easy to test.

export type Candidate = {
  id: string;
  ownerId: string;
  category: string;
  language: string;
  received: number; // pending + done reviews so far
  ownerPoints?: number; // owner's community points; higher tiers get a priority boost
  ownerCredits?: number; // owner's review credits (give-to-get)
  target: number; // reviews the owner's plan allows per video
  createdAt: number;
};
export type Reviewer = {
  id: string;
  language: string;
  category: string;
  prefCategories: string[];
  prefLanguages: string[];
  lastOwnerId?: string | null;
  alreadyAssigned: Set<string>; // video ids this reviewer has ever been given
};

/**
 * Rotating review assignment.
 * Give-to-get first: only videos whose owners have review credits (earned by reviewing others), unless
 * nothing else is waiting. Then: never your own video, never the same video twice, only videos still below their plan's review target,
 * at most one video per creator per batch, fewest reviews first, then best category/language match,
 * then the owner's points tier (creators who give useful feedback get reviewed sooner),
 * avoid the creator you reviewed last, then oldest first.
 */
export function pickVideos(cands: Candidate[], r: Reviewer, count: number, fillWhenEmpty = true): (Candidate & { usesCredit: boolean })[] {
  if (count <= 0) return [];
  const langs = new Set([r.language, ...r.prefLanguages].filter(Boolean));
  const cats = new Set([r.category, ...r.prefCategories].filter(Boolean));
  const score = (c: Candidate) => (langs.has(c.language) ? 10 : 0) + pointsTier(c.ownerPoints || 0) * 2 + (cats.has(c.category) ? 1 : 0);
  const pool = cands
    .filter((c) => c.ownerId !== r.id && !r.alreadyAssigned.has(c.id) && c.received < c.target)
    .sort(
      (a, b) =>
        a.received - b.received ||
        score(b) - score(a) ||
        Number(a.ownerId === r.lastOwnerId) - Number(b.ownerId === r.lastOwnerId) ||
        a.createdAt - b.createdAt
    );
  const out: (Candidate & { usesCredit: boolean })[] = [];
  const owners = new Set<string>();
  const take = (list: Candidate[], usesCredit: boolean) => {
    for (const c of list) {
      if (out.length >= count) return;
      if (owners.has(c.ownerId)) continue;
      owners.add(c.ownerId);
      out.push({ ...c, usesCredit });
    }
  };
  // Give-to-get: videos whose owners earned review credits always go first.
  take(pool.filter((c) => (c.ownerCredits ?? 1) > 0), true);
  // So nobody sits idle, fall back to other videos only when no credited video is waiting. These use no credits.
  if (fillWhenEmpty) take(pool.filter((c) => (c.ownerCredits ?? 1) <= 0), false);
  return out;
}

export type PartnerCand = { id: string; category: string; language: string; prefCategories: string[]; subscribers?: number | null; openCollab: boolean };

/** Suggested collaboration partners: shared language and category, similar channel size, open to collaborate. */
export function partnerScore(me: PartnerCand & { prefLanguages: string[] }, o: PartnerCand): number {
  let s = 0;
  if (o.openCollab) s += 2;
  if (o.category === me.category) s += 3;
  if (me.prefCategories.includes(o.category) || o.prefCategories.includes(me.category)) s += 1;
  if (o.language === me.language || me.prefLanguages.includes(o.language)) s += 3;
  if (me.subscribers && o.subscribers) {
    const ratio = Math.max(me.subscribers, o.subscribers) / Math.max(1, Math.min(me.subscribers, o.subscribers));
    if (ratio <= 3) s += 2;
    else if (ratio <= 10) s += 1;
  }
  return s;
}

/* ---------------- Points ---------------- */
// Points reward useful feedback only. They are never linked to views, watch time, likes, comments or subscribes on YouTube.

/** Automatic quality check for a review, 0-5 points. */
export const wordCount = (t: string) => (t.match(/[\p{L}\p{M}\p{N}']+/gu) || []).length;

export function qualityPoints(f: { good: string; improve: string; timestamps: string; minWords: number; duplicate: boolean }): number {
  if (f.duplicate) return 0;
  let p = 1;
  const both = wordCount(f.good) + wordCount(f.improve);
  if (both >= f.minWords * 4) p++;
  if (both >= f.minWords * 8) p++;
  if (/\b\d{1,2}:\d{2}\b/.test(f.timestamps + " " + f.good + " " + f.improve)) p++;
  const words = (f.good + " " + f.improve).toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) || [];
  if (words.length >= 30 && new Set(words).size / words.length >= 0.55) p++;
  return Math.min(5, p);
}

/** Points from the video owner's helpfulness rating (1-5 stars). */
export const helpfulPoints = (stars: number) => ({ 1: -1, 2: 0, 3: 1, 4: 2, 5: 3 } as Record<number, number>)[stars] ?? 0;

/** Priority tier used by the queue: every 25 points is one tier, capped so newcomers still get reviews. */
export const pointsTier = (points: number) => Math.max(0, Math.min(4, Math.floor(points / 25)));

export const MIN_WATCH_SECONDS = 60;

/* ---------------- Niche matching (Discover) ---------------- */

export type NicheMe = { category: string; language: string; prefCategories: string[]; prefLanguages: string[]; reviewed: Record<string, number> };
export type NicheOther = { category: string; language: string; prefLanguages: string[]; points: number };

/** How well another channel fits a member's niche: their categories, the categories they review most, and shared languages. */
export function nicheScore(me: NicheMe, o: NicheOther): number {
  let s = 0;
  if (o.category === me.category) s += 4;
  if (me.prefCategories.includes(o.category)) s += 3;
  s += Math.min(3, me.reviewed[o.category] || 0);
  const langs = new Set([me.language, ...me.prefLanguages]);
  if (langs.has(o.language) || o.prefLanguages.some((l) => langs.has(l))) s += 3;
  s += pointsTier(o.points);
  return s;
}

/** Plain-language reasons shown on a recommendation card. */
export function matchReasons(me: NicheMe & { subscribers?: number | null }, o: NicheOther & { subscribers?: number | null }): string[] {
  const r: string[] = [];
  if (o.category === me.category) r.push(`Same niche: ${o.category}`);
  else if (me.prefCategories.includes(o.category) || (me.reviewed[o.category] || 0) > 0) r.push(`A niche you like: ${o.category}`);
  const langs = new Set([me.language, ...me.prefLanguages]);
  if (langs.has(o.language)) r.push(`Speaks ${o.language}`);
  if (me.subscribers && o.subscribers) {
    const ratio = Math.max(me.subscribers, o.subscribers) / Math.max(1, Math.min(me.subscribers, o.subscribers));
    if (ratio <= 3) r.push("Similar channel size");
  }
  if (pointsTier(o.points) >= 2) r.push("Gives helpful feedback");
  return r;
}

export function sizeLabel(subs: number | null | undefined): string {
  if (subs == null) return "Size not shared";
  if (subs < 1000) return "Under 1K subscribers";
  if (subs < 10000) return "1K–10K subscribers";
  if (subs < 100000) return "10K–100K subscribers";
  return "100K+ subscribers";
}
