import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  caption: string;
  empty?: ReactNode;
  footer?: ReactNode;
};

/**
 * Dense table (DESIGN.md §8). Below md it scrolls sideways with the first
 * column pinned, so names stay visible.
 */
export function DataTable<T>({ columns, rows, rowKey, caption, empty, footer }: DataTableProps<T>) {
  return (
    <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-left text-body">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="bg-gray-100">
              {columns.map((col, i) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    "h-10 px-3 text-caption whitespace-nowrap text-gray-600",
                    col.align === "right" && "text-right",
                    col.align === "center" && "text-center",
                    i === 0 && "sticky left-0 z-10 bg-gray-100",
                    col.className,
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>{empty ?? <p className="px-3 py-8 text-center text-gray-600">Nothing here yet.</p>}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)} className="group hover:bg-primary-50">
                  {columns.map((col, i) => (
                    <td
                      key={col.key}
                      className={cn(
                        "h-11 border-t border-gray-200 px-3 py-2.5 align-middle text-gray-700",
                        col.align === "right" && "text-right tabular",
                        col.align === "center" && "text-center",
                        i === 0 && "sticky left-0 z-10 bg-white group-hover:bg-primary-50",
                        col.className,
                      )}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {footer ? <div className="border-t border-gray-200">{footer}</div> : null}
    </div>
  );
}
