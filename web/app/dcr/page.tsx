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
  DcrDay, DcrDayInput, WORK_TYPE_I_LABEL, WORK_TYPE_II_LABEL, WorkTypeI, WorkTypeII,
  dcrApi, downloadDcrXlsx, todayIso,
} from "@/lib/dcr";
import { Visit, visitsApi } from "@/lib/visits";
import { CLIENT_TYPE_LABEL } from "@/lib/clients";
import { downloadAuthed } from "@/lib/download";

export default function DcrPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [date] = useState(todayIso);
  const [day, setDay] = useState<DcrDay | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [savingHeader, setSavingHeader] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // header form state (drives the PUT)
  const [workTypeI, setWorkTypeI] = useState<WorkTypeI | "">("");
  const [workTypeII, setWorkTypeII] = useState<WorkTypeII | "">("");
  const [placeOfWork, setPlaceOfWork] = useState("");
  const [baseTownOnOs, setBaseTownOnOs] = useState("");
  const [routeNoInSvl, setRouteNoInSvl] = useState("");
  const [kmTravelled, setKmTravelled] = useState("");

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "FIELD_PERSON") { router.replace("/home"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const [{ days }, { visits }] = await Promise.all([
        dcrApi.list({ from: date, to: date }),
        visitsApi.list({ from: dayStart(date), to: dayEnd(date) }),
      ]);
      const d = days[0] ?? null;
      setDay(d);
      setVisits(visits);
      setWorkTypeI((d?.workTypeI ?? "") as WorkTypeI | "");
      setWorkTypeII((d?.workTypeII ?? "") as WorkTypeII | "");
      setPlaceOfWork(d?.placeOfWork ?? "");
      setBaseTownOnOs(d?.baseTownOnOs ?? "");
      setRouteNoInSvl(d?.routeNoInSvl ?? "");
      setKmTravelled(d?.kmTravelled != null ? String(d.kmTravelled) : "");
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, [date]);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  const counts = useMemo(() => {
    const c = { doctors: 0, chemists: 0, stockists: 0, hospitals: 0, joint: 0 };
    for (const v of visits) {
      if (v.client?.type === "DOCTOR") c.doctors++;
      else if (v.client?.type === "CHEMIST") c.chemists++;
      else if (v.client?.type === "STOCKIST") c.stockists++;
      else if (v.client?.type === "HOSPITAL") c.hospitals++;
      if (v.isJointWork) c.joint++;
    }
    return c;
  }, [visits]);

  const saveHeader = async () => {
    setSavingHeader(true); setErr(null);
    try {
      const input: DcrDayInput = {
        date,
        workTypeI: (workTypeI || null) as WorkTypeI | null,
        workTypeII: (workTypeII || null) as WorkTypeII | null,
        placeOfWork: placeOfWork.trim() || null,
        baseTownOnOs: baseTownOnOs.trim() || null,
        routeNoInSvl: routeNoInSvl.trim() || null,
        kmTravelled: kmTravelled.trim() ? Number(kmTravelled) : null,
      };
      const { day } = await dcrApi.upsert(input);
      setDay(day);
      setToast("DCR header saved");
      setTimeout(() => setToast(null), 2000);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setSavingHeader(false); }
  };

  const exportXlsx = async () => {
    setExporting(true); setErr(null);
    try {
      const blob = await downloadDcrXlsx(date, date);
      const file = new File([blob], `DCR-${date}.xlsx`, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      // Try Web Share with file first (works on phones with WhatsApp installed)
      const canShareFile =
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFile) {
        await navigator.share({ files: [file], title: `DCR ${date}` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `DCR-${date}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setToast("DCR downloaded");
        setTimeout(() => setToast(null), 2000);
      }
    } catch (e) {
      setErr(mapErr(e));
    } finally { setExporting(false); }
  };

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Today's DCR"
          subtitle={new Date(date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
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
        {err && (
          <div className="rounded-xl bg-red-50 text-red-700 text-sm p-3 flex justify-between items-center">
            <span>{err}</span>
            <button onClick={reload} className="font-medium">Try again</button>
          </div>
        )}

        {/* Summary card auto-rolled from visits */}
        <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4">
          <h2 className="text-sm font-semibold">Summary</h2>
          <div className="grid grid-cols-4 gap-2 mt-3 text-center">
            <Stat label="Doctors" n={counts.doctors} />
            <Stat label="Chemists" n={counts.chemists} />
            <Stat label="Stockists" n={counts.stockists} />
            <Stat label="Hospitals" n={counts.hospitals} />
          </div>
          <p className="text-xs text-[color:var(--on-surface-variant)] mt-3">
            {counts.joint > 0
              ? `${counts.joint} joint-work visit${counts.joint > 1 ? "s" : ""}`
              : "No joint-work today"}
          </p>
        </section>

        {/* Header form */}
        <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-3">
          <h2 className="text-sm font-semibold">DCR header</h2>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Work type">
              <select className="input" value={workTypeI} onChange={(e) => setWorkTypeI(e.target.value as WorkTypeI)}>
                <option value="">— pick —</option>
                {(Object.keys(WORK_TYPE_I_LABEL) as WorkTypeI[]).map((k) => (
                  <option key={k} value={k}>{WORK_TYPE_I_LABEL[k]}</option>
                ))}
              </select>
            </Field>
            <Field label="Station">
              <select className="input" value={workTypeII} onChange={(e) => setWorkTypeII(e.target.value as WorkTypeII)}>
                <option value="">— pick —</option>
                {(Object.keys(WORK_TYPE_II_LABEL) as WorkTypeII[]).map((k) => (
                  <option key={k} value={k}>{WORK_TYPE_II_LABEL[k]}</option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Place of work">
            <input className="input" placeholder="HQ / town visited"
              value={placeOfWork} onChange={(e) => setPlaceOfWork(e.target.value)} />
          </Field>

          {workTypeII === "OS" && (
            <Field label="Base town on OS">
              <input className="input" value={baseTownOnOs} onChange={(e) => setBaseTownOnOs(e.target.value)} />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Route no. (SVL)">
              <input className="input" value={routeNoInSvl} onChange={(e) => setRouteNoInSvl(e.target.value)} />
            </Field>
            <Field label="KM travelled">
              <input className="input" inputMode="decimal" value={kmTravelled} onChange={(e) => setKmTravelled(e.target.value)} />
            </Field>
          </div>

          <button
            onClick={saveHeader}
            disabled={savingHeader}
            className="h-11 rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium disabled:opacity-50"
          >
            {savingHeader ? "Saving…" : day ? "Update header" : "Save header"}
          </button>
        </section>

        {/* Visits included today */}
        <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Visits ({visits.length})</h2>
            <button
              onClick={() => router.push("/visits/new")}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              + Add visit
            </button>
          </div>
          {loading ? (
            <p className="text-xs text-[color:var(--on-surface-variant)]">Loading…</p>
          ) : visits.length === 0 ? (
            <p className="text-xs text-[color:var(--on-surface-variant)]">
              No visits today. Add one from the Visits tab.
            </p>
          ) : (
            <ul className="divide-y divide-[color:var(--surface-variant)] -mx-1">
              {visits.slice(0, 10).map((v) => (
                <li key={v.id} className="px-1 py-2 flex justify-between items-start text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{v.client?.name ?? "—"}</p>
                    <p className="text-xs text-[color:var(--on-surface-variant)] truncate">
                      {v.client?.type ? CLIENT_TYPE_LABEL[v.client.type] : ""}
                      {v.isJointWork ? " · joint" : ""}
                    </p>
                  </div>
                  <span className="text-xs text-[color:var(--on-surface-variant)] shrink-0">
                    {new Date(v.checkInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={exportXlsx}
            disabled={exporting}
            className="h-12 rounded-2xl border border-[color:var(--primary)] text-[color:var(--primary)] font-medium disabled:opacity-50"
          >
            {exporting ? "Preparing…" : "XLSX"}
          </button>
          <button
            onClick={() => {
              downloadAuthed(`/api/dcr-days/${date}/pdf`, `dcr-${date}.pdf`)
                .catch((e) => setErr(e instanceof Error ? e.message : "Download failed"));
            }}
            className="h-12 rounded-2xl bg-[color:var(--primary)] text-white font-medium"
          >
            PDF ↓
          </button>
        </div>
      </div>

      {toast && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-black/80 text-white text-sm px-4 py-2 rounded-full">
          {toast}
        </div>
      )}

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
    </PhoneShell>
  );
}

function Stat({ label, n }: { label: string; n: number }) {
  return (
    <div>
      <p className="text-xl font-bold">{n}</p>
      <p className="text-[10px] uppercase tracking-wide text-[color:var(--on-surface-variant)]">{label}</p>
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

function dayStart(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0).toISOString();
}
function dayEnd(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999).toISOString();
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]): NavItem[] {
  return navForRole(role);
}
