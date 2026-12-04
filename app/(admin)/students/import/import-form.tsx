"use client";

import { CircleAlert, CircleCheck, Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { type Column, DataTable } from "@/components/ui/data-table";
import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";
import type { ImportPreview, PreviewRow } from "@/lib/import";
import { type ImportResult, previewImport, runImport } from "./actions";

const MAX_BYTES = 1024 * 1024;

function rowState(r: PreviewRow) {
  if (r.errors.length > 0) return { label: "Error", tone: "danger" as const };
  if (r.duplicate) return { label: "Skipped", tone: "neutral" as const };
  if (r.warnings.length > 0) return { label: "Ready, check", tone: "warning" as const };
  return { label: "Ready", tone: "success" as const };
}

const COLUMNS: Column<PreviewRow>[] = [
  { key: "row", header: "Row", align: "right", className: "w-14 tabular text-gray-500", cell: (r) => r.row },
  {
    key: "student",
    header: "Student",
    cell: (r) => (
      <div className="min-w-40">
        <p className="font-medium text-gray-900">{r.name || "—"}</p>
        <p className="text-small text-gray-500">{r.email || "No email"}</p>
      </div>
    ),
  },
  {
    key: "course",
    header: "Course",
    cell: (r) => (r.course === "Needs course" ? <Badge tone="warning">Needs course</Badge> : <span className="whitespace-nowrap">{r.course}</span>),
  },
  { key: "classes", header: "Classes/wk", align: "right", className: "tabular", cell: (r) => r.classes ?? "—" },
  { key: "fee", header: "Monthly fee", align: "right", className: "tabular whitespace-nowrap", cell: (r) => (r.fee === null ? "—" : formatWon(r.fee)) },
  {
    key: "result",
    header: "Result",
    cell: (r) => {
      const state = rowState(r);
      return (
        <div className="flex min-w-64 flex-col items-start gap-1">
          <Badge tone={state.tone}>{state.label}</Badge>
          {r.errors.length + r.warnings.length > 0 ? (
            <ul className="flex flex-col gap-0.5 text-small">
              {r.errors.map((m) => (
                <li key={`e${m}`} className="flex gap-1.5 text-danger-text">
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  {m}
                </li>
              ))}
              {r.warnings.map((m) => (
                <li key={`w${m}`} className="flex gap-1.5 text-gray-700">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning-text" />
                  {m}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      );
    },
  },
];

export function ImportForm() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [importError, setImportError] = useState<string>();
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [checking, startChecking] = useTransition();
  const [importing, startImporting] = useTransition();

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(undefined);
    setImportError(undefined);
    setProblemsOnly(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function body() {
    const fd = new FormData();
    if (file) fd.append("file", file);
    return fd;
  }

  if (result) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-3 px-4 py-8 md:px-6">
          <p className="flex items-center gap-2 text-h3 text-gray-900">
            <CircleCheck aria-hidden="true" className="size-6 text-success-text" />
            {result.imported} student{result.imported === 1 ? "" : "s"} imported.
          </p>
          <ul className="flex flex-col gap-1 text-body text-gray-700">
            {result.skipped > 0 ? <li>{result.skipped} duplicate row{result.skipped === 1 ? " was" : "s were"} skipped.</li> : null}
            {result.notImported > 0 ? (
              <li>
                {result.notImported} row{result.notImported === 1 ? "" : "s"} with errors {result.notImported === 1 ? "was" : "were"} not imported. Fix
                them and import that file again; students already imported are skipped.
              </li>
            ) : null}
            <li>They are saved as Enrolled existing students, with courses starting this month.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/students" variant="primary">
              View students
            </ButtonLink>
            <Button variant="secondary" icon={<Upload aria-hidden="true" className="size-4" />} onClick={reset}>
              Import another file
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const rows = preview ? (problemsOnly ? preview.rows.filter((r) => r.errors.length || r.warnings.length) : preview.rows) : [];

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader
          title="1. Upload a file"
          description="CSV (UTF-8) or Excel .xlsx, up to 1 MB and 500 students. Use the column headers from the sample file."
          actions={
            <Link href="/students/import/sample" prefetch={false} className={buttonClass("secondary", "sm")}>
              <Download aria-hidden="true" className="size-4" />
              Sample file
            </Link>
          }
        />
        <CardBody>
          <form
            className="flex flex-col gap-3 md:flex-row md:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (!file) return setError("Choose a CSV or Excel file first.");
              if (file.size > MAX_BYTES) return setError("The file is larger than 1 MB. Split it into smaller files.");
              startChecking(async () => {
                const res = await previewImport(body());
                if (!res.ok) {
                  setPreview(null);
                  return setError(res.error);
                }
                setError(undefined);
                setPreview(res.data);
              });
            }}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <label htmlFor={inputId} className="text-small font-medium text-gray-700">
                File
              </label>
              <input
                ref={inputRef}
                id={inputId}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setPreview(null);
                  setError(undefined);
                  setImportError(undefined);
                }}
                className={cn(
                  "block h-11 w-full rounded-sm border bg-white text-body text-gray-700 md:h-9",
                  "file:mr-3 file:h-full file:cursor-pointer file:border-0 file:border-r file:border-gray-200 file:bg-gray-50 file:px-3 file:text-body file:font-medium file:text-gray-900 hover:file:bg-gray-100",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600",
                  error ? "border-danger-text" : "border-gray-300",
                )}
              />
            </div>
            <Button type="submit" pending={checking} disabled={!file} icon={<FileSpreadsheet aria-hidden="true" className="size-4" />}>
              Check file
            </Button>
          </form>
          {error ? (
            <p id={`${inputId}-error`} role="alert" className="mt-2 flex items-start gap-1.5 text-small text-danger-text">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>

      {preview ? (
        <section aria-labelledby="preview-title" className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="preview-title" className="text-h3 text-gray-900">
                2. Check the rows
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-small text-gray-600">
                <span className="tabular">{preview.fileName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">{preview.counts.total} rows</span>
                <Badge tone="success">{preview.counts.ready} ready</Badge>
                {preview.counts.withWarnings > 0 ? <Badge tone="warning">{preview.counts.withWarnings} to check</Badge> : null}
                {preview.counts.withErrors > 0 ? <Badge tone="danger">{preview.counts.withErrors} with errors</Badge> : null}
                {preview.counts.duplicates > 0 ? <Badge tone="neutral">{preview.counts.duplicates} duplicates</Badge> : null}
              </p>
            </div>
            <label className="inline-flex min-h-6 items-center gap-2 text-body text-gray-700">
              <input
                type="checkbox"
                className="size-4 accent-primary-600"
                checked={problemsOnly}
                onChange={(e) => setProblemsOnly(e.target.checked)}
              />
              Show only rows with messages
            </label>
          </div>

          <DataTable
            caption="Rows in the import file"
            columns={COLUMNS}
            rows={rows}
            rowKey={(r) => r.row}
            empty={<p className="px-4 py-8 text-center text-body text-gray-500">Every row is ready. No messages.</p>}
          />

          <div className="flex flex-col gap-3 rounded-md border border-gray-200 bg-white px-4 py-3 shadow-sm md:flex-row md:items-center md:justify-between">
            <p className="text-small text-gray-600">
              {preview.counts.ready > 0
                ? "Rows with errors and duplicates are not imported. Imported students are Enrolled existing students: no admission fee, courses start this month."
                : "No row is ready. Fix the errors in the file and check it again."}
            </p>
            <div className="flex flex-col gap-2 md:flex-row">
              <Button variant="secondary" onClick={reset} disabled={importing}>
                Choose another file
              </Button>
              <Button
                pending={importing}
                disabled={preview.counts.ready === 0}
                icon={<Upload aria-hidden="true" className="size-4" />}
                onClick={() =>
                  startImporting(async () => {
                    const res = await runImport(body());
                    if (!res.ok) return setImportError(res.error);
                    setResult(res.data);
                  })
                }
              >
                Import {preview.counts.ready} student{preview.counts.ready === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
          {importError ? (
            <p role="alert" className="text-small text-danger-text">
              {importError}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
