"use client";

import { api, API_URL } from "./api";
import { auth } from "./auth";

export type SecondarySaleRow = {
  id: string;
  stockistId: string;
  productId: string;
  month: string;
  quantity: number;
  unitPricePaise: number;
  totalPaise: number;
  uploadedBy: string;
  uploadedAt: string;
  stockist?: { id: string; name: string; city: string | null };
  product?: { id: string; name: string; sku: string };
};

export type MonthSummary = {
  month: string;
  grandTotalPaise: number;
  rowCount: number;
  byProduct: Array<{ productId: string; name: string; sku: string; qty: number; totalPaise: number }>;
  byStockist: Array<{ stockistId: string; name: string; qty: number; totalPaise: number }>;
};

export type UploadResult = { inserted: number; totalPaise: number; month: string };

export const secondarySalesApi = {
  list: (opts?: { stockistId?: string; productId?: string; month?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.stockistId) qs.set("stockistId", opts.stockistId);
    if (opts?.productId) qs.set("productId", opts.productId);
    if (opts?.month) qs.set("month", opts.month);
    const s = qs.toString();
    return api.get<{ rows: SecondarySaleRow[] }>(`/api/secondary-sales${s ? `?${s}` : ""}`);
  },
  summary: (month: string) =>
    api.get<MonthSummary>(`/api/secondary-sales/summary?month=${encodeURIComponent(month)}`),
  upload: async (stockistId: string, month: string, file: File): Promise<UploadResult> => {
    const form = new FormData();
    form.append("stockistId", stockistId);
    form.append("month", month);
    form.append("file", file);
    const token = auth.getToken();
    const res = await fetch(`${API_URL}/api/secondary-sales/upload`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = body?.error ?? "Upload failed";
      const details = body?.details;
      throw Object.assign(new Error(details && Array.isArray(details) ? details.join("\n") : msg), { details });
    }
    return body as UploadResult;
  },
};

export function currentMonthIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-01`;
}

export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
