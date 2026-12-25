"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import {
  AppNotification,
  NotificationKind,
  notificationsApi,
  relativeTime,
} from "@/lib/notifications";

export default function NotificationsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await notificationsApi.list();
      setItems(r.notifications);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't load notifications.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const unread = useMemo(() => items.filter((i) => !i.readAt).length, [items]);

  async function markAll() {
    setBusy(true);
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((i) => (i.readAt ? i : { ...i, readAt: new Date().toISOString() })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't mark all read.");
    } finally { setBusy(false); }
  }

  async function openOne(n: AppNotification) {
    if (!n.readAt) {
      // optimistic
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, readAt: new Date().toISOString() } : i)));
      void notificationsApi.markRead(n.id).catch(() => { /* retry on next load */ });
    }
    if (n.link) router.push(n.link);
  }

  const now = Date.now();

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Notifications"
          subtitle={unread > 0 ? `${unread} unread` : "Up to date"}
          hideBell
          trailing={
            unread > 0 ? (
              <button
                disabled={busy}
                onClick={markAll}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Mark all read
              </button>
            ) : (
              <button
                onClick={() => router.push("/home")}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Home
              </button>
            )
          }
        />
      }
      bottomNav={me ? <BottomNav items={navForRole(me.role)} /> : undefined}
    >
      <div className="flex flex-col gap-2 p-4">
        {err && (
          <div className="bg-[color:var(--error-container)] text-[color:var(--on-error-container)] text-xs rounded-xl p-3">
            {err}
          </div>
        )}
        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          items.map((n) => (
            <NotificationRow key={n.id} n={n} now={now} onOpen={() => openOne(n)} />
          ))
        )}
      </div>
    </PhoneShell>
  );
}

function NotificationRow({
  n,
  now,
  onOpen,
}: {
  n: AppNotification;
  now: number;
  onOpen: () => void;
}) {
  const unread = !n.readAt;
  return (
    <button
      onClick={onOpen}
      className="text-left bg-[color:var(--surface)] rounded-2xl p-3 flex gap-3 items-start border border-[color:var(--surface-variant)]"
      style={{ background: unread ? "var(--surface)" : "var(--bg)" }}
    >
      <div
        className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-sm font-semibold"
        style={{ background: toneFor(n.kind).bg, color: toneFor(n.kind).fg }}
      >
        {initialFor(n.kind)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold truncate">{n.title}</p>
          <span className="text-[11px] text-[color:var(--on-surface-variant)] shrink-0">
            {relativeTime(n.createdAt, now)}
          </span>
        </div>
        <p className="text-xs text-[color:var(--on-surface-variant)] mt-0.5">{n.body}</p>
      </div>
      {unread && (
        <span className="w-2 h-2 rounded-full shrink-0 mt-2" style={{ background: "var(--primary)" }} />
      )}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
      <p className="text-sm font-medium">No notifications yet</p>
      <p className="text-xs text-[color:var(--on-surface-variant)]">
        You'll see expense approvals, joint-work reviews and other updates here.
      </p>
    </div>
  );
}

function initialFor(k: NotificationKind): string {
  if (k.startsWith("EXPENSE")) return "₹";
  if (k.startsWith("JOINT_WORK")) return "J";
  if (k.startsWith("TOUR_PLAN")) return "T";
  return "•";
}

function toneFor(k: NotificationKind): { bg: string; fg: string } {
  if (k.endsWith("APPROVED")) return { bg: "#dcfce7", fg: "#15803d" };
  if (k.endsWith("REJECTED")) return { bg: "#fee2e2", fg: "#b91c1c" };
  return { bg: "var(--surface-variant)", fg: "var(--on-surface)" };
}
