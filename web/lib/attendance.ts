import { api } from "./api";
import { QueueResult, postOrQueue } from "./outbox";

export type Attendance = {
  id: string;
  userId: string;
  date: string;
  punchInAt: string;
  punchInLat: number | null;
  punchInLng: number | null;
  punchInPhoto: string | null;
  punchInPhotoUrl: string | null;
  punchOutAt: string | null;
  punchOutLat: number | null;
  punchOutLng: number | null;
  punchOutPhoto: string | null;
  punchOutPhotoUrl: string | null;
};

export type PunchInput = {
  date: string; // YYYY-MM-DD, local
  at: string;   // ISO
  lat?: number;
  lng?: number;
  photoKey?: string | null;
};

type PunchInResult = QueueResult<{ attendance: Attendance; alreadyPunchedIn?: boolean }>;
type PunchOutResult = QueueResult<{ attendance: Attendance }>;

export const attendanceApi = {
  punchIn: (input: PunchInput): Promise<PunchInResult> =>
    postOrQueue("attendance.punchIn", "/api/attendance/punch-in", input),
  punchOut: (input: PunchInput): Promise<PunchOutResult> =>
    postOrQueue("attendance.punchOut", "/api/attendance/punch-out", input),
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
