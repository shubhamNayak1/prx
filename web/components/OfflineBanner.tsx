"use client";

import { useEffect, useState } from "react";
import { OutboxState, drain, install, subscribe } from "@/lib/outbox";

/**
 * Thin strip at the very top of PhoneShell. Shows:
 *   - Red "Offline — N queued" when navigator.onLine is false
 *   - Amber "Syncing N…" while a drain is in flight with items left
 *   - Hidden otherwise (online + empty queue)
 * Tapping it when online forces a drain.
 */
export function OfflineBanner() {
  const [state, setState] = useState<OutboxState | null>(null);

  useEffect(() => {
    install();
    return subscribe(setState);
  }, []);

  if (!state) return null;
  const { online, items, syncing } = state;
  const n = items.length;
  if (online && n === 0) return null;

  const tone = !online ? "offline" : "syncing";
  const label = !online
    ? `Offline${n > 0 ? ` · ${n} queued` : ""}`
    : syncing
      ? `Syncing ${n}…`
      : `${n} to send — tap to retry`;

  const style = tone === "offline"
    ? { background: "#fee2e2", color: "#b91c1c" }
    : { background: "#fef3c7", color: "#92400e" };

  return (
    <button
      onClick={() => { if (online) void drain(); }}
      disabled={!online && !syncing}
      className="w-full text-[11px] font-semibold text-center py-1 shrink-0"
      style={style}
    >
      {label}
    </button>
  );
}
