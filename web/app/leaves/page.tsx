"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  Holiday, LEAVE_TYPE_LABEL, LEAVE_TYPE_SHORT, LEAVE_TYPES, LeaveBalance,
  LeaveRequest, LeaveType, holidaysApi, leavesApi, quotasApi,
} from "@/lib/leaves";
import { ApplyLeaveSheet } from "./ApplyLeaveSheet";
import { AdminLeaveSettings } from "./AdminLeaveSettings";

type Tab = "mine" | "pending" | "calendar" | "settings";

export default function LeavesPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<Tab>("mine");

  const [mine, setMine] = useState<LeaveRequest[]>([]);
  const [pending, setPending] = useState<LeaveRequest[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [year] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showApply, setShowApply] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const canApprove = me?.role !== "FIELD_PERSON";
  const isAdmin = me?.role === "ADMIN";

  const reload = useCallback(async () => {
    if (!me) return;
    setLoading(true); setErr(null);
    try {
      const [m, b, h] = await Promise.all([
        leavesApi.mine(),
        leavesApi.balance(year),
        holidaysApi.list(year),
      ]);
      setMine(m.leaves);
      setBalances(b.balances);
      setHolidays(h.holidays);
      if (canApprove) {
        const p = await leavesApi.pending();
        setPending(p.leaves);
      }
    } catch (e) {
      setErr(e instanceof ApiError ? (e.body as { error?: string })?.error ?? e.message : String(e));
    } finally { setLoading(false); }
  }, [me, year, canApprove]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  async function decide(leave: LeaveRequest, action: "APPROVE" | "REJECT") {
    setBusyId(leave.id);
    try {
      await leavesApi.decide(leave.id, action);
      flash(action === "APPROVE" ? "Approved" : "Rejected");
      reload();
    } catch (e) {
      flash(e instanceof ApiError ? (e.body as { error?: string })?.error ?? e.message : String(e));
    } finally { setBusyId(null); }
  }

  async function cancel(leave: LeaveRequest) {
    setBusyId(leave.id);
    try {
      await leavesApi.cancel(leave.id);
      flash("Cancelled");
      reload();
    } catch (e) {
      flash(e instanceof ApiError ? (e.body as { error?: string })?.error ?? e.message : String(e));
    } finally { setBusyId(null); }
  }

  function flash(m: string) {
    setToast(m);
    window.setTimeout(() => setToast(null), 2200);
  }

  if (!me) return null;

  const tabs: Tab[] = ["mine"];
  if (canApprove) tabs.push("pending");
  tabs.push("calendar");
  if (isAdmin) tabs.push("settings");

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Leaves"
          subtitle={loading ? "Loading…" : `${year} · ${holidays.length} holiday${holidays.length === 1 ? "" : "s"}`}
          trailing={
            <button onClick={reload} className="text-xs text-[color:var(--primary)] font-medium">
              Reload
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="flex border-b border-[color:var(--surface-variant)] bg-[color:var(--surface)] sticky top-0 z-10">
        {tabs.map((t) => (
          <TabButton key={t} active={tab === t} onClick={() => setTab(t)}>
            {t === "mine" ? "My leaves"
             : t === "pending" ? `Pending${pending.length ? ` (${pending.length})` : ""}`
             : t === "calendar" ? "Calendar"
             : "Settings"}
          </TabButton>
        ))}
      </div>

      {err && <p className="px-4 py-3 text-sm text-red-700">{err}</p>}

      {tab === "mine" && (
        <>
          <BalancesCard balances={balances} loading={loading} />
          <MineList leaves={mine} loading={loading} busyId={busyId} onCancel={cancel} />
          <button
            onClick={() => setShowApply(true)}
            className="absolute right-5 bottom-20 w-14 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-3xl shadow-lg flex items-center justify-center"
            aria-label="Apply leave"
          >
            +
          </button>
        </>
      )}

      {tab === "pending" && (
        <PendingList
          leaves={pending}
          loading={loading}
          busyId={busyId}
          onDecide={decide}
        />
      )}

      {tab === "calendar" && (
        <CalendarView holidays={holidays} leaves={mine} year={year} />
      )}

      {tab === "settings" && isAdmin && (
        <AdminLeaveSettings
          year={year}
          holidays={holidays}
          onChange={reload}
        />
      )}

      {showApply && (
        <ApplyLeaveSheet
          onClose={() => setShowApply(false)}
          onCreated={() => { setShowApply(false); flash("Leave applied"); reload(); }}
        />
      )}

      {toast && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-24 bg-black/85 text-white text-sm px-4 py-2 rounded-full shadow-lg z-30">
          {toast}
        </div>
      )}
    </PhoneShell>
  );
}

