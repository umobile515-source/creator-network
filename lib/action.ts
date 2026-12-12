import { redirect, unstable_rethrow } from "next/navigation";

export const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? "").trim().slice(0, max);
export const int = (fd: FormData, k: string) => {
  const n = parseInt(String(fd.get(k) ?? ""), 10);
  return Number.isFinite(n) ? n : NaN;
};
export function need(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function withMsg(path: string, key: "ok" | "err", msg: string) {
  const u = new URL(path, "http://x");
  u.searchParams.delete("ok");
  u.searchParams.delete("err");
  u.searchParams.set(key, msg);
  return u.pathname + u.search;
}

const safePath = (p: unknown, dflt: string) => (typeof p === "string" && p.startsWith("/") && !p.startsWith("//") ? p : dflt);

/**
 * Runs a form action and sends the person back with a green or red message.
 * Return a string from fn to change the success message, or { to } to go somewhere else.
 */
export async function run(fd: FormData, back: string, fn: () => Promise<string | { to: string; msg?: string } | void>) {
  const path = safePath(fd.get("_back"), back);
  let res: Awaited<ReturnType<typeof fn>>;
  try {
    res = await fn();
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    redirect(withMsg(path, "err", e instanceof Error ? e.message : "Something went wrong."));
  }
  if (res && typeof res === "object") redirect(res.msg ? withMsg(res.to, "ok", res.msg) : res.to);
  redirect(withMsg(path, "ok", res || "Saved."));
}
