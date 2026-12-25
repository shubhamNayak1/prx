"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import { Product, productsApi, formatMrp } from "@/lib/products";

export default function ProductsListPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [therapy, setTherapy] = useState<string>("");
  const [includeInactive, setIncludeInactive] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await productsApi.list({
        q: q.trim() || undefined,
        therapy: therapy || undefined,
        includeInactive,
      });
      setProducts(r.products);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [q, therapy, includeInactive]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const therapies = useMemo(() => {
    const s = new Set<string>();
    for (const p of products) if (p.therapy) s.add(p.therapy);
    return Array.from(s).sort();
  }, [products]);

  if (!me) return null;
  const isAdmin = me.role === "ADMIN";

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Products"
          subtitle={loading ? "Loading…" : `${products.length} in catalog`}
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

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name / SKU / brand"
          className="h-11 px-4 rounded-full bg-[color:var(--surface)] shadow-sm text-sm outline-none"
        />

        {(therapies.length > 1 || therapy) && (
          <div className="flex gap-2 overflow-x-auto -mx-1 px-1">
            <Chip label="All" active={!therapy} onClick={() => setTherapy("")} />
            {therapies.map((t) => (
              <Chip key={t} label={t} active={therapy === t} onClick={() => setTherapy(t)} />
            ))}
          </div>
        )}

        {isAdmin && (
          <div className="flex gap-2">
            <button
              onClick={() => router.push("/products/new")}
              className="flex-1 h-11 rounded-full font-semibold text-sm"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              + New product
            </button>
            <button
              onClick={() => setIncludeInactive((v) => !v)}
              className="h-11 px-4 rounded-full text-xs font-medium"
              style={{
                background: includeInactive ? "var(--primary-container)" : "var(--surface)",
                color: includeInactive ? "var(--on-primary-container)" : "var(--on-surface-variant)",
              }}
            >
              {includeInactive ? "Showing inactive" : "Show inactive"}
            </button>
          </div>
        )}

        {loading && !products.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading products…</p>
        ) : products.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            {isAdmin ? "No products yet. Tap + to add your first." : "No products in catalog yet."}
          </div>
        ) : (
          <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
            {products.map((p) => (
              <li
                key={p.id}
                className="px-4 py-3 flex items-start gap-3 cursor-pointer"
                onClick={() => router.push(`/products/${p.id}`)}
              >
                <div className="w-10 h-10 rounded-lg bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-[10px] font-semibold flex items-center justify-center shrink-0 text-center leading-tight px-1">
                  {initialsOf(p)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">
                    {p.name}
                    {!p.isActive && (
                      <span className="ml-2 text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
                        inactive
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                    {p.sku}
                    {p.composition ? ` · ${p.composition}` : ""}
                  </p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate mt-0.5">
                    {p.pack ?? "—"}
                    {p.therapy ? ` · ${p.therapy}` : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold tabular-nums">{formatMrp(p.mrpPaise)}</p>
                  <p className="text-[10px] text-[color:var(--on-surface-variant)]">MRP</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PhoneShell>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 h-8 px-3 rounded-full text-xs font-medium"
      style={{
        background: active ? "var(--primary)" : "var(--surface)",
        color: active ? "var(--on-primary)" : "var(--on-surface-variant)",
      }}
    >
      {label}
    </button>
  );
}

function initialsOf(p: Product): string {
  const base = (p.brandLine ?? p.name).trim();
  const parts = base.split(/\s+/).slice(0, 2);
  return parts.map((w) => w[0]?.toUpperCase() ?? "").join("") || "RX";
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
