"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  TOUR_PLAN_STATUS_LABEL,
  TourPlan,
  tourPlansApi,
} from "@/lib/approvals";
import { CLIENT_TYPE_SHORT } from "@/lib/clients";
import { NewPlanSheet } from "./NewPlanSheet";

export default function PlanPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [plans, setPlans] = useState<TourPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ from?: TourPlan } | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      // Only load plans from today onward — past plans are history.
      const start = dayISO(new Date());
      const horizon = new Date(); horizon.setDate(horizon.getDate() + 60);
      const r = await tourPlansApi.list({ from: start, to: dayISO(horizon) });
      setPlans(r.plans);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const groups = useMemo(() => groupByBucket(plans), [plans]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Tour plan"
          subtitle={subtitleFor(plans)}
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
        ) : plans.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
            No upcoming plans.
            <br />Tap <strong>+ New plan</strong> to propose one.
          </div>
        ) : (
          <>
            <Group label="Today" plans={groups.today} onEdit={(p) => setSheet({ from: p })} />
            <Group label="This week" plans={groups.week} onEdit={(p) => setSheet({ from: p })} />
            <Group label="Later" plans={groups.later} onEdit={(p) => setSheet({ from: p })} />
          </>
        )}
      </div>

      <button
        onClick={() => setSheet({})}
        className="fixed bottom-24 right-5 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm shadow-lg px-5"
      >
        + New plan
      </button>

      {sheet && (
        <NewPlanSheet
          initial={sheet.from}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); reload(); }}
        />
      )}
    </PhoneShell>
  );
}

function Group({ label, plans, onEdit }: {
  label: string; plans: TourPlan[]; onEdit: (p: TourPlan) => void;
}) {
  if (plans.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)] px-1">
        {label} · {plans.length}
      </h2>
      <ul className="flex flex-col gap-2">
        {plans.map((p) => <Row key={p.id} p={p} onEdit={() => onEdit(p)} />)}
      </ul>
    </section>
  );
}

function Row({ p, onEdit }: { p: TourPlan; onEdit: () => void }) {
  const dateLabel = new Date(p.date).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short",
  });
  const canEdit = p.status === "PLANNED" || p.status === "REJECTED";
  return (
    <li
      className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex flex-col gap-2"
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{dateLabel}</p>
          <p
            className="text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: statusColor(p.status) }}
          >
            {TOUR_PLAN_STATUS_LABEL[p.status]}
          </p>
        </div>
        {canEdit && (
          <button
            onClick={onEdit}
            className="text-xs px-3 h-8 rounded-full border border-[color:var(--primary)] text-[color:var(--primary)] font-medium"
          >
            Edit
          </button>
        )}
      </div>
      {p.notes && <p className="text-xs text-[color:var(--on-surface-variant)]">{p.notes}</p>}
      {p.entries.length > 0 && (
        <ul className="flex flex-col gap-1">
          {p.entries.slice(0, 5).map((e) => (
            <li key={e.id} className="text-xs text-[color:var(--on-surface)] flex items-center gap-2">
              <span className="w-1 h-1 rounded-full bg-[color:var(--primary)]" />
              <span className="truncate">
                {e.client
                  ? <>{e.client.name} <span className="text-[color:var(--on-surface-variant)]">· {CLIENT_TYPE_SHORT[e.client.type]}</span></>
                  : (e.area ?? e.notes ?? "—")}
              </span>
            </li>
          ))}
          {p.entries.length > 5 && (
            <li className="text-[10px] text-[color:var(--on-surface-variant)] pl-3">
              +{p.entries.length - 5} more
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

function statusColor(s: TourPlan["status"]) {
  if (s === "APPROVED") return "#15803d";
  if (s === "REJECTED") return "#b91c1c";
  if (s === "COMPLETED") return "var(--on-surface-variant)";
  return "var(--primary)";
}

function dayISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfToday(): Date {
  const d = new Date(); d.setHours(0, 0, 0, 0); return d;
}
function endOfWeek(): Date {
  const d = startOfToday();
  const dow = d.getDay();              // 0 = Sun, 6 = Sat
  const addDays = (7 - dow) % 7 || 7;  // next Sunday
  d.setDate(d.getDate() + addDays);
  return d;
}

function groupByBucket(plans: TourPlan[]) {
  const today = startOfToday();
  const nextSunday = endOfWeek();
  const todayT = today.getTime();
  const nextSundayT = nextSunday.getTime();
  const buckets = { today: [] as TourPlan[], week: [] as TourPlan[], later: [] as TourPlan[] };
  for (const p of plans) {
    const d = new Date(p.date); d.setHours(0, 0, 0, 0);
    if (d.getTime() === todayT) buckets.today.push(p);
    else if (d.getTime() <= nextSundayT) buckets.week.push(p);
    else buckets.later.push(p);
  }
  return buckets;
}

function subtitleFor(plans: TourPlan[]): string {
  const pending = plans.filter((p) => p.status === "PLANNED").length;
  const approved = plans.filter((p) => p.status === "APPROVED").length;
  if (plans.length === 0) return "No upcoming plans";
  return `${pending} pending · ${approved} approved`;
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
