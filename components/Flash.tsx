"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export default function Flash() {
  const sp = useSearchParams();
  const ok = sp.get("ok");
  const err = sp.get("err");
  // Close any open pop-up after a form finishes.
  useEffect(() => {
    if (!ok && !err) return;
    document.querySelectorAll<HTMLDetailsElement>("details.pop[open]").forEach((d) => (d.open = false));
  }, [ok, err]);
  if (!ok && !err) return null;
  return (
    <div className={"flash" + (err ? " bad" : "")} role={err ? "alert" : "status"}>
      {err || ok}
    </div>
  );
}
