"use client";

import { ReactNode } from "react";

export function TopBar({
  title,
  subtitle,
  trailing,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
}) {
  return (
    <header className="shrink-0 bg-[color:var(--surface)] border-b border-[color:var(--surface-variant)] px-4 py-3 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-base font-semibold truncate">{title}</h1>
        {subtitle && (
          <p className="text-xs text-[color:var(--on-surface-variant)] truncate">{subtitle}</p>
        )}
      </div>
      {trailing}
    </header>
  );
}
