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
  RoleSummary,
  TeamEntry,
  VisitsTrendPoint,
  reportsApi,
} from "@/lib/reports";

export default function ReportsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [summary, setSummary] = useState<RoleSummary | null>(null);
  const [trend, setTrend] = useState<VisitsTrendPoint[]>([]);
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
      const [sum, tr] = await Promise.all([
        reportsApi.roleSummary(),
        reportsApi.visitsTrend(),
      ]);
      setSummary(sum);
      setTrend(tr.trend);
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
          title={me.role === "FIELD_PERSON" ? "My report" : "Reports"}
          subtitle={
            me.role === "ADMIN"
              ? "Company overview"
              : me.role === "FIELD_PERSON"
                ? "Your activity, last 30 days"
                : "Your team"
          }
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
      <div className="p-4 flex flex-col gap-4 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !summary ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : summary ? (
          <>
            <KpiSection kpis={summary.kpis} role={me.role} />
            <TrendSection points={trend} />
            <TeamSection
              team={summary.team}
              role={me.role}
              onDrill={(t) => router.push(`/team?focus=${t.id}`)}
            />
            <ActionsSection role={me.role} />
          </>
        ) : null}
      </div>
    </PhoneShell>
  );
}

function KpiSection({ kpis, role }: { kpis: RoleSummary["kpis"]; role: AuthUser["role"] }) {
  // Tile order shifts by role: admins want billable + spend front and center,
  // managers want attainment + today-activity first, and the field person
  // sees everything through a self-only lens.
  const tiles: Array<{ label: string; value: string; sub?: string }> = role === "ADMIN"
    ? [
        { label: "Billable users", value: String(kpis.billableUsers), sub: `${kpis.totalReps} reps` },
        { label: "Active today", value: `${kpis.activeToday}/${kpis.totalReps}`, sub: "field reps punched in" },
        { label: "Visits this month", value: fmtNum(kpis.monthVisits), sub: `${kpis.attainmentPct}% attainment` },
        { label: "Spend this month", value: `₹${fmtNum(kpis.monthSpendInr)}`, sub: `₹${fmtNum(kpis.pendingExpensesAmount)} pending` },
        { label: "Approvals waiting", value: String(kpis.pendingExpensesCount + kpis.pendingTourPlans), sub: `${kpis.pendingExpensesCount} exp · ${kpis.pendingTourPlans} plans` },
        { label: "Calls today", value: `${kpis.callsToday}/${kpis.callsPlannedToday}`, sub: "visited / planned" },
      ]
    : role === "FIELD_PERSON"
    ? [
        { label: "Today's visits", value: `${kpis.callsToday}/${kpis.callsPlannedToday}`, sub: "done / planned" },
        { label: "Attainment", value: `${kpis.attainmentPct}%`, sub: `${kpis.monthVisits}/${kpis.monthPlanned} this month` },
        { label: "Visits this month", value: fmtNum(kpis.monthVisits), sub: kpis.monthPlanned > 0 ? `${kpis.monthPlanned} planned` : "no plan yet" },
        { label: "Spend this month", value: `₹${fmtNum(kpis.monthSpendInr)}`, sub: kpis.pendingExpensesAmount > 0 ? `₹${fmtNum(kpis.pendingExpensesAmount)} pending` : "all cleared" },
        { label: "Pending expenses", value: String(kpis.pendingExpensesCount), sub: kpis.pendingExpensesCount === 0 ? "nothing waiting" : "with your manager" },
        { label: "Punched in today", value: kpis.activeToday > 0 ? "Yes" : "No", sub: kpis.activeToday > 0 ? "attendance marked" : "not marked" },
      ]
    : [
        { label: "Active today", value: `${kpis.activeToday}/${kpis.totalReps}`, sub: "field reps punched in" },
        { label: "Calls today", value: `${kpis.callsToday}/${kpis.callsPlannedToday}`, sub: "visited / planned" },
        { label: "Visits this month", value: fmtNum(kpis.monthVisits), sub: `${kpis.attainmentPct}% attainment` },
        { label: "Approvals waiting", value: String(kpis.pendingExpensesCount + kpis.pendingTourPlans), sub: `${kpis.pendingExpensesCount} exp · ${kpis.pendingTourPlans} plans` },
        { label: "Spend this month", value: `₹${fmtNum(kpis.monthSpendInr)}`, sub: `₹${fmtNum(kpis.pendingExpensesAmount)} pending` },
        { label: "Team size", value: String(kpis.totalUsers), sub: `${kpis.totalReps} reps` },
      ];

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

function TrendSection({ points }: { points: VisitsTrendPoint[] }) {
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

  return (
    <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Visits — last 30 days
          </p>
          <p className="text-xl font-bold">{fmtNum(total)}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Last 7 days
          </p>
          <p className={`text-xs font-semibold ${delta >= 0 ? "text-emerald-700" : "text-red-600"}`}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% vs prior 7
          </p>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-16">
        <polyline
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts}
        />
      </svg>
      <div className="flex justify-between text-[10px] text-[color:var(--on-surface-variant)]">
        <span>{fmtShortDate(points[0]?.date)}</span>
        <span>{fmtShortDate(points[points.length - 1]?.date)}</span>
      </div>
    </section>
  );
}

