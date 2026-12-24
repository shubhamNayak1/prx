"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CreateUserInput, ROLE_LABEL, ROLE_ORDER, Role, UpdateUserInput, User,
  canReportTo,
} from "@/lib/users";

type Mode = { kind: "create" } | { kind: "edit"; user: User };

export function UserDialog({
  mode, allUsers, busy, error, onClose, onSubmit,
}: {
  mode: Mode;
  allUsers: User[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateUserInput | UpdateUserInput) => void;
}) {
  const isEdit = mode.kind === "edit";
  const pre = isEdit ? mode.user : null;

  const [name, setName] = useState(pre?.name ?? "");
  const [email, setEmail] = useState(pre?.email ?? "");
  const [phone, setPhone] = useState(pre?.phone ?? "");
  const [role, setRole] = useState<Role>(pre?.role ?? "FIELD_PERSON");
  const [grade, setGrade] = useState(pre?.grade ?? "");
  const [employeeCode, setEmployeeCode] = useState(pre?.employeeCode ?? "");
  const [managerId, setManagerId] = useState<string | null>(pre?.managerId ?? null);
  const [password, setPassword] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);

  // If the role changes to one that can't have the current manager, clear it.
  useEffect(() => {
    if (role === "ADMIN") { setManagerId(null); return; }
    if (!managerId) return;
    const m = allUsers.find((u) => u.id === managerId);
    if (!m || !canReportTo(role, m.role)) setManagerId(null);
  }, [role, managerId, allUsers]);

  const managerCandidates = useMemo(
    () => allUsers.filter((u) => u.isActive && u.id !== pre?.id && canReportTo(role, u.role)),
    [allUsers, role, pre?.id],
  );

  function submit() {
    setLocalErr(null);
    if (!name.trim()) return setLocalErr("Name is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setLocalErr("Enter a valid email.");
    if (!isEdit && password.length < 6) return setLocalErr("Password must be at least 6 characters.");
    if (isEdit && password.length > 0 && password.length < 6) return setLocalErr("New password must be 6+ characters.");
    if (role !== "ADMIN" && !managerId) return setLocalErr("Pick a manager for this user.");

    const base = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      role,
      grade: grade.trim() || undefined,
      employeeCode: employeeCode.trim() || undefined,
      managerId: role === "ADMIN" ? null : managerId,
    };
    if (isEdit) {
      const patch: UpdateUserInput = { ...base };
      if (password) patch.password = password;
      onSubmit(patch);
    } else {
      onSubmit({ ...base, password } as CreateUserInput);
    }
  }

  return (
    <div className="absolute inset-0 z-20 bg-black/40 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:w-[360px] bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[90%] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-4">
          {isEdit ? `Edit ${pre!.name.split(" ")[0]}` : "Add user"}
        </h2>

        <div className="flex flex-col gap-3">
          <Field label="Full name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amit Singh"
              className={inputClass}
              autoFocus
            />
          </Field>

          <Field label="Email">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="work@example.com"
              type="email"
              className={inputClass}
            />
          </Field>

          <Field label="Phone (optional, +91 added if 10 digits)">
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              inputMode="numeric"
              className={inputClass}
            />
          </Field>

          <Field label="Role">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className={inputClass}
            >
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>{ROLE_LABEL[r]}</option>
              ))}
            </select>
          </Field>

          {role !== "ADMIN" && (
            <Field label="Reports to">
              <select
                value={managerId ?? ""}
                onChange={(e) => setManagerId(e.target.value || null)}
                className={inputClass}
              >
                <option value="">— choose manager —</option>
                {managerCandidates.length === 0 && (
                  <option disabled>No valid managers in the hierarchy</option>
                )}
                {managerCandidates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {ROLE_LABEL[m.role]}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="flex gap-2">
            <Field label="Grade (optional)">
              <input
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="MR1 / RSM"
                className={inputClass}
              />
            </Field>
            <Field label="Employee code">
              <input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="MR015"
                className={inputClass}
              />
            </Field>
          </div>

          <Field label={isEdit ? "New password (leave blank to keep)" : "Password (6+)"}>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder={isEdit ? "••••••" : "at least 6 characters"}
              className={inputClass}
            />
          </Field>

          {(localErr || error) && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {localErr ?? error}
            </div>
          )}

          <div className="flex gap-2 mt-2">
            <button
              onClick={onClose}
              className="flex-1 py-3 rounded-lg bg-[color:var(--surface-variant)] font-medium"
            >
              Cancel
            </button>
            <button
              onClick={submit}
              disabled={busy}
              className="flex-1 py-3 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold disabled:opacity-50"
            >
              {busy ? "Saving…" : isEdit ? "Save" : "Add user"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-[color:var(--surface-variant)] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex-1">
      <label className="block text-xs font-medium text-[color:var(--on-surface-variant)] mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
