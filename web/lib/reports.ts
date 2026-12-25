import { api } from "./api";

export type RoleSummaryKpis = {
  totalUsers: number;
  totalReps: number;
  activeToday: number;
  callsToday: number;
  callsPlannedToday: number;
  monthVisits: number;
  monthPlanned: number;
  attainmentPct: number;
  pendingTourPlans: number;
  pendingExpensesCount: number;
  pendingExpensesAmount: number;
  monthSpendInr: number;
  pendingClients: number;
  billableUsers: number;
};

export type TeamEntryStatus = "ActiveToday" | "NotPunched" | "OffField" | "Flagged";

export type TeamEntry = {
  id: string;
  name: string;
  role: "ADMIN" | "SENIOR_MANAGER" | "REGIONAL_MANAGER" | "FIELD_PERSON";
  grade: string | null;
  activeToday: number;
  totalReps: number;
  callsToday: number;
  callsPlanned: number;
  monthVisits: number;
  monthPlanned: number;
  attainmentPct: number;
  status: TeamEntryStatus;
};

export type RoleSummary = {
  role: TeamEntry["role"];
  kpis: RoleSummaryKpis;
  team: TeamEntry[];
};

export type VisitsTrendPoint = { date: string; count: number };

export type Coverage = {
  byGrade: {
    A: { total: number; covered: number };
    B: { total: number; covered: number };
    C: { total: number; covered: number };
    UNGRADED: { total: number; covered: number };
  };
  bySegment: {
    CORE: number;
    SUPPORT: number;
    PROSPECT: number;
    UNSEGMENTED: number;
  };
  totalClients: number;
};

export const reportsApi = {
  roleSummary: () => api.get<RoleSummary>("/api/dashboard/role-summary"),
  visitsTrend: () => api.get<{ trend: VisitsTrendPoint[] }>("/api/dashboard/visits-trend"),
  coverage: () => api.get<Coverage>("/api/dashboard/coverage"),
};
