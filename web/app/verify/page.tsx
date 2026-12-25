"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";

type State = "verifying" | "ok" | "bad" | "expired";

function VerifyInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const userId = params.get("uid") || "";
  const [state, setState] = useState<State>("verifying");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!token || !userId) { setState("bad"); return; }
    authApi.verifyEmail(userId, token)
      .then(() => setState("ok"))
      .catch((e) => {
        if (e instanceof ApiError) {
          const b = e.body as { error?: string } | null;
          if (b?.error === "TOKEN_EXPIRED_OR_USED") { setState("expired"); return; }
        }
        setState("bad");
      });
  }, [token, userId]);

  return (
    <PhoneShell>
      <div className="h-full flex flex-col items-center justify-center px-6 text-center">
        {state === "verifying" && (
          <>
            <div className="w-10 h-10 rounded-full border-2 border-[color:var(--primary)] border-t-transparent animate-spin mb-4" />
            <p className="text-sm text-[color:var(--on-surface-variant)]">Verifying your email…</p>
          </>
        )}
        {state === "ok" && (
          <>
            <div className="w-14 h-14 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-2xl mb-3">✓</div>
            <h1 className="text-xl font-semibold">Email verified</h1>
            <p className="text-sm text-[color:var(--on-surface-variant)] mt-2 max-w-xs">
              You're all set. Sign in with Google using this email, or use "Forgot password" to set a typed password.
            </p>
            <button
              onClick={() => router.push("/login")}
              className="mt-6 h-12 w-full max-w-xs rounded-full font-semibold text-sm"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              Go to sign-in
            </button>
          </>
        )}
        {(state === "bad" || state === "expired") && (
          <>
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-2xl mb-3">!</div>
            <h1 className="text-xl font-semibold">
              {state === "expired" ? "Link expired" : "Link not valid"}
            </h1>
            <p className="text-sm text-[color:var(--on-surface-variant)] mt-2 max-w-xs">
              Request a new verification email from the sign-in screen.
            </p>
            <button
              onClick={() => router.push("/login")}
              className="mt-6 h-12 w-full max-w-xs rounded-full font-semibold text-sm"
              style={{ background: "var(--primary)", color: "var(--on-primary)" }}
            >
              Go to sign-in
            </button>
          </>
        )}
      </div>
    </PhoneShell>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<PhoneShell><div className="p-6 text-sm">Loading…</div></PhoneShell>}>
      <VerifyInner />
    </Suspense>
  );
}
