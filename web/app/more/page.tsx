"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";
import * as outbox from "@/lib/outbox";
import { navForRole, roleLabel } from "@/lib/nav";
import { api } from "@/lib/api";

const APP_VERSION = "0.8"; // Wave 9 — role guards + More

export default function MorePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    setUser(u);
    // If we don't have the human-readable company name cached yet, fetch it
    // once and update the stored auth user. Older sessions registered before
    // Wave 37 only stored companyId.
    if (!u.companyName) {
      api.get<{ user: AuthUser & { companyName?: string | null } }>("/api/auth/me")
        .then(({ user: fresh }) => {
          if (!fresh?.companyName) return;
          const next = { ...u, companyName: fresh.companyName };
          const token = auth.getToken();
          if (token) auth.set(token, next);
          setUser(next);
        })
        .catch(() => { /* non-fatal */ });
    }
  }, [router]);

  if (!user) return null;

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  return (
    <PhoneShell
      topBar={<TopBar title="More" subtitle={roleLabel(user.role)} />}
      bottomNav={<BottomNav items={navForRole(user.role)} />}
    >
      <div className="p-4 flex flex-col gap-4 pb-20">
        <section className="rounded-2xl bg-[color:var(--surface)] p-5 shadow-sm flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-bold text-xl">
            {initials || "?"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold truncate">{user.name}</p>
            <p className="text-xs text-[color:var(--on-surface-variant)] truncate">{user.email}</p>
            <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-[color:var(--primary)] bg-[color:var(--primary-container)] px-2 py-0.5 rounded-full mt-1">
              {roleLabel(user.role)}
            </span>
          </div>
        </section>

        <section className="rounded-2xl bg-[color:var(--surface)] p-4 shadow-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--on-surface-variant)] mb-2">
            Account
          </h3>
          <dl className="text-sm divide-y divide-[color:var(--surface-variant)]">
            <Row k="Name" v={user.name} />
            <Row k="Email" v={user.email} />
            <Row k="Role" v={roleLabel(user.role)} />
            {user.companyName && <Row k="Company" v={user.companyName} />}
          </dl>
          <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-3">
            {user.role === "ADMIN"
              ? "Your profile. Manage your team from the People screen."
              : "To change any of these, ask your admin."}
          </p>
        </section>

        <section className="rounded-2xl bg-[color:var(--surface)] shadow-sm">
          <ul className="divide-y divide-[color:var(--surface-variant)]">
            {user.role === "ADMIN" && (
              <>
                <li>
                  <button
                    onClick={() => router.push("/admin/audit")}
                    className="w-full text-left px-4 py-3"
                  >
                    <p className="text-sm font-medium">Audit log</p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                      Who did what · filter by user, action or entity
                    </p>
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => router.push("/admin/logs")}
                    className="w-full text-left px-4 py-3"
                  >
                    <p className="text-sm font-medium">Server logs</p>
                    <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                      Errors + slow queries from the API
                    </p>
                  </button>
                </li>
              </>
            )}
            <li>
              <button
                onClick={() => router.push("/products")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Products</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  {user.role === "ADMIN"
                    ? "Catalog · SKU, MRP, composition, detailing aids"
                    : "Catalog you can detail during a call"}
                </p>
              </button>
            </li>
            <li>
              <button
                onClick={() => router.push("/beat-plan")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Beat plan</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  {user.role === "FIELD_PERSON"
                    ? "Monthly doctor-visit plan · target vs achievement"
                    : "Your team's monthly beats · approve submissions"}
                </p>
              </button>
            </li>
            <li>
              <button
                onClick={() => router.push("/orders")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Orders</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  {user.role === "FIELD_PERSON"
                    ? "Place chemist / stockist orders · track approvals"
                    : "Team orders · approve, reject, mark delivered"}
                </p>
              </button>
            </li>
            {user.role === "ADMIN" && (
              <li>
                <button
                  onClick={() => router.push("/secondary-sales")}
                  className="w-full text-left px-4 py-3"
                >
                  <p className="text-sm font-medium">Secondary sales</p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                    Upload stockist sell-through CSVs · monthly breakdown
                  </p>
                </button>
              </li>
            )}
            {user.role === "ADMIN" && (
              <li>
                <button
                  onClick={() => router.push("/targets")}
                  className="w-full text-left px-4 py-3"
                >
                  <p className="text-sm font-medium">Monthly targets</p>
                  <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                    Set per-rep visit targets · attainment on home
                  </p>
                </button>
              </li>
            )}
            <li>
              <button
                onClick={() => router.push("/rcpa")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">RCPA audits</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  {user.role === "FIELD_PERSON"
                    ? "Chemist prescription audits you've filed"
                    : "What your team is hearing at the chemist counter"}
                </p>
              </button>
            </li>
            <li>
              <button
                onClick={() => router.push("/change-password")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Change password</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  For password accounts; Google sign-in uses Google's own flow
                </p>
              </button>
            </li>
            <li>
              <button
                onClick={() => router.push("/legal/terms")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Terms of Service</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  How we agree to run the Service
                </p>
              </button>
            </li>
            <li>
              <button
                onClick={() => router.push("/legal/privacy")}
                className="w-full text-left px-4 py-3"
              >
                <p className="text-sm font-medium">Privacy Policy</p>
                <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">
                  What data we hold and how we handle it
                </p>
              </button>
            </li>
            <LinkRow
              label="Help & support"
              sub={user.role === "ADMIN"
                ? "support@baserastech.com"
                : "Ask your admin for help"}
            />
            <LinkRow label="About" sub={`Baserastech Field Pharma · v${APP_VERSION}`} />
          </ul>
        </section>

        <button
          onClick={() => { outbox.clear(); auth.clear(); router.replace("/login"); }}
          className="w-full rounded-2xl bg-red-50 text-red-700 font-semibold py-3 shadow-sm"
        >
          Sign out
        </button>
      </div>
    </PhoneShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="text-[color:var(--on-surface-variant)]">{k}</dt>
      <dd className="font-medium text-right truncate max-w-[60%]">{v}</dd>
    </div>
  );
}

function LinkRow({ label, sub }: { label: string; sub: string }) {
  return (
    <li className="px-4 py-3">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-[11px] text-[color:var(--on-surface-variant)] mt-0.5">{sub}</p>
    </li>
  );
}
