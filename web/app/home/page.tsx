"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import * as outbox from "@/lib/outbox";
import { navForRole as sharedNavForRole } from "@/lib/nav";
import { reportsApi, RoleSummary, TeamEntry, VisitsTrendPoint, Coverage } from "@/lib/reports";
import { targetsApi, AttainmentReport, currentMonthIso, formatPaise as formatInrPaise } from "@/lib/targets";
import { tourPlansApi, TourPlan } from "@/lib/approvals";
import { localDateISO } from "@/lib/attendance";
import { ApiError } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [kpis, setKpis] = useState<RoleSummary["kpis"] | null>(null);
  const [team, setTeam] = useState<TeamEntry[]>([]);
  const [trend, setTrend] = useState<VisitsTrendPoint[]>([]);
  const [todaysPlan, setTodaysPlan] = useState<TourPlan | null>(null);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [attainment, setAttainment] = useState<AttainmentReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setUser(u);
  }, [router]);

  const load = useCallback(async (role: AuthUser["role"]) => {
    setLoading(true); setErr(null);
    const today = localDateISO();
    try {
      const [sum, tr, plan, cov, att] = await Promise.all([
        reportsApi.roleSummary(),
        reportsApi.visitsTrend(),
        role === "FIELD_PERSON"
          ? tourPlansApi.list({ from: today, to: today })
          : Promise.resolve({ plans: [] as TourPlan[] }),
        reportsApi.coverage().catch(() => null),
        targetsApi.attainment(currentMonthIso()).catch(() => null),
      ]);
      setKpis(sum.kpis);
      setTeam(sum.team);
      setTrend(tr.trend);
      setTodaysPlan(plan.plans[0] ?? null);
      setCoverage(cov);
      setAttainment(att);
    } catch (e) {
      setErr(mapErr(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (user) load(user.role); }, [user, load]);

  if (!user) return null;

  const role = user.role;
  const firstName = user.name.split(" ")[0] || user.name;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={firstName}
          subtitle={`${pickGreeting()} · ${roleLabel(role)}`}
          trailing={
            <button
              onClick={() => { outbox.clear(); auth.clear(); router.replace("/login"); }}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Sign out
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(role)} />}
    >
      <div className="p-4 flex flex-col gap-4 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={() => load(role)} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !kpis ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading your dashboard…</p>
        ) : kpis ? (
          <>
            {role === "FIELD_PERSON" && (
              <TodaysPlanSection
                plan={todaysPlan}
                punchedIn={kpis.activeToday > 0}
                router={router}
              />
            )}

            <KpiGrid kpis={kpis} role={role} />

            {role !== "FIELD_PERSON" && (
              <TopPerformers
                team={team}
                role={role}
                onDrill={(id) => router.push(`/team?focus=${id}`)}
              />
            )}

            {role !== "FIELD_PERSON" && (
              <ApprovalsBreakdown
                pendingExpenses={kpis.pendingExpensesCount}
                pendingPlans={kpis.pendingTourPlans}
                router={router}
              />
            )}

            {coverage && coverage.totalClients > 0 && (
              <CoverageCard coverage={coverage} isFp={role === "FIELD_PERSON"} />
            )}

            {attainment && (attainment.summary.totalTarget > 0 || role !== "FIELD_PERSON") && (
              <AttainmentCard report={attainment} role={role} myUserId={user.id} />
            )}

            <TrendChart points={trend} />
          </>
        ) : null}

        <section>
          <h3 className="text-sm font-semibold text-[color:var(--on-surface)] px-1 mb-2">
            Quick actions
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {quickActionsForRole(role).map((a) => (
              <button
                key={a.label}
                onClick={() => a.href && router.push(a.href)}
                disabled={!a.href}
                className="aspect-square rounded-2xl bg-[color:var(--surface)] shadow-sm flex flex-col items-center justify-center gap-2 text-sm disabled:opacity-60"
              >
                <span className="w-10 h-10 rounded-xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-semibold">
                  {a.initial}
                </span>
                <span className="text-[color:var(--on-surface)]">{a.label}</span>
                {!a.href && (
                  <span className="text-[10px] text-[color:var(--on-surface-variant)]">soon</span>
                )}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
          <h3 className="text-sm font-semibold">Signed in as</h3>
          <dl className="mt-1.5 text-xs space-y-0.5">
            <Row k="Name" v={user.name} />
            <Row k="Email" v={user.email} />
          </dl>
        </section>
      </div>
    </PhoneShell>
  );
}

function TodaysPlanSection({
  plan, punchedIn, router,
}: {
  plan: TourPlan | null;
  punchedIn: boolean;
  router: ReturnType<typeof useRouter>;
}) {
  const entries = plan?.entries ?? [];
  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm overflow-hidden">
      <div className="px-4 pt-3 pb-2 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Today
          </p>
          <h2 className="text-base font-semibold mt-0.5">Your plan</h2>
        </div>
        <span
          className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full`}
          style={{
            color: punchedIn ? "#15803d" : "#92400e",
            background: punchedIn ? "#dcfce7" : "#fef3c7",
          }}
        >
          {punchedIn ? "Punched in" : "Not punched in"}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="px-4 pb-4">
          <p className="text-sm text-[color:var(--on-surface-variant)]">
            No plan filed for today yet.
          </p>
          <button
            onClick={() => router.push("/plan")}
            className="mt-2 text-sm text-[color:var(--primary)] font-medium"
          >
            Create today's plan →
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[color:var(--outline-variant,#e5e7eb)]">
          {entries.map((e, i) => (
            <li key={e.id} className="px-4 py-2 flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-xs font-semibold flex items-center justify-center shrink-0">
                {i + 1}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">
                  {e.client?.name ?? e.area ?? "Area visit"}
                </p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                  {[e.client?.type, e.area, e.notes].filter(Boolean).join(" · ") || "No notes"}
                </p>
              </div>
            </li>
          ))}
          <li className="px-4 py-2 flex justify-between items-center text-xs">
            <span className="text-[color:var(--on-surface-variant)]">
              {entries.length} planned stop{entries.length === 1 ? "" : "s"}
            </span>
            <button
              onClick={() => router.push("/plan")}
              className="text-[color:var(--primary)] font-medium"
            >
              Edit plan
            </button>
          </li>
        </ul>
      )}
    </section>
  );
}

function KpiGrid({ kpis, role }: { kpis: RoleSummary["kpis"]; role: AuthUser["role"] }) {
  const tiles = tilesForRole(role, kpis);
  return (
    <section>
      <h2 className="text-sm font-semibold text-[color:var(--on-surface)] px-1 mb-2">At a glance</h2>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-3 flex flex-col justify-between">
            <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
              {t.label}
            </p>
            <p className="text-xl font-bold mt-1">{t.value}</p>
            {t.sub && <p className="text-[10px] text-[color:var(--on-surface-variant)] mt-0.5 truncate">{t.sub}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

function tilesForRole(
  role: AuthUser["role"],
  k: RoleSummary["kpis"],
): Array<{ label: string; value: string; sub?: string }> {
  // Two "planned" numbers live in the app — tour-plan entries filed for
  // today (callsPlannedToday) and the monthly visit target from MonthlyTarget.
  // The KPIs here read tour-plan planning only; the target-based attainment
  // sits in its own AttainmentCard. Labels are written to keep the two apart.
  const todayVsPlan = k.callsPlannedToday > 0
    ? { value: `${k.callsToday}/${k.callsPlannedToday}`, sub: "done · today's tour plan" }
    : { value: String(k.callsToday), sub: "no tour plan filed" };
  const monthVsPlan = k.monthPlanned > 0
    ? `${k.attainmentPct}% vs plan`
    : "no plan filed";
  const expensesPendingCount = `${k.pendingExpensesCount} exp · ${k.pendingTourPlans} plans`;
  const approvalsSub = `${k.pendingExpensesCount} expense${k.pendingExpensesCount === 1 ? "" : "s"} · ${k.pendingTourPlans} tour plan${k.pendingTourPlans === 1 ? "" : "s"}`;
  void expensesPendingCount; // keep old variable name reserved for grep history

  if (role === "ADMIN") {
    return [
      { label: "Team members", value: String(k.billableUsers), sub: `${k.totalReps} field rep${k.totalReps === 1 ? "" : "s"}` },
      { label: "Active today", value: `${k.activeToday}/${k.totalReps}`, sub: "reps checked in" },
      { label: "Visits this month", value: fmtNum(k.monthVisits), sub: monthVsPlan },
      { label: "Spend this month", value: `₹${fmtNum(k.monthSpendInr)}`, sub: `₹${fmtNum(k.pendingExpensesAmount)} pending` },
      { label: "Approvals waiting", value: String(k.pendingExpensesCount + k.pendingTourPlans), sub: approvalsSub },
      { label: "Calls today", value: todayVsPlan.value, sub: todayVsPlan.sub },
    ];
  }
  if (role === "FIELD_PERSON") {
    return [
      { label: "Today's visits", value: todayVsPlan.value, sub: todayVsPlan.sub },
      { label: "Plan adherence", value: `${k.attainmentPct}%`, sub: k.monthPlanned > 0 ? `${k.monthVisits}/${k.monthPlanned} vs plan` : "no plan filed this month" },
      { label: "Spend this month", value: `₹${fmtNum(k.monthSpendInr)}`, sub: k.pendingExpensesAmount > 0 ? `₹${fmtNum(k.pendingExpensesAmount)} pending` : "all cleared" },
      { label: "Pending expenses", value: String(k.pendingExpensesCount), sub: k.pendingExpensesCount === 0 ? "nothing waiting" : "with your manager" },
    ];
  }
  // SM / RM
  return [
    { label: "Active today", value: `${k.activeToday}/${k.totalReps}`, sub: "reps checked in" },
    { label: "Calls today", value: todayVsPlan.value, sub: todayVsPlan.sub },
    { label: "Visits this month", value: fmtNum(k.monthVisits), sub: monthVsPlan },
    { label: "Approvals waiting", value: String(k.pendingExpensesCount + k.pendingTourPlans), sub: approvalsSub },
    { label: "Spend this month", value: `₹${fmtNum(k.monthSpendInr)}`, sub: `₹${fmtNum(k.pendingExpensesAmount)} pending` },
    { label: "Team size", value: String(k.totalUsers), sub: `${k.totalReps} field rep${k.totalReps === 1 ? "" : "s"}` },
  ];
}

function TopPerformers({
  team, role, onDrill,
}: {
  team: TeamEntry[];
  role: AuthUser["role"];
  onDrill: (id: string) => void;
}) {
  const top = useMemo(
    () => team.slice().sort((a, b) => b.monthVisits - a.monthVisits).slice(0, 5),
    [team],
  );
  if (top.length === 0) {
    return (
      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
        <h3 className="text-sm font-semibold">Top performers this month</h3>
        <p className="text-xs text-[color:var(--on-surface-variant)] mt-2">
          No team data yet. Once your reps log visits they'll appear here.
        </p>
      </section>
    );
  }
  const max = Math.max(1, ...top.map((t) => t.monthVisits));
  // If no one has logged a visit yet, the ranking is meaningless — label the
  // card neutrally so the first row doesn't look like it's "winning" with 0%.
  const anyActivity = top.some((t) => t.monthVisits > 0);
  const title = !anyActivity
    ? "Your team this month"
    : role === "ADMIN"
      ? "Top managers this month"
      : top[0]?.role === "FIELD_PERSON"
        ? "Top reps this month"
        : "Top performers this month";

  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {top.map((t, i) => {
          const pct = Math.round((t.monthVisits / max) * 100);
          return (
            <li key={t.id}>
              <button
                onClick={() => onDrill(t.id)}
                className="w-full text-left flex items-center gap-3 py-1.5"
              >
                <div className="w-6 h-6 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-[10px] font-semibold flex items-center justify-center shrink-0">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between items-baseline">
                    <p className="text-xs font-medium truncate">{t.name}</p>
                    <p className="text-[10px] text-[color:var(--on-surface-variant)] shrink-0 ml-2">
                      {t.monthVisits} visit{t.monthVisits === 1 ? "" : "s"}
                      {t.attainmentPct > 0 && ` · ${t.attainmentPct}%`}
                    </p>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[color:var(--primary)]"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ApprovalsBreakdown({
  pendingExpenses, pendingPlans, router,
}: {
  pendingExpenses: number;
  pendingPlans: number;
  router: ReturnType<typeof useRouter>;
}) {
  const total = pendingExpenses + pendingPlans;
  const expensesPct = total > 0 ? (pendingExpenses / total) * 100 : 0;
  const plansPct = total > 0 ? (pendingPlans / total) * 100 : 0;

  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
      <div className="flex justify-between items-baseline">
        <h3 className="text-sm font-semibold">Approvals breakdown</h3>
        <button
          onClick={() => router.push("/approvals")}
          className="text-xs text-[color:var(--primary)] font-medium"
        >
          Review →
        </button>
      </div>
      {total === 0 ? (
        <p className="text-xs text-[color:var(--on-surface-variant)] mt-2">
          Nothing waiting. You're all caught up.
        </p>
      ) : (
        <>
          <div className="mt-3 h-3 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden flex">
            <div
              className="h-full"
              style={{ width: `${expensesPct}%`, background: "#2563eb" }}
              title={`Expenses: ${pendingExpenses}`}
            />
            <div
              className="h-full"
              style={{ width: `${plansPct}%`, background: "#d97706" }}
              title={`Tour plans: ${pendingPlans}`}
            />
          </div>
          <div className="mt-2 flex gap-4 text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: "#2563eb" }} />
              <span className="text-[color:var(--on-surface-variant)]">Expenses</span>
              <span className="font-medium">{pendingExpenses}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: "#d97706" }} />
              <span className="text-[color:var(--on-surface-variant)]">Tour plans</span>
              <span className="font-medium">{pendingPlans}</span>
            </span>
          </div>
        </>
      )}
    </section>
  );
}

function AttainmentCard({
  report, role, myUserId,
}: {
  report: AttainmentReport;
  role: AuthUser["role"];
  myUserId: string;
}) {
  const isFp = role === "FIELD_PERSON";
  if (isFp) {
    const me = report.rows.find((r) => r.userId === myUserId);
    if (!me || me.visitTarget === 0) return null;
    return (
      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
        <div className="flex justify-between items-baseline">
          <h3 className="text-sm font-semibold">Your target this month</h3>
          <span className="text-[10px] text-[color:var(--on-surface-variant)]">
            {me.visitsActual} / {me.visitTarget} visits
          </span>
        </div>
        <div className="mt-2 h-2 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[color:var(--primary)]"
            style={{ width: `${Math.min(100, Math.max(2, me.visitAttainmentPct))}%` }}
          />
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          <Stat label="Attainment" value={`${me.visitAttainmentPct}%`} />
          <Stat label="Orders" value={formatInrPaise(me.ordersInrPaise)} sub={`${me.ordersCount}`} />
          <Stat label="RCPA" value={String(me.rcpaCount)} />
        </div>
      </section>
    );
  }
  const s = report.summary;
  const top = [...report.rows].sort((a, b) => b.visitAttainmentPct - a.visitAttainmentPct).slice(0, 5);
  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
      <div className="flex justify-between items-baseline">
        <h3 className="text-sm font-semibold">Team attainment this month</h3>
        <span className="text-[10px] text-[color:var(--on-surface-variant)] tabular-nums">
          {s.totalActual} / {s.totalTarget} · {s.attainmentPct}%
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
        <div
          className="h-full rounded-full bg-[color:var(--primary)]"
          style={{ width: `${Math.min(100, Math.max(2, s.attainmentPct))}%` }}
        />
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3 text-center">
        <Stat label="Primary ₹" value={formatInrPaise(s.totalOrdersInrPaise)} />
        <Stat label="Secondary ₹" value={formatInrPaise(s.totalSecondaryInrPaise)} />
        <Stat label="RCPA" value={String(s.totalRcpa)} />
      </div>
      {top.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {top.map((r) => (
            <li key={r.userId} className="flex items-center justify-between gap-2">
              <span className="text-xs truncate flex-1 min-w-0">{r.name}</span>
              <span className="text-[10px] text-[color:var(--on-surface-variant)] tabular-nums shrink-0">
                {r.visitsActual}/{r.visitTarget} · {r.visitAttainmentPct}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-[color:var(--surface-variant,#f1f5f9)] p-2">
      <p className="text-[9px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[9px] text-[color:var(--on-surface-variant)]">{sub}</p>}
    </div>
  );
}

function CoverageCard({ coverage, isFp }: { coverage: Coverage; isFp: boolean }) {
  const grades: Array<{ k: "A" | "B" | "C"; color: string }> = [
    { k: "A", color: "#1e40af" },
    { k: "B", color: "#0f766e" },
    { k: "C", color: "#6b7280" },
  ];
  const title = isFp ? "Your coverage this month" : "Team coverage this month";
  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
      <div className="flex justify-between items-baseline">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-[10px] text-[color:var(--on-surface-variant)]">
          {coverage.totalClients} client{coverage.totalClients === 1 ? "" : "s"} on panel
        </span>
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {grades.map(({ k, color }) => {
          const g = coverage.byGrade[k];
          if (g.total === 0) return null;
          const pct = Math.round((g.covered / g.total) * 100);
          return (
            <li key={k} className="flex items-center gap-3">
              <span
                className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center text-white shrink-0"
                style={{ background: color }}
              >
                {k}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline">
                  <p className="text-xs text-[color:var(--on-surface-variant)]">
                    Grade {k}
                  </p>
                  <p className="text-[10px] text-[color:var(--on-surface-variant)] shrink-0 ml-2 tabular-nums">
                    {g.covered}/{g.total} · {pct}%
                  </p>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(2, pct)}%`, background: color }}
                  />
                </div>
              </div>
            </li>
          );
        })}
        {coverage.byGrade.UNGRADED.total > 0 && (
          <li className="text-[10px] text-[color:var(--on-surface-variant)] pl-9">
            {coverage.byGrade.UNGRADED.total} client{coverage.byGrade.UNGRADED.total === 1 ? "" : "s"} ungraded
          </li>
        )}
      </ul>
    </section>
  );
}

