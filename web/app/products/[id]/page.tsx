"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { ProductForm } from "@/components/ProductForm";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { Product, productsApi, formatMrp } from "@/lib/products";

export default function ProductDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [me, setMe] = useState<AuthUser | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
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
      const r = await productsApi.get(id);
      setProduct(r.product);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  if (!me || !id) return null;
  const isAdmin = me.role === "ADMIN";

  async function deactivate() {
    if (!product) return;
    if (!confirm(`Deactivate ${product.name}? It will no longer appear in orders or the catalog.`)) return;
    setBusy(true);
    try {
      await productsApi.deactivate(product.id);
      await reload();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  if (editing && product && isAdmin) {
    return (
      <PhoneShell
        topBar={
          <TopBar
            title="Edit product"
            subtitle={product.name}
            trailing={
              <button onClick={() => setEditing(false)} className="text-sm text-[color:var(--primary)] font-medium">
                Cancel
              </button>
            }
          />
        }
      >
        <ProductForm
          initial={product}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            await productsApi.update(product.id, input);
            setEditing(false);
            await reload();
          }}
          onCancel={() => setEditing(false)}
        />
      </PhoneShell>
    );
  }

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={product?.name ?? "Product"}
          subtitle={product?.sku ?? ""}
          trailing={
            <button onClick={() => router.push("/products")} className="text-sm text-[color:var(--primary)] font-medium">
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

        {loading && !product ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : !product ? null : (
          <>
            <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
              <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">SKU</p>
              <p className="font-mono text-sm">{product.sku}</p>
              {product.brandLine && (
                <>
                  <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)] mt-3">Brand line</p>
                  <p className="text-sm">{product.brandLine}</p>
                </>
              )}
              <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)] mt-3">MRP</p>
              <p className="text-2xl font-semibold tabular-nums">{formatMrp(product.mrpPaise)}</p>
              {!product.isActive && (
                <p className="mt-2 text-[11px] uppercase tracking-wide text-red-700">Inactive</p>
              )}
            </section>

            {(product.composition || product.pack || product.dosage || product.therapy || product.indications.length > 0) && (
              <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
                <h2 className="text-sm font-semibold">Pharmacology</h2>
                <Row label="Composition" value={product.composition} />
                <Row label="Pack" value={product.pack} />
                <Row label="Dosage" value={product.dosage} />
                <Row label="Therapy" value={product.therapy} />
                {product.indications.length > 0 && (
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">Indications</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {product.indications.map((i) => (
                        <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)]">
                          {i}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {product.imageKeys.length > 0 && (
              <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
                <h2 className="text-sm font-semibold">Visual aids</h2>
                <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                  {product.imageKeys.length} image{product.imageKeys.length === 1 ? "" : "s"} available for detailing.
                </p>
              </section>
            )}

            {isAdmin && (
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => setEditing(true)}
                  className="h-12 rounded-full font-semibold"
                  style={{ background: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Edit
                </button>
                {product.isActive && (
                  <button
                    disabled={busy}
                    onClick={deactivate}
                    className="h-11 rounded-full font-medium text-sm text-red-700 border disabled:opacity-60"
                    style={{ borderColor: "var(--outline, #fecaca)" }}
                  >
                    Deactivate
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </PhoneShell>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{label}</p>
      <p className="text-sm">{value}</p>
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
