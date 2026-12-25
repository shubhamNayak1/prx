"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  CLIENT_TYPE_LABEL, CLIENT_TYPE_SHORT, Client, clientsApi,
} from "@/lib/clients";
import { localDateISO } from "@/lib/attendance";
import { captureGeo } from "@/lib/visits";
import { rcpaApi, sharePct } from "@/lib/rcpa";

export default function NewRcpaPage() {
  return (
    <Suspense fallback={null}>
      <NewRcpaInner />
    </Suspense>
  );
}

function NewRcpaInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const preselectId = sp.get("clientId");

  const [me, setMe] = useState<AuthUser | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [chosen, setChosen] = useState<Client | null>(null);
  const [query, setQuery] = useState("");
  const [loadingClients, setLoadingClients] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "FIELD_PERSON") { router.replace("/rcpa"); return; }
    setMe(u);
  }, [router]);

  useEffect(() => {
    if (!me) return;
    (async () => {
      setLoadingClients(true); setErr(null);
      try {
        const { clients } = await clientsApi.list();
        setClients(clients);
        if (preselectId) {
          const found = clients.find((c) => c.id === preselectId);
          if (found) setChosen(found);
        }
      } catch (e) {
        setErr(mapErr(e));
      } finally { setLoadingClients(false); }
    })();
  }, [me, preselectId]);

  // RCPA is a chemist-shop audit: prescriptions land at a chemist.
  // Filter the picker to Chemists + Stockists by default so reps don't
  // accidentally file a doctor's visit as an audit.
  const candidates = useMemo(
    () => clients.filter((c) => c.type === "CHEMIST" || c.type === "STOCKIST"),
    [clients],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) => c.name.toLowerCase().includes(q));
  }, [candidates, query]);

  if (!me) return null;

  if (!chosen) {
    return (
      <PhoneShell
        topBar={
          <TopBar
            title="Pick a chemist"
            subtitle={`${candidates.length} chemist${candidates.length === 1 ? "" : "s"}`}
            trailing={
              <button onClick={() => router.push("/rcpa")} className="text-sm text-[color:var(--primary)] font-medium">
                Cancel
              </button>
            }
          />
        }
      >
        <div className="p-4 flex flex-col gap-3 pb-20">
          <input
            className="input"
            placeholder="Search chemists…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {err && <p className="text-sm text-red-700">{err}</p>}
          {loadingClients ? (
            <p className="text-sm text-[color:var(--on-surface-variant)]">Loading clients…</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-[color:var(--on-surface-variant)]">
              No chemists match. Add one from Clients first.
            </p>
          ) : (
            <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm divide-y divide-[color:var(--surface-variant,#e5e7eb)]">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setChosen(c)}
                    className="w-full text-left px-4 py-3 flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{c.name}</p>
                      <p className="text-[11px] text-[color:var(--on-surface-variant)] truncate">
                        {CLIENT_TYPE_LABEL[c.type]}{c.city ? ` · ${c.city}` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant,#e5e7eb)] px-2 py-0.5 rounded-full">
                      {CLIENT_TYPE_SHORT[c.type]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PhoneShell>
    );
  }

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="New RCPA"
          subtitle={chosen.name}
          trailing={
            <button onClick={() => setChosen(null)} className="text-sm text-[color:var(--primary)] font-medium">
              Change
            </button>
          }
        />
      }
    >
      <RcpaForm
        me={me}
        client={chosen}
        onDone={() => router.replace("/rcpa")}
      />
    </PhoneShell>
  );
}

function RcpaForm({
  me, client, onDone,
}: {
  me: AuthUser;
  client: Client;
  onDone: () => void;
}) {
  const [date] = useState(() => localDateISO());
  const [ourBrand, setOurBrand] = useState("");
  const [ourQty, setOurQty] = useState("");
  const [compBrand, setCompBrand] = useState("");
  const [compQty, setCompQty] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  void me;

  const ourN = Number(ourQty);
  const compN = Number(compQty);
  const livePct = Number.isFinite(ourN) && Number.isFinite(compN) && (ourN + compN) > 0
    ? sharePct(ourN, compN)
    : null;

  async function submit() {
    setErr(null);
    if (!ourBrand.trim()) return setErr("Enter your brand.");
    if (!compBrand.trim()) return setErr("Enter the competitor brand.");
    if (!Number.isInteger(ourN) || ourN < 0) return setErr("Our quantity must be a whole number ≥ 0.");
    if (!Number.isInteger(compN) || compN < 0) return setErr("Competitor quantity must be a whole number ≥ 0.");
    if (ourN === 0 && compN === 0) return setErr("At least one quantity must be above zero.");

    setBusy(true);
    try {
      const geo = await captureGeo();
      const r = await rcpaApi.create({
        clientId: client.id,
        date,
        ourBrand: ourBrand.trim(),
        ourQuantity: ourN,
        competitorBrand: compBrand.trim(),
        competitorQuantity: compN,
        remarks: remarks.trim() || undefined,
        actionLat: geo?.lat,
        actionLng: geo?.lng,
      });
      if (r.queued) {
        setErr("Offline — audit queued. It'll sync when you're back online.");
        setBusy(false);
        setTimeout(onDone, 1500);
        return;
      }
      onDone();
    } catch (e) {
      setErr(mapErr(e));
      setBusy(false);
    }
  }

  return (
    <div className="p-4 flex flex-col gap-4 pb-28">
      {err && (
        <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{err}</div>
      )}

      <div className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
        <p className="text-[11px] text-[color:var(--on-surface-variant)] uppercase tracking-wide">Audit at</p>
        <p className="font-semibold text-base mt-0.5">{client.name}</p>
        <p className="text-xs text-[color:var(--on-surface-variant)] mt-0.5">
          {CLIENT_TYPE_LABEL[client.type]}{client.city ? ` · ${client.city}` : ""}
          {" · "}{new Date(date).toLocaleDateString()}
        </p>
      </div>

      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Our brand</h2>
        <Field label="Brand name">
          <input
            className="input"
            placeholder="e.g. Baseraz 200mg"
            value={ourBrand}
            onChange={(e) => setOurBrand(e.target.value)}
          />
        </Field>
        <Field label="Units sold (as per Rx)">
          <input
            className="input"
            inputMode="numeric"
            placeholder="e.g. 30"
            value={ourQty}
            onChange={(e) => setOurQty(e.target.value)}
          />
        </Field>
      </section>

      <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Competitor brand</h2>
        <Field label="Brand name">
          <input
            className="input"
            placeholder="e.g. Rantac 150mg"
            value={compBrand}
            onChange={(e) => setCompBrand(e.target.value)}
          />
        </Field>
        <Field label="Units sold">
          <input
            className="input"
            inputMode="numeric"
            placeholder="e.g. 22"
            value={compQty}
            onChange={(e) => setCompQty(e.target.value)}
          />
        </Field>
      </section>

      {livePct !== null && (
        <div className="rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] p-4">
          <p className="text-[11px] uppercase tracking-wide opacity-80">Our share here</p>
          <p className="text-2xl font-bold mt-1">{livePct}%</p>
          <p className="text-[11px] opacity-80 mt-0.5">{ourN} vs {compN} units</p>
        </div>
      )}

      <Field label="Remarks">
        <textarea
          className="input min-h-[80px]"
          placeholder="Doctor driving the Rx, stock issues…"
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
        />
      </Field>

      <button
        disabled={busy}
        onClick={submit}
        className="h-12 rounded-full font-semibold disabled:opacity-60"
        style={{ background: "var(--primary)", color: "var(--on-primary)" }}
      >
        {busy ? "Saving…" : "Submit audit"}
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-[color:var(--on-surface-variant)] uppercase tracking-wide">
        {label}
      </span>
      {children}
    </label>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
