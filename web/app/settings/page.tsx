"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { ExpensePolicy, policiesApi } from "@/lib/policies";
import { PolicySheet } from "./PolicySheet";

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [policies, setPolicies] = useState<ExpensePolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ edit?: ExpensePolicy } | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await policiesApi.list();
      setPolicies(r.policies);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Settings"
          subtitle="Expense rate policies"
          trailing={
            <button
              onClick={() => router.push("/home")}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Home
            </button>
          }
        />
      }
      bottomNav={
        <BottomNav
          items={[
            { href: "/home", label: "Home", icon: <Dot /> },
            { href: "/people", label: "People", icon: <Dot /> },
            { href: "/approvals", label: "Approvals", icon: <Dot /> },
            { href: "/team", label: "Team", icon: <Dot /> },
          ]}
        />
      }
    >
      <div className="p-4 flex flex-col gap-4 pb-28">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
          <h2 className="text-sm font-semibold">TA/DA policies</h2>
          <p className="text-xs text-[color:var(--on-surface-variant)] mt-1">
            One rate per grade. Field people auto-fill TA and DA using
            their assigned grade. Edit or add grades below; a missing
            grade means those users type the amount themselves.
          </p>
        </section>

        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {policies.length === 0 ? (
              <li className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
                No policies yet.<br />
                Tap <strong>+ Add grade</strong> to create one.
              </li>
            ) : policies.map((p) => (
              <li
                key={p.id}
                className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-xs font-semibold flex items-center justify-center shrink-0">
                  {p.grade.slice(0, 3)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{p.grade}</p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                    TA ₹{Number(p.taRatePerKm).toFixed(2)}/km · DA ₹{Number(p.daFlatRate).toFixed(0)}/day
                  </p>
                </div>
                <button
                  onClick={() => setSheet({ edit: p })}
                  className="text-xs px-3 h-8 rounded-full border border-[color:var(--primary)] text-[color:var(--primary)] font-medium"
                >
                  Edit
                </button>
              </li>
            ))}
          </ul>
        )}

        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
          <h2 className="text-sm font-semibold">Coming soon</h2>
          <ul className="mt-2 text-xs text-[color:var(--on-surface-variant)] flex flex-col gap-1.5">
            <li>• Actual expense cap per category</li>
            <li>• Sample / gift catalog</li>
            <li>• Product master &amp; targets</li>
            <li>• Working-days / holiday calendar</li>
          </ul>
        </section>
      </div>

      <button
        onClick={() => setSheet({})}
        className="fixed bottom-24 right-5 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm shadow-lg px-5"
      >
        + Add grade
      </button>

      {sheet && (
        <PolicySheet
          edit={sheet.edit}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); reload(); }}
        />
      )}
    </PhoneShell>
  );
}

function Dot() {
  return <span className="inline-block w-2 h-2 rounded-full bg-current" />;
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
