"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  CreateUserInput, ROLE_LABEL, ROLE_ORDER, ROLE_SHORT, Role,
  UpdateUserInput, User, usersApi,
} from "@/lib/users";
import { UserDialog } from "./UserDialog";
import { UserDetailSheet } from "./UserDetailSheet";
import { HierarchyTree } from "./HierarchyTree";
import { BulkImportDialog } from "./BulkImportDialog";

type Tab = "list" | "tree";
type ActiveFilter = "active" | "inactive";

export default function PeoplePage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);

  const [users, setUsers] = useState<User[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>("list");
  const [roleFilter, setRoleFilter] = useState<Role | "ALL">("ALL");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("active");
  const [query, setQuery] = useState("");

  const [detail, setDetail] = useState<User | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState<User | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try {
      const { users } = await usersApi.list();
      setUsers(users);
    } catch (e) {
      setLoadError(messageFor(e, "Couldn't load users."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const filtered = useMemo(() => {
    if (!users) return [];
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (activeFilter === "active" && !u.isActive) return false;
      if (activeFilter === "inactive" && u.isActive) return false;
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q) ||
        (u.employeeCode ?? "").toLowerCase().includes(q) ||
        (u.grade ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, query, roleFilter, activeFilter]);

  const grouped = useMemo(() => {
    const map = new Map<Role, User[]>();
    for (const r of ROLE_ORDER) map.set(r, []);
    for (const u of filtered) map.get(u.role)!.push(u);
    for (const r of ROLE_ORDER) map.get(r)!.sort((a, b) => a.name.localeCompare(b.name));
    return map;
  }, [filtered]);

  const counts = useMemo(() => {
    const base = { total: 0, active: 0, inactive: 0 };
    if (!users) return base;
    for (const u of users) {
      base.total++;
      if (u.isActive) base.active++;
      else base.inactive++;
    }
    return base;
  }, [users]);

  async function handleCreate(input: CreateUserInput | UpdateUserInput) {
    setDialogBusy(true); setDialogError(null);
    try {
      await usersApi.create(input as CreateUserInput);
      setShowAdd(false);
      await reload();
      flash(`Added ${input.name}`);
    } catch (e) {
      setDialogError(messageFor(e, "Couldn't add user."));
    } finally { setDialogBusy(false); }
  }

  async function handleUpdate(input: UpdateUserInput | CreateUserInput) {
    if (!editing) return;
    setDialogBusy(true); setDialogError(null);
    try {
      await usersApi.update(editing.id, input as UpdateUserInput);
      setEditing(null);
      setDetail(null);
      await reload();
      flash(`Updated ${editing.name}`);
    } catch (e) {
      setDialogError(messageFor(e, "Couldn't save changes."));
    } finally { setDialogBusy(false); }
  }

  async function handleToggleActive(user: User) {
    setSheetBusy(true);
    try {
      if (user.isActive) {
        await usersApi.deactivate(user.id);
        flash(`${user.name} deactivated`);
      } else {
        await usersApi.update(user.id, { isActive: true });
        flash(`${user.name} reactivated`);
      }
      setDetail(null);
      setConfirmDeactivate(null);
      await reload();
    } catch (e) {
      flash(messageFor(e, "Couldn't change status."), true);
    } finally { setSheetBusy(false); }
  }

  function flash(msg: string, _error = false) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  }

  if (!me) return null;

  const nav: NavItem[] = [
    { href: "/home", label: "Home", icon: <Dot /> },
    { href: "/people", label: "People", icon: <Dot /> },
    { href: "/billing", label: "Billing", icon: <Dot /> },
    { href: "/more", label: "More", icon: <Dot /> },
  ];

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="People"
          subtitle={users ? `${counts.active} active · ${counts.inactive} inactive` : "Loading…"}
          trailing={
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowBulkImport(true)}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Import CSV
              </button>
              <button
                onClick={reload}
                disabled={loading}
                className="text-xs text-[color:var(--primary)] font-medium disabled:opacity-50"
              >
                Reload
              </button>
            </div>
          }
        />
      }
      bottomNav={<BottomNav items={nav} />}
    >
      {/* Tabs */}
      <div className="flex border-b border-[color:var(--surface-variant)] bg-[color:var(--surface)] sticky top-0 z-10">
        <TabButton active={tab === "list"} onClick={() => setTab("list")}>List</TabButton>
        <TabButton active={tab === "tree"} onClick={() => setTab("tree")}>Hierarchy</TabButton>
      </div>

      {/* Search + filters — only on list view */}
      {tab === "list" && (
        <>
          <div className="px-4 pt-3">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, phone, code…"
              className="w-full px-3 py-2 rounded-lg bg-white border border-[color:var(--surface-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
            />
          </div>

          <div className="px-4 pt-3 flex gap-2 overflow-x-auto pb-1">
            <Chip label={`All (${counts[activeFilter]})`} on={roleFilter === "ALL"} onClick={() => setRoleFilter("ALL")} />
            {ROLE_ORDER.map((r) => (
              <Chip key={r} label={ROLE_SHORT[r]} on={roleFilter === r} onClick={() => setRoleFilter(r)} />
            ))}
          </div>

          <div className="px-4 pt-2 flex gap-2">
            <Chip
              label={`Active ${counts.active}`}
              on={activeFilter === "active"}
              onClick={() => setActiveFilter("active")}
              tone="muted"
            />
            <Chip
              label={`Inactive ${counts.inactive}`}
              on={activeFilter === "inactive"}
              onClick={() => setActiveFilter("inactive")}
              tone="muted"
            />
          </div>
        </>
      )}

      {/* Content */}
      <div className="px-0 py-3">
        {loading && (
          <div className="p-6 text-center text-sm text-[color:var(--on-surface-variant)]">Loading users…</div>
        )}
        {loadError && !loading && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-red-700">{loadError}</p>
            <button onClick={reload} className="mt-3 text-sm font-medium text-[color:var(--primary)]">Try again</button>
          </div>
        )}

        {!loading && !loadError && users && tab === "list" && (
          filtered.length === 0 ? (
            <EmptyState
              title={query ? "No users match your search" : activeFilter === "inactive" ? "No inactive users" : "No users yet"}
              hint={query ? "Try a different name or clear the search." : activeFilter === "active" ? "Tap + to add your first user." : "Users you deactivate show up here."}
            />
          ) : (
            <ul className="divide-y divide-[color:var(--surface-variant)]">
              {ROLE_ORDER.map((r) => {
                const rows = grouped.get(r) ?? [];
                if (rows.length === 0) return null;
                return (
                  <li key={r}>
                    <SectionHeader label={`${ROLE_LABEL[r]} (${rows.length})`} />
                    <ul>
                      {rows.map((u) => (
                        <li key={u.id}>
                          <UserRow user={u} onPick={() => setDetail(u)} />
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )
        )}

        {!loading && !loadError && users && tab === "tree" && (
          <HierarchyTree users={users} onPick={(u) => setDetail(u)} />
        )}
      </div>

      {/* Floating Add */}
      <button
        onClick={() => { setDialogError(null); setShowAdd(true); }}
        className="absolute right-5 bottom-20 w-14 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-3xl leading-none shadow-lg flex items-center justify-center"
        aria-label="Add user"
      >
        +
      </button>

      {/* Dialogs & sheets */}
      {showAdd && users && (
        <UserDialog
          mode={{ kind: "create" }}
          allUsers={users}
          busy={dialogBusy}
          error={dialogError}
          onClose={() => setShowAdd(false)}
          onSubmit={handleCreate}
        />
      )}
      {editing && users && (
        <UserDialog
          mode={{ kind: "edit", user: editing }}
          allUsers={users}
          busy={dialogBusy}
          error={dialogError}
          onClose={() => setEditing(null)}
          onSubmit={handleUpdate}
        />
      )}
      {detail && !editing && (
        <UserDetailSheet
          user={detail}
          busy={sheetBusy}
          onClose={() => setDetail(null)}
          onEdit={() => { setDialogError(null); setEditing(detail); }}
          onToggleActive={() => {
            if (detail.isActive) setConfirmDeactivate(detail);
            else handleToggleActive(detail);
          }}
        />
      )}
      {confirmDeactivate && (
        <ConfirmDialog
          title={`Deactivate ${confirmDeactivate.name}?`}
          body="They won't be able to sign in. Any team they manage will show as orphaned in the hierarchy."
          confirmLabel="Deactivate"
          danger
          busy={sheetBusy}
          onCancel={() => setConfirmDeactivate(null)}
          onConfirm={() => handleToggleActive(confirmDeactivate)}
        />
      )}

      {showBulkImport && (
        <BulkImportDialog
          onClose={() => setShowBulkImport(false)}
          onDone={() => { reload(); flash("Users imported"); }}
        />
      )}

      {toast && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-24 bg-black/85 text-white text-sm px-4 py-2 rounded-full shadow-lg z-30">
          {toast}
        </div>
      )}
    </PhoneShell>
  );
}

/* ---- small ui pieces ---- */

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-3 text-sm font-medium border-b-2 ${
        active
          ? "text-[color:var(--primary)] border-[color:var(--primary)]"
          : "text-[color:var(--on-surface-variant)] border-transparent"
      }`}
    >
      {children}
    </button>
  );
}

function Chip({
  label, on, onClick, tone = "primary",
}: { label: string; on: boolean; onClick: () => void; tone?: "primary" | "muted" }) {
  const onClass = tone === "primary"
    ? "bg-[color:var(--primary)] text-[color:var(--on-primary)]"
    : "bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)]";
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
        on ? `${onClass} border-transparent` : "bg-white text-[color:var(--on-surface-variant)] border-[color:var(--surface-variant)]"
      }`}
    >
      {label}
    </button>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div className="px-4 pt-4 pb-1 text-xs font-semibold uppercase tracking-wider text-[color:var(--on-surface-variant)]">
      {label}
    </div>
  );
}

function UserRow({ user, onPick }: { user: User; onPick: () => void }) {
  return (
    <button
      onClick={onPick}
      className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-[color:var(--surface-variant)]/40"
    >
      <div className="w-10 h-10 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-semibold text-sm shrink-0">
        {user.name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="font-medium truncate">{user.name}</p>
          {!user.isActive && (
            <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] rounded px-1.5 py-0.5">
              Inactive
            </span>
          )}
        </div>
        <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
          {user.email}
          {user.employeeCode ? ` · ${user.employeeCode}` : ""}
          {user.grade ? ` · ${user.grade}` : ""}
        </p>
      </div>
      <span className="text-[color:var(--on-surface-variant)]">›</span>
    </button>
  );
}

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <div className="w-14 h-14 mx-auto rounded-full bg-[color:var(--surface-variant)] flex items-center justify-center text-2xl">
        ∅
      </div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-[color:var(--on-surface-variant)]">{hint}</p>
    </div>
  );
}

