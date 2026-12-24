import { auth } from "./auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const token = auth.getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }

  if (!res.ok) {
    const msg = (body && typeof body === "object" && (body.message || body.error)) || res.statusText;
    throw new ApiError(msg, res.status, body);
  }
  return body as T;
}

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(message: string, status: number, body: any) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/* ---------- typed auth calls ---------- */

export type OtpPurpose = "LOGIN" | "RESET_PIN";

export type OtpUser = { id: string; name: string; role: string };
export type SignedInUser = { id: string; name: string; email: string; role: string; companyId?: string };

export const authApi = {
  requestOtp: (phone: string, purpose: OtpPurpose = "LOGIN") =>
    api.post<{ challengeId: string; expiresAt: string; channel: string; devCode?: string }>(
      "/api/auth/request-otp",
      { phone, purpose },
    ),

  verifyOtp: (phone: string, otp: string, purpose: OtpPurpose = "LOGIN") =>
    api.post<{
      exists: boolean;
      hasPin: boolean;
      setupToken: string;
      user: OtpUser | null;
    }>("/api/auth/verify-otp", { phone, otp, purpose }),

  pinLogin: (phone: string, pin: string) =>
    api.post<{ token: string; user: SignedInUser }>("/api/auth/pin-login", { phone, pin }),

  setPin: (setupToken: string, pin: string) =>
    api.post<{ token: string; user: SignedInUser }>(
      "/api/auth/set-pin",
      { setupToken, pin, confirmPin: pin },
    ),
};
