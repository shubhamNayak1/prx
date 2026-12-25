"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError } from "@/lib/api";
import {
  Attendance,
  attendanceApi,
  fmtTime,
  hhmm,
  localDateISO,
  minutesBetween,
} from "@/lib/attendance";
import { captureGeo } from "@/lib/visits";
import { PhotoPicker } from "@/components/PhotoPicker";

export default function AttendancePage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [sessions, setSessions] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [photo, setPhoto] = useState<{ key: string; previewUrl: string } | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  const reload = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await attendanceApi.today(localDateISO());
      setSessions(r.sessions);
    } catch (e) {
      setErr(mapErr(e));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (me) reload(); }, [me, reload]);

  // Live running clock for the current open session
  useEffect(() => {
    const open = sessions.find((s) => !s.punchOutAt);
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [sessions]);

  const open = useMemo(() => sessions.find((s) => !s.punchOutAt) || null, [sessions]);
  const totalMinutes = useMemo(() => {
    void now; // force recompute every tick
    return sessions.reduce((sum, s) => sum + minutesBetween(s.punchInAt, s.punchOutAt), 0);
  }, [sessions, now]);

  async function doPunchIn() {
    setBusy(true); setErr(null);
    try {
      const geo = await captureGeo();
      const nowIso = new Date().toISOString();
      const r = await attendanceApi.punchIn({
        date: localDateISO(),
        at: nowIso,
        lat: geo?.lat,
        lng: geo?.lng,
        photoKey: photo?.key ?? null,
      });
      if (r.queued) setErr("Offline — punch-in queued. It'll send when you're back online.");
      setPhoto(null);
      await reload();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  async function doPunchOut() {
    setBusy(true); setErr(null);
    try {
      const geo = await captureGeo();
      const r = await attendanceApi.punchOut({
        date: localDateISO(),
        at: new Date().toISOString(),
        lat: geo?.lat,
        lng: geo?.lng,
        photoKey: photo?.key ?? null,
      });
      if (r.queued) setErr("Offline — punch-out queued. It'll send when you're back online.");
      setPhoto(null);
      await reload();
    } catch (e) {
      setErr(mapErr(e));
    } finally { setBusy(false); }
  }

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Attendance"
          subtitle={open ? "You're punched in" : "Not punched in"}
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

        <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-5 flex flex-col items-center gap-3">
          <p className="text-xs uppercase tracking-wide text-[color:var(--on-surface-variant)]">
            {open ? "Working" : "Idle"}
          </p>
          <p className="text-3xl font-bold tabular-nums">{hhmm(totalMinutes)}</p>
          <p className="text-xs text-[color:var(--on-surface-variant)]">
            {open
              ? `Since ${fmtTime(open.punchInAt)}`
              : sessions.length
                ? `${sessions.length} session${sessions.length === 1 ? "" : "s"} today`
                : "No sessions yet today"}
          </p>
          <div className="w-full">
            <p className="text-[11px] font-medium text-[color:var(--on-surface-variant)] mb-1.5">
              {open ? "Punch-out photo (optional)" : "Punch-in photo (optional)"}
            </p>
            <PhotoPicker value={photo} onChange={setPhoto} disabled={busy} />
          </div>
          <button
            disabled={busy || loading}
            onClick={open ? doPunchOut : doPunchIn}
            className="mt-2 w-full h-14 rounded-full text-base font-semibold disabled:opacity-60"
            style={{
              background: open ? "#fff0f0" : "var(--primary)",
              color: open ? "#b91c1c" : "var(--on-primary)",
              border: open ? "1.5px solid #b91c1c" : "none",
            }}
          >
            {busy ? "…" : open ? "Punch out" : "Punch in"}
          </button>
          <p className="text-[10px] text-[color:var(--on-surface-variant)] text-center">
            Shares location so your manager can see where you started. If you deny,
            attendance is still recorded.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-[color:var(--on-surface)] px-1">
            Today's sessions
          </h2>
          {loading ? (
            <p className="text-sm text-[color:var(--on-surface-variant)] px-1">Loading…</p>
          ) : sessions.length === 0 ? (
            <div className="text-sm text-[color:var(--on-surface-variant)] px-1 py-6 text-center">
              Nothing yet. Punch in when you start your day.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {sessions.map((s) => {
                const mins = minutesBetween(s.punchInAt, s.punchOutAt);
                const live = !s.punchOutAt;
                return (
                  <li
                    key={s.id}
                    className="rounded-2xl bg-[color:var(--surface)] shadow-sm px-4 py-3 flex items-center gap-3"
                  >
                    <div className="flex gap-1 shrink-0">
                      {s.punchInPhotoUrl && (
                        <img
                          src={s.punchInPhotoUrl}
                          alt="Punch-in"
                          className="w-10 h-10 rounded-lg object-cover"
                          title="Punch-in photo"
                        />
                      )}
                      {s.punchOutPhotoUrl && (
                        <img
                          src={s.punchOutPhotoUrl}
                          alt="Punch-out"
                          className="w-10 h-10 rounded-lg object-cover"
                          title="Punch-out photo"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {fmtTime(s.punchInAt)}
                        {" → "}
                        {s.punchOutAt ? fmtTime(s.punchOutAt) : <span className="text-[color:var(--primary)]">now</span>}
                      </p>
                      <p className="text-[11px] text-[color:var(--on-surface-variant)]">
                        {live ? "Running" : "Closed"}
                        {s.punchInLat ? " · location captured" : " · no location"}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums">{hhmm(mins)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 400 && (e.body as { error?: string })?.error === "NO_OPEN_SESSION") {
      return "No open punch-in to close.";
    }
    return e.message || "Something went wrong.";
  }
  if (e instanceof TypeError) return "Can't reach the server. Is the backend running?";
  return e instanceof Error ? e.message : "Something went wrong.";
}

function navFor(role: AuthUser["role"]) {
  return navForRole(role);
}
