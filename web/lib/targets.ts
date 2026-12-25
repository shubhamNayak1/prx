"use client";

import { api } from "./api";

export type MonthlyTarget = {
  id: string;
  userId: string;
  month: string;
  visitTarget: number;
  user?: { id: string; name: string; role: string; employeeCode: string | null };
};

export type AttainmentRow = {
  userId: string;
  name: string;
  role: "ADMIN" | "SENIOR_MANAGER" | "REGIONAL_MANAGER" | "FIELD_PERSON";
  employeeCode: string | null;
  visitTarget: number;
  visitsActual: number;
  visitAttainmentPct: number;
  ordersInrPaise: number;
  ordersCount: number;
  secondaryInrPaise: number;
  rcpaCount: number;
};

export type AttainmentSummary = {
  totalTarget: number;
  totalActual: number;
  attainmentPct: number;
  totalOrdersInrPaise: number;
  totalSecondaryInrPaise: number;
  totalRcpa: number;
};

export type AttainmentReport = {
  month: string;
  rows: AttainmentRow[];
  summary: AttainmentSummary;
};

export const targetsApi = {
  list: (month: string) =>
    api.get<{ month: string; targets: MonthlyTarget[] }>(`/api/targets?month=${encodeURIComponent(month)}`),
  save: (month: string, items: Array<{ userId: string; visitTarget: number }>) =>
    api.post<{ month: string; saved: number }>("/api/targets", { month, items }),
  attainment: (month: string) =>
    api.get<AttainmentReport>(`/api/targets/attainment?month=${encodeURIComponent(month)}`),
};

export function currentMonthIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-01`;
}

export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
