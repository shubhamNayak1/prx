"use client";

import { api } from "./api";

export type ClientType = "DOCTOR" | "CHEMIST" | "STOCKIST" | "HOSPITAL";

export type ClientSegment = "CORE" | "SUPPORT" | "PROSPECT";
export type ClientGrade = "A" | "B" | "C";

export type Client = {
  id: string;
  companyId: string;
  name: string;
  type: ClientType;
  speciality?: string | null;
  address?: string | null;
  city?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  segment?: ClientSegment | null;
  grade?: ClientGrade | null;
  callFrequency?: number | null;
  createdById?: string | null;
  createdAt: string;
};

export type ClientInput = {
  name: string;
  type: ClientType;
  speciality?: string;
  address?: string;
  city?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  latitude?: number;
  longitude?: number;
  segment?: ClientSegment | null;
  grade?: ClientGrade | null;
  callFrequency?: number | null;
};

export const CLIENT_TYPES: ClientType[] = ["DOCTOR", "CHEMIST", "STOCKIST", "HOSPITAL"];

export const CLIENT_TYPE_LABEL: Record<ClientType, string> = {
  DOCTOR: "Doctor",
  CHEMIST: "Chemist",
  STOCKIST: "Stockist",
  HOSPITAL: "Hospital",
};

export const CLIENT_TYPE_SHORT: Record<ClientType, string> = {
  DOCTOR: "Dr",
  CHEMIST: "Ch",
  STOCKIST: "St",
  HOSPITAL: "Hp",
};

export const SEGMENTS: ClientSegment[] = ["CORE", "SUPPORT", "PROSPECT"];
export const GRADES: ClientGrade[] = ["A", "B", "C"];

export const SEGMENT_LABEL: Record<ClientSegment, string> = {
  CORE: "Core",
  SUPPORT: "Support",
  PROSPECT: "Prospect",
};

// Monthly call frequency implied by a grade when callFrequency is null.
// Must stay in sync with backend/src/routes/clients.ts.
const FREQ_BY_GRADE: Record<ClientGrade, number> = { A: 4, B: 2, C: 1 };

export function targetFrequency(c: Pick<Client, "grade" | "callFrequency">): number {
  if (c.callFrequency != null) return c.callFrequency;
  if (c.grade) return FREQ_BY_GRADE[c.grade] ?? 0;
  return 0;
}

export function canGradeClients(role: string): boolean {
  return role === "ADMIN" || role === "REGIONAL_MANAGER";
}

export const clientsApi = {
  list: (opts?: { q?: string; type?: ClientType; segment?: ClientSegment; grade?: ClientGrade }) => {
    const qs = new URLSearchParams();
    if (opts?.q) qs.set("q", opts.q);
    if (opts?.type) qs.set("type", opts.type);
    if (opts?.segment) qs.set("segment", opts.segment);
    if (opts?.grade) qs.set("grade", opts.grade);
    const s = qs.toString();
    return api.get<{ clients: Client[] }>(`/api/clients${s ? `?${s}` : ""}`);
  },
  get: (id: string) => api.get<{ client: Client }>(`/api/clients/${id}`),
  create: (input: ClientInput) =>
    api.post<{ client: Client }>("/api/clients", input),
  update: (id: string, input: Partial<ClientInput>) =>
    api.patch<{ client: Client }>(`/api/clients/${id}`, input),
};
