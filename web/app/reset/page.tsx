"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";

function ResetInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const userId = params.get("uid") || "";

  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !userId) { setErr("Reset link is incomplete. Request a new one."); return; }
    if (p1.length < 6) { setErr("New password must be at least 6 characters."); return; }
    if (p1 !== p2) { setErr("The two passwords don't match."); return; }
    setBusy(true); setErr(null);
    try {
      await authApi.reset(userId, token, p1);
      setDone(true);
    } catch (e2) {
      setErr(mapErr(e2));
    } finally { setBusy(false); }
  }

  return (
    <PhoneShell>
      <div className="h-full flex flex-col px-6 pt-16 pb-10">
        <h1 className="text-2xl font-semibold">Choose a new password</h1>

        {done ? (
          <div className="mt-8 rounded-xl bg-green-50 text-green-800 text-sm p-4">
            <p className="font-medium">Password updated</p>
            <p className="mt-1">You can now sign in with your new password.</p>
            <button
              onClick={() => router.push("/login")}
              className="mt-4 h-10 w-full rounded-full text-sm font-semibold"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              Sign in
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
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
              disabled={busy || !p1 || !p2}
              className="h-12 rounded-full font-semibold text-sm disabled:opacity-60"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              {busy ? "Saving…" : "Set new password"}
            </button>
          </form>
        )}
      </div>
    </PhoneShell>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={<PhoneShell><div className="p-6 text-sm">Loading…</div></PhoneShell>}>
      <ResetInner />
    </Suspense>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) {
    const b = e.body as { error?: string } | null;
    if (b?.error === "TOKEN_EXPIRED_OR_USED") return "This reset link has expired or already been used. Request a new one.";
    if (b?.error === "INVALID_TOKEN") return "Reset link is invalid. Request a new one.";
    return e.message || "Something went wrong.";
  }
  if (e instanceof TypeError) return "Can't reach the server.";
  return e instanceof Error ? e.message : "Something went wrong.";
}
