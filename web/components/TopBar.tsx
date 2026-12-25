"use client";

import { ReactNode } from "react";
import { NotificationBell } from "./NotificationBell";

export function TopBar({
  title,
  subtitle,
  trailing,
  hideBell,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  hideBell?: boolean;
}) {
  return (
    <header className="shrink-0 bg-[color:var(--surface)] border-b border-[color:var(--surface-variant)] px-4 py-3 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <h1 className="text-base font-semibold truncate">{title}</h1>
        {subtitle && (
          <p className="text-xs text-[color:var(--on-surface-variant)] truncate">{subtitle}</p>
        )}
      </div>
      {!hideBell && <NotificationBell />}
      {trailing}
    </header>
  );
}
