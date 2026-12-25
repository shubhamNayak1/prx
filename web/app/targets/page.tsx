"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import { usersApi, User } from "@/lib/users";
import {
  targetsApi, MonthlyTarget, currentMonthIso, monthLabel,
} from "@/lib/targets";

export default function TargetsAdminPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [targets, setTargets] = useState<Record<string, number>>({}); // userId → visitTarget
  const [month, setMonth] = useState(() => currentMonthIso());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [{ users: us }, { targets: ts }] = await Promise.all([
        usersApi.list(),
        targetsApi.list(month),
      ]);
      setUsers(us.filter((u) => u.isActive && u.role === "FIELD_PERSON"));
      const map: Record<string, number> = {};
      for (const t of ts) map[t.userId] = t.visitTarget;
      setTargets(map);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { if (me) load(); }, [me, load]);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const items = Object.entries(targets)
        .map(([userId, visitTarget]) => ({ userId, visitTarget: Math.max(0, Math.floor(visitTarget || 0)) }))
        .filter((i) => i.visitTarget >= 0);
      if (items.length === 0) { setErr("No targets to save."); setBusy(false); return; }
      await targetsApi.save(month, items);
      setToast(`Saved ${items.length} target${items.length === 1 ? "" : "s"}`);
      setTimeout(() => setToast(null), 2000);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Monthly targets"
          subtitle={monthLabel(month)}
          trailing={
            <button onClick={() => router.push("/home")} className="text-xs text-[color:var(--primary)] font-medium">
              Home
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-3 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={load} className="font-medium">Try again</button>
          </div>
        )}

        <input
          type="month"
          value={month.slice(0, 7)}
          onChange={(e) => e.target.value && setMonth(`${e.target.value}-01`)}
          className="input"
        />

        {loading && !users.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading reps…</p>
        ) : users.length === 0 ? (
          <p className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            No active field reps. Add some from People.
          </p>
        ) : (
          <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
            {users.map((u) => {
              const current = targets[u.id] ?? 0;
              return (
                <li key={u.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{u.name}</p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                      {u.employeeCode ?? "—"}{u.grade ? ` · ${u.grade}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      className="w-20 text-center text-sm tabular-nums rounded-md"
                      inputMode="numeric"
                      style={{ background: "var(--surface-variant, #f1f5f9)", padding: "6px 4px" }}
                      value={current || ""}
                      placeholder="0"
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10) || 0;
                        setTargets((prev) => ({ ...prev, [u.id]: Math.max(0, n) }));
                      }}
                    />
                    <span className="text-[11px] text-[color:var(--on-surface-variant)]">visits</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <button
          disabled={busy || users.length === 0}
          onClick={save}
          className="h-12 rounded-full font-semibold text-sm disabled:opacity-60"
          style={{ background: "var(--primary)", color: "var(--on-primary)" }}
        >
          {busy ? "Saving…" : "Save targets"}
        </button>
      </div>

      {toast && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-black/80 text-white text-sm px-4 py-2 rounded-full">
          {toast}
        </div>
      )}
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
