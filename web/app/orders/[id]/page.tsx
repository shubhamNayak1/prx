"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  Order, ordersApi, formatPaise, statusColor, statusLabel,
} from "@/lib/orders";

export default function OrderDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [me, setMe] = useState<AuthUser | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    if (!id) return;
    setLoading(true); setErr(null);
    try {
      const r = await ordersApi.get(id);
      setOrder(r.order);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  async function action(fn: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    try { await fn(); await reload(); }
    catch (e) { setErr(mapErr(e)); }
    finally { setBusy(false); }
  }

  if (!me || !id) return null;
  const isAdmin = me.role === "ADMIN";
  const isManager = isAdmin || me.role === "SENIOR_MANAGER" || me.role === "REGIONAL_MANAGER";
  const isOwner = order?.userId === me.id;
  const canEdit = isOwner && (order?.status === "DRAFT" || order?.status === "REJECTED");
  const canSubmit = isOwner && (order?.status === "DRAFT" || order?.status === "REJECTED") && (order?.items.length ?? 0) > 0;
  const canReview = isManager && order?.status === "SUBMITTED";
  const canDeliver = isManager && order?.status === "APPROVED";
  const sc = order ? statusColor(order.status) : null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={order?.client?.name ?? "Order"}
          subtitle={order ? formatPaise(order.totalPaise) : ""}
          trailing={
            <button onClick={() => router.push("/orders")} className="text-sm text-[color:var(--primary)] font-medium">
              Back
            </button>
          }
        />
      }
    >
      <div className="p-4 flex flex-col gap-4 pb-28">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !order ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : !order ? null : (
          <>
            <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
              <div className="flex justify-between items-start">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">Client</p>
                  <p className="font-semibold text-base">{order.client?.name}</p>
                  {(order.client?.city || order.client?.phone) && (
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                      {[order.client.city, order.client.phone].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                {sc && (
                  <span
                    className="text-[10px] uppercase tracking-wide font-semibold px-2 py-1 rounded-full shrink-0"
                    style={{ background: sc.bg, color: sc.fg }}
                  >
                    {statusLabel(order.status)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
                <Row k="Order date" v={new Date(order.orderDate).toLocaleDateString()} />
                <Row k="Booked by" v={order.user?.name ?? "—"} />
                {order.deliveredAt && <Row k="Delivered" v={new Date(order.deliveredAt).toLocaleDateString()} />}
              </div>
            </section>

            <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
              <h2 className="text-sm font-semibold">Line items</h2>
              <ul className="divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
                {order.items.map((i) => (
                  <li key={i.id} className="py-2 flex justify-between items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{i.product?.name ?? "Product"}</p>
                      <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                        {i.product?.sku} · {i.quantity} × {formatPaise(i.unitPricePaise)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{formatPaise(i.lineTotalPaise)}</p>
                  </li>
                ))}
                <li className="py-2 flex justify-between items-center font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatPaise(order.totalPaise)}</span>
                </li>
              </ul>
            </section>

            {order.notes && (
              <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
                <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">Notes</p>
                <p className="text-sm mt-1">{order.notes}</p>
              </section>
            )}

            <div className="flex flex-col gap-2">
              {canEdit && (
                <button
                  onClick={() => router.push(`/orders/new?edit=${order.id}`)}
                  className="h-11 rounded-full font-medium text-sm border"
                  style={{ borderColor: "var(--outline, #cbd5e1)" }}
                >
                  Edit lines
                </button>
              )}
              {canSubmit && (
                <button
                  disabled={busy}
                  onClick={() => action(() => ordersApi.submit(order.id))}
                  className="h-11 rounded-full font-semibold text-sm disabled:opacity-60"
                  style={{ background: "var(--primary)", color: "var(--on-primary)" }}
                >
                  {busy ? "Submitting…" : "Submit for approval"}
                </button>
              )}
              {canReview && (
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => action(() => ordersApi.review(order.id, "REJECTED"))}
                    className="flex-1 h-11 rounded-full text-sm font-medium text-red-700 border disabled:opacity-60"
                    style={{ borderColor: "#fecaca" }}
                  >
                    Reject
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => action(() => ordersApi.review(order.id, "APPROVED"))}
                    className="flex-1 h-11 rounded-full text-sm font-semibold disabled:opacity-60"
                    style={{ background: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    Approve
                  </button>
                </div>
              )}
              {canDeliver && (
                <button
                  disabled={busy}
                  onClick={() => action(() => ordersApi.deliver(order.id))}
                  className="h-11 rounded-full font-semibold text-sm disabled:opacity-60"
                  style={{ background: "#15803d", color: "#fff" }}
                >
                  {busy ? "Marking…" : "Mark delivered"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </PhoneShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{k}</p>
      <p className="text-sm font-medium truncate">{v}</p>
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
