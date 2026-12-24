"use client";

import { api } from "./api";

export type WorkTypeI = "INDP" | "JOINT" | "MEETING";
export type WorkTypeII = "LOCAL" | "EX" | "OS";

export type DcrDay = {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD at UTC midnight
  workTypeI?: WorkTypeI | null;
  workTypeII?: WorkTypeII | null;
  placeOfWork?: string | null;
  baseTownOnOs?: string | null;
  routeNoInSvl?: string | null;
  kmTravelled?: number | null;
  dfrNo?: number | null;
  createdAt: string;
  updatedAt: string;
};

export type DcrDayInput = {
  date: string; // YYYY-MM-DD
  workTypeI?: WorkTypeI | null;
  workTypeII?: WorkTypeII | null;
  placeOfWork?: string | null;
  baseTownOnOs?: string | null;
  routeNoInSvl?: string | null;
  kmTravelled?: number | null;
  dfrNo?: number | null;
};

export const WORK_TYPE_I_LABEL: Record<WorkTypeI, string> = {
  INDP: "Independent",
  JOINT: "Joint work",
  MEETING: "Meeting",
};

export const WORK_TYPE_II_LABEL: Record<WorkTypeII, string> = {
  LOCAL: "Local",
  EX: "Ex-station",
  OS: "Outstation",
};

export const dcrApi = {
  list: (opts?: { from?: string; to?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.userId) qs.set("userId", opts.userId);
    const s = qs.toString();
    return api.get<{ days: DcrDay[] }>(`/api/dcr-days${s ? `?${s}` : ""}`);
  },
  upsert: (input: DcrDayInput) =>
    api.put<{ day: DcrDay }>("/api/dcr-days", input),
};

export function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Build a signed XLSX download URL (the backend auths via Bearer; we fetch
// as a Blob so we can hand it to Web Share).
export async function downloadDcrXlsx(from: string, to: string): Promise<Blob> {
  const url = `/api/reports/dcr.xlsx?from=${from}&to=${to}`;
  const token =
    typeof window !== "undefined" ? window.localStorage.getItem("bfp.token") : null;
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
  const res = await fetch(`${apiBase}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error(`DCR export failed (${res.status})`);
  return await res.blob();
}
