import { Search } from "lucide-react";
import Link from "next/link";
import Form from "next/form";

/**
 * Global search in the top bar (spec 12.1): students, teachers and receipts.
 * A GET form to /search; on small screens a button that opens the search page.
 */
export function GlobalSearch() {
  return (
    <>
      <Form action="/search" role="search" aria-label="Search the school records" className="relative hidden md:block">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500" />
        <input
          type="search"
          name="q"
          required
          minLength={2}
          maxLength={80}
          placeholder="Search students, teachers…"
          aria-label="Search students, teachers and receipts"
          enterKeyHint="search"
          autoComplete="off"
          className="h-9 w-56 rounded-sm border border-gray-300 bg-gray-50 pr-3 pl-9 text-body text-gray-900 transition-colors duration-150 placeholder:text-gray-500 hover:border-gray-400 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 lg:w-72"
        />
      </Form>
      <Link
        href="/search"
        aria-label="Search students, teachers and receipts"
        className="inline-flex size-11 items-center justify-center rounded-sm text-gray-700 hover:bg-gray-100 md:hidden"
      >
        <Search aria-hidden="true" className="size-5" />
      </Link>
    </>
  );
}
