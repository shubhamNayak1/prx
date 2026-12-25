"use client";

import { useState } from "react";
import { SampleIssue, samplesApi } from "@/lib/samples";
import { ApiError } from "@/lib/api";

/**
 * Admin-only edit for an outstanding sample issue. Shows current issued /
 * distributed / remaining, lets the admin bump quantity up or down (but
 * never below what's already distributed — the backend enforces that too).
 * Delete is only offered when nothing has been distributed off this issue.
 */
export function EditIssueSheet({
  issue,
  onClose,
  onSaved,
}: {
  issue: SampleIssue;
  onClose: () => void;
  onSaved: () => void;
}) {
  const distributed = issue.distributed ?? 0;
  const [qty, setQty] = useState(String(issue.quantity));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canDelete = distributed === 0;

  async function save() {
    const n = Number(qty);
    if (!Number.isInteger(n) || n <= 0) {
      setErr("Enter a positive whole number.");
      return;
    }
    if (n < distributed) {
      setErr(`Can't go below ${distributed} — that much is already distributed.`);
      return;
    }
    setBusy(true); setErr(null);
    try {
      await samplesApi.updateIssue(issue.id, n);
      onSaved();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  async function doDelete() {
    setBusy(true); setErr(null);
    try {
      await samplesApi.deleteIssue(issue.id);
      onSaved();
    } catch (e) {
      setErr(mapErr(e));
      setConfirmDelete(false);
    } finally { setBusy(false); }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center"
      style={{ background: "rgba(0,0,0,0.4)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] bg-[color:var(--surface)] rounded-t-3xl p-5 flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[color:var(--surface-variant)] mx-auto" />
        <h2 className="text-lg font-semibold">Edit issued stock</h2>

        <section className="rounded-xl bg-[color:var(--bg)] p-3">
          <p className="text-sm font-semibold">{issue.product?.name ?? "Product"}</p>
          <p className="text-xs text-[color:var(--on-surface-variant)]">
            Issued to {issue.user?.name ?? "—"} on {new Date(issue.issuedAt).toLocaleDateString()}
          </p>
          <div className="grid grid-cols-3 gap-2 text-center mt-3">
            <Pill label="Issued" value={String(issue.quantity)} />
            <Pill label="Given" value={String(distributed)} tone={distributed > 0 ? "warn" : undefined} />
            <Pill label="Remaining" value={String(issue.remaining ?? (issue.quantity - distributed))} />
          </div>
        </section>

        <label className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)] mt-1">
          Quantity ({issue.product?.unitType ?? "units"})
        </label>
        <input
          type="number"
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="h-11 rounded-xl border border-[color:var(--surface-variant)] px-3 text-sm"
          min={Math.max(1, distributed)}
        />
        <p className="text-[11px] text-[color:var(--on-surface-variant)]">
          Minimum {Math.max(1, distributed)} — can't go below what's already distributed.
        </p>

        {err && (
          <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3">{err}</div>
        )}

        <div className="flex gap-2 mt-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 h-11 rounded-full border border-[color:var(--surface-variant)] font-medium"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="flex-1 h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium disabled:opacity-50"
          >
            Save
          </button>
        </div>

        {canDelete ? (
          confirmDelete ? (
            <div className="rounded-xl bg-red-50 text-red-700 p-3 flex flex-col gap-2 mt-2">
              <p className="text-sm font-semibold">Delete this issue?</p>
              <p className="text-xs">Removes the row entirely. Nothing has been distributed, so no history is lost.</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(false)}
                  disabled={busy}
                  className="flex-1 h-10 rounded-full border border-red-200 text-red-700 text-sm font-medium"
                >
                  Keep it
                </button>
                <button
                  onClick={doDelete}
                  disabled={busy}
                  className="flex-1 h-10 rounded-full bg-red-600 text-white text-sm font-medium"
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              className="w-full h-10 mt-1 rounded-full border border-red-200 text-red-700 text-sm font-medium"
            >
              Delete this issue
            </button>
          )
        ) : (
          <p className="text-[11px] text-[color:var(--on-surface-variant)] text-center mt-1">
            Can't delete — {distributed} unit{distributed === 1 ? "" : "s"} already given out against this issue.
          </p>
        )}
      </div>
    </div>
  );
}

function Pill({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  const bg = tone === "warn" ? "#fef3c7" : "var(--surface)";
  const fg = tone === "warn" ? "#92400e" : "var(--on-surface)";
  return (
    <div className="rounded-lg p-2" style={{ background: bg, color: fg }}>
      <p className="text-base font-bold">{value}</p>
      <p className="text-[10px] uppercase tracking-wide opacity-70">{label}</p>
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server.";
  return e instanceof Error ? e.message : "Something went wrong.";
}
