"use client";

import { api } from "./api";

export type NotificationKind =
  | "EXPENSE_APPROVED"
  | "EXPENSE_REJECTED"
  | "EXPENSE_PENDING_REVIEW"
  | "JOINT_WORK_PENDING_REVIEW"
  | "JOINT_WORK_APPROVED"
  | "JOINT_WORK_REJECTED"
  | "TOUR_PLAN_APPROVED"
  | "TOUR_PLAN_REJECTED";

export type AppNotification = {
  id: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
};

export const notificationsApi = {
  list: (opts?: { unreadOnly?: boolean }) =>
    api.get<{ notifications: AppNotification[]; unreadCount: number }>(
      `/api/notifications${opts?.unreadOnly ? "?unread=1" : ""}`,
    ),
  markRead: (id: string) =>
    api.patch<{ updated: number }>(`/api/notifications/${id}/read`, {}),
  markAllRead: () =>
    api.patch<{ updated: number }>(`/api/notifications/read-all`, {}),
};

/** Compact "4m" / "2h" / "3d" / "Nov 12" relative formatter. */
export function relativeTime(iso: string, now = Date.now()): string {
  const d = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.round((now - d) / 1000));
  if (diffSec < 60) return "just now";
  const min = Math.round(diffSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.round(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
