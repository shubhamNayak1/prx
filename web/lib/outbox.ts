"use client";

/**
 * Field-rep outbox.
 *
 * Pharma MRs work in rural areas where signal drops constantly. When a POST
 * fails because we're offline or the network blipped, we persist it to
 * localStorage and retry it. The guarantees are:
 *
 *  - FIFO per outbox: the first visit to queue is the first to post.
 *  - At-least-once delivery (callers should make endpoints idempotent-safe
 *    enough to tolerate a double-send; for now the cost of a duplicate
 *    visit is a rep's manual delete).
 *  - Survives tab reload, backgrounding, and multi-tab (the queue is just
 *    a JSON array in localStorage).
 *
 * This is deliberately NOT a service worker — we want the browser JS
 * runtime in control so we can show the pending count, show per-item
 * errors, and let the Android port later swap in native storage.
 */

import { ApiError } from "./api";
import { auth } from "./auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const STORAGE_KEY = "bfp.outbox.v1";
const RETRY_INTERVAL_MS = 20_000;

export type OutboxKind = "attendance.punchIn" | "attendance.punchOut" | "visit.create" | "expense.create" | "rcpa.create";

export type OutboxItem = {
  id: string;             // local cuid-ish; the rep sees this as "pending-abc123"
  kind: OutboxKind;
  path: string;           // e.g. "/api/visits"
  method: "POST";         // we only queue creates for now
  body: unknown;
  createdAt: string;      // ISO — so the UI can say "queued 12m ago"
  attempts: number;
  lastError?: string;
};

type Listener = (state: OutboxState) => void;
export type OutboxState = {
  online: boolean;
  items: OutboxItem[];
  syncing: boolean;
};

// ─────────── storage ───────────

function read(): OutboxItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function write(items: OutboxItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

// ─────────── pub/sub ───────────

const listeners = new Set<Listener>();
let syncing = false;

function emit() {
  const state: OutboxState = {
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    items: read(),
    syncing,
  };
  for (const l of listeners) l(state);
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  fn({
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    items: read(),
    syncing,
  });
  return () => { listeners.delete(fn); };
}

// ─────────── public ops ───────────

function cuid(): string {
  return "ob_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Enqueue a POST for later retry. Returns the local item id. */
export function enqueue(kind: OutboxKind, path: string, body: unknown): OutboxItem {
  const item: OutboxItem = {
    id: cuid(),
    kind,
    path,
    method: "POST",
    body,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const items = read();
  items.push(item);
  write(items);
  emit();
  // Kick a sync so a flaky-but-not-offline send catches right away.
  void drain();
  return item;
}

/** Drop an item the user chose to abandon. */
export function remove(id: string) {
  write(read().filter((i) => i.id !== id));
  emit();
}

/** Wipe everything — used on sign-out so one rep's queue never reaches another. */
export function clear() {
  write([]);
  emit();
}

export function getItems(): OutboxItem[] { return read(); }

// ─────────── sync loop ───────────

/**
 * Try to send every queued item FIFO. Stops at the first failure so a
 * 500 on item #2 doesn't let item #3 jump ahead of it; a 4xx terminal
 * error drops the item so the whole queue doesn't stall on it.
 */
export async function drain(): Promise<void> {
  if (syncing) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) { emit(); return; }
  syncing = true; emit();
  try {
    while (true) {
      const items = read();
      const head = items[0];
      if (!head) break;

      try {
        await send(head);
        // On success: pop the head.
        const after = read();
        if (after[0]?.id === head.id) {
          after.shift();
          write(after);
        }
      } catch (e) {
        const terminal = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
        const items2 = read();
        const h2 = items2[0];
        if (h2 && h2.id === head.id) {
          h2.attempts += 1;
          h2.lastError = e instanceof Error ? e.message : String(e);
          if (terminal) {
            // 400/401/403/404: the server will never accept this body.
            // Drop it so the queue can move on. The UI shows the error
            // message and attempt count from the just-popped item.
            items2.shift();
          }
          write(items2);
        }
        break;
      }
    }
  } finally {
    syncing = false; emit();
  }
}

async function send(item: OutboxItem): Promise<void> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = auth.getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${item.path}`, {
    method: item.method,
    headers,
    body: JSON.stringify(item.body),
  });
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const b = body as { message?: string; error?: string } | null;
    const msg = (b && (b.message || b.error)) || res.statusText;
    throw new ApiError(msg, res.status, body);
  }
}

// ─────────── postOrQueue — the canonical write path ───────────

export type QueueResult<T> =
  | { data: T; queued: false }
  | { data: null; queued: true; item: OutboxItem };

/**
 * Try the POST. If the browser is offline OR the fetch fails with a
 * network-level error (DNS, refused, abort), queue it and tell the caller.
 * On a successful 2xx: resolve with the parsed body. On a non-network 4xx/5xx:
 * throw — the caller already has to handle that.
 */
export async function postOrQueue<T>(
  kind: OutboxKind,
  path: string,
  body: unknown,
): Promise<QueueResult<T>> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { data: null, queued: true, item: enqueue(kind, path, body) };
  }
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const token = auth.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let parsed: unknown = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    if (!res.ok) {
      const b = parsed as { message?: string; error?: string } | null;
      const msg = (b && (b.message || b.error)) || res.statusText;
      throw new ApiError(msg, res.status, parsed);
    }
    return { data: parsed as T, queued: false };
  } catch (e) {
    // TypeError from fetch means network failure (not a 4xx/5xx). Queue it.
    if (e instanceof TypeError) {
      return { data: null, queued: true, item: enqueue(kind, path, body) };
    }
    throw e;
  }
}

// ─────────── install triggers (idempotent, client-side) ───────────

let installed = false;
export function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("online", () => { void drain(); emit(); });
  window.addEventListener("offline", emit);
  window.setInterval(() => { void drain(); }, RETRY_INTERVAL_MS);
  // Nudge once at boot in case items were left over from a previous session.
  void drain();
}
