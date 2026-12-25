"use client";

import { api } from "./api";
import { QueueResult, postOrQueue } from "./outbox";

export type RcpaEntry = {
  id: string;
  userId: string;
  clientId: string;
  date: string;
  ourBrand: string;
  ourQuantity: number;
  competitorBrand: string;
  competitorQuantity: number;
  remarks: string | null;
  actionLat: number | null;
  actionLng: number | null;
  createdAt: string;
  client?: { id: string; name: string };
  user?: { id: string; name: string };
};

export type RcpaInput = {
  clientId: string;
  date: string; // YYYY-MM-DD, local
  ourBrand: string;
  ourQuantity: number;
  competitorBrand: string;
  competitorQuantity: number;
  remarks?: string;
  actionLat?: number;
  actionLng?: number;
};

export type MarketShare = {
  ours: { brand: string; units: number }[];
  competitors: { brand: string; units: number }[];
};

export const rcpaApi = {
  list: (opts?: { from?: string; to?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.userId) qs.set("userId", opts.userId);
    const s = qs.toString();
    return api.get<{ entries: RcpaEntry[] }>(`/api/rcpa${s ? `?${s}` : ""}`);
  },
  create: (input: RcpaInput): Promise<QueueResult<{ entry: RcpaEntry }>> =>
    postOrQueue("rcpa.create", "/api/rcpa", input),
  marketShare: () => api.get<MarketShare>("/api/rcpa/market-share"),
};

// Share of ours over total brand units, rounded percent. 50/50 → 50.
export function sharePct(ours: number, comp: number): number {
  const total = ours + comp;
  if (total <= 0) return 0;
  return Math.round((ours / total) * 100);
}
