import { api } from "./api";

export type LeaveType = "CASUAL" | "SICK" | "EARNED" | "COMP_OFF" | "LOP";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  CASUAL: "Casual",
  SICK: "Sick",
  EARNED: "Earned",
  COMP_OFF: "Comp-off",
  LOP: "LOP",
};

export const LEAVE_TYPE_SHORT: Record<LeaveType, string> = {
  CASUAL: "CL",
  SICK: "SL",
  EARNED: "EL",
  COMP_OFF: "CO",
  LOP: "LOP",
};

export const LEAVE_TYPES: LeaveType[] = ["CASUAL", "SICK", "EARNED", "COMP_OFF", "LOP"];

export type LeaveRequest = {
  id: string;
  userId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  totalDays: number;
  reason: string | null;
  status: LeaveStatus;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  user?: { id: string; name: string; role: string };
};

export type LeaveBalance = {
  type: LeaveType;
  quota: number;
  approved: number;
  pending: number;
  remaining: number;
};

export type Holiday = {
  id: string;
  date: string;
  name: string;
  isOptional: boolean;
};

export type Quota = { type: LeaveType; days: number };

export const leavesApi = {
  create: (input: {
    type: LeaveType; startDate: string; endDate: string;
    halfDay?: boolean; reason?: string;
  }) => api.post<{ leave: LeaveRequest }>("/api/leaves", input),
  mine: () => api.get<{ leaves: LeaveRequest[] }>("/api/leaves/mine"),
  pending: () => api.get<{ leaves: LeaveRequest[] }>("/api/leaves/pending"),
  decide: (id: string, action: "APPROVE" | "REJECT", note?: string) =>
    api.post<{ leave: LeaveRequest }>(`/api/leaves/${id}/decide`, { action, note }),
  cancel: (id: string) =>
    api.post<{ leave: LeaveRequest }>(`/api/leaves/${id}/cancel`, {}),
  balance: (year?: number, userId?: string) => {
    const qs = new URLSearchParams();
    if (year) qs.set("year", String(year));
    if (userId) qs.set("userId", userId);
    return api.get<{ year: number; userId: string; balances: LeaveBalance[] }>(
      `/api/leaves/balance?${qs.toString()}`,
    );
  },
};

export const holidaysApi = {
  list: (year?: number) =>
    api.get<{ holidays: Holiday[] }>(`/api/holidays${year ? `?year=${year}` : ""}`),
  create: (input: { date: string; name: string; isOptional?: boolean }) =>
    api.post<{ holiday: Holiday }>("/api/holidays", input),
  remove: (id: string) => api.del<void>(`/api/holidays/${id}`),
};

export const quotasApi = {
  list: (year?: number) =>
    api.get<{ year: number; quotas: Quota[] }>(
      `/api/leave-quotas${year ? `?year=${year}` : ""}`,
    ),
  upsert: (year: number, type: LeaveType, days: number) =>
    api.put<{ quota: unknown }>("/api/leave-quotas", { year, type, days }),
};
