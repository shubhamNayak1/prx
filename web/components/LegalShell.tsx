"use client";

import { useRouter } from "next/navigation";
import { PhoneShell } from "./PhoneShell";

export function LegalShell({
  title,
  effective,
  lastUpdated,
  children,
}: {
  title: string;
  effective: string;
  lastUpdated: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <PhoneShell>
      <div className="min-h-full flex flex-col">
        <div className="sticky top-0 z-10 bg-[color:var(--surface)] border-b border-[color:var(--outline-variant)] px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="text-xs font-medium text-[color:var(--primary)]"
          >
            ← Back
          </button>
          <p className="text-sm font-semibold">{title}</p>
          <span className="w-10" />
        </div>
        <article className="flex-1 px-5 py-6 text-sm leading-relaxed text-[color:var(--on-surface)] space-y-5">
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold">{title}</h1>
            <p className="text-[11px] text-[color:var(--on-surface-variant)]">
              Effective {effective} · Last updated {lastUpdated}
            </p>
          </header>
          {children}
        </article>
      </div>
    </PhoneShell>
  );
}

export function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-[color:var(--on-surface)]">
        {n}. {title}
      </h2>
      <div className="space-y-2 text-[color:var(--on-surface-variant)]">{children}</div>
    </section>
  );
}
