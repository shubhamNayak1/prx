"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import { Visit, visitsApi } from "@/lib/visits";
import { CLIENT_TYPE_SHORT } from "@/lib/clients";
import { downloadAuthed } from "@/lib/download";

export default function VisitsPage() {
  return (
    <Suspense fallback={null}>
      <VisitsInner />
    </Suspense>
  );
}

function VisitsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const filterUserId = sp.get("userId") || undefined;
  const [me, setMe] = useState<AuthUser | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const { from, to } = dayWindow();
      const r = await visitsApi.list({ from, to, userId: filterUserId });
      setVisits(r.visits);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [filterUserId]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const stats = useMemo(() => {
    const done = visits.filter((v) => v.checkOutAt).length;
    const open = visits.length - done;
    return { done, open };
  }, [visits]);

  if (!me) return null;

  const repName = filterUserId ? visits[0]?.user?.name : null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={repName ? `${repName}'s visits` : "Today's visits"}
          subtitle={`${stats.done} done · ${stats.open} open`}
          trailing={
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const qs = filterUserId ? `?userId=${filterUserId}` : "";
                  downloadAuthed(`/api/visits/export.csv${qs}`, "visits.csv")
                    .catch((e) => setErr(e instanceof Error ? e.message : "Download failed"));
                }}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                CSV ↓
              </button>
              {filterUserId ? (
                <button
                  onClick={() => router.push("/team")}
                  className="text-xs text-[color:var(--primary)] font-medium"
                >
                  ← Team
                </button>
              ) : (
                <button
                  onClick={() => router.push("/home")}
                  className="text-xs text-[color:var(--primary)] font-medium"
                >
                  Home
                </button>
              )}
            </div>
          }
        />
      }
      bottomNav={<BottomNav items={navFor(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-3 pb-20">
        {!filterUserId && (
          <button
            onClick={() => router.push("/visits/new")}
            className="w-full h-12 rounded-2xl bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium"
          >
            + Start a new visit
          </button>
        )}

        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !visits.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : visits.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            No visits yet today. Tap the button above to start.
          </div>
        ) : (
          <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm overflow-hidden divide-y divide-[color:var(--surface-variant)]">
            {visits.map((v) => {
              const t = v.client?.type;
              return (
                <li key={v.id} className="px-3 py-3 flex items-start gap-3">
                  {v.photoUrl ? (
                    <img
                      src={v.photoUrl}
                      alt=""
                      className="w-9 h-9 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0">
                      {(v.client?.name ?? "?").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{v.client?.name ?? "Unknown client"}</p>
                    <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
                      {new Date(v.checkInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      {v.checkOutAt ? ` → ${new Date(v.checkOutAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : " · open"}
                      {v.isJointWork ? " · joint" : ""}
                    </p>
                    {v.notes && (
                      <p className="text-xs text-[color:var(--on-surface-variant)] truncate mt-0.5">
                        {v.notes}
                      </p>
                    )}
                  </div>
                  {t && (
                    <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] px-2 py-0.5 rounded-full">
                      {CLIENT_TYPE_SHORT[t]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PhoneShell>
  );
}

function dayWindow() {
  const d = new Date();
  const start = new Date(d); start.setHours(0, 0, 0, 0);
  const end = new Date(d); end.setHours(23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]): NavItem[] {
  return navForRole(role);
}
