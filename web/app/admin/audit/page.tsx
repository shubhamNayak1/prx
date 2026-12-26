"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { AuditAction, AuditResponse, AuditRow, auditApi } from "@/lib/audit";

export default function AuditLogPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [resp, setResp] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [entity, setEntity] = useState("");
  const [action, setAction] = useState<AuditAction | "">("");
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await auditApi.list({
        entity: entity || undefined,
        action: action || undefined,
        limit,
      });
      setResp(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  }, [entity, action, limit]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Audit log"
          subtitle={resp ? `${resp.rows.length} event${resp.rows.length === 1 ? "" : "s"}` : "Loading…"}
          trailing={
            <button onClick={reload} className="text-xs text-[color:var(--primary)] font-medium">
              Reload
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="px-4 pt-3 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={entity}
            onChange={(e) => setEntity(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
          >
            <option value="">All entities</option>
            {resp?.entities.map((e) => (
              <option key={e.entity} value={e.entity}>{e.entity} ({e.count})</option>
            ))}
          </select>
          <select
            value={action}
            onChange={(e) => setAction(e.target.value as AuditAction | "")}
            className="px-3 py-2 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
          >
            <option value="">All actions</option>
            {resp?.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-[color:var(--on-surface-variant)]">Show:</label>
          {[50, 100, 250, 500].map((n) => (
            <button
              key={n}
              onClick={() => setLimit(n)}
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                limit === n
                  ? "bg-[color:var(--primary)] text-[color:var(--on-primary)]"
                  : "bg-white border border-[color:var(--surface-variant)] text-[color:var(--on-surface-variant)]"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {err && <p className="px-4 py-3 text-sm text-red-700">{err}</p>}

      <div className="px-4 pt-3 pb-32 space-y-1.5">
        {loading && <p className="text-sm text-center text-[color:var(--on-surface-variant)]">Loading…</p>}
        {!loading && resp?.rows.length === 0 && (
          <p className="py-10 text-sm text-center text-[color:var(--on-surface-variant)]">
            No audit events match these filters.
          </p>
        )}
        {resp?.rows.map((row) => <Row key={row.id} row={row} />)}
      </div>
    </PhoneShell>
  );
}

function Row({ row }: { row: AuditRow }) {
  const metaStr = row.meta ? JSON.stringify(row.meta) : "";
  const shortMeta = metaStr.length > 120 ? metaStr.slice(0, 120) + "…" : metaStr;
  const tone = {
    CREATE: "text-green-700",
    UPDATE: "text-blue-700",
    DELETE: "text-red-700",
    APPROVE: "text-green-700",
    REJECT: "text-amber-700",
    LOGIN: "text-[color:var(--on-surface-variant)]",
    LOGOUT: "text-[color:var(--on-surface-variant)]",
  }[row.action];
  return (
    <div className="rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <span className={`font-semibold ${tone}`}>{row.action}</span>{" "}
            <span className="text-[color:var(--on-surface-variant)]">{row.entity}</span>{" "}
            {row.entityLabel && <span className="font-medium">· {row.entityLabel}</span>}
          </p>
          <p className="text-xs text-[color:var(--on-surface-variant)]">
            by {row.actorName ?? "system"} · {new Date(row.at).toLocaleString("en-IN", {
              day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit",
            })}
          </p>
          {shortMeta && (
            <p className="mt-1 text-[10px] font-mono text-[color:var(--on-surface-variant)] break-all">
              {shortMeta}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
