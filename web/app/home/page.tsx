"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavItem } from "@/components/BottomNav";
import { auth, AuthUser } from "@/lib/auth";

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) router.replace("/login");
    else setUser(u);
  }, [router]);

  if (!user) return null;

  const role = user.role;
  const firstName = user.name.split(" ")[0] || user.name;
  const greeting = pickGreeting();

  const nav = navForRole(role);

  return (
    <PhoneShell
      topBar={
        <TopBar
          title={firstName}
          subtitle={roleLabel(role)}
          trailing={
            <button
              onClick={() => { auth.clear(); router.replace("/login"); }}
              className="text-xs text-[color:var(--primary)] font-medium"
            >
              Sign out
            </button>
          }
        />
      }
      bottomNav={<BottomNav items={nav} />}
    >
      <div className="p-4 flex flex-col gap-4">
        <section className="rounded-2xl bg-[color:var(--surface)] p-5 shadow-sm">
          <p className="text-sm text-[color:var(--on-surface-variant)]">{greeting}</p>
          <h2 className="text-2xl font-bold mt-1">Welcome back</h2>
          <p className="text-sm text-[color:var(--on-surface-variant)] mt-3">
            This is the web version of the app. The real screens arrive one by
            one — Clients, Visits, Tour plan, DCR, Approvals, Reports. Everything
            you build here will port straight back to Android.
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3">
          {quickActionsForRole(role).map((a) => (
            <button
              key={a.label}
              onClick={() => a.href && router.push(a.href)}
              disabled={!a.href}
              className="aspect-square rounded-2xl bg-[color:var(--surface)] shadow-sm flex flex-col items-center justify-center gap-2 text-sm disabled:opacity-60"
            >
              <span className="w-10 h-10 rounded-xl bg-[color:var(--primary-container)] text-[color:var(--on-primary-container)] flex items-center justify-center font-semibold">
                {a.initial}
              </span>
              <span className="text-[color:var(--on-surface)]">{a.label}</span>
              {!a.href && (
                <span className="text-[10px] text-[color:var(--on-surface-variant)]">soon</span>
              )}
            </button>
          ))}
        </section>

        <section className="rounded-2xl bg-[color:var(--surface)] p-5 shadow-sm">
          <h3 className="text-sm font-semibold">Signed in as</h3>
          <dl className="mt-2 text-sm space-y-1">
            <Row k="Name" v={user.name} />
            <Row k="Email" v={user.email} />
            <Row k="Role" v={roleLabel(role)} />
            {user.companyId && <Row k="Company" v={user.companyId} />}
          </dl>
        </section>
      </div>
    </PhoneShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-[color:var(--on-surface-variant)]">{k}</dt>
      <dd className="font-medium truncate">{v}</dd>
    </div>
  );
}

function pickGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function roleLabel(r: AuthUser["role"]) {
  return {
    ADMIN: "Admin",
    SENIOR_MANAGER: "Senior Manager",
    REGIONAL_MANAGER: "Regional Manager",
    FIELD_PERSON: "Field Person",
  }[r] ?? r;
}

function navForRole(role: AuthUser["role"]): NavItem[] {
  if (role === "FIELD_PERSON") {
    return [
      { href: "/home", label: "Home", icon: <Dot /> },
      { href: "/clients", label: "Clients", icon: <Dot /> },
      { href: "/visits", label: "Visits", icon: <Dot /> },
      { href: "/dcr", label: "DCR", icon: <Dot /> },
    ];
  }
  if (role === "ADMIN") {
    return [
      { href: "/home", label: "Home", icon: <Dot /> },
      { href: "/people", label: "People", icon: <Dot /> },
      { href: "/approvals", label: "Approvals", icon: <Dot /> },
      { href: "/team", label: "Team", icon: <Dot /> },
    ];
  }
  // SM / RM
  return [
    { href: "/home", label: "Home", icon: <Dot /> },
    { href: "/approvals", label: "Approvals", icon: <Dot /> },
    { href: "/team", label: "Team", icon: <Dot /> },
    { href: "/clients", label: "Clients", icon: <Dot /> },
  ];
}

function Dot() {
  return <span className="inline-block w-2 h-2 rounded-full bg-current" />;
}

type QuickAction = { label: string; initial: string; href?: string };

function quickActionsForRole(role: AuthUser["role"]): QuickAction[] {
  if (role === "FIELD_PERSON") {
    return [
      { label: "Punch in", initial: "P", href: "/attendance" },
      { label: "Start visit", initial: "V", href: "/visits/new" },
      { label: "Clients", initial: "C", href: "/clients" },
      { label: "Today's DCR", initial: "D", href: "/dcr" },
      { label: "My expenses", initial: "₹", href: "/expenses" },
      { label: "Tour plan", initial: "T", href: "/plan" },
      { label: "Samples", initial: "S", href: "/samples" },
      { label: "Joint work", initial: "J", href: "/joint-work" },
    ];
  }
  if (role === "ADMIN") {
    return [
      { label: "People", initial: "P", href: "/people" },
      { label: "Approvals", initial: "A", href: "/approvals" },
      { label: "Team", initial: "T", href: "/team" },
      { label: "Reports", initial: "R", href: "/reports" },
      { label: "Settings", initial: "S", href: "/settings" },
      { label: "Samples", initial: "x", href: "/samples" },
    ];
  }
  // SM / RM
  return [
    { label: "Approvals", initial: "A", href: "/approvals" },
    { label: "Team", initial: "T", href: "/team" },
    { label: "Reports", initial: "R", href: "/reports" },
    { label: "Samples", initial: "x", href: "/samples" },
  ];
}
