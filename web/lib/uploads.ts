"use client";

import { API_URL, ApiError } from "./api";
import { auth } from "./auth";

export type UploadResult = {
  key: string;
  url: string;
  contentType: string;
  sizeBytes: number;
};

export const uploadsApi = {
  async photo(file: Blob, filename = "photo.jpg"): Promise<UploadResult> {
    const token = auth.getToken();
    if (!token) throw new ApiError("Not signed in", 401, null);
    const form = new FormData();
    form.append("file", file, filename);
    const res = await fetch(`${API_URL}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) {
      let msg = "Photo upload failed";
      let body: unknown = null;
      try {
        body = await res.json();
        const b = body as { error?: string };
        if (b?.error) msg = b.error;
      } catch {}
      throw new ApiError(msg, res.status, body);
    }
    return (await res.json()) as UploadResult;
  },
};

// Shrinks a JPEG/PNG/HEIC/HEIF to <= `maxEdge` on its longest side, re-encoded
// as JPEG at the given quality. Keeps aspect ratio. Returns a Blob that can
// be sent straight to uploadsApi.photo. Typical 3000x4000 phone shot drops
// from ~4MB to ~400KB — safe over 2G.
export async function resizeImage(
  file: File,
  maxEdge = 1600,
  quality = 0.75,
): Promise<Blob> {
  const source = await loadDrawable(file);
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const w = Math.round(source.width * scale);
  const h = Math.round(source.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D not available");
  ctx.drawImage(source.drawable, 0, 0, w, h);
  source.cleanup();
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  if (!blob) throw new Error("Image encoding failed");
  return blob;
}

type DrawableSource = {
  drawable: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

async function loadDrawable(file: File): Promise<DrawableSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return {
        drawable: bmp,
        width: bmp.width,
        height: bmp.height,
        cleanup: () => bmp.close(),
      };
    } catch {}
  }
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Image load failed"));
    el.src = url;
  });
  return {
    drawable: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => URL.revokeObjectURL(url),
  };
}
