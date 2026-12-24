"use client";

import { ROLE_LABEL, User } from "@/lib/users";

export function UserDetailSheet({
  user, busy, onClose, onEdit, onToggleActive,
}: {
  user: User;
  busy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
}) {
  return (
    <div className="absolute inset-0 z-20 bg-black/40 flex items-end" onClick={onClose}>
      <div
        className="w-full bg-white rounded-t-2xl p-5 max-h-[85%] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[color:var(--surface-variant)] mx-auto mb-4" />
        <div className="flex items-start gap-3">
          <Avatar name={user.name} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold truncate">{user.name}</h2>
            <p className="text-sm text-[color:var(--on-surface-variant)] truncate">
              {ROLE_LABEL[user.role]}
              {user.grade ? ` · ${user.grade}` : ""}
              {user.employeeCode ? ` · ${user.employeeCode}` : ""}
            </p>
          </div>
          <StatusPill active={user.isActive} />
        </div>

        <dl className="mt-4 text-sm space-y-2">
          <Row k="Email" v={user.email} />
          <Row k="Phone" v={user.phone ?? "—"} />
          <Row k="Reports to" v={user.manager?.name ?? (user.role === "ADMIN" ? "(top of tree)" : "—")} />
          <Row k="Added" v={new Date(user.createdAt).toLocaleDateString()} />
        </dl>

        <div className="mt-5 flex gap-2">
          <button
            onClick={onEdit}
            className="flex-1 py-3 rounded-lg bg-[color:var(--surface-variant)] font-medium"
          >
            Edit
          </button>
          <button
            onClick={onToggleActive}
            disabled={busy}
            className={`flex-1 py-3 rounded-lg font-semibold disabled:opacity-50 ${
              user.isActive
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-[color:var(--primary)] text-[color:var(--on-primary)]"
            }`}
          >
            {busy ? "…" : user.isActive ? "Deactivate" : "Reactivate"}
          </button>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-3 py-2 text-sm text-[color:var(--on-surface-variant)]"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[color:var(--on-surface-variant)]">{k}</dt>
      <dd className="font-medium text-right truncate max-w-[60%]">{v}</dd>
    </div>
  );
}

function StatusPill({ active }: { active: boolean }) {
  return active ? (
    <span className="shrink-0 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
      Active
    </span>
  ) : (
    <span className="shrink-0 text-xs font-medium text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] rounded-full px-2 py-0.5">
      Inactive
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="w-12 h-12 shrink-0 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-semibold">
      {initials || "?"}
    </div>
  );
}
