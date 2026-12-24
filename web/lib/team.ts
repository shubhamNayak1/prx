"use client";

import { User } from "./users";

export type TeamNode = User & { children: TeamNode[]; depth: number };

/** Build the subtree rooted at `rootId` from a flat user list. Cycle-safe. */
export function subtreeOf(users: User[], rootId: string): TeamNode[] {
  const byManager = new Map<string | null, User[]>();
  for (const u of users) {
    const k = u.managerId ?? null;
    const arr = byManager.get(k) ?? [];
    arr.push(u);
    byManager.set(k, arr);
  }
  const seen = new Set<string>();
  const walk = (parentId: string, depth: number): TeamNode[] => {
    const kids = byManager.get(parentId) ?? [];
    kids.sort((a, b) => a.name.localeCompare(b.name));
    const nodes: TeamNode[] = [];
    for (const u of kids) {
      if (seen.has(u.id)) continue;
      seen.add(u.id);
      nodes.push({ ...u, depth, children: walk(u.id, depth + 1) });
    }
    return nodes;
  };
  return walk(rootId, 0);
}

/** Flat list of every descendant id (not including the root). */
export function descendantIds(users: User[], rootId: string): string[] {
  const direct = subtreeOf(users, rootId);
  const out: string[] = [];
  const walk = (nodes: TeamNode[]) => {
    for (const n of nodes) {
      out.push(n.id);
      walk(n.children);
    }
  };
  walk(direct);
  return out;
}
