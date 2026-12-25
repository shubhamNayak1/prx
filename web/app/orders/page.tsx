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
  Order, OrderStatus, ordersApi, formatPaise, statusColor, statusLabel,
} from "@/lib/orders";

const FILTERS: Array<"ALL" | OrderStatus> = ["ALL", "DRAFT", "SUBMITTED", "APPROVED", "DELIVERED", "REJECTED"];

export default function OrdersListPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | OrderStatus>("ALL");

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await ordersApi.list(filter === "ALL" ? undefined : { status: filter });
      setOrders(r.orders);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const totals = useMemo(() => {
    const count = orders.length;
    const value = orders.reduce((s, o) => s + o.totalPaise, 0);
    const pending = orders.filter((o) => o.status === "SUBMITTED").length;
    return { count, value, pending };
  }, [orders]);

  if (!me) return null;
  const isFp = me.role === "FIELD_PERSON";

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={isFp ? "My orders" : "Team orders"}
          subtitle={loading ? "Loading…" : `${totals.count} · ${formatPaise(totals.value)}`}
          trailing={
            <button onClick={() => router.push("/home")} className="text-xs text-[color:var(--primary)] font-medium">
              Home
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-3 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {totals.pending > 0 && !isFp && (
          <section className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
            <p className="text-[11px] uppercase tracking-wide opacity-80">Awaiting your approval</p>
            <p className="text-3xl font-bold mt-1 tabular-nums">{totals.pending}</p>
          </section>
        )}

        <div className="flex gap-2 overflow-x-auto -mx-1 px-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className="shrink-0 h-8 px-3 rounded-full text-xs font-medium"
              style={{
                background: filter === f ? "var(--primary)" : "var(--surface)",
                color: filter === f ? "var(--on-primary)" : "var(--on-surface-variant)",
              }}
            >
              {f === "ALL" ? "All" : statusLabel(f as OrderStatus)}
            </button>
          ))}
        </div>

        {isFp && (
          <button
            onClick={() => router.push("/orders/new")}
            className="h-11 rounded-full font-semibold text-sm"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            + New order
          </button>
        )}

        {loading && !orders.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading orders…</p>
        ) : orders.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            {isFp ? "No orders yet. Tap + to book your first." : "No orders yet."}
          </div>
        ) : (
          <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
            {orders.map((o) => {
              const sc = statusColor(o.status);
              return (
                <li
                  key={o.id}
                  onClick={() => router.push(`/orders/${o.id}`)}
                  className="px-4 py-3 flex items-start gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {o.client?.name ?? "Unknown client"}
                    </p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                      {new Date(o.orderDate).toLocaleDateString()}
                      {o.user && !isFp ? ` · ${o.user.name}` : ""}
                      {o.items.length > 0 ? ` · ${o.items.length} line${o.items.length === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold tabular-nums">{formatPaise(o.totalPaise)}</p>
                    <span
                      className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded-full inline-block mt-0.5"
                      style={{ background: sc.bg, color: sc.fg }}
                    >
                      {statusLabel(o.status)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
