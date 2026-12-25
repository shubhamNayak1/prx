"use client";

import { useEffect, useState } from "react";
import {
  CLIENT_TYPES, CLIENT_TYPE_LABEL, Client, ClientInput, ClientType,
  ClientSegment, ClientGrade, SEGMENTS, GRADES, SEGMENT_LABEL, canGradeClients,
} from "@/lib/clients";
import { auth } from "@/lib/auth";

type Mode = { kind: "add" } | { kind: "edit"; client: Client };

export function ClientDialog({
  mode,
  onClose,
  onSave,
}: {
  mode: Mode;
  onClose: () => void;
  onSave: (input: ClientInput) => Promise<void>;
}) {
  const initial = mode.kind === "edit" ? mode.client : null;
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState<ClientType>(initial?.type ?? "DOCTOR");
  const [speciality, setSpeciality] = useState(initial?.speciality ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [pincode, setPincode] = useState(initial?.pincode ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [segment, setSegment] = useState<ClientSegment | "">(initial?.segment ?? "");
  const [grade, setGrade] = useState<ClientGrade | "">(initial?.grade ?? "");
  const [callFreq, setCallFreq] = useState<string>(
    initial?.callFrequency != null ? String(initial.callFrequency) : "",
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const me = auth.getUser();
  const canGrade = me ? canGradeClients(me.role) : false;

  // Clear speciality when leaving DOCTOR — it only applies to doctors.
  useEffect(() => {
    if (type !== "DOCTOR" && speciality) setSpeciality("");
  }, [type, speciality]);

  const save = async () => {
    setErr(null);
    if (!name.trim()) return setErr("Name is required.");
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setErr("Enter a valid email or leave it blank.");
    }
    let callFrequency: number | null | undefined = undefined;
    if (canGrade && callFreq.trim()) {
      const n = Number(callFreq);
      if (!Number.isInteger(n) || n < 0 || n > 31) {
        return setErr("Call frequency must be a whole number 0 – 31.");
      }
      callFrequency = n;
    } else if (canGrade && callFreq.trim() === "") {
      callFrequency = null;
    }
    setBusy(true);
    try {
      const base: ClientInput = {
        name: name.trim(),
        type,
        speciality: speciality.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        pincode: pincode.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        segment: (segment || null) as ClientSegment | null,
      };
      if (canGrade) {
        base.grade = (grade || null) as ClientGrade | null;
        base.callFrequency = callFrequency;
      }
      await onSave(base);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="absolute inset-0 bg-black/40 z-20 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-h-[85%] bg-[color:var(--surface)] rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-4 py-3 border-b border-[color:var(--surface-variant)] flex items-center justify-between">
          <h2 className="font-semibold">
            {mode.kind === "add" ? "Add client" : `Edit ${mode.client.name}`}
          </h2>
          <button onClick={onClose} className="text-sm text-[color:var(--on-surface-variant)]">
            Cancel
          </button>
        </header>

        <div className="p-4 overflow-y-auto flex flex-col gap-3">
          <Field label="Name *">
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </Field>

          <Field label="Type *">
            <select
              className="input"
              value={type}
              onChange={(e) => setType(e.target.value as ClientType)}
            >
              {CLIENT_TYPES.map((t) => (
                <option key={t} value={t}>{CLIENT_TYPE_LABEL[t]}</option>
              ))}
            </select>
          </Field>

          {type === "DOCTOR" && (
            <Field label="Speciality">
              <input
                className="input"
                placeholder="Cardiology, Pediatrics…"
                value={speciality}
                onChange={(e) => setSpeciality(e.target.value)}
              />
            </Field>
          )}

          <Field label="Phone">
            <input
              className="input"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>

          <Field label="Email">
            <input
              className="input"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <Field label="Address">
            <textarea
              className="input min-h-[60px]"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="City">
              <input
                className="input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </Field>
            <Field label="Pincode">
              <input
                className="input"
                inputMode="numeric"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Segment">
            <select
              className="input"
              value={segment}
              onChange={(e) => setSegment(e.target.value as ClientSegment | "")}
            >
              <option value="">—</option>
              {SEGMENTS.map((s) => (
                <option key={s} value={s}>{SEGMENT_LABEL[s]}</option>
              ))}
            </select>
          </Field>

          {canGrade && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Grade">
                <select
                  className="input"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as ClientGrade | "")}
                >
                  <option value="">—</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Calls / month">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder={grade ? defaultFreq(grade).toString() : "0"}
                  value={callFreq}
                  onChange={(e) => setCallFreq(e.target.value)}
                />
              </Field>
            </div>
          )}

          {err && (
            <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>
          )}
        </div>

        <footer className="px-4 py-3 border-t border-[color:var(--surface-variant)]">
          <button
            onClick={save}
            disabled={busy}
            className="w-full h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium disabled:opacity-50"
          >
            {busy ? "Saving…" : mode.kind === "add" ? "Add client" : "Save changes"}
          </button>
        </footer>
      </div>

      <style jsx>{`
        .input {
          width: 100%;
          background: var(--surface-variant);
          border: 1px solid transparent;
          border-radius: 12px;
          padding: 10px 12px;
          font-size: 14px;
          color: var(--on-surface);
        }
        .input:focus { outline: none; border-color: var(--primary); background: var(--surface); }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="text-xs text-[color:var(--on-surface-variant)] block mb-1">{label}</span>
      {children}
    </label>
  );
}

function defaultFreq(g: ClientGrade): number {
  return g === "A" ? 4 : g === "B" ? 2 : 1;
}
