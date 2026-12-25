"use client";

import { useEffect, useState } from "react";
import { PhotoPicker } from "./PhotoPicker";
import { ApiError } from "@/lib/api";
import { Product, ProductInput } from "@/lib/products";

export function ProductForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Product;
  submitLabel: string;
  onSubmit: (input: ProductInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [brandLine, setBrandLine] = useState(initial?.brandLine ?? "");
  const [composition, setComposition] = useState(initial?.composition ?? "");
  const [pack, setPack] = useState(initial?.pack ?? "");
  const [dosage, setDosage] = useState(initial?.dosage ?? "");
  const [indications, setIndications] = useState((initial?.indications ?? []).join(", "));
  const [therapy, setTherapy] = useState(initial?.therapy ?? "");
  const [mrp, setMrp] = useState(initial?.mrpPaise != null ? (initial.mrpPaise / 100).toFixed(2) : "");
  const [imageKeys, setImageKeys] = useState<string[]>(initial?.imageKeys ?? []);
  const [pendingPhoto, setPendingPhoto] = useState<{ key: string; previewUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // When the PhotoPicker returns a key, append it to the gallery and reset the
  // picker so the admin can add another.
  useEffect(() => {
    if (pendingPhoto && imageKeys.length < 10) {
      setImageKeys((prev) => (prev.includes(pendingPhoto.key) ? prev : [...prev, pendingPhoto.key]));
      setPendingPhoto(null);
    }
  }, [pendingPhoto, imageKeys.length]);

  async function handleSubmit() {
    setErr(null);
    if (!sku.trim()) return setErr("SKU is required.");
    if (!name.trim()) return setErr("Name is required.");

    let mrpPaise: number | null = null;
    if (mrp.trim()) {
      const n = Number(mrp);
      if (!Number.isFinite(n) || n < 0) return setErr("MRP must be a non-negative number.");
      mrpPaise = Math.round(n * 100);
    }

    setBusy(true);
    try {
      await onSubmit({
        sku: sku.trim(),
        name: name.trim(),
        brandLine: brandLine.trim() || null,
        composition: composition.trim() || null,
        pack: pack.trim() || null,
        dosage: dosage.trim() || null,
        indications: indications.split(",").map((s) => s.trim()).filter(Boolean),
        therapy: therapy.trim() || null,
        mrpPaise,
        imageKeys,
      });
    } catch (e) {
      setErr(mapErr(e));
      setBusy(false);
    }
  }

  function removePhoto(i: number) {
    setImageKeys((prev) => prev.filter((_, idx) => idx !== i));
  }

  return (
    <div className="p-4 flex flex-col gap-4 pb-28">
      {err && (
        <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{err}</div>
      )}

      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
        <Field label="SKU / Product code">
          <input className="input" placeholder="e.g. BAS-200-30" value={sku}
            onChange={(e) => setSku(e.target.value)} />
        </Field>
        <Field label="Name">
          <input className="input" placeholder="e.g. Baseraz 200mg" value={name}
            onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Brand line (optional)">
          <input className="input" placeholder="e.g. Baseraz" value={brandLine}
            onChange={(e) => setBrandLine(e.target.value)} />
        </Field>
      </section>

      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Pharmacology</h2>
        <Field label="Composition">
          <input className="input" placeholder="Rabeprazole 200mg" value={composition}
            onChange={(e) => setComposition(e.target.value)} />
        </Field>
        <Field label="Pack">
          <input className="input" placeholder="10x10 blister" value={pack}
            onChange={(e) => setPack(e.target.value)} />
        </Field>
        <Field label="Dosage">
          <input className="input" placeholder="1-0-1 after meals" value={dosage}
            onChange={(e) => setDosage(e.target.value)} />
        </Field>
        <Field label="Indications (comma-separated)">
          <input className="input" placeholder="GERD, Peptic ulcer" value={indications}
            onChange={(e) => setIndications(e.target.value)} />
        </Field>
        <Field label="Therapy area">
          <input className="input" placeholder="Gastro" value={therapy}
            onChange={(e) => setTherapy(e.target.value)} />
        </Field>
        <Field label="MRP (₹)">
          <input className="input" inputMode="decimal" placeholder="125.50" value={mrp}
            onChange={(e) => setMrp(e.target.value)} />
        </Field>
      </section>

      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
        <h2 className="text-sm font-semibold">
          Visual aids <span className="text-xs text-[color:var(--on-surface-variant)] font-normal">({imageKeys.length}/10)</span>
        </h2>
        <p className="text-[11px] text-[color:var(--on-surface-variant)]">
          Images reps can play during a doctor call.
        </p>
        {imageKeys.length > 0 && (
          <ul className="flex flex-col gap-2">
            {imageKeys.map((k, i) => (
              <li key={`${k}-${i}`} className="flex items-center justify-between text-xs">
                <span className="truncate flex-1 text-[color:var(--on-surface-variant)] font-mono">
                  {k.split("/").slice(-1)[0]}
                </span>
                <button
                  className="text-red-600 font-medium shrink-0 ml-2"
                  onClick={() => removePhoto(i)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {imageKeys.length < 10 && (
          <PhotoPicker value={pendingPhoto} onChange={setPendingPhoto} />
        )}
      </section>

      <div className="flex gap-2">
        <button
          onClick={onCancel}
          disabled={busy}
          className="flex-1 h-12 rounded-full font-semibold border"
          style={{ borderColor: "var(--outline, #cbd5e1)", color: "var(--on-surface)" }}
        >
          Cancel
        </button>
        <button
          disabled={busy}
          onClick={handleSubmit}
          className="flex-1 h-12 rounded-full font-semibold disabled:opacity-60"
          style={{ background: "var(--primary)", color: "var(--on-primary)" }}
        >
          {busy ? "Saving…" : submitLabel}
        </button>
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
