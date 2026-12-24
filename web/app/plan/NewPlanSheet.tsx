"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api";
import { CLIENT_TYPE_SHORT, Client, clientsApi } from "@/lib/clients";
import {
  TourPlan,
  TourPlanEntryInput,
  TourPlanInput,
  tourPlansApi,
} from "@/lib/approvals";

type Draft =
  | { kind: "client"; client: Client }
  | { kind: "area"; area: string; notes?: string };

export function NewPlanSheet({ initial, onClose, onSaved }: {
  initial?: TourPlan;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(initial ? localDate(initial.date) : tomorrowISO());
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [picker, setPicker] = useState(false);
  const [areaInput, setAreaInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    clientsApi.list().then(({ clients }) => setClients(clients)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!initial || clients.length === 0) return;
    // Hydrate drafts from the existing plan the first time clients land.
    const seeded: Draft[] = initial.entries.map((e) => {
      if (e.clientId) {
        const c = clients.find((x) => x.id === e.clientId);
        return c
          ? { kind: "client", client: c }
          : { kind: "area", area: e.area ?? "(client)", notes: e.notes ?? undefined };
      }
      return { kind: "area", area: e.area ?? "", notes: e.notes ?? undefined };
    });
    setDrafts(seeded);
    // run once per initial+clients-ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.id, clients.length]);

  async function save() {
    setErr(null);
    if (!date) { setErr("Pick a date."); return; }
    if (drafts.length === 0) { setErr("Add at least one client or area."); return; }
    setBusy(true);
    try {
      const entries: TourPlanEntryInput[] = drafts.map((d) =>
        d.kind === "client"
          ? { clientId: d.client.id }
          : { area: d.area || undefined, notes: d.notes },
      );
      const body: TourPlanInput = {
        date,
        notes: notes.trim() || undefined,
        entries,
      };
      await tourPlansApi.create(body);
      onSaved();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  function addArea() {
    const a = areaInput.trim();
    if (!a) return;
    setDrafts((d) => [...d, { kind: "area", area: a }]);
    setAreaInput("");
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
          {initial ? "Edit tour plan" : "New tour plan"}
        </h2>

        <Field label="Date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={todayISO()}
            className={inputCls}
          />
        </Field>

        <div>
          <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)] mb-1">
            Stops
          </p>
          {drafts.length === 0 ? (
            <p className="text-xs text-[color:var(--on-surface-variant)] px-1 py-2">
              Pick a client or type an area below.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 mb-2">
              {drafts.map((d, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 bg-[color:var(--surface-variant)] rounded-xl px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    {d.kind === "client" ? (
                      <>
                        <p className="text-sm font-medium truncate">{d.client.name}</p>
                        <p className="text-[10px] text-[color:var(--on-surface-variant)]">
                          {CLIENT_TYPE_SHORT[d.client.type]}
                          {d.client.city ? ` · ${d.client.city}` : ""}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm">{d.area}</p>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      setDrafts((xs) => xs.filter((_, idx) => idx !== i))
                    }
                    className="text-xs text-red-600 font-medium px-2"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => setPicker(true)}
              className="flex-1 h-10 rounded-full border border-[color:var(--primary)] text-[color:var(--primary)] text-sm font-medium"
            >
              + Pick client
            </button>
          </div>
          <div className="flex gap-2 mt-2">
            <input
              value={areaInput}
              onChange={(e) => setAreaInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addArea(); } }}
              placeholder="Or type an area e.g. Bandra East"
              className={inputCls}
            />
            <button
              onClick={addArea}
              className="h-11 px-4 rounded-full bg-[color:var(--surface-variant)] text-sm font-medium"
            >
              Add
            </button>
          </div>
        </div>

        <Field label="Notes (optional)">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Joint work with RM, launch pitch for new product, etc."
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

        {picker && (
          <ClientPicker
            clients={clients}
            alreadyPicked={new Set(
              drafts.flatMap((d) => d.kind === "client" ? [d.client.id] : []),
            )}
            onClose={() => setPicker(false)}
            onPick={(c) => {
              setDrafts((d) => [...d, { kind: "client", client: c }]);
              setPicker(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

function ClientPicker({ clients, alreadyPicked, onClose, onPick }: {
  clients: Client[];
  alreadyPicked: Set<string>;
  onClose: () => void;
  onPick: (c: Client) => void;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return clients.filter((c) =>
      !alreadyPicked.has(c.id) &&
      (!ql ||
        c.name.toLowerCase().includes(ql) ||
        (c.city ?? "").toLowerCase().includes(ql)),
    ).slice(0, 50);
  }, [q, clients, alreadyPicked]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] bg-[color:var(--surface)] rounded-t-3xl p-4 flex flex-col gap-3 max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[color:var(--surface-variant)] mx-auto" />
        <h3 className="text-base font-semibold">Pick a client</h3>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or city"
          className={inputCls}
        />
        <ul className="flex-1 overflow-y-auto flex flex-col gap-1">
          {filtered.length === 0 ? (
            <li className="text-sm text-[color:var(--on-surface-variant)] py-6 text-center">
              No clients match.
            </li>
          ) : filtered.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => onPick(c)}
                className="w-full text-left rounded-xl px-3 py-2 hover:bg-[color:var(--surface-variant)]"
              >
                <p className="text-sm font-medium truncate">{c.name}</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                  {CLIENT_TYPE_SHORT[c.type]}
                  {c.city ? ` · ${c.city}` : ""}
                </p>
              </button>
            </li>
          ))}
        </ul>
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

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function tomorrowISO(): string {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function localDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
