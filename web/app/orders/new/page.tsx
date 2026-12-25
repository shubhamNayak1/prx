"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { Client, clientsApi, CLIENT_TYPE_LABEL } from "@/lib/clients";
import { Product, productsApi, formatMrp } from "@/lib/products";
import { ordersApi, formatPaise } from "@/lib/orders";
import { captureGeo } from "@/lib/visits";

export default function NewOrderPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [chosen, setChosen] = useState<Client | null>(null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({}); // productId → qty
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "FIELD_PERSON") { router.replace("/orders"); return; }
    setMe(u);
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [{ clients: cs }, { products: ps }] = await Promise.all([
        clientsApi.list(),
        productsApi.list(),
      ]);
      setClients(cs);
      setProducts(ps);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) load(); }, [me, load]);

  const orderable = useMemo(
    () => clients.filter((c) => c.type === "CHEMIST" || c.type === "STOCKIST"),
    [clients],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderable;
    return orderable.filter((c) => c.name.toLowerCase().includes(q));
  }, [orderable, query]);

  const total = useMemo(() => {
    let t = 0;
    for (const p of products) {
      const q = cart[p.id];
      if (!q) continue;
      t += (p.mrpPaise ?? 0) * q;
    }
    return t;
  }, [cart, products]);

  const lineCount = Object.values(cart).filter((q) => q > 0).length;

  async function submit(submitForReview: boolean) {
    if (!chosen) return;
    const items = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (items.length === 0) { setErr("Add at least one product."); return; }
    setBusy(true); setErr(null);
    try {
      const geo = await captureGeo();
      const { order } = await ordersApi.create({
        clientId: chosen.id,
        notes: notes.trim() || undefined,
        actionLat: geo?.lat,
        actionLng: geo?.lng,
        items,
      });
      if (submitForReview) await ordersApi.submit(order.id);
      router.replace(`/orders/${order.id}`);
    } catch (e) {
      setErr(mapErr(e));
      setBusy(false);
    }
  }

  if (!me) return null;

  if (!chosen) {
    return (
      <PhoneShell
        topBar={
          <TopBar
            title="Pick a client"
            subtitle={`${orderable.length} chemists/stockists`}
            trailing={
              <button onClick={() => router.push("/orders")} className="text-sm text-[color:var(--primary)] font-medium">
                Cancel
              </button>
            }
          />
        }
      >
        <div className="p-4 flex flex-col gap-3 pb-20">
          <input
            className="input"
            placeholder="Search chemists / stockists…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {err && <p className="text-sm text-red-700">{err}</p>}
          {loading ? (
            <p className="text-sm text-[color:var(--on-surface-variant)]">Loading clients…</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-[color:var(--on-surface-variant)]">
              No chemists / stockists match.
            </p>
          ) : (
            <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setChosen(c)}
                    className="w-full text-left px-4 py-3 flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{c.name}</p>
                      <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                        {CLIENT_TYPE_LABEL[c.type]}{c.city ? ` · ${c.city}` : ""}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PhoneShell>
    );
  }

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="New order"
          subtitle={chosen.name}
          trailing={
            <button onClick={() => setChosen(null)} className="text-sm text-[color:var(--primary)] font-medium">
              Change
            </button>
          }
        />
      }
    >
      <div className="p-4 flex flex-col gap-3 pb-32">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{err}</div>
        )}

        <section className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
          <p className="text-[11px] uppercase tracking-wide opacity-80">Order total</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{formatPaise(total)}</p>
          <p className="text-[11px] opacity-80 mt-0.5">
            {lineCount} line{lineCount === 1 ? "" : "s"}
          </p>
        </section>

        <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
          {products.map((p) => {
            const qty = cart[p.id] ?? 0;
            return (
              <li key={p.id} className="px-4 py-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                    {p.sku}{p.pack ? ` · ${p.pack}` : ""} · {formatMrp(p.mrpPaise)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={qty <= 0}
                    onClick={() => setCart((prev) => {
                      const n = (prev[p.id] ?? 0) - 1;
                      const next = { ...prev };
                      if (n <= 0) delete next[p.id]; else next[p.id] = n;
                      return next;
                    })}
                    className="w-8 h-8 rounded-full border text-sm font-bold disabled:opacity-30"
                    style={{ borderColor: "var(--outline, #cbd5e1)" }}
                  >
                    −
                  </button>
                  <input
                    className="w-14 text-center text-sm tabular-nums rounded-md"
                    inputMode="numeric"
                    style={{ background: "var(--surface-variant, #f1f5f9)", padding: "6px 4px" }}
                    value={qty || ""}
                    onChange={(e) => {
                      const n = Math.max(0, parseInt(e.target.value, 10) || 0);
                      setCart((prev) => {
                        const next = { ...prev };
                        if (n === 0) delete next[p.id]; else next[p.id] = n;
                        return next;
                      });
                    }}
                    placeholder="0"
                  />
                  <button
                    onClick={() => setCart((prev) => ({ ...prev, [p.id]: (prev[p.id] ?? 0) + 1 }))}
                    className="w-8 h-8 rounded-full text-sm font-bold"
                    style={{ background: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-[color:var(--on-surface-variant)] uppercase tracking-wide">
            Notes
          </span>
          <textarea
            className="input min-h-[60px]"
            placeholder="Delivery timing, instructions…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </div>

      <div className="absolute bottom-0 left-0 right-0 bg-[color:var(--surface)] border-t p-3 flex gap-2">
        <button
          disabled={busy || lineCount === 0}
          onClick={() => submit(false)}
          className="flex-1 h-11 rounded-full font-medium text-sm border disabled:opacity-60"
          style={{ borderColor: "var(--outline, #cbd5e1)" }}
        >
          Save draft
        </button>
        <button
          disabled={busy || lineCount === 0}
          onClick={() => submit(true)}
          className="flex-1 h-11 rounded-full font-semibold text-sm disabled:opacity-60"
          style={{ background: "var(--primary)", color: "var(--on-primary)" }}
        >
          {busy ? "Saving…" : "Place order"}
        </button>
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
