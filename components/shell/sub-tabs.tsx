"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { findSection, tabHref } from "@/lib/nav";

/** Section sub-tabs under the page header (spec 12.2). Scrolls sideways on small screens; wraps on large ones so no tab is hidden. */
export function SubTabs({ sectionSlug }: { sectionSlug: string }) {
  const pathname = usePathname();
  const section = findSection(sectionSlug);
  if (!section || section.tabs.length === 0) return null;

  return (
    <nav aria-label={`${section.label} pages`} className="-mx-4 no-scrollbar overflow-x-auto overflow-y-hidden border-b border-gray-200 px-4 lg:mx-0 lg:px-0">
      <ul className="flex min-w-max gap-1 lg:min-w-0 lg:flex-wrap">
        {section.tabs.map((tab) => {
          const href = tabHref(section, tab);
          const active = pathname === href;
          return (
            <li key={tab.slug}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-11 items-center border-b-2 px-3 text-body whitespace-nowrap transition-colors duration-150",
                  active
                    ? "border-primary-600 font-medium text-primary-600"
                    : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
