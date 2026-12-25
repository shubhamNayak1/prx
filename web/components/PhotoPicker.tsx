"use client";

import { useRef, useState } from "react";
import { resizeImage, uploadsApi } from "@/lib/uploads";

type Props = {
  value: { key: string; previewUrl: string } | null;
  onChange: (next: { key: string; previewUrl: string } | null) => void;
  disabled?: boolean;
};

// Single-photo picker with camera-first capture on mobile, client-side resize
// to 1600px JPEG q75, and direct upload to /api/uploads (which writes to S3).
// On success, bubbles the returned S3 key up so the caller can store it on the
// row being created. Shows a thumbnail with a Remove button once a photo is
// attached. Offline not supported for photos in this wave.
export function PhotoPicker({ value, onChange, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;
    setErr(null); setBusy(true);
    try {
      const blob = await resizeImage(file);
      const result = await uploadsApi.photo(blob);
      onChange({ key: result.key, previewUrl: result.url });
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  if (value) {
    return (
      <div className="flex items-center gap-3">
        <img
          src={value.previewUrl}
          alt="Visit photo"
          className="w-16 h-16 rounded-lg object-cover"
        />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium">Photo attached</p>
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
            className="text-xs text-red-600 font-medium mt-0.5"
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePick}
        className="sr-only"
        disabled={disabled || busy}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || busy}
        className="w-full py-3 rounded-xl border border-dashed border-[color:var(--outline,#d1d5db)] text-sm text-[color:var(--on-surface-variant)] flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {busy ? "Uploading…" : "Add photo"}
      </button>
      {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
    </div>
  );
}
