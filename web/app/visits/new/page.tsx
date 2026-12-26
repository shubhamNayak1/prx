"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { auth, AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import {
  CLIENT_TYPE_LABEL, CLIENT_TYPE_SHORT, Client, clientsApi,
} from "@/lib/clients";
import { User, usersApi } from "@/lib/users";
import { captureGeo, visitsApi } from "@/lib/visits";
import { SampleBalanceRow, samplesApi } from "@/lib/samples";
import { PhotoPicker } from "@/components/PhotoPicker";

export default function NewVisitPage() {
  return (
    <Suspense fallback={null}>
      <NewVisitInner />
    </Suspense>
  );
}

function NewVisitInner() {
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
    if (u.role !== "FIELD_PERSON") { router.replace("/home"); return; }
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.speciality, c.city, c.phone, c.address]
        .filter(Boolean).join(" ").toLowerCase().includes(q)
    );
  }, [clients, query]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={chosen ? "Capture visit" : "Pick a client"}
          subtitle={chosen ? chosen.name : `${clients.length} clients`}
          trailing={
            <button
              onClick={() => (chosen ? setChosen(null) : router.push("/visits"))}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              {chosen ? "Change" : "Cancel"}
            </button>
          }
        />
      }
    >
      {err && (
        <div className="m-4 rounded-xl bg-red-50 text-red-700 text-sm p-3">
          {err}
        </div>
      )}

      {chosen ? (
        <VisitCaptureForm
          me={me}
          client={chosen}
          onDone={() => router.push("/visits")}
        />
      ) : (
        <div className="p-4 flex flex-col gap-3 pb-20">
          <input
            autoFocus
            className="w-full bg-[color:var(--surface-variant)] rounded-xl px-3 py-2 text-sm"
            placeholder="Search clients…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            onClick={() => router.push("/clients")}
            className="text-xs text-[color:var(--primary)] font-medium text-left"
          >
            + Add a new client
          </button>

          {loadingClients && !clients.length ? (
            <p className="text-sm text-[color:var(--on-surface-variant)]">Loading…</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 text-sm text-[color:var(--on-surface-variant)]">
              {clients.length === 0
                ? "No clients. Add one from the Clients tab first."
                : "No clients match."}
            </div>
          ) : (
            <ul className="bg-[color:var(--surface)] rounded-2xl shadow-sm overflow-hidden divide-y divide-[color:var(--surface-variant)]">
              {filtered.slice(0, 100).map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setChosen(c)}
                    className="w-full flex items-center gap-3 px-3 py-3 text-left"
                  >
                    <div className="w-9 h-9 rounded-full bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] text-sm font-semibold flex items-center justify-center shrink-0">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{c.name}</p>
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
          )}
        </div>
      )}
    </PhoneShell>
  );
}

