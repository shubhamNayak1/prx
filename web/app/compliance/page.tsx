"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import {
  OutOfAreaReport, OutOfAreaRow, SampleComplianceReport,
  SampleComplianceRow, complianceApi,
} from "@/lib/compliance";

type Tab = "samples" | "area";

export default function CompliancePage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<Tab>("samples");

  const nowIso = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(nowIso);

  const [samples, setSamples] = useState<SampleComplianceReport | null>(null);
  const [area, setArea] = useState<OutOfAreaReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role === "FIELD_PERSON") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    if (!me) return;
    setLoading(true); setErr(null);
    try {
      const [s, a] = await Promise.all([
        complianceApi.samples(month),
        complianceApi.outOfArea(month),
      ]);
      setSamples(s); setArea(a);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  }, [me, month]);

  useEffect(() => { reload(); }, [reload]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Compliance"
          subtitle={loading ? "Loading…" : `${month}`}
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
        <TabButton active={tab === "samples"} onClick={() => setTab("samples")}>
          Sample slips{samples ? ` (${samples.missing} missing)` : ""}
        </TabButton>
        <TabButton active={tab === "area"} onClick={() => setTab("area")}>
          Out-of-area{area ? ` (${area.flagged})` : ""}
        </TabButton>
      </div>

      <div className="px-4 pt-3">
        <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mb-1">
          Month
        </label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="w-full max-w-xs px-3 py-2 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
        />
      </div>

      {err && <p className="px-4 py-3 text-sm text-red-700">{err}</p>}

      {tab === "samples" && samples && <SamplesTab report={samples} />}
      {tab === "area" && area && <AreaTab report={area} />}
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

function SamplesTab({ report }: { report: SampleComplianceReport }) {
  const [filter, setFilter] = useState<"all" | "missing" | "compliant">("missing");
  const rows = useMemo(() => report.rows.filter((r) => {
    if (filter === "missing") return !r.hasSlip;
    if (filter === "compliant") return r.hasSlip;
    return true;
  }), [report.rows, filter]);

  return (
    <section className="px-4 pt-4 pb-32 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Distributions" value={report.total} />
        <Stat label="With slip" value={report.compliant} tone="good" />
        <Stat label="Missing" value={report.missing} tone={report.missing > 0 ? "bad" : "good"} />
      </div>
      {report.compliancePct !== null && (
        <div className="rounded-xl bg-[color:var(--surface)] p-3 shadow-sm">
          <p className="text-xs text-[color:var(--on-surface-variant)]">
            UCPMP slip compliance
          </p>
          <p className={`mt-1 text-2xl font-semibold ${
            report.compliancePct >= 90 ? "text-green-700"
              : report.compliancePct >= 60 ? "text-amber-700"
              : "text-red-700"
          }`}>
            {report.compliancePct}%
          </p>
        </div>
      )}
      <div className="flex gap-2">
        {(["missing", "all", "compliant"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium ${
              filter === f
                ? "bg-[color:var(--primary)] text-[color:var(--on-primary)]"
                : "bg-white border border-[color:var(--surface-variant)] text-[color:var(--on-surface-variant)]"
            }`}
          >
            {f === "all" ? "All" : f === "missing" ? "Missing slip" : "With slip"}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-[color:var(--on-surface-variant)]">
          Nothing to show.
        </p>
      ) : rows.map((r) => <SampleRow key={r.id} row={r} />)}
    </section>
  );
}

function SampleRow({ row }: { row: SampleComplianceRow }) {
  return (
    <div className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">
            {row.productName} · {row.quantity} unit{row.quantity === 1 ? "" : "s"}
          </p>
          <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
            {row.repName}
            {row.doctorName ? ` → ${row.doctorName}` : ""}
          </p>
          <p className="text-[10px] text-[color:var(--on-surface-variant)]">
            {new Date(row.distributedAt).toLocaleString("en-IN", {
              day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
            })}
          </p>
        </div>
        {row.hasSlip ? (
          <span className="shrink-0 text-[10px] font-medium text-green-800 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
            Slip on file
          </span>
        ) : (
          <span className="shrink-0 text-[10px] font-medium text-red-800 bg-red-50 border border-red-200 rounded-full px-2 py-0.5">
            No slip
          </span>
        )}
      </div>
    </div>
  );
}

function AreaTab({ report }: { report: OutOfAreaReport }) {
  return (
    <section className="px-4 pt-4 pb-32 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Punches checked" value={report.totalChecked} />
        <Stat label="Flagged" value={report.flagged} tone={report.flagged > 0 ? "bad" : "good"} />
        <Stat label="Reps involved" value={report.flaggedReps} />
      </div>
      <p className="text-xs text-[color:var(--on-surface-variant)]">
        Reps with an HQ coordinate set on their profile are measured against it.
        Reps without are skipped. A punch is flagged when it is further than the
        rep's configured radius (default 25&nbsp;km).
      </p>
      {report.rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-[color:var(--on-surface-variant)]">
          No out-of-area punches this month.
        </p>
      ) : report.rows.map((r) => <AreaRow key={r.id} row={r} />)}
    </section>
  );
}

function AreaRow({ row }: { row: OutOfAreaRow }) {
  return (
    <div className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{row.repName}</p>
          <p className="text-xs text-[color:var(--on-surface-variant)]">
            HQ {row.hq} · {row.distanceKm} km away (limit {row.radiusKm} km)
          </p>
          <p className="text-[10px] text-[color:var(--on-surface-variant)]">
            {new Date(row.punchInAt).toLocaleString("en-IN", {
              day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
            })}
          </p>
        </div>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${row.lat},${row.lng}`}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-xs text-[color:var(--primary)] font-medium"
        >
          Map
        </a>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "neutral" }: {
  label: string; value: number; tone?: "good" | "bad" | "neutral";
}) {
  const colour = tone === "good" ? "text-green-700"
    : tone === "bad" ? "text-red-700" : "text-[color:var(--on-surface)]";
  return (
    <div className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <p className="text-[10px] uppercase tracking-wider text-[color:var(--on-surface-variant)]">
        {label}
      </p>
      <p className={`mt-1 text-xl font-semibold ${colour}`}>{value}</p>
    </div>
  );
}
