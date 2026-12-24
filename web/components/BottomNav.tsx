"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="shrink-0 border-t border-[color:var(--surface-variant)] bg-[color:var(--surface)] pb-safe">
      <ul className="flex items-stretch">
        {items.map((it, i) => {
          const active = pathname === it.href || pathname.startsWith(it.href + "/");
          return (
            <li key={`${i}-${it.href}`} className="flex-1">
              <Link
                href={it.href}
                className={`flex flex-col items-center gap-1 py-2 text-xs ${
                  active
                    ? "text-[color:var(--primary)] font-semibold"
                    : "text-[color:var(--on-surface-variant)]"
                }`}
              >
                <span className="w-6 h-6 flex items-center justify-center">{it.icon}</span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
