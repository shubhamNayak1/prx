"use client";

import { useEffect, useState } from "react";
import {
  EXPENSE_TYPE_LABEL,
  ExpenseInput,
  ExpenseType,
  expensesApi,
} from "@/lib/approvals";
import { ApiError } from "@/lib/api";
import { captureGeo } from "@/lib/visits";
import { localDateISO } from "@/lib/attendance";
import { ExpensePolicy, policiesApi } from "@/lib/policies";

const TYPES: ExpenseType[] = ["TA", "DA", "ACTUAL"];

const ACTUAL_CATEGORIES = [
  "Hotel", "Food", "Phone", "Internet", "Stationery", "Other",
] as const;

export function NewExpenseSheet({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (queued?: boolean) => void;
}) {
  const [type, setType] = useState<ExpenseType>("TA");
  const [date, setDate] = useState(localDateISO());
  const [amount, setAmount] = useState("");
  const [amountAuto, setAmountAuto] = useState(true);
  const [fromLocation, setFromLocation] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [distanceKm, setDistanceKm] = useState("");
  const [modeOfTravel, setModeOfTravel] = useState("");
  const [category, setCategory] = useState<string>(ACTUAL_CATEGORIES[0]);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [policy, setPolicy] = useState<ExpensePolicy | null>(null);

  useEffect(() => {
    policiesApi.me()
      .then(({ policy }) => setPolicy(policy))
      .catch(() => { /* no policy = no auto-fill, nothing to show */ });
  }, []);

  // Auto-compute the amount from the active type + policy, unless the user
  // has manually overridden it this session.
  useEffect(() => {
    if (!policy || !amountAuto) return;
    if (type === "TA") {
      const km = Number(distanceKm);
      if (Number.isFinite(km) && km > 0) {
        setAmount((km * Number(policy.taRatePerKm)).toFixed(2));
      } else {
        setAmount("");
      }
    } else if (type === "DA") {
      setAmount(Number(policy.daFlatRate).toFixed(0));
    } else {
      // ACTUAL has no auto-fill — user types a real receipt amount
      if (amountAuto) setAmount("");
    }
  }, [type, distanceKm, policy, amountAuto]);

  async function save() {
    setErr(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setErr("Enter a valid amount.");
      return;
    }
    if (type === "TA") {
      if (!fromLocation.trim() || !toLocation.trim()) {
        setErr("TA needs From and To locations.");
        return;
      }
      if (!distanceKm || Number(distanceKm) <= 0) {
        setErr("TA needs distance in km.");
        return;
      }
    }

    setBusy(true);
    try {
      const geo = await captureGeo();
      const body: ExpenseInput = {
        date,
        type,
        amount: amt,
        remarks: remarks.trim() || undefined,
        actionLat: geo?.lat,
        actionLng: geo?.lng,
      };
      if (type === "TA") {
        body.fromLocation = fromLocation.trim();
        body.toLocation = toLocation.trim();
        body.distanceKm = Number(distanceKm);
        body.modeOfTravel = modeOfTravel.trim() || undefined;
      } else if (type === "ACTUAL") {
        body.category = category;
      }
      const r = await expensesApi.create(body);
      onSaved(r.queued);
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
        <h2 className="text-lg font-semibold">Claim expense</h2>

        <div>
          <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)] mb-1">Type</p>
          <div className="flex gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className="flex-1 h-10 rounded-full text-sm font-medium"
                style={type === t ? {
                  background: "var(--primary)", color: "var(--on-primary)",
                } : {
                  background: "var(--surface-variant)", color: "var(--on-surface-variant)",
                }}
              >
                {EXPENSE_TYPE_LABEL[t].split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        <Field label="Date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputCls}
          />
        </Field>

        {type === "TA" && (
          <>
            <Field label="From">
              <input
                value={fromLocation}
                onChange={(e) => setFromLocation(e.target.value)}
                placeholder="Andheri"
                className={inputCls}
              />
            </Field>
            <Field label="To">
              <input
                value={toLocation}
                onChange={(e) => setToLocation(e.target.value)}
                placeholder="Bandra"
                className={inputCls}
              />
            </Field>
            <Field label="Distance (km)">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="18"
                className={inputCls}
              />
            </Field>
            <Field label="Mode of travel (optional)">
              <input
                value={modeOfTravel}
                onChange={(e) => setModeOfTravel(e.target.value)}
                placeholder="Auto / Bike / Train"
                className={inputCls}
              />
            </Field>
          </>
        )}

        {type === "ACTUAL" && (
          <Field label="Category">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputCls}
            >
              {ACTUAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        )}

        <Field label="Amount (₹)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setAmountAuto(false); }}
            placeholder="450"
            className={inputCls}
          />
          {policy && amountAuto && type === "TA" && distanceKm && Number(distanceKm) > 0 && (
            <span className="text-[10px] text-[color:var(--on-surface-variant)]">
              Auto-computed: {distanceKm} km × ₹{Number(policy.taRatePerKm).toFixed(2)}/km
              ({policy.grade}).
            </span>
          )}
          {policy && amountAuto && type === "DA" && (
            <span className="text-[10px] text-[color:var(--on-surface-variant)]">
              Auto-filled from your {policy.grade} grade DA rate.
            </span>
          )}
          {policy && !amountAuto && (
            <button
              type="button"
              onClick={() => setAmountAuto(true)}
              className="text-[10px] text-[color:var(--primary)] font-medium self-start"
            >
              Reset to policy
            </button>
          )}
          {!policy && (
            <span className="text-[10px] text-[color:var(--on-surface-variant)]">
              No rate policy on file for your grade — type the amount.
            </span>
          )}
        </Field>

        <Field label="Remarks (optional)">
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
            placeholder="Client visit, lunch meeting, etc."
            className={inputCls}
          />
        </Field>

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
            {busy ? "Saving…" : "Submit"}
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