function TeamSection({ team, role, onDrill }: {
  team: TeamEntry[];
  role: AuthUser["role"];
  onDrill: (t: TeamEntry) => void;
}) {
  if (team.length === 0) return null;
  const title = role === "ADMIN"
    ? "By manager"
    : role === "SENIOR_MANAGER"
      ? "Regional managers"
      : "Field reps";

  return (
    <section>
      <h2 className="text-sm font-semibold text-[color:var(--on-surface)] px-1 mb-2">{title}</h2>
      <ul className="flex flex-col gap-2">
        {team.map((t) => (
          <li key={t.id}>
            <button
              onClick={() => onDrill(t)}
              className="w-full text-left rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-xs font-semibold flex items-center justify-center shrink-0">
                {t.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{t.name}</p>
                <p className="text-[10px] text-[color:var(--on-surface-variant)] truncate">
                  {t.role === "FIELD_PERSON"
                    ? `${t.callsToday} visits today · ${t.monthVisits}/${t.monthPlanned} month`
                    : `${t.activeToday}/${t.totalReps} reps active · ${t.monthVisits} visits`}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className={`text-xs font-semibold ${attainmentColor(t.attainmentPct)}`}>
                  {t.attainmentPct}%
                </p>
                <StatusPill status={t.status} />
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusPill({ status }: { status: TeamEntry["status"] }) {
  const map: Record<TeamEntry["status"], { label: string; color: string; bg: string }> = {
    ActiveToday: { label: "Active", color: "#15803d", bg: "#dcfce7" },
    NotPunched: { label: "Idle", color: "#92400e", bg: "#fef3c7" },
    OffField: { label: "Off-field", color: "var(--on-surface-variant)", bg: "var(--surface-variant)" },
    Flagged: { label: "Flagged", color: "#b91c1c", bg: "#fee2e2" },
  };
  const s = map[status];
  return (
    <span
      className="inline-block text-[9px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full mt-0.5"
      style={{ color: s.color, background: s.bg }}
    >
      {s.label}
    </span>
  );
}

function ActionsSection({ role }: { role: AuthUser["role"] }) {
  if (role === "FIELD_PERSON") {
    return (
      <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
        <h2 className="text-sm font-semibold">Dig deeper</h2>
        <p className="text-xs text-[color:var(--on-surface-variant)] mt-1">
          Download your day's call report from <a href="/dcr" className="text-[color:var(--primary)] font-medium">Today's DCR</a>,
          itemise expenses in <a href="/expenses" className="text-[color:var(--primary)] font-medium">My expenses</a>, or check punch history in <a href="/attendance" className="text-[color:var(--primary)] font-medium">Attendance</a>.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
      <h2 className="text-sm font-semibold">Deep reports</h2>
      <p className="text-xs text-[color:var(--on-surface-variant)] mt-1">
        DCR XLSX export per rep is in <a href="/dcr" className="text-[color:var(--primary)] font-medium">Today's DCR</a>.
        Per-rep spend and client-mix breakdowns land in a later wave.
      </p>
    </section>
  );
}

function attainmentColor(pct: number): string {
  if (pct >= 80) return "text-emerald-700";
  if (pct >= 50) return "text-amber-700";
  return "text-red-600";
}

function fmtNum(n: number): string {
  return n.toLocaleString();
}

function fmtShortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]) {
  return navForRole(role);
}
