"use client";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "SENIOR_MANAGER" | "REGIONAL_MANAGER" | "FIELD_PERSON";
  companyId?: string;
  companyName?: string | null;
  phone?: string | null;
};

const TOKEN_KEY = "bfp.token";
const USER_KEY = "bfp.user";

export const auth = {
  getToken(): string | null {
    if (typeof window === "undefined") return null;
    try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  getUser(): AuthUser | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch { return null; }
  },
  set(token: string, user: AuthUser) {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
      window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch { /* ignore */ }
  },
  clear() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch { /* ignore */ }
  },
  isAuthed(): boolean {
    return !!this.getToken() && !!this.getUser();
  },
};
