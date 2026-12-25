"use client";

import { ReactNode } from "react";
import { OfflineBanner } from "./OfflineBanner";

/**
 * Mobile-mirroring container.
 *
 * On a phone (<= 480px) it fills the viewport like a normal web page.
 * On a desktop it draws a 390 × 844 "device frame" centered on the page,
 * so what we build here is exactly what will end up on a real phone later.
 */
export function PhoneShell({
  children,
  bottomNav,
  topBar,
}: {
  children: ReactNode;
  bottomNav?: ReactNode;
  topBar?: ReactNode;
}) {
  return (
    <div className="min-h-dvh w-full flex items-center justify-center">
      <div
        className="
          bg-[color:var(--bg)] text-[color:var(--on-surface)]
          w-full min-h-dvh
          sm:w-[390px] sm:h-[844px] sm:min-h-0
          sm:rounded-[44px] sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]
          sm:border sm:border-black/5
          overflow-hidden flex flex-col relative
        "
      >
        <OfflineBanner />
        {topBar}
        <main className="flex-1 overflow-y-auto">{children}</main>
        {bottomNav}
      </div>
    </div>
  );
}
