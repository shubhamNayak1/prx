"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  Expense,
  EXPENSE_STATUS_LABEL,
  EXPENSE_TYPE_LABEL,
  expensesApi,
} from "@/lib/approvals";
import { NewExpenseSheet } from "./NewExpenseSheet";

export default function ExpensesPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await expensesApi.list();
      setExpenses(r.expenses);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const groups = useMemo(() => {
    const pending = expenses.filter((e) => e.status === "PENDING");
    const approved = expenses.filter((e) => e.status === "APPROVED");
    const rejected = expenses.filter((e) => e.status === "REJECTED");
    const pendingTotal = sum(pending);
    const approvedTotal = sum(approved);
    return { pending, approved, rejected, pendingTotal, approvedTotal };
  }, [expenses]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="My expenses"
          subtitle={`${groups.pending.length} pending · ₹${groups.pendingTotal}`}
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
      bottomNav={<BottomNav items={navFor(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-4 pb-28">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : expenses.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
            No expenses yet.
            <br />Tap <strong>+ Claim expense</strong> to add one.
          </div>
        ) : (
          <>
            <Group label="Pending" items={groups.pending} />
            <Group label="Approved" items={groups.approved} />
            <Group label="Rejected" items={groups.rejected} />
          </>
        )}
      </div>

      <button
        onClick={() => setSheet(true)}
        className="fixed bottom-24 right-5 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm shadow-lg px-5"
      >
        + Claim expense
      </button>

      {sheet && (
        <NewExpenseSheet
          onClose={() => setSheet(false)}
          onSaved={() => { setSheet(false); reload(); }}
        />
      )}
    </PhoneShell>
  );
}

function Group({ label, items }: { label: string; items: Expense[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)] px-1">
        {label} · {items.length}
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((e) => <Row key={e.id} e={e} />)}
      </ul>
    </section>
  );
}

function Row({ e }: { e: Expense }) {
  return (
    <li className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{EXPENSE_TYPE_LABEL[e.type]}</p>
        <p className="text-[11px] text-[color:var(--on-surface-variant)]">
          {new Date(e.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
          {e.fromLocation && e.toLocation ? ` · ${e.fromLocation} → ${e.toLocation}` : ""}
          {typeof e.distanceKm === "number" ? ` · ${e.distanceKm} km` : ""}
          {e.category ? ` · ${e.category}` : ""}
        </p>
        {e.remarks && <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">{e.remarks}</p>}
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-bold">₹{Number(e.amount).toLocaleString()}</p>
        <p
          className="text-[10px] font-semibold uppercase tracking-wide mt-0.5"
          style={{ color: statusColor(e.status) }}
        >
          {EXPENSE_STATUS_LABEL[e.status]}
        </p>
      </div>
    </li>
  );
}

function statusColor(s: Expense["status"]) {
  if (s === "APPROVED") return "#15803d";
  if (s === "REJECTED") return "#b91c1c";
  return "var(--on-surface-variant)";
}

function sum(xs: Expense[]): string {
  const total = xs.reduce((s, x) => s + Number(x.amount), 0);
  return total.toLocaleString();
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]) {
  const dot = <span className="inline-block w-2 h-2 rounded-full bg-current" />;
  if (role === "FIELD_PERSON") {
    return [
      { href: "/home", label: "Home", icon: dot },
      { href: "/clients", label: "Clients", icon: dot },
      { href: "/visits", label: "Visits", icon: dot },
      { href: "/dcr", label: "DCR", icon: dot },
    ];
  }
  return [
    { href: "/home", label: "Home", icon: dot },
    { href: "/approvals", label: "Approvals", icon: dot },
    { href: "/team", label: "Team", icon: dot },
    { href: "/clients", label: "Clients", icon: dot },
  ];
}
