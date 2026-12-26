"use client";

import { useEffect, useState } from "react";
import {
  Holiday, LEAVE_TYPES, LEAVE_TYPE_LABEL, LeaveType, Quota,
  holidaysApi, quotasApi,
} from "@/lib/leaves";

export function AdminLeaveSettings({
  year, holidays, onChange,
}: {
  year: number;
  holidays: Holiday[];
  onChange: () => void;
}) {
  const [quotas, setQuotas] = useState<Quota[]>([]);
  const [loading, setLoading] = useState(true);

  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    quotasApi.list(year).then((r) => {
      setQuotas(r.quotas);
      setLoading(false);
    });
  }, [year]);

  async function saveQuota(type: LeaveType, days: number) {
    setErr(null);
    try {
      await quotasApi.upsert(year, type, days);
      setQuotas((qs) => qs.map((q) => q.type === type ? { ...q, days } : q));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function addHoliday() {
    if (!newDate || !newName.trim()) return;
    setBusy(true); setErr(null);
    try {
      await holidaysApi.create({ date: newDate, name: newName.trim() });
      setNewDate(""); setNewName("");
      onChange();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't add");
    } finally { setBusy(false); }
  }

  async function removeHoliday(h: Holiday) {
    if (!confirm(`Remove ${h.name} from the holiday list?`)) return;
    setBusy(true); setErr(null);
    try {
      await holidaysApi.remove(h.id);
      onChange();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't remove");
    } finally { setBusy(false); }
  }

  return (
    <section className="px-4 pt-4 pb-32 space-y-5">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--on-surface-variant)] mb-2">
          Annual leave quota ({year})
        </h3>
        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : (
          <div className="space-y-2">
            {LEAVE_TYPES.map((type) => {
              const q = quotas.find((x) => x.type === type);
              return (
                <QuotaRow
                  key={type}
                  type={type}
                  days={q?.days ?? 0}
                  onSave={(days) => saveQuota(type, days)}
                />
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--on-surface-variant)] mb-2">
          Holidays ({holidays.length})
        </h3>
        <div className="rounded-xl bg-[color:var(--surface)] shadow-sm divide-y divide-[color:var(--surface-variant)]">
          {holidays.length === 0 ? (
            <p className="p-4 text-sm text-center text-[color:var(--on-surface-variant)]">
              No holidays set.
            </p>
          ) : holidays.map((h) => (
            <div key={h.id} className="flex items-center justify-between p-3">
              <div>
                <p className="text-sm font-medium">{h.name}</p>
                <p className="text-xs text-[color:var(--on-surface-variant)]">
                  {new Date(h.date).toLocaleDateString("en-IN", {
                    weekday: "short", day: "2-digit", month: "short", year: "numeric",
                  })}
                </p>
              </div>
              <button
                disabled={busy}
                onClick={() => removeHoliday(h)}
                className="text-xs text-red-600 font-medium disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
          <p className="text-xs font-medium text-[color:var(--on-surface-variant)] mb-2">
            Add a holiday
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[color:var(--surface-variant)] text-sm"
            />
            <input
              type="text"
              placeholder="e.g. Diwali"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[color:var(--surface-variant)] text-sm"
            />
          </div>
          <button
            disabled={busy || !newDate || !newName.trim()}
            onClick={addHoliday}
            className="mt-2 w-full py-2 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-sm disabled:opacity-50"
          >
            {busy ? "…" : "Add holiday"}
          </button>
        </div>
      </div>

      {err && <p className="text-sm text-red-700">{err}</p>}
    </section>
  );
}

function QuotaRow({
  type, days, onSave,
}: {
  type: LeaveType;
  days: number;
  onSave: (days: number) => Promise<void>;
}) {
  const [value, setValue] = useState(String(days));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(String(days));
    setDirty(false);
  }, [days]);

  async function save() {
    const n = parseFloat(value);
    if (Number.isNaN(n) || n < 0) return;
    setSaving(true);
    await onSave(n);
    setDirty(false);
    setSaving(false);
  }

  return (
    <div className="flex items-center gap-2 rounded-xl bg-[color:var(--surface)] shadow-sm p-3">
      <p className="text-sm font-medium flex-1">{LEAVE_TYPE_LABEL[type]}</p>
      <input
        type="number"
        min={0}
        max={366}
        step={0.5}
        value={value}
        onChange={(e) => { setValue(e.target.value); setDirty(true); }}
        className="w-20 px-2 py-1.5 rounded border border-[color:var(--surface-variant)] text-sm text-right"
      />
      <span className="text-xs text-[color:var(--on-surface-variant)]">days</span>
      {dirty && (
        <button
          disabled={saving}
          onClick={save}
          className="text-xs font-medium text-[color:var(--primary)] disabled:opacity-50"
        >
          {saving ? "…" : "Save"}
        </button>
      )}
    </div>
  );
}
