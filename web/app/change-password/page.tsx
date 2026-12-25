"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ApiError, authApi } from "@/lib/api";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);
  const [cur, setCur] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setMe(u);
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cur || !p1) { setErr("Fill both passwords."); return; }
    if (p1.length < 6) { setErr("New password must be at least 6 characters."); return; }
    if (p1 !== p2) { setErr("The two new passwords don't match."); return; }
    if (p1 === cur) { setErr("New password is the same as current."); return; }
    setBusy(true); setErr(null);
    try {
      await authApi.change(cur, p1);
      setDone(true);
      setCur(""); setP1(""); setP2("");
    } catch (e2) {
      setErr(mapErr(e2));
    } finally { setBusy(false); }
  }

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="Change password"
          trailing={
            <button onClick={() => router.back()} className="text-xs text-[color:var(--primary)] font-medium">
              Back
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={navForRole(me.role)} />}
    >
      <div className="p-4 pb-20">
        {done && (
          <div className="rounded-xl bg-green-50 text-green-800 text-sm p-3 mb-3">
            Password updated.
          </div>
        )}
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Current password"
            value={cur}
            onChange={(e) => setCur(e.target.value)}
            className="input"
            required
          />
          <input
            type="password"
            autoComplete="new-password"
            placeholder="New password (6+ characters)"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            className="input"
            required
          />
          <input
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            className="input"
            required
          />
          {err && <p className="text-sm text-red-700">{err}</p>}
          <button
            disabled={busy}
            className="h-12 rounded-full font-semibold text-sm disabled:opacity-60"
            style={{ background: "var(--primary)", color: "var(--on-primary)" }}
          >
            {busy ? "Saving…" : "Update password"}
          </button>
        </form>

        <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-6 text-center">
          If you signed in with Google, change your password in your Google account instead.
        </p>
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) {
    const b = e.body as { error?: string } | null;
    if (b?.error === "WRONG_CURRENT_PASSWORD") return "Current password is wrong.";
    return e.message || "Something went wrong.";
  }
  if (e instanceof TypeError) return "Can't reach the server.";
  return e instanceof Error ? e.message : "Something went wrong.";
}
