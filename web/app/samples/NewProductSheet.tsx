"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { samplesApi } from "@/lib/samples";

const UNIT_TYPES = ["strip", "bottle", "packet", "box", "piece"] as const;

export function NewProductSheet({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [unitType, setUnitType] = useState<string>("strip");
  const [isGift, setIsGift] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setErr(null);
    if (!name.trim()) { setErr("Enter a product name."); return; }
    setBusy(true);
    try {
      await samplesApi.createProduct({ name: name.trim(), unitType, isGift });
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
        <h2 className="text-lg font-semibold">New sample product</h2>

        <Field label="Name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Augmentin 625 Duo, Zincovit, etc."
            className={inputCls}
            autoFocus
          />
        </Field>

        <Field label="Unit">
          <select
            value={unitType}
            onChange={(e) => setUnitType(e.target.value)}
            className={inputCls}
          >
            {UNIT_TYPES.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </Field>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isGift}
            onChange={(e) => setIsGift(e.target.checked)}
            className="w-4 h-4"
          />
          This is a gift item (pen, notepad, etc.), not a drug sample
        </label>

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
            disabled={busy}
            className="flex-1 h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Saving…" : "Create"}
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
