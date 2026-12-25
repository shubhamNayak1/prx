import type { AuthUser } from "./auth";
import type { NavItem } from "@/components/BottomNav";
import type { ReactNode } from "react";
import { createElement } from "react";

const dot = (): ReactNode =>
  createElement("span", { className: "inline-block w-2 h-2 rounded-full bg-current" });

export function navForRole(role: AuthUser["role"]): NavItem[] {
  if (role === "FIELD_PERSON") {
    return [
      { href: "/home", label: "Home", icon: dot() },
      { href: "/clients", label: "Clients", icon: dot() },
      { href: "/visits", label: "Visits", icon: dot() },
      { href: "/dcr", label: "DCR", icon: dot() },
      { href: "/more", label: "More", icon: dot() },
    ];
  }
  if (role === "ADMIN") {
    return [
      { href: "/home", label: "Home", icon: dot() },
      { href: "/people", label: "People", icon: dot() },
      { href: "/approvals", label: "Approvals", icon: dot() },
      { href: "/team", label: "Team", icon: dot() },
      { href: "/more", label: "More", icon: dot() },
    ];
  }
  return [
    { href: "/home", label: "Home", icon: dot() },
    { href: "/approvals", label: "Approvals", icon: dot() },
    { href: "/team", label: "Team", icon: dot() },
    { href: "/clients", label: "Clients", icon: dot() },
    { href: "/more", label: "More", icon: dot() },
  ];
}

export function roleLabel(role: AuthUser["role"]): string {
  return (
    { ADMIN: "Admin", SENIOR_MANAGER: "Senior Manager", REGIONAL_MANAGER: "Regional Manager", FIELD_PERSON: "Field Person" } as const
  )[role];
}

/** Returns true if the signed-in role is permitted to view the page. */
export function allowed(role: AuthUser["role"], allow: ReadonlyArray<AuthUser["role"]>): boolean {
  return allow.includes(role);
}
