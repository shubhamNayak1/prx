import { auth } from "./auth";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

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
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }

  if (!res.ok) {
    const b = body as { message?: string; error?: string } | null;
    const msg = (b && (b.message || b.error)) || res.statusText;
    throw new ApiError(msg, res.status, body);
  }
  return body as T;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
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

export type SignedInUser = {
  id: string; name: string; email: string;
  role: string; companyId?: string; companyName?: string | null;
};

export const authApi = {
  google: (idToken: string) =>
    api.post<{ token: string; user: SignedInUser }>("/api/auth/google", { idToken }),
  login: (email: string, password: string) =>
    api.post<{ token: string; user: SignedInUser }>("/api/auth/login", { email, password }),
  forgot: (email: string) =>
    api.post<{ ok: true }>("/api/auth/forgot-password", { email }),
  reset: (userId: string, token: string, newPassword: string) =>
    api.post<{ ok: true }>("/api/auth/reset-password", { userId, token, newPassword }),
  change: (currentPassword: string, newPassword: string) =>
    api.post<{ ok: true }>("/api/auth/change-password", { currentPassword, newPassword }),
  verifyEmail: (userId: string, token: string) =>
    api.post<{ ok: true }>("/api/auth/verify-email", { userId, token }),
  resendVerification: (email: string) =>
    api.post<{ ok: true }>("/api/auth/resend-verification", { email }),
  registerCompany: (input: {
    companyName: string;
    adminName: string;
    adminEmail: string;
    gstin?: string;
  }) =>
    api.post<{
      company: { id: string; name: string };
      admin: { id: string; email: string; name: string; role: string };
      next: string;
    }>("/api/signup", input),
};
