"use client";

import { ROLE_LABEL, ROLE_SHORT, Role, User } from "@/lib/users";

type Node = { user: User; depth: number; directReports: number };

/** Build an indented list of visible nodes from a flat user list. */
function buildTree(users: User[]): Node[] {
  const active = users.filter((u) => u.isActive);
  const byId = new Map(active.map((u) => [u.id, u]));
  const byParent = new Map<string | null, User[]>();
  for (const u of active) {
    const k = u.managerId ?? null;
    const arr = byParent.get(k) ?? [];
    arr.push(u);
    byParent.set(k, arr);
  }

  const seen = new Set<string>();
  const out: Node[] = [];
  const roots = (byParent.get(null) ?? []).sort(sortByNameWithinRole);

  function walk(u: User, depth: number) {
    if (!seen.add(u.id)) return;
    const children = (byParent.get(u.id) ?? []).sort(sortByNameWithinRole);
    out.push({ user: u, depth, directReports: children.length });
    for (const c of children) walk(c, depth + 1);
  }
  roots.forEach((r) => walk(r, 0));

  // Any orphans (manager missing or inactive) — show at depth 0 with a hint.
  for (const u of active) {
    if (!seen.has(u.id)) walk(u, 0);
  }
  return out;
}

function sortByNameWithinRole(a: User, b: User): number {
  const r = (["ADMIN", "SENIOR_MANAGER", "REGIONAL_MANAGER", "FIELD_PERSON"] as Role[]);
  const ra = r.indexOf(a.role);
  const rb = r.indexOf(b.role);
  if (ra !== rb) return ra - rb;
  return a.name.localeCompare(b.name);
}

export function HierarchyTree({
  users, onPick,
}: {
  users: User[];
  onPick: (u: User) => void;
}) {
  const nodes = buildTree(users);
  if (nodes.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
        No active users yet.
      </div>
    );
  }
  return (
    <ul className="divide-y divide-[color:var(--surface-variant)]">
      {nodes.map((n) => (
        <li key={n.user.id}>
          <button
            onClick={() => onPick(n.user)}
            className="w-full text-left py-3 pr-3 flex items-center gap-2 hover:bg-[color:var(--surface-variant)]/40"
            style={{ paddingLeft: 12 + n.depth * 20 }}
          >
            <div className="flex items-center gap-1 text-[color:var(--on-surface-variant)]">
              {Array.from({ length: n.depth }).map((_, i) => (
                <span key={i} className="inline-block w-3 border-l border-[color:var(--surface-variant)] h-5" />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[color:var(--on-primary-container)] bg-[color:var(--primary-container)] rounded px-1.5 py-0.5 shrink-0">
                  {ROLE_SHORT[n.user.role]}
                </span>
                <span className="font-medium truncate">{n.user.name}</span>
              </div>
              <div className="text-xs text-[color:var(--on-surface-variant)] truncate">
                {ROLE_LABEL[n.user.role]}
                {n.user.grade ? ` · ${n.user.grade}` : ""}
                {n.directReports > 0 ? ` · ${n.directReports} direct report${n.directReports === 1 ? "" : "s"}` : ""}
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
