import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { PAGE_SIZES, type PageState, type SearchParams, withParams } from "@/lib/pagination";

/** "Showing 1–10 of 40", 10/20/30 rows, page links. State lives in the URL. */
export function Pager({ state, total, params }: { state: PageState; total: number; params: SearchParams }) {
  const pages = Math.max(1, Math.ceil(total / state.size));
  const page = Math.min(state.page, pages);
  const start = total === 0 ? 0 : (page - 1) * state.size + 1;
  const end = Math.min(total, page * state.size);

  const pageNumbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );

  const linkBase =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-sm px-2 text-body tabular md:h-8 md:min-w-8";

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
      <p className="text-small text-gray-600 tabular">
        Showing {start}–{end} of {total}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1" role="group" aria-label="Rows per page">
          <span className="mr-1 text-small text-gray-500">Rows</span>
          {PAGE_SIZES.map((size) => (
            <Link
              key={size}
              href={withParams(params, { size: size === 10 ? null : size, page: null })}
              aria-current={size === state.size ? "true" : undefined}
              scroll={false}
              className={cn(
                linkBase,
                size === state.size ? "bg-primary-100 font-medium text-primary-700" : "text-gray-600 hover:bg-gray-100",
              )}
            >
              {size}
            </Link>
          ))}
        </div>
        {pages > 1 ? (
          <div className="flex items-center gap-1">
            <PageLink params={params} page={page - 1} disabled={page <= 1} label="Previous page" className={linkBase}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </PageLink>
            {pageNumbers.map((n, i) => (
              <span key={n} className="flex items-center gap-1">
                {i > 0 && n - pageNumbers[i - 1] > 1 ? <span className="px-1 text-gray-500">…</span> : null}
                <Link
                  href={withParams(params, { page: n === 1 ? null : n })}
                  aria-current={n === page ? "page" : undefined}
                  scroll={false}
                  className={cn(
                    linkBase,
                    n === page ? "bg-primary-600 font-medium text-white" : "text-gray-700 hover:bg-gray-100",
                  )}
                >
                  {n}
                </Link>
              </span>
            ))}
            <PageLink params={params} page={page + 1} disabled={page >= pages} label="Next page" className={linkBase}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </PageLink>
          </div>
        ) : null}
      </div>
    </nav>
  );
}

function PageLink({
  params,
  page,
  disabled,
  label,
  className,
  children,
}: {
  params: SearchParams;
  page: number;
  disabled: boolean;
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span aria-disabled="true" aria-label={label} className={cn(className, "text-gray-400")}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={withParams(params, { page: page === 1 ? null : page })}
      aria-label={label}
      scroll={false}
      className={cn(className, "text-gray-700 hover:bg-gray-100")}
    >
      {children}
    </Link>
  );
}
