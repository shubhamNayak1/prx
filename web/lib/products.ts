"use client";

import { api } from "./api";

export type Product = {
  id: string;
  sku: string;
  name: string;
  brandLine: string | null;
  composition: string | null;
  pack: string | null;
  dosage: string | null;
  indications: string[];
  therapy: string | null;
  mrpPaise: number | null;
  imageKeys: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductInput = {
  sku: string;
  name: string;
  brandLine?: string | null;
  composition?: string | null;
  pack?: string | null;
  dosage?: string | null;
  indications?: string[];
  therapy?: string | null;
  mrpPaise?: number | null;
  imageKeys?: string[];
  isActive?: boolean;
};

export const productsApi = {
  list: (opts?: { q?: string; therapy?: string; includeInactive?: boolean }) => {
    const qs = new URLSearchParams();
    if (opts?.q) qs.set("q", opts.q);
    if (opts?.therapy) qs.set("therapy", opts.therapy);
    if (opts?.includeInactive) qs.set("activeOnly", "false");
    const s = qs.toString();
    return api.get<{ products: Product[] }>(`/api/products${s ? `?${s}` : ""}`);
  },
  get: (id: string) => api.get<{ product: Product }>(`/api/products/${id}`),
  create: (input: ProductInput) => api.post<{ product: Product }>("/api/products", input),
  update: (id: string, input: Partial<ProductInput>) =>
    api.patch<{ product: Product }>(`/api/products/${id}`, input),
  deactivate: (id: string) => api.del<{ product: Product }>(`/api/products/${id}`),
};

// Format paise → "₹123.45" or em dash when null.
export function formatMrp(paise: number | null | undefined): string {
  if (paise == null) return "—";
  const rs = paise / 100;
  return `₹${rs.toFixed(2)}`;
}
