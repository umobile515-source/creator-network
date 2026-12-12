"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number } | { sep: string };

export default function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {items.map((it, i) =>
        "sep" in it ? (
          <div key={i} className="sep">{it.sep}</div>
        ) : (
          <Link key={it.href} href={it.href} className={path === it.href || path.startsWith(it.href + "/") ? "on" : ""} aria-current={path === it.href ? "page" : undefined}>
            {it.label}
            {it.badge ? <span className="pill">{it.badge}</span> : null}
          </Link>
        )
      )}
    </nav>
  );
}
