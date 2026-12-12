import type { ReactNode } from "react";

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;

export function Tag({ kind, children }: { kind?: "ok" | "bad" | "wait"; children: ReactNode }) {
  return <span className={"tag" + (kind ? " " + kind : "")}>{children}</span>;
}

export function StatusTag({ s }: { s: string }) {
  const v = s.toLowerCase();
  return <Tag kind={v === "approved" || v === "done" || v === "accepted" || v === "resolved" ? "ok" : v === "pending" || v === "open" ? "wait" : "bad"}>{v}</Tag>;
}

export function Stat({ value, label, hot }: { value: ReactNode; label: string; hot?: boolean }) {
  return (
    <div className={"card stat" + (hot ? " hot" : "")}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** Simple vertical bar chart; the last bar (current period) is highlighted. */
export function Bars({ data, h = 130, label }: { data: { l: string; v: number }[]; h?: number; label: string }) {
  const mx = Math.max(1, ...data.map((d) => d.v));
  return (
    <div className="bars" style={{ ["--h" as string]: h + "px" }} role="img" aria-label={label + ": " + data.map((d) => `${d.l} ${d.v}`).join(", ")}>
      {data.map((d, i) => (
        <div key={i} className={"bar" + (i === data.length - 1 ? " now" : "")}>
          <span>{d.v.toLocaleString("en-US")}</span>
          <div className="col">
            <i style={{ height: ((d.v / mx) * 100).toFixed(1) + "%" }} />
          </div>
          <span>{d.l}</span>
        </div>
      ))}
    </div>
  );
}

export function HBars({ rows }: { rows: { l: string; v: number; max?: number; t?: ReactNode }[] }) {
  const mx = Math.max(1, ...rows.map((r) => r.max || r.v));
  return (
    <>
      {rows.map((r, i) => (
        <div className="hbar" key={i}>
          <span>{r.l}</span>
          <div>
            <i style={{ width: ((r.v / mx) * 100).toFixed(1) + "%" }} />
          </div>
          <b>{r.t ?? r.v}</b>
        </div>
      ))}
    </>
  );
}

export function Thumb({ src, short }: { src?: string | null; short?: boolean }) {
  return (
    <div className="thumb" aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" />
      ) : (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
      )}
      <span>{short ? "Short" : "Video"}</span>
    </div>
  );
}

export const Ext = ({ href, children }: { href: string; children: ReactNode }) =>
  /^https:\/\//.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <>{children}</>
  );

export const Options = ({ items, empty }: { items: string[]; empty?: string }) => (
  <>
    {empty !== undefined && <option value="">{empty}</option>}
    {items.map((x) => (
      <option key={x} value={x}>
        {x}
      </option>
    ))}
  </>
);

/** A pop-up dialog built on <details>, so it works without JavaScript. */
export function Pop({ label, title, children, className = "btn sm ghost" }: { label: ReactNode; title: string; children: ReactNode; className?: string }) {
  return (
    <details className="pop">
      <summary className={className}>{label}</summary>
      <div>
        <div className="box" role="dialog" aria-label={title}>
          <h2>{title}</h2>
          {children}
        </div>
      </div>
    </details>
  );
}

export function Tabs({ base, current, tabs }: { base: string; current: string; tabs: [string, string][] }) {
  return (
    <nav className="tabs" aria-label="Sections">
      {tabs.map(([k, l]) => (
        <a key={k} href={`${base}?tab=${k}`} className={current === k ? "on" : ""} aria-current={current === k ? "page" : undefined}>
          {l}
        </a>
      ))}
    </nav>
  );
}
