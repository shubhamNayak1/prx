"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { ExpensePolicy, policiesApi } from "@/lib/policies";

export function PolicySheet({ edit, onClose, onSaved }: {
  edit?: ExpensePolicy;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [grade, setGrade] = useState(edit?.grade ?? "");
  const [ta, setTa] = useState(edit ? String(edit.taRatePerKm) : "");
  const [da, setDa] = useState(edit ? String(edit.daFlatRate) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setErr(null);
    const g = grade.trim().toUpperCase();
    if (!g) { setErr("Enter a grade (e.g. MR1, ASM, RSM)."); return; }
    const taRate = Number(ta);
    const daRate = Number(da);
    if (!Number.isFinite(taRate) || taRate < 0) {
      setErr("TA rate must be 0 or more."); return;
    }
    if (!Number.isFinite(daRate) || daRate < 0) {
      setErr("DA rate must be 0 or more."); return;
    }
    setBusy(true);
    try {
      await policiesApi.save({ grade: g, taRatePerKm: taRate, daFlatRate: daRate });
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
        <h2 className="text-lg font-semibold">
          {edit ? `Edit ${edit.grade}` : "New grade policy"}
        </h2>

        <Field label="Grade">
          <input
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="MR1 / ASM / RSM"
            disabled={!!edit}
            className={inputCls + (edit ? " opacity-60" : "")}
          />
        </Field>

        <Field label="TA rate (₹ per km)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.5"
            value={ta}
            onChange={(e) => setTa(e.target.value)}
            placeholder="4"
            className={inputCls}
          />
        </Field>

        <Field label="DA rate (₹ per day, flat)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="10"
            value={da}
            onChange={(e) => setDa(e.target.value)}
            placeholder="250"
            className={inputCls}
          />
        </Field>

        <p className="text-[11px] text-[color:var(--on-surface-variant)]">
          Example: TA ₹{Number(ta || 0).toFixed(2)}/km × 20 km = ₹{(Number(ta || 0) * 20).toFixed(0)}.
          DA flat ₹{Number(da || 0).toFixed(0)}/day regardless of visits.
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
            disabled={busy}
            className="flex-1 h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Saving…" : edit ? "Save" : "Create"}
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
