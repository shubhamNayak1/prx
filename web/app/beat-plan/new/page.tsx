"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  Client, clientsApi, CLIENT_TYPE_LABEL, SEGMENT_LABEL, targetFrequency,
} from "@/lib/clients";
import {
  beatPlansApi, currentMonthIso, daysInMonth, monthLabel,
} from "@/lib/beat-plans";

type DraftEntry = { clientId: string; plannedDates: string[]; notes?: string };

export default function BuildBeatPlanPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<Record<string, DraftEntry>>({});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");

  const month = useMemo(currentMonthIso, []);
  const days = useMemo(() => daysInMonth(month), [month]);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "FIELD_PERSON") { router.replace("/beat-plan"); return; }
    setMe(u);
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [{ clients: cs }, { plans }] = await Promise.all([
        clientsApi.list(),
        beatPlansApi.list({ month }),
      ]);
      setClients(cs);
      // Prefill from any existing plan this month (even REJECTED keeps work).
      const existing = plans[0];
      if (existing) {
        const map: Record<string, DraftEntry> = {};
        for (const e of existing.entries) {
          map[e.clientId] = {
            clientId: e.clientId,
            plannedDates: e.plannedDates,
            notes: e.notes ?? undefined,
          };
        }
        setEntries(map);
        setNotes(existing.notes ?? "");
      }
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { if (me) load(); }, [me, load]);

  if (!me) return null;

  const pickable = clients;
  const picked = Object.values(entries);
  const totalTarget = picked.reduce((s, e) => s + e.plannedDates.length, 0);

  async function save(submit: boolean) {
    if (picked.length === 0) { setErr("Add at least one doctor to your beat."); return; }
    const emptyEntries = picked.filter((e) => e.plannedDates.length === 0);
    if (emptyEntries.length > 0) {
      setErr(`${emptyEntries.length} doctor(s) have no dates picked.`);
      return;
    }
    setBusy(true); setErr(null);
    try {
      const { plan } = await beatPlansApi.upsert({
        monthStart: month,
        notes: notes.trim() || undefined,
        entries: picked.map((e) => ({
          clientId: e.clientId,
          plannedDates: e.plannedDates,
          notes: e.notes,
        })),
      });
      if (submit) await beatPlansApi.submit(plan.id);
      router.replace("/beat-plan");
    } catch (e) {
      setErr(mapErr(e));
      setBusy(false);
    }
  }

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Build beat plan"
          subtitle={monthLabel(month)}
          trailing={
            <button onClick={() => router.push("/beat-plan")} className="text-sm text-[color:var(--primary)] font-medium">
              Cancel
            </button>
          }
        />
      }
    >
      <div className="p-4 flex flex-col gap-4 pb-32">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{err}</div>
        )}

        <section className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
          <p className="text-[11px] uppercase tracking-wide opacity-80">Total calls planned</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{totalTarget}</p>
          <p className="text-[11px] opacity-80 mt-0.5">
            across {picked.length} client{picked.length === 1 ? "" : "s"}
          </p>
        </section>

        {loading ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading your clients…</p>
        ) : pickable.length === 0 ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">
            Add clients from the Clients screen first.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pickable.map((c) => {
              const e = entries[c.id];
              const picked = !!e;
              const freq = targetFrequency(c);
              return (
                <li key={c.id} className="rounded-2xl bg-[color:var(--surface)] shadow-sm overflow-hidden">
                  <button
                    onClick={() => {
                      setEntries((prev) => {
                        const next = { ...prev };
                        if (next[c.id]) delete next[c.id];
                        else next[c.id] = { clientId: c.id, plannedDates: [] };
                        return next;
                      });
                    }}
                    className="w-full text-left px-4 py-3 flex items-center gap-3"
                  >
                    <div
                      className="w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center"
                      style={{
                        borderColor: picked ? "var(--primary)" : "var(--outline, #cbd5e1)",
                        background: picked ? "var(--primary)" : "transparent",
                        color: "var(--on-primary)",
                      }}
                    >
                      {picked && "✓"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate flex items-center gap-1.5">
                        {c.name}
                        {c.grade && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-700 text-white">
                            {c.grade}
                          </span>
                        )}
                        {c.segment && (
                          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)]">
                            {SEGMENT_LABEL[c.segment]}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                        {[CLIENT_TYPE_LABEL[c.type], c.city, freq ? `target ${freq}/mo` : null].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {picked && (
                      <span className="text-[11px] font-semibold text-[color:var(--primary)] shrink-0">
                        {e.plannedDates.length} {e.plannedDates.length === 1 ? "date" : "dates"}
                      </span>
                    )}
                  </button>

                  {picked && (
                    <DayPicker
                      days={days}
                      selected={new Set(e.plannedDates)}
                      monthIso={month}
                      onToggle={(iso) => {
                        setEntries((prev) => {
                          const cur = prev[c.id];
                          if (!cur) return prev;
                          const set = new Set(cur.plannedDates);
                          if (set.has(iso)) set.delete(iso); else set.add(iso);
                          return {
                            ...prev,
                            [c.id]: { ...cur, plannedDates: Array.from(set).sort() },
                          };
                        });
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-[color:var(--on-surface-variant)] uppercase tracking-wide">
            Notes
          </span>
          <textarea
            className="input min-h-[60px]"
            placeholder="Beat strategy, areas, special focus…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </div>

      <div className="absolute bottom-0 left-0 right-0 bg-[color:var(--surface)] border-t p-3 flex gap-2">
        <button
          disabled={busy || picked.length === 0}
          onClick={() => save(false)}
          className="flex-1 h-11 rounded-full font-medium text-sm border disabled:opacity-60"
          style={{ borderColor: "var(--outline, #cbd5e1)" }}
        >
          Save draft
        </button>
        <button
          disabled={busy || picked.length === 0}
          onClick={() => save(true)}
          className="flex-1 h-11 rounded-full font-semibold text-sm disabled:opacity-60"
          style={{ background: "var(--primary)", color: "var(--on-primary)" }}
        >
          {busy ? "Saving…" : "Submit"}
        </button>
      </div>
    </PhoneShell>
  );
}

function DayPicker({
  days, selected, monthIso, onToggle,
}: {
  days: number;
  selected: Set<string>;
  monthIso: string;
  onToggle: (iso: string) => void;
}) {
  const [y, m] = monthIso.split("-");
  return (
    <div className="px-3 pb-3 pt-1">
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const iso = `${y}-${m}-${String(day).padStart(2, "0")}`;
          const on = selected.has(iso);
          return (
            <button
              key={iso}
              onClick={() => onToggle(iso)}
              className="h-8 rounded-md text-xs font-medium tabular-nums"
              style={{
                background: on ? "var(--primary)" : "var(--surface-variant, #e5e7eb)",
                color: on ? "var(--on-primary)" : "var(--on-surface)",
              }}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
