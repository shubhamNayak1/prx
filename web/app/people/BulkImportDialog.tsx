"use client";

import { useRef, useState } from "react";
import {
  BulkImportResult, BulkImportRow, Role, usersApi,
} from "@/lib/users";
import { ApiError } from "@/lib/api";

const TEMPLATE = [
  "name,email,password,role,phone,employeeCode,grade,managerEmail,territory",
  "Priya Gupta,priya.sm@acme.test,changeme1,SENIOR_MANAGER,,SM-001,,,",
  "Rakesh Nair,rakesh.rm@acme.test,changeme1,REGIONAL_MANAGER,,RM-NORTH,,priya.sm@acme.test,North",
  "Anil Verma,anil.mr@acme.test,changeme1,FIELD_PERSON,+91-98xxxxxxx,MR-101,,rakesh.rm@acme.test,Delhi",
].join("\n");

const REQUIRED_HEADERS = ["name", "email", "password", "role"];
const OPTIONAL_HEADERS = ["phone", "employeeCode", "grade", "managerEmail", "territory"];
const VALID_ROLES: Role[] = ["ADMIN", "SENIOR_MANAGER", "REGIONAL_MANAGER", "FIELD_PERSON"];

type Stage =
  | { kind: "pick" }
  | { kind: "preview"; rows: BulkImportRow[]; parseErrors: string[] }
  | { kind: "importing" }
  | { kind: "done"; result: BulkImportResult };

