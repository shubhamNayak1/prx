"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { SamplesReport, samplesApi } from "@/lib/samples";
import { navForRole } from "@/lib/nav";

type Tab = "rep" | "product";

export default function SamplesReportPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [month, setMonth] = useState(() => currentMonth());
  const [report, setReport] = useState<SamplesReport | null>(null);
  const [tab, setTab] = useState<Tab>("rep");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role === "FIELD_PERSON") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await samplesApi.report(month);
      setReport(r);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const downloadCsv = useCallback(async () => {
    setDownloading(true); setErr(null);
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
      const token = auth.getToken();
      const res = await fetch(`${base}${samplesApi.reportCsvUrl(month)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `samples-${month}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setDownloading(false); }
  }, [month]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Samples report"
          subtitle={me.role === "ADMIN" ? "Companywide" : "Your team"}
          trailing={
            <button
              onClick={() => router.push("/samples")}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Catalog
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-4 pb-20">
        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm flex items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Month
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            max={currentMonth()}
            className="flex-1 bg-transparent text-sm font-medium focus:outline-none"
          />
          <button
            onClick={downloadCsv}
            disabled={downloading || !report || report.distributionCount === 0}
            className="text-xs font-semibold text-[color:var(--primary)] disabled:opacity-40"
            title="Download month as CSV"
          >
            {downloading ? "…" : "CSV ↓"}
          </button>
        </section>

        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !report ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : report ? (
          <>
            <section className="grid grid-cols-2 gap-3">
              <KpiTile label="Units given" value={report.grandTotal.toLocaleString()} sub={`${report.distributionCount} drop-offs`} />
              <KpiTile
                label="Reps active"
                value={String(report.byRep.length)}
                sub={`${report.byProduct.length} products moved`}
              />
            </section>

            <div className="flex rounded-full bg-[color:var(--surface-variant)] p-1 text-xs font-medium">
              {([
                { k: "rep", label: "By rep" },
                { k: "product", label: "By product" },
              ] as const).map((t) => (
                <button
                  key={t.k}
                  onClick={() => setTab(t.k)}
                  className={`flex-1 py-1.5 rounded-full ${
                    tab === t.k ? "bg-[color:var(--surface)] text-[color:var(--on-surface)] shadow-sm" : "text-[color:var(--on-surface-variant)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {report.grandTotal === 0 ? (
              <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
                No samples were given out in {humanMonth(report.month)}.
              </div>
            ) : tab === "rep" ? (
              <RepList report={report} />
            ) : (
              <ProductList report={report} />
            )}
          </>
        ) : null}
      </div>
    </PhoneShell>
  );
}

function RepList({ report }: { report: SamplesReport }) {
  return (
    <ul className="flex flex-col gap-2">
      {report.byRep.map((r) => (
        <li key={r.userId} className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold truncate flex-1">{r.userName}</p>
            <span className="text-base font-bold">{r.total.toLocaleString()}</span>
          </div>
          <ul className="mt-1.5 space-y-0.5">
            {r.byProduct.map((p) => (
              <li key={p.productId} className="flex items-center gap-2 text-[11px] text-[color:var(--on-surface-variant)]">
                <Pill gift={p.isGift} />
                <span className="truncate flex-1">{p.productName}</span>
                <span className="font-medium text-[color:var(--on-surface)]">
                  {p.quantity.toLocaleString()} {p.unitType}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function ProductList({ report }: { report: SamplesReport }) {
  return (
    <ul className="flex flex-col gap-2">
      {report.byProduct.map((p) => (
        <li key={p.productId} className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3">
          <div className="flex items-center gap-2">
            <Pill gift={p.isGift} />
            <p className="text-sm font-semibold truncate flex-1">{p.productName}</p>
            <span className="text-base font-bold">{p.total.toLocaleString()}</span>
          </div>
          <p className="text-[10px] text-[color:var(--on-surface-variant)] uppercase tracking-wide">
            {p.unitType} · across {p.byRep.length} rep{p.byRep.length === 1 ? "" : "s"}
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {p.byRep.map((r) => (
              <li key={r.userId} className="flex items-center gap-2 text-[11px] text-[color:var(--on-surface-variant)]">
                <span className="truncate flex-1">{r.userName}</span>
                <span className="font-medium text-[color:var(--on-surface)]">{r.quantity.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function KpiTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
      <p className="text-xs text-[color:var(--on-surface-variant)]">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      {sub && <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">{sub}</p>}
    </div>
  );
}

function Pill({ gift }: { gift: boolean }) {
  return (
    <span
      className="inline-block text-[9px] font-bold tracking-wide px-1.5 py-0.5 rounded"
      style={{
        color: gift ? "#92400e" : "#15803d",
        background: gift ? "#fef3c7" : "#dcfce7",
      }}
    >
      {gift ? "GFT" : "SMP"}
    </span>
  );
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function humanMonth(m: string): string {
  const [y, mm] = m.split("-").map(Number);
  if (!y || !mm) return m;
  return new Date(y, mm - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
