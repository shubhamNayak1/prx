"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhoneShell } from "@/components/PhoneShell";
import { ApiError, authApi } from "@/lib/api";
import { auth } from "@/lib/auth";

type Step = "phone" | "otp" | "pin" | "set-pin";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [pin, setPin] = useState("");
  const [setupToken, setSetupToken] = useState<string | null>(null);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phoneValid = /^\d{10}$/.test(phone);

  async function sendOtp() {
    if (!phoneValid) return;
    setBusy(true); setError(null);
    try {
      const res = await authApi.requestOtp("+91" + phone, "LOGIN");
      setDevHint(res.devCode ? `Dev OTP: ${res.devCode}` : null);
      setStep("otp");
    } catch (e: any) {
      setError(messageFor(e));
    } finally { setBusy(false); }
  }

  async function verifyOtp() {
    if (otp.length !== 6) return;
    setBusy(true); setError(null);
    try {
      const res = await authApi.verifyOtp("+91" + phone, otp, "LOGIN");
      setSetupToken(res.setupToken);
      if (!res.exists) {
        setError("No account for this number. Ask your admin to add you.");
        setStep("phone");
        return;
      }
      setStep(res.hasPin ? "pin" : "set-pin");
    } catch (e: any) {
      setError(messageFor(e));
    } finally { setBusy(false); }
  }

  async function submitPin() {
    if (pin.length !== 4) return;
    setBusy(true); setError(null);
    try {
      const res = step === "pin"
        ? await authApi.pinLogin("+91" + phone, pin)
        : await authApi.setPin(setupToken!, pin);
      auth.set(res.token, {
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        role: res.user.role as any,
        companyId: res.user.companyId,
      });
      router.replace("/home");
    } catch (e: any) {
      setError(messageFor(e));
    } finally { setBusy(false); }
  }

  return (
    <PhoneShell>
      <div className="h-full flex flex-col">
        {/* hero */}
        <div className="pt-16 pb-10 px-6 bg-gradient-to-b from-[color:var(--primary-container)] to-[color:var(--bg)]">
          <div className="w-16 h-16 rounded-2xl bg-white shadow-lg flex items-center justify-center text-[color:var(--primary)] text-2xl font-bold">
            B
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-[color:var(--on-primary-container)]">
            Baserastech Field Pharma
          </h1>
          <p className="text-sm text-[color:var(--on-surface-variant)] mt-1">
            {step === "phone" && "Sign in with your WhatsApp number."}
            {step === "otp" && `Enter the 6-digit code sent to +91 ${phone}.`}
            {step === "pin" && "Enter your 4-digit PIN."}
            {step === "set-pin" && "Create a 4-digit PIN for your account."}
          </p>
        </div>

        {/* form */}
        <div className="flex-1 px-6 py-6 flex flex-col gap-5">
          {step === "phone" && (
            <PhoneStep
              phone={phone} setPhone={setPhone}
              onSubmit={sendOtp} busy={busy} valid={phoneValid}
            />
          )}
          {step === "otp" && (
            <OtpStep
              otp={otp} setOtp={setOtp}
              onBack={() => { setStep("phone"); setOtp(""); setError(null); }}
              onSubmit={verifyOtp} busy={busy}
              devHint={devHint}
            />
          )}
          {(step === "pin" || step === "set-pin") && (
            <PinStep
              pin={pin} setPin={setPin}
              label={step === "pin" ? "Your PIN" : "Create PIN"}
              action={step === "pin" ? "Sign in" : "Save & sign in"}
              onBack={() => { setStep("phone"); setPin(""); setOtp(""); setError(null); }}
              onSubmit={submitPin} busy={busy}
            />
          )}

          {error && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}

          <p className="mt-auto text-center text-xs text-[color:var(--on-surface-variant)]">
            Trouble signing in? Ask your admin to check your number in People.
          </p>
        </div>
      </div>
    </PhoneShell>
  );
}

function PhoneStep({
  phone, setPhone, onSubmit, busy, valid,
}: {
  phone: string; setPhone: (v: string) => void;
  onSubmit: () => void; busy: boolean; valid: boolean;
}) {
  return (
    <>
      <label className="text-sm font-medium">WhatsApp number</label>
      <div className="flex items-stretch gap-2">
        <div className="flex items-center px-3 bg-[color:var(--surface-variant)] rounded-lg text-sm font-medium text-[color:var(--on-surface-variant)]">
          +91
        </div>
        <input
          autoFocus
          inputMode="numeric"
          maxLength={10}
          placeholder="9876543210"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          className="flex-1 px-4 py-3 rounded-lg border border-[color:var(--surface-variant)] bg-white text-base tracking-wider focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
        />
      </div>
      <PrimaryButton onClick={onSubmit} disabled={!valid || busy}>
        {busy ? "Sending OTP…" : "Send OTP"}
      </PrimaryButton>
    </>
  );
}

function OtpStep({
  otp, setOtp, onBack, onSubmit, busy, devHint,
}: {
  otp: string; setOtp: (v: string) => void;
  onBack: () => void; onSubmit: () => void; busy: boolean; devHint: string | null;
}) {
  return (
    <>
      <label className="text-sm font-medium">6-digit code</label>
      <input
        autoFocus
        inputMode="numeric"
        maxLength={6}
        placeholder="——————"
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="px-4 py-3 rounded-lg border border-[color:var(--surface-variant)] bg-white text-center text-2xl tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
      />
      {devHint && (
        <div className="text-xs text-[color:var(--on-surface-variant)] bg-[color:var(--surface-variant)] rounded-md px-2 py-1 text-center">
          {devHint}
        </div>
      )}
      <PrimaryButton onClick={onSubmit} disabled={otp.length !== 6 || busy}>
        {busy ? "Verifying…" : "Verify"}
      </PrimaryButton>
      <button onClick={onBack} className="text-sm text-[color:var(--primary)] hover:underline">
        Change number
      </button>
    </>
  );
}

function PinStep({
  pin, setPin, label, action, onBack, onSubmit, busy,
}: {
  pin: string; setPin: (v: string) => void;
  label: string; action: string;
  onBack: () => void; onSubmit: () => void; busy: boolean;
}) {
  return (
    <>
      <label className="text-sm font-medium">{label}</label>
      <input
        autoFocus
        inputMode="numeric"
        maxLength={4}
        type="password"
        placeholder="••••"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className="px-4 py-3 rounded-lg border border-[color:var(--surface-variant)] bg-white text-center text-2xl tracking-[0.75em] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
      />
      <PrimaryButton onClick={onSubmit} disabled={pin.length !== 4 || busy}>
        {busy ? "Signing in…" : action}
      </PrimaryButton>
      <button onClick={onBack} className="text-sm text-[color:var(--primary)] hover:underline">
        Start over
      </button>
    </>
  );
}

function PrimaryButton({
  onClick, disabled, children,
}: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full py-3 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {children}
    </button>
  );
}

function messageFor(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return "Can't reach server at localhost:4000. Is the backend running?";
    if (e.body?.error === "OTP_INVALID") return "Wrong code. Try again.";
    if (e.body?.error === "PIN_INVALID") return "Wrong PIN.";
    return (e.body?.message as string) || e.message || `Error (${e.status})`;
  }
  if (e instanceof TypeError) return "Can't reach server. Is the backend running on port 4000?";
  return e instanceof Error ? e.message : "Something went wrong.";
}
