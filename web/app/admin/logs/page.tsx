"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import {
  ErrorLogRow,
  LogSummary,
  SlowQueryRow,
  adminLogsApi,
} from "@/lib/adminLogs";
import { relativeTime } from "@/lib/notifications";

type Tab = "errors" | "slow";

export default function AdminLogsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<Tab>("errors");
  const [summary, setSummary] = useState<LogSummary | null>(null);
  const [errors, setErrors] = useState<ErrorLogRow[]>([]);
  const [slow, setSlow] = useState<SlowQueryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [s, e, q] = await Promise.all([
        adminLogsApi.summary(),
        adminLogsApi.errors(100),
        adminLogsApi.slow({ limit: 100 }),
      ]);
      setSummary(s);
      setErrors(e.errors);
      setSlow(q.slow);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't load logs.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Logs"
          subtitle={summary ? `${summary.errorsLast24} errors · ${summary.slowLast24} slow queries (24h)` : "Observability"}
          trailing={
            <button
              onClick={reload}
              disabled={loading}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Refresh
            </button>
          }
        />
      }
      bottomNav={me ? <BottomNav items={navForRole(me.role)} /> : undefined}
    >
      <div className="flex flex-col gap-3 p-4">
        {err && (
          <div className="bg-[color:var(--error-container)] text-[color:var(--on-error-container)] text-xs rounded-xl p-3">
            {err}
          </div>
        )}
        {summary && <SummaryTiles s={summary} />}

        <div className="flex gap-1 rounded-full p-1 bg-[color:var(--surface-variant)]">
          <TabButton active={tab === "errors"} onClick={() => setTab("errors")} label={`Errors (${errors.length})`} />
          <TabButton active={tab === "slow"} onClick={() => setTab("slow")} label={`Slow (${slow.length})`} />
        </div>

        {loading && <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>}

        {!loading && tab === "errors" && (
          errors.length === 0 ? (
            <EmptyState label="No errors — all green." />
          ) : (
            errors.map((e) => <ErrorCard key={e.id} e={e} />)
          )
        )}

        {!loading && tab === "slow" && (
          slow.length === 0 ? (
            <EmptyState label="No slow queries. Nice." />
          ) : (
            slow.map((q) => <SlowCard key={q.id} q={q} />)
          )
        )}
      </div>
    </PhoneShell>
  );
}

function SummaryTiles({ s }: { s: LogSummary }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Tile label="Errors · 24h" value={String(s.errorsLast24)} tone={s.errorsLast24 > 0 ? "err" : "ok"} />
      <Tile label="Slow · 24h" value={String(s.slowLast24)} tone={s.slowLast24 > 10 ? "warn" : "ok"} />
      <Tile label="Avg slow query" value={s.slowAvgMs ? `${s.slowAvgMs} ms` : "—"} tone="plain" />
      <Tile label="Max slow query" value={s.slowMaxMs ? `${s.slowMaxMs} ms` : "—"} tone="plain" />
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" | "err" | "plain" }) {
  const bg =
    tone === "ok" ? "#dcfce7" :
    tone === "warn" ? "#fef3c7" :
    tone === "err" ? "#fee2e2" :
    "var(--surface)";
  const fg =
    tone === "ok" ? "#15803d" :
    tone === "warn" ? "#92400e" :
    tone === "err" ? "#b91c1c" :
    "var(--on-surface)";
  return (
    <div className="rounded-2xl p-3" style={{ background: bg, color: fg }}>
      <p className="text-[11px] opacity-70">{label}</p>
      <p className="text-lg font-semibold mt-0.5">{value}</p>
    </div>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 text-xs font-medium py-1.5 rounded-full"
      style={{
        background: active ? "var(--surface)" : "transparent",
        color: active ? "var(--on-surface)" : "var(--on-surface-variant)",
      }}
    >
      {label}
    </button>
  );
}

function ErrorCard({ e }: { e: ErrorLogRow }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      onClick={() => setOpen((v) => !v)}
      className="text-left bg-[color:var(--surface)] rounded-2xl p-3 border border-[color:var(--surface-variant)] flex flex-col gap-1.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ background: "#fee2e2", color: "#b91c1c" }}>
            {e.status}
          </span>
          <span className="text-xs font-semibold">{e.method}</span>
          <span className="text-xs text-[color:var(--on-surface-variant)] truncate">{e.path}</span>
        </div>
        <span className="text-[11px] text-[color:var(--on-surface-variant)] shrink-0">{relativeTime(e.at)}</span>
      </div>
      <p className="text-xs">{e.message}</p>
      {open && e.stack && (
        <pre className="text-[10px] text-[color:var(--on-surface-variant)] overflow-x-auto whitespace-pre bg-[color:var(--bg)] rounded-lg p-2 mt-1">
{e.stack}
        </pre>
      )}
      {open && (
        <p className="text-[10px] text-[color:var(--on-surface-variant)]">
          rid={e.requestId ?? "—"} · ip={e.ip ?? "—"}{e.userId ? ` · user=${e.userId}` : ""}
        </p>
      )}
    </button>
  );
}

function SlowCard({ q }: { q: SlowQueryRow }) {
  const [open, setOpen] = useState(false);
  const tone = q.durationMs > 1000 ? "#b91c1c" : q.durationMs > 500 ? "#92400e" : "#374151";
  return (
    <button
      onClick={() => setOpen((v) => !v)}
      className="text-left bg-[color:var(--surface)] rounded-2xl p-3 border border-[color:var(--surface-variant)] flex flex-col gap-1.5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-bold" style={{ color: tone }}>{q.durationMs} ms</span>
        <span className="text-[11px] text-[color:var(--on-surface-variant)]">{relativeTime(q.at)}</span>
      </div>
      <p className="text-[11px] font-mono text-[color:var(--on-surface-variant)] truncate">{q.query}</p>
      {open && (
        <pre className="text-[10px] font-mono overflow-x-auto whitespace-pre-wrap bg-[color:var(--bg)] rounded-lg p-2">
{q.query}
{q.params ? `\n-- params: ${q.params}` : ""}
        </pre>
      )}
    </button>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <p className="text-sm text-[color:var(--on-surface-variant)]">{label}</p>
    </div>
  );
}
