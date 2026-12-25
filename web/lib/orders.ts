"use client";

import { api } from "./api";
import { ClientType } from "./clients";

export type OrderStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "DELIVERED";

export type OrderItem = {
  id: string;
  productId: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  product?: { id: string; name: string; sku: string };
};

export type Order = {
  id: string;
  userId: string;
  clientId: string;
  orderDate: string;
  status: OrderStatus;
  approvedBy: string | null;
  deliveredAt: string | null;
  totalPaise: number;
  notes: string | null;
  actionLat: number | null;
  actionLng: number | null;
  createdAt: string;
  updatedAt: string;
  client?: { id: string; name: string; type: ClientType; phone?: string | null; city?: string | null };
  user?: { id: string; name: string };
  items: OrderItem[];
};

export type OrderInput = {
  clientId: string;
  orderDate?: string;
  notes?: string;
  actionLat?: number;
  actionLng?: number;
  items: Array<{ productId: string; quantity: number }>;
};

export const ordersApi = {
  list: (opts?: { from?: string; to?: string; status?: OrderStatus; userId?: string; clientId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.status) qs.set("status", opts.status);
    if (opts?.userId) qs.set("userId", opts.userId);
    if (opts?.clientId) qs.set("clientId", opts.clientId);
    const s = qs.toString();
    return api.get<{ orders: Order[] }>(`/api/orders${s ? `?${s}` : ""}`);
  },
  get: (id: string) => api.get<{ order: Order }>(`/api/orders/${id}`),
  create: (input: OrderInput) => api.post<{ order: Order }>("/api/orders", input),
  update: (id: string, input: Partial<Pick<OrderInput, "notes" | "items">>) =>
    api.patch<{ order: Order }>(`/api/orders/${id}`, input),
  submit: (id: string) => api.post<{ order: Order }>(`/api/orders/${id}/submit`, {}),
  review: (id: string, status: "APPROVED" | "REJECTED") =>
    api.patch<{ order: Order }>(`/api/orders/${id}/review`, { status }),
  deliver: (id: string) => api.post<{ order: Order }>(`/api/orders/${id}/deliver`, {}),
  del: (id: string) => api.del<void>(`/api/orders/${id}`),
};

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function statusLabel(s: OrderStatus): string {
  return s === "DRAFT" ? "Draft"
    : s === "SUBMITTED" ? "Pending review"
    : s === "APPROVED" ? "Approved"
    : s === "REJECTED" ? "Rejected"
    : "Delivered";
}

export function statusColor(s: OrderStatus): { bg: string; fg: string } {
  if (s === "DELIVERED") return { bg: "#dcfce7", fg: "#15803d" };
  if (s === "APPROVED") return { bg: "#dbeafe", fg: "#1d4ed8" };
  if (s === "REJECTED") return { bg: "#fee2e2", fg: "#b91c1c" };
  if (s === "SUBMITTED") return { bg: "#fef3c7", fg: "#92400e" };
  return { bg: "#f1f5f9", fg: "#334155" };
}
