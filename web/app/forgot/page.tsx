"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";

export default function ForgotPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true); setErr(null);
    try {
      await authApi.forgot(email.trim().toLowerCase());
      setSent(true);
    } catch (e2) {
      setErr(mapErr(e2));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PhoneShell>
      <div className="h-full flex flex-col px-6 pt-16 pb-10">
        <button onClick={() => router.push("/login")} className="text-xs text-[color:var(--primary)] font-medium self-start mb-6">
          ← Back to sign-in
        </button>
        <h1 className="text-2xl font-semibold">Reset password</h1>
        <p className="text-sm text-[color:var(--on-surface-variant)] mt-1">
          Enter the email you use to sign in. We'll send a link to reset.
        </p>

        {sent ? (
          <div className="mt-8 rounded-xl bg-green-50 text-green-800 text-sm p-4">
            <p className="font-medium">Check your inbox</p>
            <p className="mt-1">
              If <b>{email}</b> matches an active account, a reset link is on its way. The link expires in 60 minutes.
            </p>
            <button
              onClick={() => router.push("/login")}
              className="mt-4 h-10 w-full rounded-full text-sm font-semibold"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              Back to sign-in
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              required
            />
            {err && <p className="text-sm text-red-700">{err}</p>}
            <button
              disabled={busy || !email.trim()}
              className="h-12 rounded-full font-semibold text-sm disabled:opacity-60"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}
      </div>
    </PhoneShell>
  );
}

function mapErr(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong.";
  if (e instanceof TypeError) return "Can't reach the server.";
  return e instanceof Error ? e.message : "Something went wrong.";
}
