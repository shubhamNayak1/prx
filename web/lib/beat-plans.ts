"use client";

import { api } from "./api";
import { ClientGrade, ClientSegment, ClientType } from "./clients";

export type BeatPlanStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

export type BeatPlanEntry = {
  id: string;
  clientId: string;
  plannedDates: string[]; // YYYY-MM-DD
  notes: string | null;
  client?: {
    id: string;
    name: string;
    type: ClientType;
    grade: ClientGrade | null;
    segment: ClientSegment | null;
  };
  target: number;
  actual: number;
};

export type BeatPlan = {
  id: string;
  userId: string;
  monthStart: string; // YYYY-MM-01
  status: BeatPlanStatus;
  approvedBy: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; employeeCode: string | null };
  entries: BeatPlanEntry[];
  totalTarget: number;
  totalActual: number;
  attainmentPct: number;
};

export type BeatPlanInput = {
  userId?: string;
  monthStart: string; // YYYY-MM-01
  notes?: string;
  entries: Array<{
    clientId: string;
    plannedDates: string[];
    notes?: string;
  }>;
};

export const beatPlansApi = {
  list: (opts?: { userId?: string; month?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.userId) qs.set("userId", opts.userId);
    if (opts?.month) qs.set("month", opts.month);
    const s = qs.toString();
    return api.get<{ plans: BeatPlan[] }>(`/api/beat-plans${s ? `?${s}` : ""}`);
  },
  upsert: (input: BeatPlanInput) =>
    api.post<{ plan: BeatPlan }>("/api/beat-plans", input),
  submit: (id: string) =>
    api.post<{ plan: BeatPlan }>(`/api/beat-plans/${id}/submit`, {}),
  review: (id: string, status: "APPROVED" | "REJECTED") =>
    api.patch<{ plan: BeatPlan }>(`/api/beat-plans/${id}/review`, { status }),
  del: (id: string) => api.del<void>(`/api/beat-plans/${id}`),
};

// First of the current calendar month as YYYY-MM-01 using local time, to
// match how the user thinks about "this month".
export function currentMonthIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-01`;
}

export function daysInMonth(monthIso: string): number {
  const [y, m] = monthIso.split("-").map(Number);
  // Date(year, month, 0) → last day of previous month.
  return new Date(y, m, 0).getDate();
}

export function monthLabel(monthIso: string): string {
  const [y, m] = monthIso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function statusLabel(s: BeatPlanStatus): string {
  return s === "DRAFT" ? "Draft"
    : s === "SUBMITTED" ? "Pending review"
    : s === "APPROVED" ? "Approved"
    : "Rejected";
}

export function statusColor(s: BeatPlanStatus): { bg: string; fg: string } {
  if (s === "APPROVED") return { bg: "#dcfce7", fg: "#15803d" };
  if (s === "REJECTED") return { bg: "#fee2e2", fg: "#b91c1c" };
  if (s === "SUBMITTED") return { bg: "#dbeafe", fg: "#1d4ed8" };
  return { bg: "#fef3c7", fg: "#92400e" };
}
