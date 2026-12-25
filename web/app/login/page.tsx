"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";
import { auth } from "@/lib/auth";
import { loadGoogleId } from "@/lib/google";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

export default function LoginPage() {
  const router = useRouter();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"google" | "password">("google");
  const [pwEmail, setPwEmail] = useState("");
  const [pw, setPw] = useState("");
  const [needsVerify, setNeedsVerify] = useState<string | null>(null);
  const [resendDone, setResendDone] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) {
      setError("NEXT_PUBLIC_GOOGLE_CLIENT_ID is missing. Add it to web/.env.local.");
      return;
    }
    let cancelled = false;

    loadGoogleId()
      .then((id) => {
        if (cancelled) return;
        id.initialize({
          client_id: CLIENT_ID,
          callback: async ({ credential }) => {
            if (!credential) return;
            setBusy(true); setError(null);
            try {
              const res = await authApi.google(credential);
              auth.set(res.token, {
                id: res.user.id,
                name: res.user.name,
                email: res.user.email,
                role: res.user.role as never,
                companyId: res.user.companyId,
                companyName: res.user.companyName ?? null,
              });
              router.replace("/home");
            } catch (e) {
              setError(messageFor(e));
            } finally {
              setBusy(false);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        if (buttonRef.current) {
          id.renderButton(buttonRef.current, {
            type: "standard",
            theme: "filled_blue",
            size: "large",
            text: "signin_with",
            shape: "pill",
            width: 280,
          });
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Couldn't load Google Sign-In.");
      });

    return () => { cancelled = true; };
  }, [router]);

  return (
    <PhoneShell>
      <div className="h-full flex flex-col">
        <div className="pt-20 pb-12 px-6 bg-gradient-to-b from-[color:var(--primary-container)] to-[color:var(--bg)]">
          <div className="w-16 h-16 rounded-2xl bg-white shadow-lg flex items-center justify-center text-[color:var(--primary)] text-2xl font-bold">
            B
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-[color:var(--on-primary-container)]">
            Baserastech Field Pharma
          </h1>
          <p className="text-sm text-[color:var(--on-surface-variant)] mt-1">
            Sign in with your work Google account.
          </p>
        </div>

        <div className="flex-1 px-6 py-8 flex flex-col items-center gap-5">
          <div ref={buttonRef} className={`min-h-[44px] ${mode === "google" ? "" : "hidden"}`} />

          {mode === "password" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!pwEmail.trim() || !pw) return;
                setBusy(true); setError(null); setNeedsVerify(null); setResendDone(false);
                try {
                  const res = await (await import("@/lib/api")).authApi.login(pwEmail.trim().toLowerCase(), pw);
                  auth.set(res.token, {
                    id: res.user.id, name: res.user.name, email: res.user.email,
                    role: res.user.role as never, companyId: res.user.companyId,
                    companyName: res.user.companyName ?? null,
                  });
                  router.replace("/home");
                } catch (e2) {
                  if (e2 instanceof ApiError) {
                    const b = e2.body as { error?: string; email?: string } | null;
                    if (b?.error === "VERIFY_EMAIL") {
                      setNeedsVerify(b.email || pwEmail.trim().toLowerCase());
                    } else { setError(messageFor(e2)); }
                  } else { setError(messageFor(e2)); }
                }
                finally { setBusy(false); }
              }}
              className="w-full flex flex-col gap-3"
            >
              <input
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="Email"
                value={pwEmail}
                onChange={(e) => setPwEmail(e.target.value)}
                className="input"
                required
              />
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                className="input"
                required
              />
              <button
                disabled={busy || !pwEmail.trim() || !pw}
                className="h-12 rounded-full font-semibold text-sm disabled:opacity-60"
                style={{ background: "var(--primary)", color: "var(--on-primary)" }}
              >
                {busy ? "Signing in…" : "Sign in"}
              </button>
              <button
                type="button"
                onClick={() => router.push("/forgot")}
                className="text-xs text-[color:var(--primary)] font-medium"
              >
                Forgot password?
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => { setError(null); setMode(mode === "google" ? "password" : "google"); }}
            className="text-xs text-[color:var(--on-surface-variant)] underline"
          >
            {mode === "google" ? "Use email + password instead" : "Use Google instead"}
          </button>

          {busy && mode === "google" && (
            <p className="text-sm text-[color:var(--on-surface-variant)]">Signing you in…</p>
          )}

          {error && (
            <div className="w-full rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}

          {needsVerify && (
            <div className="w-full rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-sm px-3 py-3 flex flex-col gap-2">
              <p>
                Verify <b>{needsVerify}</b> before signing in. Check your inbox for the verification link.
              </p>
              {resendDone ? (
                <p className="text-xs text-amber-800">New link sent — check your inbox again.</p>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await (await import("@/lib/api")).authApi.resendVerification(needsVerify);
                      setResendDone(true);
                    } catch { /* always 200 — ignore */ }
                    finally { setBusy(false); }
                  }}
                  className="text-xs font-semibold underline self-start"
                >
                  Resend verification email
                </button>
              )}
            </div>
          )}

          {mode === "google" && (
            <p className="text-center text-xs text-[color:var(--on-surface-variant)]">
              Access denied? Ask your admin to add your Google email in People.
            </p>
          )}

          <div className="mt-auto pt-4 border-t border-[color:var(--outline)] w-full space-y-2">
            <p className="text-center text-xs text-[color:var(--on-surface-variant)]">
              New to Field Pharma?{" "}
              <button
                type="button"
                onClick={() => router.push("/register")}
                className="text-[color:var(--primary)] font-medium"
              >
                Register your company
              </button>
            </p>
            <p className="text-center text-[10px] text-[color:var(--on-surface-variant)]">
              <button
                type="button"
                onClick={() => router.push("/legal/terms")}
                className="underline"
              >
                Terms
              </button>
              {" · "}
              <button
                type="button"
                onClick={() => router.push("/legal/privacy")}
                className="underline"
              >
                Privacy
              </button>
            </p>
          </div>
        </div>
      </div>
    </PhoneShell>
  );
}

function messageFor(e: unknown): string {
  if (e instanceof ApiError) {
    const body = e.body as { error?: string; message?: string } | null;
    if (body?.error === "NO_ACCOUNT_FOR_EMAIL") return body.message || "No account for this Google email.";
    if (body?.error === "GOOGLE_NOT_CONFIGURED") return "Server isn't set up for Google Sign-In yet.";
    if (body?.error === "INVALID_ID_TOKEN") return "Google token was rejected. Try again.";
    if (body?.error === "EMAIL_NOT_VERIFIED") return "Your Google email isn't verified.";
    if (e.status === 401) return "Wrong email or password.";
    return body?.message || e.message || `Error (${e.status})`;
  }
  if (e instanceof TypeError) return "Can't reach server. Is the backend running on port 4000?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
