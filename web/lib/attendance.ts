import { api } from "./api";

export type Attendance = {
  id: string;
  userId: string;
  date: string;
  punchInAt: string;
  punchInLat: number | null;
  punchInLng: number | null;
  punchInPhoto: string | null;
  punchOutAt: string | null;
  punchOutLat: number | null;
  punchOutLng: number | null;
};

export type PunchInput = {
  date: string; // YYYY-MM-DD, local
  at: string;   // ISO
  lat?: number;
  lng?: number;
  photo?: string;
};

export const attendanceApi = {
  punchIn: (input: PunchInput) =>
    api.post<{ attendance: Attendance; alreadyPunchedIn?: boolean }>(
      "/api/attendance/punch-in",
      input,
    ),
  punchOut: (input: PunchInput) =>
    api.post<{ attendance: Attendance }>("/api/attendance/punch-out", input),
  today: (date?: string) =>
    api.get<{ sessions: Attendance[] }>(
      `/api/attendance/today${date ? `?date=${date}` : ""}`,
    ),
};

export function localDateISO(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function minutesBetween(start: string, end: string | null | undefined): number {
  const a = new Date(start).getTime();
  const b = end ? new Date(end).getTime() : Date.now();
  return Math.max(0, Math.round((b - a) / 60000));
}

export function hhmm(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}
