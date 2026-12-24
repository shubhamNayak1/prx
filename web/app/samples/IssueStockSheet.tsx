"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { SampleProduct, samplesApi } from "@/lib/samples";
import { User } from "@/lib/users";

export function IssueStockSheet({ products, reps, onClose, onSaved }: {
  products: SampleProduct[];
  reps: User[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [productId, setProductId] = useState<string>(products[0]?.id ?? "");
  const [userId, setUserId] = useState<string>(reps[0]?.id ?? "");
  const [quantity, setQuantity] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setErr(null);
    if (!productId) { setErr("Pick a product."); return; }
    if (!userId) { setErr("Pick a rep."); return; }
    const q = Number(quantity);
    if (!Number.isInteger(q) || q <= 0) { setErr("Quantity must be a positive whole number."); return; }

    setBusy(true);
    try {
      await samplesApi.issue({ productId, userId, quantity: q });
      onSaved();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center"
      style={{ background: "rgba(0,0,0,0.4)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] bg-[color:var(--surface)] rounded-t-3xl p-5 flex flex-col gap-3 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[color:var(--surface-variant)] mx-auto" />
        <h2 className="text-lg font-semibold">Issue stock</h2>

        <Field label="Product">
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className={inputCls}
          >
            {products.length === 0 && <option value="">No products — add one first</option>}
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.unitType}{p.isGift ? ", gift" : ""})
              </option>
            ))}
          </select>
        </Field>

        <Field label="To rep">
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className={inputCls}
          >
            {reps.length === 0 && <option value="">No field reps on file</option>}
            {reps.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}{u.employeeCode ? ` (${u.employeeCode})` : ""}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Quantity">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 50"
            className={inputCls}
          />
        </Field>

        <p className="text-[11px] text-[color:var(--on-surface-variant)]">
          The rep sees this stock on their Samples screen and can hand out
          from it during visits.
        </p>

        {err && <p className="text-sm text-red-600">{err}</p>}

        <div className="flex gap-2 mt-2">
          <button
            onClick={onClose}
            className="flex-1 h-11 rounded-full border border-[color:var(--surface-variant)] text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy || products.length === 0 || reps.length === 0}
            className="flex-1 h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Saving…" : "Issue"}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full h-11 rounded-xl bg-[color:var(--surface-variant)] px-3 text-sm outline-none focus:ring-2 focus:ring-[color:var(--primary)]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{label}</span>
      {children}
    </label>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
