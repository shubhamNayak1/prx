"use client";

import { api } from "./api";

export type ClientType = "DOCTOR" | "CHEMIST" | "STOCKIST" | "HOSPITAL";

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

export const clientsApi = {
  list: (opts?: { q?: string; type?: ClientType }) => {
    const qs = new URLSearchParams();
    if (opts?.q) qs.set("q", opts.q);
    if (opts?.type) qs.set("type", opts.type);
    const s = qs.toString();
    return api.get<{ clients: Client[] }>(`/api/clients${s ? `?${s}` : ""}`);
  },
  get: (id: string) => api.get<{ client: Client }>(`/api/clients/${id}`),
  create: (input: ClientInput) =>
    api.post<{ client: Client }>("/api/clients", input),
  update: (id: string, input: Partial<ClientInput>) =>
    api.patch<{ client: Client }>(`/api/clients/${id}`, input),
};
