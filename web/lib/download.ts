"use client";

import { auth } from "./auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * Download a file from an authenticated backend route. Standard anchor
 * downloads don't carry the Bearer token, so we fetch as a Blob, create
 * an object URL, click a hidden anchor, and revoke the URL. If the
 * backend returned a Content-Disposition filename, we respect it; else
 * fall back to the `fallbackName`.
 */
export async function downloadAuthed(path: string, fallbackName: string): Promise<void> {
  const token = auth.getToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const dispo = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/i.exec(dispo);
  const filename = match ? match[1] : fallbackName;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke after a tick so Safari actually downloads it.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
