"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ companyName: string; adminEmail: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!agreed) { setErr("Please accept the Terms and Privacy Policy to continue."); return; }
    setBusy(true); setErr(null);
    try {
      const res = await authApi.registerCompany({
        companyName: companyName.trim(),
        adminName: adminName.trim(),
        adminEmail: adminEmail.trim().toLowerCase(),
      });
      setDone({ companyName: res.company.name, adminEmail: res.admin.email });
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <PhoneShell>
        <div className="h-full flex flex-col">
          <div className="pt-20 pb-10 px-6 bg-gradient-to-b from-[color:var(--primary-container)] to-[color:var(--bg)]">
            <div className="w-16 h-16 rounded-2xl bg-white shadow-lg flex items-center justify-center text-[color:var(--primary)] text-2xl font-bold">
              B
            </div>
            <h1 className="mt-5 text-2xl font-semibold text-[color:var(--on-primary-container)]">
              Welcome to Baserastech Field Pharma
            </h1>
          </div>
          <div className="flex-1 px-6 py-8 flex flex-col gap-5">
            <div className="rounded-2xl bg-[color:var(--surface)] shadow-sm p-5">
              <p className="text-sm text-[color:var(--on-surface-variant)]">
                <span className="font-semibold text-[color:var(--on-surface)]">{done.companyName}</span> is registered.
              </p>
              <p className="text-sm text-[color:var(--on-surface-variant)] mt-3">
                We've sent a verification link to <span className="font-medium text-[color:var(--on-surface)]">{done.adminEmail}</span>.
                Click it within 24 hours — then sign in with Google using that email, or set a password via "Forgot password".
              </p>
              <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-3">
                Not seeing it? Check spam, or use "Resend verification email" on the sign-in screen.
              </p>
            </div>
            <button
              onClick={() => router.push("/login")}
              className="w-full rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium py-3"
            >
              Go to sign-in
            </button>
          </div>
        </div>
      </PhoneShell>
    );
  }

  return (
    <PhoneShell>
      <div className="h-full flex flex-col">
        <div className="pt-16 pb-8 px-6 bg-gradient-to-b from-[color:var(--primary-container)] to-[color:var(--bg)]">
          <div className="w-14 h-14 rounded-2xl bg-white shadow-lg flex items-center justify-center text-[color:var(--primary)] text-xl font-bold">
            B
          </div>
          <h1 className="mt-4 text-xl font-semibold text-[color:var(--on-primary-container)]">
            Register your company
          </h1>
          <p className="text-sm text-[color:var(--on-surface-variant)] mt-1">
            Sign up as the admin. Your team joins once you're in.
          </p>
        </div>

        <form onSubmit={submit} className="flex-1 px-6 py-6 flex flex-col gap-4">
          <Field label="Company name" required>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Pharma Pvt Ltd"
              required minLength={2} maxLength={120}
              className="w-full rounded-xl bg-[color:var(--surface)] border border-[color:var(--outline)] px-3 py-2 text-sm"
            />
          </Field>

          <Field label="Your name" required>
            <input
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Priya Shah"
              required maxLength={80}
              className="w-full rounded-xl bg-[color:var(--surface)] border border-[color:var(--outline)] px-3 py-2 text-sm"
            />
          </Field>

          <Field
            label="Admin Google email"
            required
            hint="You'll sign in with this Google account."
          >
            <input
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="priya@acmepharma.com"
              required
              className="w-full rounded-xl bg-[color:var(--surface)] border border-[color:var(--outline)] px-3 py-2 text-sm"
            />
          </Field>

          <label className="flex items-start gap-2 text-xs text-[color:var(--on-surface-variant)] select-none">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I have read and agree to the{" "}
              <Link href="/legal/terms" target="_blank" className="text-[color:var(--primary)] underline">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/legal/privacy" target="_blank" className="text-[color:var(--primary)] underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {err && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{err}</p>
          )}

          <button
            type="submit"
            disabled={busy || !agreed}
            className="mt-2 w-full rounded-full bg-[color:var(--primary)] text-[color:var(--on-primary)] font-medium py-3 disabled:opacity-60"
          >
            {busy ? "Registering…" : "Register company"}
          </button>

          <p className="text-center text-xs text-[color:var(--on-surface-variant)] mt-3">
            Already registered?{" "}
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="text-[color:var(--primary)] font-medium"
            >
              Sign in
            </button>
          </p>
        </form>
      </div>
    </PhoneShell>
  );
}

function Field({ label, required, hint, children }: {
  label: string; required?: boolean; hint?: string; children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-[color:var(--on-surface)]">
        {label}{required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && <span className="text-[11px] text-[color:var(--on-surface-variant)]">{hint}</span>}
    </label>
  );
}

function messageFor(e: unknown): string {
  if (e instanceof ApiError) {
    const body = e.body as { error?: string; message?: string } | null;
    if (body?.error === "EMAIL_ALREADY_REGISTERED") return body.message || "This email is already attached to another company.";
    if (body?.error === "Invalid input") return "Check the form — one of the fields isn't valid.";
    return body?.message || e.message || `Error (${e.status})`;
  }
  if (e instanceof TypeError) return "Can't reach server. Is the backend running on port 4000?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
