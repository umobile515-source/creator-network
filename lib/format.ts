export function ago(d: Date | null | undefined): string {
  if (!d) return "";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 0) {
    const h = -s / 3600;
    return h < 24 ? "in " + Math.max(1, Math.round(h)) + "h" : "in " + Math.round(h / 24) + "d";
  }
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  if (s < 604800) return Math.floor(s / 86400) + "d ago";
  return fmtDate(d);
}
export const fmtDate = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
export const num = (n: number | bigint | null | undefined) => (n == null ? "–" : Number(n).toLocaleString("en-US"));

export function weeks(n = 8) {
  const out: { s: number; e: number; l: string }[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  for (let i = n - 1; i >= 0; i--) {
    const s = new Date(d);
    s.setDate(d.getDate() - 7 * i);
    out.push({ s: s.getTime(), e: s.getTime() + 7 * 864e5, l: s.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) });
  }
  return out;
}
export const perWeek = (dates: Date[], n = 8) =>
  weeks(n).map((w) => ({ l: w.l, v: dates.filter((t) => +t >= w.s && +t < w.e).length }));
