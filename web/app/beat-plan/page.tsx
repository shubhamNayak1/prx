"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  BeatPlan, beatPlansApi, currentMonthIso, monthLabel,
  statusColor, statusLabel,
} from "@/lib/beat-plans";

export default function BeatPlanListPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [plans, setPlans] = useState<BeatPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [month] = useState(() => currentMonthIso());

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await beatPlansApi.list({ month });
      setPlans(r.plans);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  if (!me) return null;
  const isFp = me.role === "FIELD_PERSON";
  const mine = isFp ? plans[0] : null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={isFp ? "My beat plan" : "Team beat plans"}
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
      <div className="p-4 flex flex-col gap-4 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {isFp && !mine && !loading && (
          <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-5 text-center">
            <p className="text-sm text-[color:var(--on-surface-variant)]">
              You haven't filed a beat plan for {monthLabel(month)}.
            </p>
            <button
              onClick={() => router.push("/beat-plan/new")}
              className="mt-3 h-11 px-5 rounded-full font-semibold text-sm"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              Build this month's plan
            </button>
          </section>
        )}

        {isFp && mine && (
          <PlanCard
            plan={mine}
            onEdit={() => router.push("/beat-plan/new")}
            onSubmit={async () => {
              await beatPlansApi.submit(mine.id);
              await reload();
            }}
          />
        )}

        {!isFp && (
          <section className="flex flex-col gap-3">
            {loading && !plans.length ? (
              <p className="text-sm text-[color:var(--on-surface-variant)]">Loading team plans…</p>
            ) : plans.length === 0 ? (
              <p className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
                No team member has filed a beat plan for {monthLabel(month)} yet.
              </p>
            ) : (
              plans.map((p) => <TeamPlanRow key={p.id} plan={p} onReload={reload} />)
            )}
          </section>
        )}
      </div>
    </PhoneShell>
  );
}

function PlanCard({
  plan, onEdit, onSubmit,
}: {
  plan: BeatPlan;
  onEdit: () => void;
  onSubmit: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const canEdit = plan.status === "DRAFT" || plan.status === "REJECTED";
  const sc = statusColor(plan.status);
  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
      <header className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            {monthLabel(plan.monthStart)}
          </p>
          <h2 className="text-base font-semibold mt-0.5">
            {plan.entries.length} client{plan.entries.length === 1 ? "" : "s"} planned
          </h2>
        </div>
        <span
          className="text-[10px] uppercase tracking-wide font-semibold px-2 py-1 rounded-full shrink-0"
          style={{ background: sc.bg, color: sc.fg }}
        >
          {statusLabel(plan.status)}
        </span>
      </header>

      <AttainmentBar target={plan.totalTarget} actual={plan.totalActual} pct={plan.attainmentPct} />

      {plan.entries.length === 0 ? (
        <p className="text-xs text-[color:var(--on-surface-variant)]">No entries yet.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
          {plan.entries.map((e) => (
            <li key={e.id} className="py-2">
              <div className="flex justify-between items-baseline">
                <p className="text-sm font-medium truncate flex items-center gap-1.5">
                  {e.client?.name ?? "Unknown"}
                  {e.client?.grade && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-700 text-white">
                      {e.client.grade}
                    </span>
                  )}
                </p>
                <p className="text-[11px] tabular-nums shrink-0 ml-2">
                  <span className={e.actual >= e.target ? "text-green-700 font-semibold" : "text-[color:var(--on-surface-variant)]"}>
                    {e.actual}
                  </span>
                  <span className="text-[color:var(--on-surface-variant)]"> / {e.target}</span>
                </p>
              </div>
              <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                {e.plannedDates.length === 0 ? "No dates" : e.plannedDates.map((d) => d.slice(8, 10)).join(", ")}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2 pt-1">
        {canEdit && (
          <button
            onClick={onEdit}
            className="flex-1 h-10 rounded-full border font-medium text-sm"
            style={{ borderColor: "var(--outline, #cbd5e1)" }}
          >
            Edit
          </button>
        )}
        {canEdit && plan.entries.length > 0 && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try { await onSubmit(); } finally { setBusy(false); }
            }}
            className="flex-1 h-10 rounded-full font-semibold text-sm disabled:opacity-60"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            {busy ? "Submitting…" : "Submit for approval"}
          </button>
        )}
      </div>
    </section>
  );
}

function TeamPlanRow({ plan, onReload }: { plan: BeatPlan; onReload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const sc = statusColor(plan.status);
  const canReview = plan.status === "SUBMITTED";
  return (
    <div className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
      <header className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{plan.user?.name ?? "Unknown rep"}</p>
          <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
            {plan.entries.length} clients · target {plan.totalTarget} calls
          </p>
        </div>
        <span
          className="text-[10px] uppercase tracking-wide font-semibold px-2 py-1 rounded-full shrink-0"
          style={{ background: sc.bg, color: sc.fg }}
        >
          {statusLabel(plan.status)}
        </span>
      </header>
      <AttainmentBar target={plan.totalTarget} actual={plan.totalActual} pct={plan.attainmentPct} />
      {canReview && (
        <div className="flex gap-2 pt-1">
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try { await beatPlansApi.review(plan.id, "REJECTED"); await onReload(); } finally { setBusy(false); }
            }}
            className="flex-1 h-9 rounded-full text-sm font-medium text-red-700 border disabled:opacity-60"
            style={{ borderColor: "#fecaca" }}
          >
            Reject
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try { await beatPlansApi.review(plan.id, "APPROVED"); await onReload(); } finally { setBusy(false); }
            }}
            className="flex-1 h-9 rounded-full text-sm font-semibold disabled:opacity-60"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            Approve
          </button>
        </div>
      )}
    </div>
  );
}

function AttainmentBar({ target, actual, pct }: { target: number; actual: number; pct: number }) {
  if (target === 0) return (
    <p className="text-[11px] text-[color:var(--on-surface-variant)]">No targets yet.</p>
  );
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-[color:var(--on-surface-variant)]">
          {actual} / {target} calls achieved
        </span>
        <span className="font-semibold tabular-nums">{pct}%</span>
      </div>
      <div className="h-2 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
        <div
          className="h-full rounded-full bg-[color:var(--primary)]"
          style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
        />
      </div>
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