function TrendChart({ points }: { points: VisitsTrendPoint[] }) {
  const chart = useMemo(() => buildTrendChart(points), [points]);
  if (!chart) return null;

  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
      <div className="flex items-end justify-between mb-1">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Visits — last 30 days
          </p>
          <p className="text-xl font-bold">{fmtNum(chart.total)}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Last 7 vs prior 7
          </p>
          <p className={`text-xs font-semibold ${chart.delta >= 0 ? "text-emerald-700" : "text-red-600"}`}>
            {chart.delta >= 0 ? "▲" : "▼"} {Math.abs(chart.delta)}%
          </p>
        </div>
      </div>
      <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className="w-full h-16">
        <polyline
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={chart.points}
        />
      </svg>
      <div className="flex justify-between text-[10px] text-[color:var(--on-surface-variant)]">
        <span>{chart.firstDate}</span>
        <span>{chart.lastDate}</span>
      </div>
    </section>
  );
}

function buildTrendChart(points: VisitsTrendPoint[]) {
  if (points.length === 0) return null;
  const total = points.reduce((s, p) => s + p.count, 0);
  const max = Math.max(1, ...points.map((p) => p.count));
  const W = 320;
  const H = 70;
  const step = W / Math.max(1, points.length - 1);
  const pts = points.map((p, i) => {
    const x = i * step;
    const y = H - (p.count / max) * (H - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  const last7 = points.slice(-7).reduce((s, p) => s + p.count, 0);
  const prev7 = points.slice(-14, -7).reduce((s, p) => s + p.count, 0);
  const delta = prev7 === 0 ? (last7 > 0 ? 100 : 0) : Math.round(((last7 - prev7) / prev7) * 100);

  return {
    W, H, points: pts, total, delta,
    firstDate: fmtShortDate(points[0]?.date),
    lastDate: fmtShortDate(points[points.length - 1]?.date),
  };
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[color:var(--on-surface-variant)]">{k}</dt>
      <dd className="font-medium truncate">{v}</dd>
    </div>
  );
}

function pickGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function roleLabel(r: AuthUser["role"]) {
  return {
    ADMIN: "Admin",
    SENIOR_MANAGER: "Senior Manager",
    REGIONAL_MANAGER: "Regional Manager",
    FIELD_PERSON: "Field Person",
  }[r] ?? r;
}

function navForRole(role: AuthUser["role"]): NavItem[] {
  return sharedNavForRole(role);
}

function fmtNum(n: number): string { return n.toLocaleString(); }

function fmtShortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server.";
  return e instanceof Error ? e.message : "Something went wrong.";
}

type QuickAction = { label: string; initial: string; href?: string };

function quickActionsForRole(role: AuthUser["role"]): QuickAction[] {
  if (role === "FIELD_PERSON") {
    return [
      { label: "Punch in", initial: "P", href: "/attendance" },
      { label: "Start visit", initial: "V", href: "/visits/new" },
      { label: "Clients", initial: "C", href: "/clients" },
      { label: "Today's DCR", initial: "D", href: "/dcr" },
      { label: "My expenses", initial: "₹", href: "/expenses" },
      { label: "Tour plan", initial: "T", href: "/plan" },
      { label: "Beat plan", initial: "B", href: "/beat-plan" },
      { label: "Orders", initial: "O", href: "/orders" },
      { label: "My report", initial: "R", href: "/reports" },
      { label: "Products", initial: "℞", href: "/products" },
      { label: "Samples", initial: "S", href: "/samples" },
      { label: "Joint work", initial: "J", href: "/joint-work" },
      { label: "RCPA", initial: "%", href: "/rcpa" },
      { label: "Leaves", initial: "L", href: "/leaves" },
    ];
  }
  if (role === "ADMIN") {
    return [
      { label: "People", initial: "P", href: "/people" },
      { label: "Approvals", initial: "A", href: "/approvals" },
      { label: "Team", initial: "T", href: "/team" },
      { label: "Reports", initial: "R", href: "/reports" },
      { label: "Products", initial: "℞", href: "/products" },
      { label: "Orders", initial: "O", href: "/orders" },
      { label: "Targets", initial: "T", href: "/targets" },
      { label: "Settings", initial: "⚙", href: "/settings" },
      { label: "Samples", initial: "Sm", href: "/samples" },
      { label: "Leaves", initial: "L", href: "/leaves" },
      { label: "Compliance", initial: "✓", href: "/compliance" },
    ];
  }
  // SM / RM
  return [
    { label: "Approvals", initial: "A", href: "/approvals" },
    { label: "Team", initial: "T", href: "/team" },
    { label: "Reports", initial: "R", href: "/reports" },
    { label: "Attendance", initial: "@", href: "/attendance" },
    { label: "Products", initial: "℞", href: "/products" },
    { label: "Orders", initial: "O", href: "/orders" },
    { label: "Samples", initial: "Sm", href: "/samples" },
    { label: "Leaves", initial: "L", href: "/leaves" },
    { label: "Compliance", initial: "✓", href: "/compliance" },
  ];
}
