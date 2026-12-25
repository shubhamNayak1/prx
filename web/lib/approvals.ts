"use client";

import { api } from "./api";
import { QueueResult, postOrQueue } from "./outbox";
import { ClientType } from "./clients";

/* ---------- tour plans ---------- */

export type TourPlanStatus = "PLANNED" | "APPROVED" | "REJECTED" | "COMPLETED";

export type TourPlanEntry = {
  id: string;
  tourPlanId: string;
  clientId?: string | null;
  area?: string | null;
  notes?: string | null;
  client?: { id: string; name: string; type: ClientType } | null;
};

export type TourPlan = {
  id: string;
  userId: string;
  date: string;
  status: TourPlanStatus;
  approvedBy?: string | null;
  notes?: string | null;
  createdAt: string;
  user?: { id: string; name: string; employeeCode?: string | null };
  entries: TourPlanEntry[];
};

export type TourPlanEntryInput = {
  clientId?: string;
  area?: string;
  notes?: string;
};

export type TourPlanInput = {
  userId?: string;
  date: string;
  notes?: string;
  entries: TourPlanEntryInput[];
};

export const TOUR_PLAN_STATUS_LABEL: Record<TourPlanStatus, string> = {
  PLANNED: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  COMPLETED: "Completed",
};

export const tourPlansApi = {
  list: (opts?: { from?: string; to?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.userId) qs.set("userId", opts.userId);
    const s = qs.toString();
    return api.get<{ plans: TourPlan[] }>(`/api/tour-plans${s ? `?${s}` : ""}`);
  },
  create: (input: TourPlanInput) =>
    api.post<{ plan: TourPlan }>("/api/tour-plans", input),
  review: (id: string, status: "APPROVED" | "REJECTED") =>
    api.patch<{ plan: TourPlan }>(`/api/tour-plans/${id}/review`, { status }),
};

/* ---------- expenses ---------- */

export type ExpenseType = "TA" | "DA" | "ACTUAL";
export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED";

export type Expense = {
  id: string;
  userId: string;
  date: string;
  type: ExpenseType;
  category?: string | null;
  amount: string; // Decimal serialized
  fromLocation?: string | null;
  toLocation?: string | null;
  distanceKm?: number | null;
  modeOfTravel?: string | null;
  billPhoto?: string | null;
  status: ExpenseStatus;
  approvedBy?: string | null;
  remarks?: string | null;
  createdAt: string;
  user?: { id: string; name: string; employeeCode?: string | null };
};

export const EXPENSE_TYPE_LABEL: Record<ExpenseType, string> = {
  TA: "Travel allowance",
  DA: "Daily allowance",
  ACTUAL: "Actual expense",
};

export type ExpenseInput = {
  date: string; // YYYY-MM-DD
  type: ExpenseType;
  category?: string;
  amount: number;
  fromLocation?: string;
  toLocation?: string;
  distanceKm?: number;
  modeOfTravel?: string;
  billPhoto?: string;
  remarks?: string;
  actionLat?: number;
  actionLng?: number;
};

export const expensesApi = {
  list: (opts?: { from?: string; to?: string; status?: ExpenseStatus; userId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.status) qs.set("status", opts.status);
    if (opts?.userId) qs.set("userId", opts.userId);
    const s = qs.toString();
    return api.get<{ expenses: Expense[] }>(`/api/expenses${s ? `?${s}` : ""}`);
  },
  create: (input: ExpenseInput): Promise<QueueResult<{ expense: Expense }>> =>
    postOrQueue("expense.create", "/api/expenses", input),
  review: (id: string, status: "APPROVED" | "REJECTED", remarks?: string) =>
    api.patch<{ expense: Expense }>(`/api/expenses/${id}/review`, { status, remarks }),
};

export const EXPENSE_STATUS_LABEL: Record<ExpenseStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/* ---------- joint-work review ---------- */

export type JointPendingVisit = {
  id: string;
  userId: string;
  clientId: string;
  checkInAt: string;
  checkOutAt?: string | null;
  isJointWork: boolean;
  jointWithUserId?: string | null;
  notes?: string | null;
  client?: { id: string; name: string; type: ClientType };
  user?: { id: string; name: string; employeeCode?: string | null };
};

export const jointWorkApi = {
  pending: () => api.get<{ visits: JointPendingVisit[] }>("/api/visits/joint-pending"),
  review: (id: string, approved: boolean) =>
    api.patch<{ visit: JointPendingVisit }>(`/api/visits/${id}/joint-review`, { approved }),
};