function ConfirmDialog({
  title, body, confirmLabel, danger, busy, onCancel, onConfirm,
}: {
  title: string; body: string; confirmLabel: string;
  danger?: boolean; busy: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <div className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center p-6" onClick={onCancel}>
      <div className="bg-white rounded-2xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-2 text-sm text-[color:var(--on-surface-variant)]">{body}</p>
        <div className="mt-5 flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-lg bg-[color:var(--surface-variant)] font-medium text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className={`flex-1 py-2.5 rounded-lg font-semibold text-sm text-white disabled:opacity-50 ${
              danger ? "bg-red-600" : "bg-[color:var(--primary)]"
            }`}
          >
            {busy ? "…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function Dot() {
  return <span className="inline-block w-2 h-2 rounded-full bg-current" />;
}

function messageFor(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const body = e.body as { error?: string; message?: string; details?: unknown } | null;
    if (body?.error === "Email already in use") return "A user with that email already exists.";
    if (body?.error === "INVALID_HIERARCHY") return body.message || "Invalid manager for that role.";
    if (e.status === 403) return "You don't have permission for that.";
    if (e.status === 0 || e.status === 500) return "Server error — try again in a moment.";
    return body?.message || e.message || fallback;
  }
  if (e instanceof TypeError) return "Can't reach server. Is the backend running on port 4000?";
  return e instanceof Error ? e.message : fallback;
}
