"use client";

/**
 * Loads Google Identity Services once and returns the `google.accounts.id`
 * namespace. The script tag is injected on first call and reused after.
 */

type GoogleIdNamespace = {
  initialize: (config: {
    client_id: string;
    callback: (res: { credential: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
  prompt: () => void;
  disableAutoSelect: () => void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdNamespace } };
  }
}

const GIS_SRC = "https://accounts.google.com/gsi/client";

let loader: Promise<GoogleIdNamespace> | null = null;

export function loadGoogleId(): Promise<GoogleIdNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("GIS only loads in the browser"));
  }
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (loader) return loader;

  loader = new Promise<GoogleIdNamespace>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    if (existing && window.google?.accounts?.id) {
      resolve(window.google.accounts.id);
      return;
    }
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => {
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else reject(new Error("GIS loaded but window.google.accounts.id is missing"));
    };
    s.onerror = () => reject(new Error("Failed to load Google Identity Services"));
    document.head.appendChild(s);
  });
  return loader;
}
