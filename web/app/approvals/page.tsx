"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  EXPENSE_TYPE_LABEL, Expense, JointPendingVisit, TourPlan,
  expensesApi, jointWorkApi, tourPlansApi,
} from "@/lib/approvals";
import { CLIENT_TYPE_LABEL } from "@/lib/clients";
import { downloadAuthed } from "@/lib/download";

type Tab = "plans" | "expenses" | "joint";

export default function ApprovalsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<Tab>("plans");

  const [plans, setPlans] = useState<TourPlan[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [joint, setJoint] = useState<JointPendingVisit[]>([]);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role === "FIELD_PERSON") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [p, e, j] = await Promise.all([
        tourPlansApi.list(),
        expensesApi.list({ status: "PENDING" }),
        jointWorkApi.pending().catch((err) => {
          // Admin may hit MANAGER_ONLY (403) — treat as empty
          if (err instanceof ApiError && err.status === 403) return { visits: [] };
          throw err;
        }),
      ]);
      setPlans(p.plans.filter((x) => x.status === "PLANNED"));
      setExpenses(e.expenses);
      setJoint(j.visits);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const counts = useMemo(() => ({
    plans: plans.length,
    expenses: expenses.length,
    joint: joint.length,
  }), [plans.length, expenses.length, joint.length]);

  const handlePlan = async (id: string, status: "APPROVED" | "REJECTED") => {
    setBusyId(id);
    try {
      await tourPlansApi.review(id, status);
      setPlans((prev) => prev.filter((p) => p.id !== id));
      flash(status === "APPROVED" ? "Plan approved" : "Plan rejected");
    } catch (e) { setErr(mapErr(e)); } finally { setBusyId(null); }
  };

  const handleExpense = async (id: string, status: "APPROVED" | "REJECTED", remarks?: string) => {
    setBusyId(id);
    try {
      await expensesApi.review(id, status, remarks);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      flash(status === "APPROVED" ? "Expense approved" : "Expense rejected");
    } catch (e) { setErr(mapErr(e)); } finally { setBusyId(null); }
  };

  const handleJoint = async (id: string, approved: boolean) => {
    setBusyId(id);
    try {
      await jointWorkApi.review(id, approved);
      setJoint((prev) => prev.filter((v) => v.id !== id));
      flash(approved ? "Joint work confirmed" : "Joint work rejected");
    } catch (e) { setErr(mapErr(e)); } finally { setBusyId(null); }
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Approvals"
          subtitle={`${counts.plans + counts.expenses + counts.joint} pending`}
          trailing={
            <div className="flex items-center gap-2">
              {tab === "expenses" && (
                <button
                  onClick={() => {
                    downloadAuthed(`/api/expenses/export.csv`, "expenses.csv")
                      .catch((e) => setErr(e instanceof Error ? e.message : "Download failed"));
                  }}
                  className="text-xs text-[color:var(--primary)] font-medium"
                >
                  CSV ↓
                </button>
              )}
              <button
                onClick={() => router.push("/home")}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Home
              </button>
            </div>
          }
        />
      }
      bottomNav={<BottomNav items={navFor(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-3 pb-20">
        <div className="grid grid-cols-3 gap-2 text-center">
          <TabPill label="Plans" count={counts.plans} on={tab === "plans"} onClick={() => setTab("plans")} />
          <TabPill label="Expenses" count={counts.expenses} on={tab === "expenses"} onClick={() => setTab("expenses")} />
          <TabPill label="Joint" count={counts.joint} on={tab === "joint"} onClick={() => setTab("joint")} />
        </div>

        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : tab === "plans" ? (
          plans.length === 0 ? (
            <Empty>No pending tour plans.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {plans.map((p) => (
                <li key={p.id} className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {p.user?.name ?? "—"}
                        {p.user?.employeeCode && (
                          <span className="text-xs text-[color:var(--on-surface-variant)] ml-1">
                            ({p.user.employeeCode})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[color:var(--on-surface-variant)]">
                        {new Date(p.date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                        {" · "}
                        {p.entries.length} entr{p.entries.length === 1 ? "y" : "ies"}
                      </p>
                      {p.notes && (
                        <p className="text-xs mt-1 text-[color:var(--on-surface-variant)] line-clamp-2">{p.notes}</p>
                      )}
                      {p.entries.length > 0 && (
                        <ul className="text-xs text-[color:var(--on-surface-variant)] mt-2 list-disc pl-4">
                          {p.entries.slice(0, 4).map((e) => (
                            <li key={e.id} className="truncate">
                              {e.client?.name ?? e.area ?? "—"}
                              {e.client?.type ? ` · ${CLIENT_TYPE_LABEL[e.client.type]}` : ""}
                            </li>
                          ))}
                          {p.entries.length > 4 && <li>+{p.entries.length - 4} more</li>}
                        </ul>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handlePlan(p.id, "REJECTED")}
                      disabled={busyId === p.id}
                      className="h-9 rounded-full border border-red-500 text-red-600 font-medium text-sm disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handlePlan(p.id, "APPROVED")}
                      disabled={busyId === p.id}
                      className="h-9 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm disabled:opacity-50"
                    >
                      Approve
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : tab === "expenses" ? (
          expenses.length === 0 ? (
            <Empty>No pending expenses.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {expenses.map((x) => (
                <li key={x.id} className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {x.user?.name ?? "—"}
                        {x.user?.employeeCode && (
                          <span className="text-xs text-[color:var(--on-surface-variant)] ml-1">
                            ({x.user.employeeCode})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[color:var(--on-surface-variant)]">
                        {new Date(x.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                        {" · "}
                        {EXPENSE_TYPE_LABEL[x.type]}
                        {x.category ? ` · ${x.category}` : ""}
                      </p>
                      {(x.fromLocation || x.toLocation) && (
                        <p className="text-xs text-[color:var(--on-surface-variant)]">
                          {x.fromLocation ?? "?"} → {x.toLocation ?? "?"}
                          {x.distanceKm ? ` · ${x.distanceKm} km` : ""}
                        </p>
                      )}
                      {x.remarks && (
                        <p className="text-xs mt-1 text-[color:var(--on-surface-variant)] line-clamp-2">
                          {x.remarks}
                        </p>
                      )}
                    </div>
                    <p className="font-semibold shrink-0">₹{Number(x.amount).toLocaleString()}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        const r = window.prompt("Reason for rejection (optional):") ?? undefined;
                        handleExpense(x.id, "REJECTED", r);
                      }}
                      disabled={busyId === x.id}
                      className="h-9 rounded-full border border-red-500 text-red-600 font-medium text-sm disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleExpense(x.id, "APPROVED")}
                      disabled={busyId === x.id}
                      className="h-9 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm disabled:opacity-50"
                    >
                      Approve
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          joint.length === 0 ? (
            <Empty>No joint-work visits waiting.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {joint.map((v) => (
                <li key={v.id} className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {v.user?.name ?? "—"}
                      {v.user?.employeeCode && (
                        <span className="text-xs text-[color:var(--on-surface-variant)] ml-1">
                          ({v.user.employeeCode})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[color:var(--on-surface-variant)]">
                      {new Date(v.checkInAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      {" · "}
                      {v.client?.name ?? "—"}
                      {v.client?.type ? ` · ${CLIENT_TYPE_LABEL[v.client.type]}` : ""}
                    </p>
                    {v.notes && (
                      <p className="text-xs mt-1 text-[color:var(--on-surface-variant)] line-clamp-2">{v.notes}</p>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleJoint(v.id, false)}
                      disabled={busyId === v.id}
                      className="h-9 rounded-full border border-red-500 text-red-600 font-medium text-sm disabled:opacity-50"
                    >
                      I wasn't there
                    </button>
                    <button
                      onClick={() => handleJoint(v.id, true)}
                      disabled={busyId === v.id}
                      className="h-9 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm disabled:opacity-50"
                    >
                      Confirm
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      {toast && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-black/80 text-white text-sm px-4 py-2 rounded-full">
          {toast}
        </div>
      )}
    </PhoneShell>
  );
}

function TabPill({ label, count, on, onClick }: { label: string; count: number; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`h-9 rounded-full text-xs font-medium ${
        on
          ? "bg-[color:var(--primary)] text-[color:var(--on-primary)]"
          : "bg-[color:var(--surface-variant)] text-[color:var(--on-surface-variant)]"
      }`}
    >
      {label} {count > 0 && <span>· {count}</span>}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
      {children}
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return "You don't have permission.";
    return e.message || "Something went wrong.";
  }
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]): NavItem[] {
  return navForRole(role);
}
