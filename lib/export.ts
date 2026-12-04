import * as XLSX from "xlsx";

export type Cell = string | number | boolean | null | undefined;

/**
 * Neutralise spreadsheet formula injection: text starting with = + - @ (or a
 * tab / carriage return) gets a leading apostrophe so it is shown, never run.
 */
export function safeCell(value: Cell): string | number {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvField(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** CSV with a UTF-8 BOM so Excel shows Korean, Arabic and ₩ correctly. */
export function toCsv(headers: string[], rows: Cell[][]): string {
  const lines = [headers.map((h) => csvField(safeCell(h))).join(",")];
  for (const row of rows) lines.push(row.map((c) => csvField(safeCell(c))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

export type Sheet = { name: string; headers: string[]; rows: Cell[][]; widths?: number[] };

export function toXlsx(sheets: Sheet[]): Uint8Array {
  const book = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const aoa = [sheet.headers.map((h) => safeCell(h)), ...sheet.rows.map((r) => r.map((c) => safeCell(c)))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    if (sheet.widths) ws["!cols"] = sheet.widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(book, ws, sheet.name.slice(0, 31));
  }
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export function fileResponse(body: string | Uint8Array, filename: string, type: "csv" | "xlsx"): Response {
  const contentType =
    type === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const data = typeof body === "string" ? body : new Blob([new Uint8Array(body)]);
  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** 2026-12-04, for file names. */
export function fileStamp(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}
