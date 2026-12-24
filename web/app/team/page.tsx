"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { ROLE_LABEL, ROLE_SHORT, User, usersApi } from "@/lib/users";
import { TeamNode, subtreeOf } from "@/lib/team";
import { visitsApi } from "@/lib/visits";
import { expensesApi } from "@/lib/approvals";

type MemberStats = {
  monthVisits: number;
  pendingExpenses: number;
};

export default function TeamPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [memberStats, setMemberStats] = useState<Record<string, MemberStats>>({});

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role === "FIELD_PERSON") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const { users } = await usersApi.list();
      setUsers(users.filter((u) => u.isActive));
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const tree: TeamNode[] = useMemo(() => {
    if (!me) return [];
    return subtreeOf(users, me.id);
  }, [users, me]);

  const flat = useMemo(() => {
    const out: TeamNode[] = [];
    const walk = (nodes: TeamNode[]) => {
      for (const n of nodes) {
        out.push(n);
        if (expanded.has(n.id)) walk(n.children);
      }
    };
    walk(tree);
    return out;
  }, [tree, expanded]);

  const toggle = async (n: TeamNode) => {
    const next = new Set(expanded);
    if (next.has(n.id)) {
      next.delete(n.id);
    } else {
      next.add(n.id);
      // Lazy-load stats for a field person when first expanded
      if (n.role === "FIELD_PERSON" && !memberStats[n.id]) {
        void loadStatsFor(n.id);
      }
    }
    setExpanded(next);
  };

  const loadStatsFor = async (userId: string) => {
    try {
      const monthStart = firstOfMonth().toISOString();
      const monthEnd = endOfMonth().toISOString();
      const [{ visits }, { expenses }] = await Promise.all([
        visitsApi.list({ from: monthStart, to: monthEnd, userId }),
        expensesApi.list({ status: "PENDING", userId }),
      ]);
      setMemberStats((prev) => ({
        ...prev,
        [userId]: { monthVisits: visits.length, pendingExpenses: expenses.length },
      }));
    } catch { /* ignore per-member stat failures */ }
  };

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Team"
          subtitle={`${flat.filter((n) => n.role === "FIELD_PERSON").length} field reps · ${tree.length} direct`}
          trailing={
            <button
              onClick={() => router.push("/home")}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Home
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navFor(me.role)} />}
    >
      <div className="p-4 flex flex-col gap-2 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !users.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : tree.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            No one reports to you yet.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {flat.map((n) => {
              const isLeaf = n.role === "FIELD_PERSON";
              const hasKids = n.children.length > 0;
              const open = expanded.has(n.id);
              const stats = memberStats[n.id];
              return (
                <li
                  key={n.id}
                  className="rounded-2xl bg-[color:var(--surface)] shadow-sm"
                  style={{ marginLeft: n.depth * 14 }}
                >
                  <button
                    onClick={() => toggle(n)}
                    className="w-full flex items-center gap-3 px-3 py-3 text-left"
                  >
                    <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0">
                      {n.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{n.name}</p>
                      <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
                        {ROLE_LABEL[n.role]}
                        {n.employeeCode ? ` · ${n.employeeCode}` : ""}
                        {hasKids ? ` · ${n.children.length} report${n.children.length === 1 ? "" : "s"}` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] px-2 py-0.5 rounded-full">
                      {ROLE_SHORT[n.role]}
                    </span>
                    <span className="text-[color:var(--on-surface-variant)] text-xs ml-1">
                      {hasKids || isLeaf ? (open ? "▾" : "▸") : ""}
                    </span>
                  </button>
                  {open && isLeaf && (
                    <div className="border-t border-[color:var(--surface-variant)] px-3 py-3 text-xs">
                      {stats ? (
                        <div className="grid grid-cols-2 gap-3 text-center">
                          <Stat n={stats.monthVisits} label="Visits this month" />
                          <Stat n={stats.pendingExpenses} label="Pending expenses" />
                        </div>
                      ) : (
                        <p className="text-[color:var(--on-surface-variant)]">Loading stats…</p>
                      )}
                      <div className="mt-3 flex gap-2">
                        {n.phone && (
                          <a
                            href={`tel:${n.phone}`}
                            className="flex-1 h-9 rounded-full border border-[color:var(--primary)] text-[color:var(--primary)] font-medium text-sm flex items-center justify-center"
                          >
                            Call
                          </a>
                        )}
                        <button
                          onClick={() => router.push(`/visits?userId=${n.id}`)}
                          className="flex-1 h-9 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium text-sm"
                        >
                          See visits
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PhoneShell>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div>
      <p className="text-lg font-bold">{n}</p>
      <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{label}</p>
    </div>
  );
}

function firstOfMonth() {
  const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
  return d;
}
function endOfMonth() {
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  next.setMilliseconds(-1);
  return next;
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]): NavItem[] {
  const dot = <span className="inline-block w-2 h-2 rounded-full bg-current" />;
  if (role === "ADMIN") {
    return [
      { href: "/home", label: "Home", icon: dot },
      { href: "/people", label: "People", icon: dot },
      { href: "/approvals", label: "Approvals", icon: dot },
      { href: "/team", label: "Team", icon: dot },
    ];
  }
  return [
    { href: "/home", label: "Home", icon: dot },
    { href: "/approvals", label: "Approvals", icon: dot },
    { href: "/team", label: "Team", icon: dot },
    { href: "/clients", label: "Clients", icon: dot },
  ];
}
