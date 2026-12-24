import { api } from "./api";

export type ExpensePolicy = {
  id: string;
  companyId: string;
  grade: string;
  taRatePerKm: string; // Decimal serialized
  daFlatRate: string;
  updatedAt: string;
};

export type PolicyInput = {
  grade: string;
  taRatePerKm: number;
  daFlatRate: number;
};

export const policiesApi = {
  list: () => api.get<{ policies: ExpensePolicy[] }>("/api/expense-policies"),
  me: () => api.get<{ policy: ExpensePolicy | null }>("/api/expense-policies/me"),
  save: (input: PolicyInput) =>
    api.put<{ policy: ExpensePolicy }>("/api/expense-policies", input),
};
