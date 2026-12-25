/**
 * RFC 4180-compliant CSV helpers.
 *
 * Why not use a library? We serialize maybe three endpoints' worth of CSV;
 * a library would be more code than this file. The rules are small:
 *  - Fields that contain `,`, `"`, CR, or LF are quoted.
 *  - Quotes inside a quoted field are doubled.
 *  - Rows are joined with CRLF because Excel on Windows mis-reads bare LF.
 */

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

/** Formats a Date as the ISO-8601 instant used in exports. */
export function csvIso(d: Date | null | undefined): string {
  return d ? new Date(d).toISOString() : '';
}

/** Formats a Date as a plain YYYY-MM-DD, local-time. */
export function csvDateOnly(d: Date | null | undefined): string {
  if (!d) return '';
  const x = new Date(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
