"use client";

import { useState } from "react";
import { LEAVE_TYPES, LEAVE_TYPE_LABEL, LeaveType, leavesApi } from "@/lib/leaves";
import { ApiError } from "@/lib/api";

export function ApplyLeaveSheet({
  onClose, onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [type, setType] = useState<LeaveType>("CASUAL");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sameDay = startDate === endDate;

  async function submit() {
    setErr(null);
    if (endDate < startDate) { setErr("End date must be on or after the start date."); return; }
    if (halfDay && !sameDay) { setErr("Half-day leave is only for a single day."); return; }
    setBusy(true);
    try {
      await leavesApi.create({
        type,
        startDate,
        endDate,
        halfDay: halfDay && sameDay,
        reason: reason.trim() || undefined,
      });
      onCreated();
    } catch (e) {
      if (e instanceof ApiError) {
        const body = e.body as { error?: string } | null;
        setErr(body?.error ?? e.message);
      } else {
        setErr(e instanceof Error ? e.message : "Couldn't apply.");
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="absolute inset-0 z-30 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[90%] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-4">Apply for leave</h2>

        <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mb-1">Type</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as LeaveType)}
          className="w-full px-3 py-2.5 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
        >
          {LEAVE_TYPES.map((t) => (
            <option key={t} value={t}>{LEAVE_TYPE_LABEL[t]}</option>
          ))}
        </select>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mb-1">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mb-1">To</label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
            />
          </div>
        </div>

        {sameDay && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={halfDay}
              onChange={(e) => setHalfDay(e.target.checked)}
            />
            Half-day (0.5 day)
          </label>
        )}

        <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mt-3 mb-1">Reason (optional)</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why this leave?"
          rows={3}
          className="w-full px-3 py-2.5 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm"
        />

        {err && <p className="mt-3 text-sm text-red-700">{err}</p>}

        <div className="mt-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg bg-[color:var(--surface-variant)] font-medium text-sm">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="flex-1 py-2.5 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-sm disabled:opacity-50"
          >
            {busy ? "…" : "Apply"}
          </button>
        </div>
      </div>
    </div>
  );
}
