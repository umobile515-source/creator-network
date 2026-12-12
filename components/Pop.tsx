"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** A pop-up dialog built on <details>. It has a Close (X) button, closes on Escape and when you click outside the box. */
export function Pop({ label, title, children, className = "btn sm ghost" }: { label: ReactNode; title: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <details className="pop" ref={ref}>
      <summary className={className}>{label}</summary>
      <div onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="box" role="dialog" aria-label={title}>
          <div className="pophead">
            <h2>{title}</h2>
            <button type="button" className="popx" onClick={close} aria-label="Close">×</button>
          </div>
          {children}
          <div className="acts" style={{ marginTop: 12 }}>
            <button type="button" className="btn sm ghost" onClick={close}>Close</button>
          </div>
        </div>
      </div>
    </details>
  );
}
