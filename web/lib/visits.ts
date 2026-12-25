"use client";

import { api } from "./api";
import { QueueResult, postOrQueue } from "./outbox";
import { Client, ClientType } from "./clients";

export type Visit = {
  id: string;
  userId: string;
  clientId: string;
  checkInAt: string;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkOutAt?: string | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  isJointWork: boolean;
  jointWithUserId?: string | null;
  jointWorkApproved?: boolean | null;
  productsDiscussed: string[];
  notes?: string | null;
  pobValue?: number | null;
  paymentCollected?: number | null;
  expiryAmount?: number | null;
  breakageAmount?: number | null;
  overdueOutstanding?: number | null;
  orderValue?: number | null;
  photoKey?: string | null;
  photoUrl?: string | null;
  createdAt: string;
  client?: Pick<Client, "id" | "name" | "type" | "speciality" | "address" | "city" | "phone">;
  user?: { id: string; name: string };
};

export type VisitInput = {
  clientId: string;
  checkInAt: string;
  checkInLat?: number;
  checkInLng?: number;
  checkOutAt?: string;
  checkOutLat?: number;
  checkOutLng?: number;
  isJointWork?: boolean;
  jointWithUserId?: string;
  productsDiscussed?: string[];
  notes?: string;
  pobValue?: number | null;
  paymentCollected?: number | null;
  expiryAmount?: number | null;
  breakageAmount?: number | null;
  overdueOutstanding?: number | null;
  orderValue?: number | null;
  photoKey?: string | null;
};

export const visitsApi = {
  list: (opts?: { from?: string; to?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.userId) qs.set("userId", opts.userId);
    const s = qs.toString();
    return api.get<{ visits: Visit[] }>(`/api/visits${s ? `?${s}` : ""}`);
  },
  create: (input: VisitInput): Promise<QueueResult<{ visit: Visit }>> =>
    postOrQueue("visit.create", "/api/visits", input),
};

// Capture a GPS fix with a 10-second timeout. Resolves `null` if denied or
// unavailable — a visit without geo is still recorded.
export function captureGeo(): Promise<{ lat: number; lng: number } | null> {
  if (typeof window === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 10_000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 9_000, maximumAge: 60_000 },
    );
  });
}

// Group visits per client type for section rendering.
export function groupByType(visits: Visit[]): Record<ClientType, Visit[]> {
  const out: Record<ClientType, Visit[]> = {
    DOCTOR: [], CHEMIST: [], STOCKIST: [], HOSPITAL: [],
  };
  for (const v of visits) {
    const t = v.client?.type;
    if (t) out[t].push(v);
  }
  return out;
}
