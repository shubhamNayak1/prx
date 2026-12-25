"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { Visit, visitsApi } from "@/lib/visits";
import { User, usersApi, ROLE_LABEL } from "@/lib/users";
import { CLIENT_TYPE_SHORT } from "@/lib/clients";

type Group = "pending" | "confirmed" | "rejected";

export default function JointWorkPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [managers, setManagers] = useState<Map<string, User>>(new Map());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const since = new Date();
      since.setMonth(since.getMonth() - 3);
      const to = new Date();
      to.setDate(to.getDate() + 1);
      const [{ visits }, { users }] = await Promise.all([
        visitsApi.list({ from: since.toISOString(), to: to.toISOString() }),
        usersApi.list(),
      ]);
      setVisits(visits.filter((v) => v.isJointWork));
      setManagers(new Map(users.map((u) => [u.id, u])));
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const groups = useMemo(() => {
    const pending: Visit[] = [], confirmed: Visit[] = [], rejected: Visit[] = [];
    for (const v of visits) {
      if (v.jointWorkApproved === true) confirmed.push(v);
      else if (v.jointWorkApproved === false) rejected.push(v);
      else pending.push(v);
    }
    return { pending, confirmed, rejected };
  }, [visits]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Joint work"
          subtitle={subtitleFor(groups)}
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
      <div className="p-4 flex flex-col gap-4 pb-20">
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
          <h2 className="text-sm font-semibold">What is this?</h2>
          <p className="text-xs text-[color:var(--on-surface-variant)] mt-1">
            Every time you tagged a manager as joint work on a visit, that
            claim sits here until they confirm or reject it. Confirmed joint
            visits often affect your field allowance.
          </p>
        </section>

        {loading && visits.length === 0 ? (
          <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
        ) : visits.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--surface)] p-6 text-center text-sm text-[color:var(--on-surface-variant)]">
            No joint visits in the last 3 months.
            <br />Tick the <strong>Joint work</strong> box on a visit to log one.
          </div>
        ) : (
          <>
            <Group label="Awaiting confirmation" items={groups.pending} managers={managers} tone="pending" />
            <Group label="Confirmed" items={groups.confirmed} managers={managers} tone="confirmed" />
            <Group label="Rejected" items={groups.rejected} managers={managers} tone="rejected" />
          </>
        )}
      </div>
    </PhoneShell>
  );
}

function Group({ label, items, managers, tone }: {
  label: string;
  items: Visit[];
  managers: Map<string, User>;
  tone: "pending" | "confirmed" | "rejected";
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)] px-1">
        {label} · {items.length}
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((v) => <Row key={v.id} v={v} manager={v.jointWithUserId ? managers.get(v.jointWithUserId) : undefined} tone={tone} />)}
      </ul>
    </section>
  );
}

function Row({ v, manager, tone }: {
  v: Visit;
  manager?: User;
  tone: "pending" | "confirmed" | "rejected";
}) {
  const when = new Date(v.checkInAt).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short",
  });
  const time = new Date(v.checkInAt).toLocaleTimeString([], {
    hour: "2-digit", minute: "2-digit",
  });

  return (
    <li className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold truncate flex-1">
          {v.client?.name ?? "—"}
        </p>
        <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] px-2 py-0.5 rounded-full">
          {v.client ? CLIENT_TYPE_SHORT[v.client.type] : ""}
        </span>
      </div>
      <p className="text-[11px] text-[color:var(--on-surface-variant)]">
        {when} · {time}
        {manager ? ` · with ${manager.name} (${ROLE_LABEL[manager.role]})` : ""}
      </p>
      {v.notes && <p className="text-[11px] text-[color:var(--on-surface)] mt-1">{v.notes}</p>}
      <StatusPill tone={tone} />
    </li>
  );
}

function StatusPill({ tone }: { tone: "pending" | "confirmed" | "rejected" }) {
  const map = {
    pending: { label: "Awaiting manager", color: "#92400e", bg: "#fef3c7" },
    confirmed: { label: "Confirmed", color: "#15803d", bg: "#dcfce7" },
    rejected: { label: "Not confirmed", color: "#b91c1c", bg: "#fee2e2" },
  } as const;
  const s = map[tone];
  return (
    <span
      className="inline-block self-start text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full mt-1"
      style={{ color: s.color, background: s.bg }}
    >
      {s.label}
    </span>
  );
}

function subtitleFor(g: { pending: Visit[]; confirmed: Visit[]; rejected: Visit[] }) {
  const n = g.pending.length + g.confirmed.length + g.rejected.length;
  if (n === 0) return "No joint visits yet";
  return `${g.pending.length} pending · ${g.confirmed.length} confirmed`;
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]) {
  const dot = <span className="inline-block w-2 h-2 rounded-full bg-current" />;
  if (role === "FIELD_PERSON") {
    return [
      { href: "/home", label: "Home", icon: dot },
      { href: "/clients", label: "Clients", icon: dot },
      { href: "/visits", label: "Visits", icon: dot },
      { href: "/dcr", label: "DCR", icon: dot },
    ];
  }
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