function TabButton({ active, onClick, children }: {
  active: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-3 text-sm font-medium border-b-2 ${
        active
          ? "text-[color:var(--primary)] border-[color:var(--primary)]"
          : "text-[color:var(--on-surface-variant)] border-transparent"
      }`}
    >
      {children}
    </button>
  );
}

function BalancesCard({ balances, loading }: { balances: LeaveBalance[]; loading: boolean }) {
  if (loading) return <p className="px-4 py-6 text-sm text-center">Loading balances…</p>;
  const visible = balances.filter((b) => b.quota > 0 || b.approved > 0 || b.pending > 0);
  if (visible.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-center text-[color:var(--on-surface-variant)]">
        No quotas set for this year. Ask your admin.
      </p>
    );
  }
  return (
    <section className="px-4 pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--on-surface-variant)]">
        Balance this year
      </h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {visible.map((b) => (
          <div key={b.type} className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
            <p className="text-[10px] uppercase tracking-wider text-[color:var(--on-surface-variant)]">
              {LEAVE_TYPE_LABEL[b.type]}
            </p>
            <p className="mt-1 text-xl font-semibold">
              {fmtDays(b.remaining)}
              <span className="text-xs font-normal text-[color:var(--on-surface-variant)]"> / {fmtDays(b.quota)}</span>
            </p>
            <p className="text-[10px] text-[color:var(--on-surface-variant)]">
              {b.pending > 0 ? `${fmtDays(b.pending)} awaiting` : `${fmtDays(b.approved)} used`}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function MineList({
  leaves, loading, busyId, onCancel,
}: {
  leaves: LeaveRequest[]; loading: boolean; busyId: string | null;
  onCancel: (l: LeaveRequest) => void;
}) {
  if (loading) return null;
  if (leaves.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-[color:var(--on-surface-variant)]">
        You haven't filed any leave yet. Tap + to apply.
      </p>
    );
  }
  return (
    <section className="px-4 pt-4 pb-32 space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--on-surface-variant)]">
        Your history
      </h3>
      {leaves.map((l) => (
        <LeaveRow key={l.id} leave={l} busy={busyId === l.id} onCancel={onCancel} />
      ))}
    </section>
  );
}

function LeaveRow({
  leave, busy, onCancel,
}: {
  leave: LeaveRequest; busy: boolean; onCancel: (l: LeaveRequest) => void;
}) {
  return (
    <div className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-sm truncate">
            {LEAVE_TYPE_LABEL[leave.type]} · {fmtDays(leave.totalDays)} day{leave.totalDays === 1 ? "" : "s"}
          </p>
          <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
            {fmtDateShort(leave.startDate)}{leave.startDate !== leave.endDate ? ` → ${fmtDateShort(leave.endDate)}` : ""}
            {leave.halfDay ? " · half-day" : ""}
          </p>
        </div>
        <StatusPill status={leave.status} />
      </div>
      {leave.reason && (
        <p className="mt-1 text-xs text-[color:var(--on-surface-variant)]">“{leave.reason}”</p>
      )}
      {leave.decisionNote && (
        <p className="mt-1 text-xs italic text-[color:var(--on-surface-variant)]">
          Manager: “{leave.decisionNote}”
        </p>
      )}
      {leave.status === "PENDING" && (
        <button
          disabled={busy}
          onClick={() => onCancel(leave)}
          className="mt-2 text-xs text-red-600 font-medium disabled:opacity-50"
        >
          Cancel this request
        </button>
      )}
    </div>
  );
}

function PendingList({
  leaves, loading, busyId, onDecide,
}: {
  leaves: LeaveRequest[]; loading: boolean; busyId: string | null;
  onDecide: (l: LeaveRequest, action: "APPROVE" | "REJECT") => void;
}) {
  if (loading) return <p className="p-6 text-center text-sm">Loading…</p>;
  if (leaves.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-[color:var(--on-surface-variant)]">
        Nothing waiting for your decision.
      </p>
    );
  }
  return (
    <section className="px-4 pt-4 pb-32 space-y-2">
      {leaves.map((l) => (
        <div key={l.id} className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm truncate">{l.user?.name ?? "Someone"}</p>
              <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
                {LEAVE_TYPE_LABEL[l.type]} · {fmtDays(l.totalDays)} day{l.totalDays === 1 ? "" : "s"}
                {" · "}
                {fmtDateShort(l.startDate)}
                {l.startDate !== l.endDate ? ` → ${fmtDateShort(l.endDate)}` : ""}
              </p>
              {l.reason && (
                <p className="mt-1 text-xs text-[color:var(--on-surface-variant)]">“{l.reason}”</p>
              )}
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <button
              disabled={busyId === l.id}
              onClick={() => onDecide(l, "REJECT")}
              className="flex-1 py-2 text-xs font-medium rounded-lg bg-red-50 text-red-700 border border-red-200 disabled:opacity-50"
            >
              Reject
            </button>
            <button
              disabled={busyId === l.id}
              onClick={() => onDecide(l, "APPROVE")}
              className="flex-1 py-2 text-xs font-semibold rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] disabled:opacity-50"
            >
              Approve
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function CalendarView({
  holidays, leaves, year,
}: {
  holidays: Holiday[]; leaves: LeaveRequest[]; year: number;
}) {
  const [month, setMonth] = useState(new Date().getMonth());
  const grid = useMemo(() => buildMonth(year, month), [year, month]);

  const holidayByDate = useMemo(() => {
    const m = new Map<string, Holiday>();
    for (const h of holidays) m.set(h.date.slice(0, 10), h);
    return m;
  }, [holidays]);

  // Approved + pending days from the user's own leaves.
  const leaveByDate = useMemo(() => {
    const m = new Map<string, LeaveRequest>();
    for (const l of leaves) {
      if (l.status === "REJECTED" || l.status === "CANCELLED") continue;
      const start = new Date(l.startDate);
      const end = new Date(l.endDate);
      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        const key = d.toISOString().slice(0, 10);
        m.set(key, l);
      }
    }
    return m;
  }, [leaves]);

  return (
    <section className="px-4 pt-4 pb-32">
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setMonth((m) => (m - 1 + 12) % 12)}
          className="px-3 py-1 text-sm font-medium text-[color:var(--primary)]"
        >
          ‹
        </button>
        <p className="text-sm font-semibold">
          {new Date(year, month, 1).toLocaleString("en-IN", { month: "long", year: "numeric" })}
        </p>
        <button
          onClick={() => setMonth((m) => (m + 1) % 12)}
          className="px-3 py-1 text-sm font-medium text-[color:var(--primary)]"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <p key={i} className="text-[10px] text-center text-[color:var(--on-surface-variant)] font-medium">
            {d}
          </p>
        ))}
        {grid.map((day, i) => {
          if (!day) return <div key={i} />;
          const key = day.toISOString().slice(0, 10);
          const hol = holidayByDate.get(key);
          const leave = leaveByDate.get(key);
          const isWeekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
          const isToday = key === new Date().toISOString().slice(0, 10);
          return (
            <div
              key={i}
              className={`aspect-square rounded-lg flex flex-col items-center justify-center text-xs ${
                hol ? "bg-amber-100 text-amber-900"
                  : leave ? "bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)]"
                  : isWeekend ? "bg-[color:var(--surface-variant)]/40 text-[color:var(--on-surface-variant)]"
                  : "bg-[color:var(--surface)]"
              } ${isToday ? "ring-2 ring-[color:var(--primary)]" : ""}`}
              title={hol?.name ?? (leave ? `${LEAVE_TYPE_LABEL[leave.type]} (${leave.status.toLowerCase()})` : "")}
            >
              <span className="font-medium">{day.getUTCDate()}</span>
              {hol && <span className="text-[8px] leading-none truncate w-full text-center">H</span>}
              {leave && !hol && <span className="text-[8px] leading-none">{LEAVE_TYPE_SHORT[leave.type]}</span>}
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-[10px] text-[color:var(--on-surface-variant)]">
        <LegendDot className="bg-amber-100" label="Holiday" />
        <LegendDot className="bg-[color:var(--primary-container)]" label="Your leave" />
        <LegendDot className="bg-[color:var(--surface-variant)]/40" label="Weekend" />
      </div>
      {/* Suppress unused */}
      <span className="hidden">{LEAVE_TYPES.length}</span>
    </section>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`w-3 h-3 rounded ${className}`} />
      {label}
    </span>
  );
}

function StatusPill({ status }: { status: LeaveRequest["status"] }) {
  const style = {
    PENDING: "bg-amber-50 text-amber-800 border-amber-200",
    APPROVED: "bg-green-50 text-green-800 border-green-200",
    REJECTED: "bg-red-50 text-red-800 border-red-200",
    CANCELLED: "bg-[color:var(--surface-variant)] text-[color:var(--on-surface-variant)] border-transparent",
  }[status];
  const label = status[0] + status.slice(1).toLowerCase();
  return (
    <span className={`shrink-0 text-[10px] font-medium border rounded-full px-2 py-0.5 ${style}`}>
      {label}
    </span>
  );
}

function fmtDays(n: number): string {
  return n % 1 === 0 ? String(n) : n.toFixed(1);
}
function fmtDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function buildMonth(year: number, month: number): Array<Date | null> {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  // Monday = 0 for the grid layout (shift Sun=0 to 6).
  const firstDow = (first.getUTCDay() + 6) % 7;
  const cells: Array<Date | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(Date.UTC(year, month, d)));
  }
  // Pad to full weeks
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

// re-export so AdminLeaveSettings can use it
export { quotasApi };
