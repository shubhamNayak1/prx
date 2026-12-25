"use client";

import { api } from "./api";

export type ErrorLogRow = {
  id: string;
  at: string;
  requestId: string | null;
  userId: string | null;
  method: string;
  path: string;
  status: number;
  message: string;
  stack: string | null;
  ip: string | null;
  userAgent: string | null;
};

export type SlowQueryRow = {
  id: string;
  at: string;
  durationMs: number;
  query: string;
  params: string | null;
};

export type LogSummary = {
  errorsLast24: number;
  slowLast24: number;
  latestErrorAt: string | null;
  slowAvgMs: number;
  slowMaxMs: number;
};

export const adminLogsApi = {
  errors: (limit?: number) =>
    api.get<{ errors: ErrorLogRow[]; total: number }>(
      `/api/admin/logs/errors${limit ? `?limit=${limit}` : ""}`,
    ),
  slow: (opts?: { limit?: number; minDurationMs?: number }) => {
    const qs = new URLSearchParams();
    if (opts?.limit) qs.set("limit", String(opts.limit));
    if (opts?.minDurationMs) qs.set("minDurationMs", String(opts.minDurationMs));
    const s = qs.toString();
    return api.get<{ slow: SlowQueryRow[]; total: number }>(
      `/api/admin/logs/slow${s ? `?${s}` : ""}`,
    );
  },
  summary: () => api.get<LogSummary>(`/api/admin/logs/summary`),
};