function VisitCaptureForm({
  me, client, onDone,
}: {
  me: AuthUser;
  client: Client;
  onDone: () => void;
}) {
  const [checkInAt] = useState(() => new Date().toISOString());
  const [products, setProducts] = useState("");
  const [notes, setNotes] = useState("");
  const [pobValue, setPobValue] = useState("");
  const [orderValue, setOrderValue] = useState("");
  const [paymentCollected, setPaymentCollected] = useState("");
  const [expiryAmount, setExpiryAmount] = useState("");
  const [breakageAmount, setBreakageAmount] = useState("");
  const [overdueOutstanding, setOverdueOutstanding] = useState("");
  const [isJoint, setIsJoint] = useState(false);
  const [jointWithUserId, setJointWithUserId] = useState<string | "">("");
  const [managers, setManagers] = useState<User[]>([]);
  const [geoInfo, setGeoInfo] = useState<string>("Tap Submit to capture location");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [balance, setBalance] = useState<SampleBalanceRow[]>([]);
  const [sampleGiven, setSampleGiven] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<{ key: string; previewUrl: string } | null>(null);

  const stockistMode = client.type === "STOCKIST";

  useEffect(() => {
    samplesApi.balance()
      .then((r) => setBalance(r.balance.filter((b) => b.remaining > 0)))
      .catch(() => { /* no stock = no picker */ });
  }, []);

  useEffect(() => {
    if (!isJoint || managers.length) return;
    (async () => {
      try {
        const { users } = await usersApi.list();
        setManagers(users.filter(
          (u) => u.id !== me.id && u.isActive &&
            (u.role === "SENIOR_MANAGER" || u.role === "REGIONAL_MANAGER")
        ));
      } catch { /* ignore */ }
    })();
  }, [isJoint, managers.length, me.id]);

  const toMoney = (s: string) => {
    const v = s.trim();
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const submit = async () => {
    setErr(null);
    if (isJoint && !jointWithUserId) {
      return setErr("Pick the manager who joined you.");
    }
    for (const b of balance) {
      const q = Number(sampleGiven[b.issueId] ?? "");
      if (Number.isFinite(q) && q > b.remaining) {
        return setErr(`${b.product.name}: only ${b.remaining} ${b.product.unitType}s remaining.`);
      }
    }
    setBusy(true);
    try {
      setGeoInfo("Capturing location…");
      const geoIn = await captureGeo();
      const checkOutAt = new Date().toISOString();
      const geoOut = await captureGeo();
      setGeoInfo(
        geoIn ? `Location captured (${geoIn.lat.toFixed(4)}, ${geoIn.lng.toFixed(4)})` : "No location (permission blocked)"
      );
      const result = await visitsApi.create({
        clientId: client.id,
        checkInAt,
        checkInLat: geoIn?.lat,
        checkInLng: geoIn?.lng,
        checkOutAt,
        checkOutLat: geoOut?.lat,
        checkOutLng: geoOut?.lng,
        productsDiscussed: products.split(",").map((s) => s.trim()).filter(Boolean),
        notes: notes.trim() || undefined,
        pobValue: toMoney(pobValue),
        orderValue: toMoney(orderValue),
        paymentCollected: stockistMode ? toMoney(paymentCollected) : null,
        expiryAmount: stockistMode ? toMoney(expiryAmount) : null,
        breakageAmount: stockistMode ? toMoney(breakageAmount) : null,
        overdueOutstanding: stockistMode ? toMoney(overdueOutstanding) : null,
        isJointWork: isJoint,
        jointWithUserId: isJoint ? jointWithUserId || undefined : undefined,
        photoKey: photo?.key ?? null,
      });

      const toGive = Object.entries(sampleGiven)
        .map(([issueId, q]) => ({ issueId, q: Number(q) }))
        .filter(({ q }) => Number.isInteger(q) && q > 0);

      if (result.queued) {
        // Offline path: the visit is in the outbox. We can't post
        // distributions because they need a server-side visit id. Tell the
        // rep and let them re-log the samples once the visit syncs.
        if (toGive.length > 0) {
          setErr("Offline — visit queued. Sample give-outs can't be queued yet, so add them again once the visit has synced.");
        } else {
          setErr("Offline — visit queued. It'll sync when you're back online.");
        }
        setBusy(false);
        setTimeout(onDone, 1500);
        return;
      }

      const visitId = result.data.visit.id;
      // UCPMP: the visit's own proof-of-visit photo doubles as the signed
      // slip for any samples given at this visit. If the rep attached one,
      // it travels onto each distribution so the compliance report lights up
      // green. If they didn't, the row stays flagged until they attach one
      // later.
      const slipPhoto = photo?.key ?? undefined;
      const doctorName = client.name;
      for (const { issueId, q } of toGive) {
        try {
          await samplesApi.distribute({
            sampleIssueId: issueId,
            visitId,
            quantity: q,
            actionLat: geoIn?.lat,
            actionLng: geoIn?.lng,
            signedSlipPhoto: slipPhoto,
            doctorName,
          });
        } catch (e) {
          setErr(`Visit saved but sample give-out failed: ${mapErr(e)}`);
          setBusy(false);
          return;
        }
      }

      onDone();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  };

  return (
    <div className="p-4 flex flex-col gap-3 pb-20">
      <section className="rounded-2xl bg-[color:var(--surface)] p-3 shadow-sm">
        <p className="font-medium truncate">{client.name}</p>
        <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
          {CLIENT_TYPE_LABEL[client.type]}
          {client.speciality ? ` · ${client.speciality}` : ""}
          {client.city ? ` · ${client.city}` : ""}
        </p>
        <p className="text-[10px] text-[color:var(--on-surface-variant)] mt-1">{geoInfo}</p>
      </section>

      <Field label="Products discussed (comma-separated)">
        <input
          className="input"
          placeholder="e.g. Baserol 500, Pharmanol"
          value={products}
          onChange={(e) => setProducts(e.target.value)}
        />
      </Field>

      <Field label="Notes">
        <textarea
          className="input min-h-[80px]"
          placeholder="Call outcome, next action…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>

      <Field label="Visit photo (optional)">
        <PhotoPicker value={photo} onChange={setPhoto} disabled={busy} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="POB value (₹)">
          <input className="input" inputMode="decimal" value={pobValue} onChange={(e) => setPobValue(e.target.value)} />
        </Field>
        <Field label="Order value (₹)">
          <input className="input" inputMode="decimal" value={orderValue} onChange={(e) => setOrderValue(e.target.value)} />
        </Field>
      </div>

      {stockistMode && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Payment collected (₹)">
            <input className="input" inputMode="decimal" value={paymentCollected} onChange={(e) => setPaymentCollected(e.target.value)} />
          </Field>
          <Field label="Overdue outstanding (₹)">
            <input className="input" inputMode="decimal" value={overdueOutstanding} onChange={(e) => setOverdueOutstanding(e.target.value)} />
          </Field>
          <Field label="Expiry (₹)">
            <input className="input" inputMode="decimal" value={expiryAmount} onChange={(e) => setExpiryAmount(e.target.value)} />
          </Field>
          <Field label="Breakage (₹)">
            <input className="input" inputMode="decimal" value={breakageAmount} onChange={(e) => setBreakageAmount(e.target.value)} />
          </Field>
        </div>
      )}

      <section className="rounded-2xl bg-[color:var(--surface)] p-3 shadow-sm flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isJoint}
            onChange={(e) => setIsJoint(e.target.checked)}
          />
          <span>This was joint work with a manager</span>
        </label>

        {isJoint && (
          <Field label="Manager who joined">
            <select
              className="input"
              value={jointWithUserId}
              onChange={(e) => setJointWithUserId(e.target.value)}
            >
              <option value="">— pick manager —</option>
              {managers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} · {u.role.replace("_", " ").toLowerCase()}</option>
              ))}
            </select>
          </Field>
        )}
      </section>

      {balance.length > 0 && (
        <section className="rounded-2xl bg-[color:var(--surface)] p-3 shadow-sm flex flex-col gap-2">
          <p className="text-[11px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            Samples given
          </p>
          {balance.map((b) => {
            const val = sampleGiven[b.issueId] ?? "";
            const n = Number(val);
            const over = Number.isFinite(n) && n > b.remaining;
            return (
              <div key={b.issueId} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{b.product.name}</p>
                  <p className="text-[10px] text-[color:var(--on-surface-variant)]">
                    {b.remaining} {b.product.unitType}
                    {b.remaining === 1 ? "" : "s"} left · {b.product.isGift ? "gift" : "sample"}
                  </p>
                </div>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={b.remaining}
                  value={val}
                  onChange={(e) =>
                    setSampleGiven((g) => ({ ...g, [b.issueId]: e.target.value }))
                  }
                  placeholder="0"
                  className={`w-16 h-9 rounded-lg text-center text-sm outline-none ${
                    over
                      ? "bg-red-50 border border-red-400 text-red-700"
                      : "bg-[color:var(--surface-variant)]"
                  }`}
                />
              </div>
            );
          })}
        </section>
      )}

      {err && (
        <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>
      )}

      <button
        onClick={submit}
        disabled={busy}
        className="w-full h-12 rounded-2xl bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium disabled:opacity-50 sticky bottom-3"
      >
        {busy ? "Saving…" : "End visit & submit"}
      </button>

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

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
