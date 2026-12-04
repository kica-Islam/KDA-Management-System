"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { buttonClass } from "./button";
import { closeMenu, Menu, menuItemClass } from "./menu";

/**
 * Download the current list (all filtered rows, not just this page) as CSV or
 * Excel. `href` is the export route with the list's filters already applied.
 */
export function ExportButton({ href, label = "Export" }: { href: string; label?: string }) {
  const join = href.includes("?") ? "&" : "?";
  return (
    <Menu
      width={200}
      triggerClassName={buttonClass("secondary")}
      trigger={
        <>
          <Download aria-hidden="true" className="size-4" />
          {label}
          <ChevronDown aria-hidden="true" className="size-4 text-gray-500" />
        </>
      }
    >
      <a role="menuitem" href={`${href}${join}format=xlsx`} download className={menuItemClass} onClick={closeMenu}>
        <FileSpreadsheet aria-hidden="true" className="size-4 text-gray-500" />
        Excel (.xlsx)
      </a>
      <a role="menuitem" href={`${href}${join}format=csv`} download className={menuItemClass} onClick={closeMenu}>
        <FileText aria-hidden="true" className="size-4 text-gray-500" />
        CSV
      </a>
    </Menu>
  );
}