export function BulkImportDialog({
  onClose, onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: "pick" });
  const [serverError, setServerError] = useState<string | null>(null);

  function downloadTemplate() {
    const blob = new Blob([TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "team-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onPick(file: File) {
    const text = await file.text();
    const parsed = parseCsv(text);
    setStage({ kind: "preview", rows: parsed.rows, parseErrors: parsed.errors });
  }

  async function doImport(rows: BulkImportRow[]) {
    setStage({ kind: "importing" });
    setServerError(null);
    try {
      const result = await usersApi.bulkImport(rows);
      setStage({ kind: "done", result });
      if (result.created > 0) onDone();
    } catch (e) {
      setServerError(serverMessage(e));
      setStage({ kind: "preview", rows, parseErrors: [] });
    }
  }

  return (
    <div className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white rounded-2xl p-5 max-h-[90%] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">Bulk import team</h2>
        <p className="mt-1 text-sm text-[color:var(--on-surface-variant)]">
          Upload a CSV with your reps and managers. Download the template to see the exact columns.
        </p>

        {stage.kind === "pick" && (
          <>
            <div className="mt-4 space-y-2">
              <button
                onClick={downloadTemplate}
                className="w-full py-2.5 rounded-lg bg-[color:var(--surface-variant)] font-medium text-sm"
              >
                Download CSV template
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPick(f);
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="w-full py-2.5 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-sm"
              >
                Pick CSV file
              </button>
            </div>
            <ul className="mt-4 text-xs text-[color:var(--on-surface-variant)] space-y-1">
              <li>• Required columns: name, email, password, role</li>
              <li>• role is one of: ADMIN, SENIOR_MANAGER, REGIONAL_MANAGER, FIELD_PERSON</li>
              <li>• Non-ADMIN rows need a managerEmail (can be someone in this file or already in the system)</li>
              <li>• Up to 200 rows per upload</li>
            </ul>
          </>
        )}

        {stage.kind === "preview" && (
          <PreviewBlock
            rows={stage.rows}
            parseErrors={stage.parseErrors}
            serverError={serverError}
            onBack={() => { setStage({ kind: "pick" }); setServerError(null); }}
            onImport={() => doImport(stage.rows)}
          />
        )}

        {stage.kind === "importing" && (
          <div className="mt-6 text-center text-sm text-[color:var(--on-surface-variant)]">
            Importing…
          </div>
        )}

        {stage.kind === "done" && (
          <DoneBlock result={stage.result} onClose={onClose} />
        )}

        <button
          onClick={onClose}
          className="w-full mt-4 py-2 text-sm text-[color:var(--on-surface-variant)]"
        >
          {stage.kind === "done" ? "Close" : "Cancel"}
        </button>
      </div>
    </div>
  );
}

function PreviewBlock({
  rows, parseErrors, serverError, onBack, onImport,
}: {
  rows: BulkImportRow[];
  parseErrors: string[];
  serverError: string | null;
  onBack: () => void;
  onImport: () => void;
}) {
  return (
    <div className="mt-4">
      <p className="text-sm">
        <strong>{rows.length}</strong> row{rows.length === 1 ? "" : "s"} ready to import.
      </p>
      {parseErrors.length > 0 && (
        <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-xs font-semibold text-amber-800">Skipped during CSV parse:</p>
          <ul className="mt-1 text-xs text-amber-800 space-y-0.5">
            {parseErrors.slice(0, 5).map((e, i) => <li key={i}>• {e}</li>)}
            {parseErrors.length > 5 && <li>… and {parseErrors.length - 5} more</li>}
          </ul>
        </div>
      )}
      {rows.length > 0 && (
        <div className="mt-3 border border-[color:var(--surface-variant)] rounded-lg max-h-40 overflow-y-auto">
          <ul className="divide-y divide-[color:var(--surface-variant)] text-xs">
            {rows.slice(0, 20).map((r) => (
              <li key={r.email} className="px-2.5 py-1.5 flex justify-between gap-2">
                <span className="truncate">{r.name}</span>
                <span className="text-[color:var(--on-surface-variant)] shrink-0">{r.role}</span>
              </li>
            ))}
            {rows.length > 20 && (
              <li className="px-2.5 py-1.5 text-[color:var(--on-surface-variant)]">
                … and {rows.length - 20} more
              </li>
            )}
          </ul>
        </div>
      )}
      {serverError && (
        <p className="mt-3 text-sm text-red-700">{serverError}</p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          onClick={onBack}
          className="flex-1 py-2.5 rounded-lg bg-[color:var(--surface-variant)] font-medium text-sm"
        >
          Back
        </button>
        <button
          onClick={onImport}
          disabled={rows.length === 0}
          className="flex-1 py-2.5 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-sm disabled:opacity-50"
        >
          Import {rows.length}
        </button>
      </div>
    </div>
  );
}

function DoneBlock({
  result, onClose,
}: {
  result: BulkImportResult;
  onClose: () => void;
}) {
  return (
    <div className="mt-4">
      <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
        <p className="text-sm font-semibold text-green-800">
          Created {result.created} of {result.total}
        </p>
        {result.skipped > 0 && (
          <p className="text-xs text-green-800 mt-0.5">{result.skipped} row{result.skipped === 1 ? "" : "s"} skipped</p>
        )}
      </div>
      {result.errors.length > 0 && (
        <div className="mt-3 border border-[color:var(--surface-variant)] rounded-lg max-h-48 overflow-y-auto">
          <ul className="divide-y divide-[color:var(--surface-variant)] text-xs">
            {result.errors.map((e, i) => (
              <li key={i} className="px-2.5 py-2">
                <p className="font-medium truncate">{e.email}</p>
                <p className="text-red-700">{e.error}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        onClick={onClose}
        className="w-full mt-4 py-2.5 rounded-lg bg-[color:var(--primary)] text-[color:var(--on-primary)] font-semibold text-sm"
      >
        Done
      </button>
    </div>
  );
}

function parseCsv(text: string): { rows: BulkImportRow[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { rows: [], errors: ["CSV must have a header row and at least one data row."] };

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  for (const req of REQUIRED_HEADERS) {
    if (!headers.includes(req)) {
      return { rows: [], errors: [`Missing required column: ${req}`] };
    }
  }

  const rows: BulkImportRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = (cells[idx] ?? "").trim();
    });

    const lineNo = i + 1;
    if (!record.name) { errors.push(`Row ${lineNo}: missing name`); continue; }
    if (!record.email) { errors.push(`Row ${lineNo}: missing email`); continue; }
    if (!record.password) { errors.push(`Row ${lineNo}: missing password`); continue; }
    if (record.password.length < 6) { errors.push(`Row ${lineNo}: password must be at least 6 chars`); continue; }
    if (!VALID_ROLES.includes(record.role as Role)) {
      errors.push(`Row ${lineNo}: invalid role "${record.role}"`);
      continue;
    }

    rows.push({
      name: record.name,
      email: record.email.toLowerCase(),
      password: record.password,
      role: record.role as Role,
      phone: record.phone || undefined,
      employeeCode: record.employeeCode || undefined,
      grade: record.grade || undefined,
      managerEmail: record.managerEmail?.toLowerCase() || undefined,
      territory: record.territory || undefined,
    });
  }

  // Suppress unused-vars lint
  void OPTIONAL_HEADERS;

  return { rows, errors };
}

// RFC 4180-ish: handles quoted fields with commas and escaped quotes.
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let i = 0, cur = "", inQuotes = false;
  while (i < line.length) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i += 2; continue; }
      if (c === '"') { inQuotes = false; i++; continue; }
      cur += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ",") { cells.push(cur); cur = ""; i++; continue; }
    cur += c; i++;
  }
  cells.push(cur);
  return cells;
}

function serverMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const body = e.body as { error?: string; message?: string } | null;
    if (body?.error === "TRIAL_USER_CAP") return body.message || "Trial seat limit reached.";
    return body?.message || e.message || "Import failed.";
  }
  if (e instanceof TypeError) return "Can't reach server.";
  return e instanceof Error ? e.message : "Import failed.";
}
