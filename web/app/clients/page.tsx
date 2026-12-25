"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  CLIENT_TYPES, CLIENT_TYPE_LABEL, CLIENT_TYPE_SHORT, Client, ClientInput, ClientType,
  ClientSegment, SEGMENTS, SEGMENT_LABEL,
  clientsApi,
} from "@/lib/clients";
import { ClientDialog } from "./ClientDialog";
import { ClientDetailSheet } from "./ClientDetailSheet";

type Filter = ClientType | "ALL";
type SegmentFilter = ClientSegment | "ALL";

export default function ClientsPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [segFilter, setSegFilter] = useState<SegmentFilter>("ALL");
  const [dialog, setDialog] = useState<
    | { kind: "add" }
    | { kind: "edit"; client: Client }
    | null
  >(null);
  const [detail, setDetail] = useState<Client | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await clientsApi.list();
      setClients(r.clients);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (filter !== "ALL" && c.type !== filter) return false;
      if (segFilter !== "ALL" && c.segment !== segFilter) return false;
      if (!q) return true;
      const hay = [
        c.name, c.speciality, c.phone, c.city, c.address, c.email,
      ].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [clients, query, filter, segFilter]);

  const grouped = useMemo(() => {
    const map = new Map<ClientType, Client[]>();
    for (const t of CLIENT_TYPES) map.set(t, []);
    for (const c of filtered) map.get(c.type)!.push(c);
    for (const t of CLIENT_TYPES) {
      map.get(t)!.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [filtered]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      ALL: clients.length, DOCTOR: 0, CHEMIST: 0, STOCKIST: 0, HOSPITAL: 0,
    };
    for (const row of clients) c[row.type]++;
    return c;
  }, [clients]);

  const save = async (input: ClientInput) => {
    if (dialog?.kind === "add") {
      const { client } = await clientsApi.create(input);
      setClients((prev) => [client, ...prev]);
      setToast("Client added");
    } else if (dialog?.kind === "edit") {
      const { client } = await clientsApi.update(dialog.client.id, input);
      setClients((prev) => prev.map((c) => (c.id === client.id ? client : c)));
      if (detail?.id === client.id) setDetail(client);
      setToast("Client updated");
    }
    setDialog(null);
    setTimeout(() => setToast(null), 2000);
  };

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Clients"
          subtitle={`${counts.ALL} total`}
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
      <div className="p-4 flex flex-col gap-3 pb-20">
        <input
          className="w-full bg-[color:var(--surface-variant)] rounded-xl px-3 py-2 text-sm"
          placeholder="Search name, phone, city…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex gap-2 overflow-x-auto -mx-4 px-4">
          <Chip label={`All (${counts.ALL})`} on={filter === "ALL"} onClick={() => setFilter("ALL")} />
          {CLIENT_TYPES.map((t) => (
            <Chip
              key={t}
              label={`${CLIENT_TYPE_LABEL[t]} (${counts[t]})`}
              on={filter === t}
              onClick={() => setFilter(t)}
            />
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto -mx-4 px-4">
          <Chip label="Any segment" on={segFilter === "ALL"} onClick={() => setSegFilter("ALL")} />
          {SEGMENTS.map((s) => (
            <Chip
              key={s}
              label={SEGMENT_LABEL[s]}
              on={segFilter === s}
              onClick={() => setSegFilter(s)}
            />
          ))}
        </div>

        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {loading && !clients.length ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
            {clients.length === 0
              ? "No clients yet. Tap + to add your first."
              : "No clients match."}
          </div>
        ) : (
          CLIENT_TYPES.map((t) => {
            const list = grouped.get(t)!;
            if (!list.length) return null;
            return (
              <section key={t}>
                <h2 className="text-xs uppercase tracking-wide text-[color:var(--on-surface-variant)] px-1 pb-1">
                  {CLIENT_TYPE_LABEL[t]} ({list.length})
                </h2>
                <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm overflow-hidden divide-y divide-[color:var(--surface-variant)]">
                  {list.map((c) => (
                    <li key={c.id}>
                      <button
                        onClick={() => setDetail(c)}
                        className="w-full flex items-center gap-3 px-3 py-3 text-left"
                      >
                        <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0 relative">
                          {c.name.slice(0, 1).toUpperCase()}
                          {c.grade && (
                            <span
                              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shadow-sm"
                              style={gradeStyle(c.grade)}
                              aria-label={`Grade ${c.grade}`}
                            >
                              {c.grade}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate flex items-center gap-1.5">
                            {c.name}
                            {c.segment && (
                              <span className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] shrink-0">
                                {SEGMENT_LABEL[c.segment]}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
                            {[c.speciality, c.city, c.phone].filter(Boolean).join(" · ") ||
                              CLIENT_TYPE_LABEL[c.type]}
                          </p>
                        </div>
                        <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] px-2 py-0.5 rounded-full">
                          {CLIENT_TYPE_SHORT[c.type]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </div>

      <button
        onClick={() => setDialog({ kind: "add" })}
        className="absolute bottom-20 right-4 w-14 h-14 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] text-2xl shadow-lg flex items-center justify-center"
        aria-label="Add client"
      >
        +
      </button>

      {dialog && (
        <ClientDialog
          mode={dialog}
          onClose={() => setDialog(null)}
          onSave={save}
        />
      )}

      {detail && !dialog && (
        <ClientDetailSheet
          client={detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setDialog({ kind: "edit", client: detail });
          }}
        />
      )}

      {toast && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-black/80 text-white text-sm px-4 py-2 rounded-full">
          {toast}
        </div>
      )}
    </PhoneShell>
  );
}

function gradeStyle(g: string): React.CSSProperties {
  // A = bold primary, B = teal, C = muted.
  if (g === "A") return { background: "#1e40af", color: "#fff" };
  if (g === "B") return { background: "#0f766e", color: "#fff" };
  return { background: "#6b7280", color: "#fff" };
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3 h-8 rounded-full text-xs font-medium border ${
        on
          ? "bg-[color:var(--primary)] text-[color:var(--on-primary)] border-transparent"
          : "bg-transparent border-[color:var(--surface-variant)] text-[color:var(--on-surface-variant)]"
      }`}
    >
      {label}
    </button>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return "Signed out. Please sign in again.";
    if (e.status === 403) return "You don't have access to clients.";
    return e.message || "Something went wrong.";
  }
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]): NavItem[] {
  return navForRole(role);
}
