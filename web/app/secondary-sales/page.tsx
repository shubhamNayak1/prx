"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import { Client, clientsApi } from "@/lib/clients";
import {
  secondarySalesApi, MonthSummary, currentMonthIso, monthLabel, formatPaise,
} from "@/lib/secondary-sales";

export default function SecondarySalesPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [stockists, setStockists] = useState<Client[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(() => currentMonthIso());
  const [showUpload, setShowUpload] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [s, cs] = await Promise.all([
        secondarySalesApi.summary(month),
        clientsApi.list({ type: "STOCKIST" }),
      ]);
      setSummary(s);
      setStockists(cs.clients);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { if (me) load(); }, [me, load]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Secondary sales"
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
            <button onClick={load} className="font-medium">Try again</button>
          </div>
        )}

        <div className="flex gap-2 items-center">
          <input
            type="month"
            value={month.slice(0, 7)}
            onChange={(e) => {
              if (e.target.value) setMonth(`${e.target.value}-01`);
            }}
            className="input flex-1"
          />
          <button
            onClick={() => setShowUpload(true)}
            className="h-11 px-4 rounded-full font-semibold text-sm"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            + Upload CSV
          </button>
        </div>

        {loading && !summary ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : !summary ? null : summary.rowCount === 0 ? (
          <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-5 text-center">
            <p className="text-sm text-[color:var(--on-surface-variant)]">
              No secondary sales uploaded for {monthLabel(month)}.
            </p>
          </section>
        ) : (
          <>
            <section className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
              <p className="text-[11px] uppercase tracking-wide opacity-80">Total secondary</p>
              <p className="text-3xl font-bold mt-1 tabular-nums">{formatPaise(summary.grandTotalPaise)}</p>
              <p className="text-[11px] opacity-80 mt-0.5">
                {summary.rowCount} row{summary.rowCount === 1 ? "" : "s"} · {summary.byStockist.length} stockist{summary.byStockist.length === 1 ? "" : "s"}
              </p>
            </section>

            <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
              <h2 className="text-sm font-semibold mb-2">By product</h2>
              <Breakdown items={summary.byProduct.map((p) => ({ key: p.productId, label: p.name, sub: `${p.sku} · qty ${p.qty}`, value: p.totalPaise }))} />
            </section>

            <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
              <h2 className="text-sm font-semibold mb-2">By stockist</h2>
              <Breakdown items={summary.byStockist.map((s) => ({ key: s.stockistId, label: s.name, sub: `qty ${s.qty}`, value: s.totalPaise }))} />
            </section>
          </>
        )}
      </div>

      {showUpload && (
        <UploadDialog
          stockists={stockists}
          month={month}
          onClose={() => setShowUpload(false)}
          onDone={async () => {
            setShowUpload(false);
            await load();
          }}
        />
      )}
    </PhoneShell>
  );
}

function Breakdown({ items }: { items: Array<{ key: string; label: string; sub: string; value: number }> }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => {
        const pct = Math.round((i.value / max) * 100);
        return (
          <li key={i.key}>
            <div className="flex justify-between items-baseline">
              <p className="text-xs font-medium truncate flex-1 min-w-0">{i.label}</p>
              <p className="text-[10px] text-[color:var(--on-surface-variant)] shrink-0 ml-2 tabular-nums">
                {formatPaise(i.value)}
              </p>
            </div>
            <p className="text-[10px] text-[color:var(--on-surface-variant)]">{i.sub}</p>
            <div className="mt-1 h-1.5 rounded-full bg-[color:var(--surface-variant,#e5e7eb)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[color:var(--primary)]"
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function UploadDialog({
  stockists, month, onClose, onDone,
}: {
  stockists: Client[];
  month: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [stockistId, setStockistId] = useState<string>(stockists[0]?.id ?? "");
  const [uploadMonth, setUploadMonth] = useState<string>(month);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ inserted: number; totalPaise: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function submit() {
    setErr(null); setResult(null);
    const f = fileRef.current?.files?.[0];
    if (!f) { setErr("Choose a CSV file."); return; }
    if (!stockistId) { setErr("Pick a stockist."); return; }
    setBusy(true);
    try {
      const r = await secondarySalesApi.upload(stockistId, uploadMonth, f);
      setResult({ inserted: r.inserted, totalPaise: r.totalPaise });
      setBusy(false);
      setTimeout(onDone, 1200);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Upload failed");
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 bg-black/40 z-20 flex items-end justify-center" onClick={onClose}>
      <div className="w-full bg-[color:var(--surface)] rounded-t-2xl overflow-hidden flex flex-col max-h-[85%]" onClick={(e) => e.stopPropagation()}>
        <header className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-semibold">Upload secondary sales</h2>
          <button onClick={onClose} className="text-sm text-[color:var(--on-surface-variant)]">Cancel</button>
        </header>

        <div className="p-4 flex flex-col gap-3 overflow-y-auto">
          {err && (
            <div className="rounded-xl bg-red-50 text-red-700 text-xs p-3 whitespace-pre-line">{err}</div>
          )}
          {result && (
            <div className="rounded-xl bg-green-50 text-green-800 text-sm p-3">
              Inserted {result.inserted} rows · total {formatPaise(result.totalPaise)}.
            </div>
          )}
          <Field label="Stockist">
            <select className="input" value={stockistId} onChange={(e) => setStockistId(e.target.value)}>
              <option value="">— pick —</option>
              {stockists.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.city ? ` · ${s.city}` : ""}</option>
              ))}
            </select>
          </Field>
          <Field label="Month">
            <input
              type="month"
              className="input"
              value={uploadMonth.slice(0, 7)}
              onChange={(e) => e.target.value && setUploadMonth(`${e.target.value}-01`)}
            />
          </Field>
          <Field label="CSV file">
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="input" />
            <p className="text-[10px] text-[color:var(--on-surface-variant)] mt-1">
              Header row required: <code>sku,quantity,unit_price_rs</code>. Re-uploading replaces this stockist's rows for this month.
            </p>
          </Field>
        </div>

        <footer className="px-4 py-3 border-t">
          <button
            onClick={submit}
            disabled={busy}
            className="w-full h-11 rounded-full font-semibold text-sm disabled:opacity-60"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            {busy ? "Uploading…" : "Upload"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-[color:var(--on-surface-variant)] uppercase tracking-wide">
        {label}
      </span>
      {children}
    </label>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
