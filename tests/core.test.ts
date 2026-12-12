import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChannelUrl, parseVideoUrl, policyProblem } from "../lib/validate";
import { pickVideos, qualityPoints, helpfulPoints, pointsTier, partnerScore, type Candidate } from "../lib/matching-core";

test("channel URLs", () => {
  assert.equal(parseChannelUrl("youtube.com/@my.channel")?.url, "https://www.youtube.com/@my.channel");
  assert.equal(parseChannelUrl("https://www.youtube.com/channel/UC1234567890123456789012")?.handle, "channel/UC1234567890123456789012");
  assert.equal(parseChannelUrl("https://evil.com/@x"), null);
  assert.equal(parseChannelUrl("https://www.youtube.com/watch?v=abc"), null);
});

test("video URLs", () => {
  assert.equal(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ?t=3")?.id, "dQw4w9WgXcQ");
  assert.equal(parseVideoUrl("https://www.youtube.com/watch?feature=x&v=dQw4w9WgXcQ")?.id, "dQw4w9WgXcQ");
  assert.equal(parseVideoUrl("https://youtube.com/shorts/dQw4w9WgXcQ")?.short, true);
  assert.equal(parseVideoUrl("https://vimeo.com/123"), null);
});

test("policy filter blocks engagement swaps", () => {
  for (const t of ["sub 4 sub?", "Please subscribe back", "like for like", "L4L", "watch time exchange"]) assert.ok(policyProblem(t), t);
  assert.equal(policyProblem("Great hook, the subtitles helped a lot"), null);
});

const base = (o: Partial<Candidate>): Candidate => ({ id: "v", ownerId: "o", category: "Tech", language: "English", received: 0, target: 3, createdAt: 0, ...o });
const reviewer = { id: "me", language: "English", category: "Tech", prefCategories: [], prefLanguages: [], alreadyAssigned: new Set<string>() };

test("never assigns own, repeated or full videos", () => {
  const c = [base({ id: "own", ownerId: "me" }), base({ id: "seen", ownerId: "a" }), base({ id: "full", ownerId: "b", received: 3 }), base({ id: "ok", ownerId: "c" })];
  const r = pickVideos(c, { ...reviewer, alreadyAssigned: new Set(["seen"]) }, 5);
  assert.deepEqual(r.map((x) => x.id), ["ok"]);
});

test("fewest reviews first, then language, one per owner", () => {
  const c = [
    base({ id: "a", ownerId: "x", received: 2 }),
    base({ id: "b", ownerId: "y", received: 0, language: "Hindi" }),
    base({ id: "c", ownerId: "z", received: 0 }),
    base({ id: "d", ownerId: "z", received: 0 }),
  ];
  assert.deepEqual(pickVideos(c, reviewer, 3).map((x) => x.id), ["c", "b", "a"]);
});

test("points tier boosts priority among equally reviewed videos", () => {
  const c = [base({ id: "low", ownerId: "x", ownerPoints: 0 }), base({ id: "high", ownerId: "y", ownerPoints: 80 })];
  assert.equal(pickVideos(c, reviewer, 1)[0].id, "high");
  // ...but never beats a video with fewer reviews
  const c2 = [base({ id: "low", ownerId: "x", ownerPoints: 0 }), base({ id: "high", ownerId: "y", ownerPoints: 999, received: 1 })];
  assert.equal(pickVideos(c2, reviewer, 1)[0].id, "low");
});

test("quality points", () => {
  const long = "The opening question at 0:12 grabs attention well and the pacing in the middle section keeps energy high while each example builds on the previous one clearly. ";
  assert.equal(qualityPoints({ good: "ok", improve: "ok", timestamps: "", minWords: 10, duplicate: true }), 0);
  const good = long + "Your lighting looks warm and natural, colour grading matches the mood, and background music sits nicely under the voice without fighting it. Graphics appear exactly when needed.";
  const improve = "Around the third minute the explanation slows down; trimming repeated sentences would tighten it. The thumbnail text is small on phones, so try three bold words instead. Consider adding chapters in the description, plus a clearer call to watch the follow-up episode rather than a generic outro. Audio peaks slightly when you laugh.";
  assert.ok(qualityPoints({ good, improve, timestamps: "1:20", minWords: 10, duplicate: false }) >= 4);
  assert.ok(qualityPoints({ good: "Nice video, good job overall here friend!", improve: "Make it better somehow next time please.", timestamps: "", minWords: 10, duplicate: false }) <= 2);
  assert.equal(helpfulPoints(5), 3);
  assert.equal(helpfulPoints(1), -1);
  assert.equal(pointsTier(1000), 4);
});

test("partner score prefers same language and category", () => {
  const me = { id: "me", category: "Tech", language: "Urdu", prefCategories: [], prefLanguages: [], subscribers: 1000, openCollab: true };
  const good = partnerScore(me, { id: "a", category: "Tech", language: "Urdu", prefCategories: [], subscribers: 1500, openCollab: true });
  const bad = partnerScore(me, { id: "b", category: "Music", language: "French", prefCategories: [], subscribers: 900000, openCollab: false });
  assert.ok(good > bad);
});

test("give-to-get: owners with credits go first, others only as backup", () => {
  const c = [
    base({ id: "nocredit", ownerId: "x", ownerCredits: 0, received: 0 }),
    base({ id: "credit", ownerId: "y", ownerCredits: 2, received: 1 }),
  ];
  const strict = pickVideos(c, reviewer, 2, false);
  assert.deepEqual(strict.map((x) => [x.id, x.usesCredit]), [["credit", true]]);
  const fill = pickVideos(c, reviewer, 2, true);
  assert.deepEqual(fill.map((x) => [x.id, x.usesCredit]), [["credit", true], ["nocredit", false]]);
});

test("word count", async () => {
  const { wordCount } = await import("../lib/matching-core");
  assert.equal(wordCount("The hook is great, isn't it?"), 6);
  assert.equal(wordCount("आपका वीडियो बहुत अच्छा है"), 5);
});

test("niche matching ranks same niche and language first", async () => {
  const { nicheScore, matchReasons, sizeLabel } = await import("../lib/matching-core");
  const me = { category: "Education", language: "Urdu", prefCategories: ["Tech"], prefLanguages: [], reviewed: { Science: 2 } };
  const same = { category: "Education", language: "Urdu", prefLanguages: [], points: 0 };
  const liked = { category: "Science", language: "English", prefLanguages: [], points: 0 };
  const other = { category: "Gaming", language: "French", prefLanguages: [], points: 0 };
  assert.ok(nicheScore(me, same) > nicheScore(me, liked));
  assert.ok(nicheScore(me, liked) > nicheScore(me, other));
  assert.deepEqual(matchReasons({ ...me, subscribers: 900 }, { ...same, subscribers: 1200 }), ["Same niche: Education", "Speaks Urdu", "Similar channel size"]);
  assert.equal(sizeLabel(4500), "1K–10K subscribers");
});
