"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/auth";
import { notificationsApi } from "@/lib/notifications";

const POLL_MS = 60_000;

/**
 * Bell icon with unread badge. Polls GET /notifications every 60s while
 * mounted, and once at mount. Hidden until the user is signed in. Tapping
 * it goes to /notifications.
 */
function BellIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         style={{ color: active ? "var(--primary)" : "var(--on-surface-variant)" }}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

export function NotificationBell() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => { setAuthed(!!auth.getToken()); }, []);

  useEffect(() => {
    if (!authed) return;
    let alive = true;
    async function tick() {
      try {
        const r = await notificationsApi.list({ unreadOnly: false });
        if (alive) setUnread(r.unreadCount);
      } catch {
        // Offline or a transient 5xx — just leave the badge where it was.
      }
    }
    tick();
    const id = window.setInterval(tick, POLL_MS);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [authed]);

  if (!authed) return null;

  return (
    <button
      aria-label={unread > 0 ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "Notifications"}
      onClick={() => router.push("/notifications")}
      className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-[color:var(--surface-variant)]"
    >
      <BellIcon active={unread > 0} />
      {unread > 0 && (
        <span
          className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
          style={{ background: "#dc2626", color: "white" }}
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );
}
