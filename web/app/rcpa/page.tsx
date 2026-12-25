"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import { RcpaEntry, rcpaApi, sharePct } from "@/lib/rcpa";

export default function RcpaListPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [entries, setEntries] = useState<RcpaEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await rcpaApi.list();
      setEntries(r.entries);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const totals = useMemo(() => {
    let ours = 0, comp = 0;
    for (const e of entries) { ours += e.ourQuantity; comp += e.competitorQuantity; }
    return { ours, comp, pct: sharePct(ours, comp), count: entries.length };
  }, [entries]);

  if (!me) return null;
  const isFp = me.role === "FIELD_PERSON";

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={isFp ? "My RCPA audits" : "Team RCPA audits"}
          subtitle={loading ? "Loading…" : `${totals.count} this period`}
          trailing={
            <button onClick={() => router.push("/home")} className="text-xs text-[color:var(--primary)] font-medium">
              Home
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-4 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {entries.length > 0 && (
          <section className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
            <p className="text-[11px] uppercase tracking-wide opacity-80">Our share across these audits</p>
            <p className="text-3xl font-bold tabular-nums mt-1">{totals.pct}%</p>
            <p className="text-[11px] opacity-80 mt-0.5">
              {totals.ours} ours vs {totals.comp} competitor units
            </p>
          </section>
        )}

        {isFp && (
          <button
            onClick={() => router.push("/rcpa/new")}
            className="h-12 rounded-full font-semibold"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            + New audit
          </button>
        )}

        {loading && !entries.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading audits…</p>
        ) : entries.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            {isFp
              ? "No audits yet. Tap + to log your first chemist audit."
              : "No team audits yet."}
          </div>
        ) : (
          <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
            {entries.map((e) => {
              const pct = sharePct(e.ourQuantity, e.competitorQuantity);
              return (
                <li key={e.id} className="px-4 py-3 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                    {pct}%
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {e.client?.name ?? "Unknown chemist"}
                    </p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                      {new Date(e.date).toLocaleDateString()}
                      {e.user && !isFp ? ` · ${e.user.name}` : ""}
                    </p>
                    <p className="text-xs mt-1 truncate">
                      <span className="text-[color:var(--primary)] font-medium">{e.ourBrand}</span>
                      <span className="text-[color:var(--on-surface-variant)]"> {e.ourQuantity}</span>
                      <span className="text-[color:var(--on-surface-variant)]"> vs </span>
                      <span className="font-medium">{e.competitorBrand}</span>
                      <span className="text-[color:var(--on-surface-variant)]"> {e.competitorQuantity}</span>
                    </p>
                    {e.remarks && (
                      <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate mt-0.5">
                        {e.remarks}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
