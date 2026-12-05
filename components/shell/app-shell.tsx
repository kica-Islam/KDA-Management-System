"use client";

import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { locate, NAV, sectionHref } from "@/lib/nav";

const COLLAPSE_KEY = "kda.sidebar.collapsed";

/**
 * Admin shell: left sidebar (248px, collapsible to 72px on desktop; a
 * slide-out drawer below 1024px) and the 60px top bar.
 *
 * The parts that read the URL (active section, breadcrumb) sit in Suspense:
 * on routes with a dynamic param (/students/[id]) the pathname is only known
 * at request time, and the rest of the shell must still prerender.
 */
export function AppShell({ topBarEnd, children }: { topBarEnd: ReactNode; children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Restore the desktop collapse choice after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    const el = drawerRef.current;
    if (!el) return;
    if (drawerOpen && !el.open) el.showModal();
    if (!drawerOpen && el.open) el.close();
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        data-surface="dark"
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col bg-primary-900 transition-[width] duration-200 ease-out lg:flex print:hidden",
          collapsed ? "w-[72px]" : "w-[248px]",
        )}
      >
        <Brand collapsed={collapsed} />
        <Suspense fallback={<SidebarNav pathname="" collapsed={collapsed} />}>
          <CurrentSidebarNav collapsed={collapsed} />
        </Suspense>
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex h-10 w-full items-center gap-3 rounded-sm px-3 text-body text-sidebar-text transition-colors duration-150 hover:bg-white/8 hover:text-white",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-5 shrink-0" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-5 shrink-0" />
            )}
            {collapsed ? null : <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <dialog
        ref={drawerRef}
        aria-label="Main menu"
        onCancel={(e) => {
          e.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDrawerOpen(false);
        }}
        className="m-0 h-dvh max-h-dvh w-[min(300px,85vw)] max-w-none bg-transparent p-0 backdrop:bg-gray-900/45 lg:hidden"
      >
        <div data-surface="dark" className="flex h-full flex-col bg-primary-900 shadow-lg">
          <div className="flex items-center justify-between pr-2">
            <Brand collapsed={false} />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="inline-flex size-11 items-center justify-center rounded-sm text-sidebar-text hover:bg-white/8 hover:text-white"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <Suspense fallback={<SidebarNav pathname="" collapsed={false} touch />}>
            <CurrentSidebarNav collapsed={false} touch onNavigate={() => setDrawerOpen(false)} />
          </Suspense>
        </div>
      </dialog>

      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[padding] duration-200 ease-out print:min-h-0 print:pl-0!",
          collapsed ? "lg:pl-[72px]" : "lg:pl-[248px]",
        )}
      >
        <header className="sticky top-0 z-20 flex h-[60px] shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-2 sm:px-4 lg:px-6 print:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            className="inline-flex size-11 items-center justify-center rounded-sm text-gray-700 hover:bg-gray-100 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <p className="min-w-0 flex-1 truncate text-body text-gray-600">
            <Suspense fallback={null}>
              <Breadcrumb />
            </Suspense>
          </p>
          <div className="flex items-center gap-1">{topBarEnd}</div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 md:py-6 lg:px-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link
      href="/dashboard"
      className={cn(
        "flex h-[60px] shrink-0 items-center gap-3 px-4 text-white",
        collapsed && "justify-center px-0",
      )}
      aria-label="Darul-Arqam: go to dashboard"
    >
      {/* The emblem sits on its own navy disc; a faint ring separates it from the navy sidebar. */}
      <Logo size={36} decorative className="ring-1 ring-white/20" />
      {collapsed ? null : (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-body font-semibold">Darul-Arqam</span>
          <span className="block truncate text-caption font-normal text-sidebar-text">School admin</span>
        </span>
      )}
    </Link>
  );
}

function Breadcrumb() {
  const pathname = usePathname();
  const { section, tab } = locate(pathname);
  if (pathname === "/search") return <span className="font-medium text-gray-900">Search</span>;
  if (!section) return null;
  return (
    <>
      <span className="font-medium text-gray-900">{section.label}</span>
      {tab && section.tabs.length > 1 ? <span className="hidden sm:inline"> / {tab.label}</span> : null}
    </>
  );
}

function CurrentSidebarNav(props: { collapsed: boolean; touch?: boolean; onNavigate?: () => void }) {
  return <SidebarNav pathname={usePathname()} {...props} />;
}

function SidebarNav({
  pathname,
  collapsed,
  touch,
  onNavigate,
}: {
  pathname: string;
  collapsed: boolean;
  touch?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Sections" className="flex-1 overflow-y-auto px-3 py-2">
      <ul className="flex flex-col gap-0.5">
        {NAV.map((section) => {
          const active = pathname === `/${section.slug}` || pathname.startsWith(`/${section.slug}/`);
          const Icon = section.icon;
          return (
            <li key={section.slug}>
              <Link
                href={sectionHref(section)}
                aria-current={active ? "page" : undefined}
                title={collapsed ? section.label : undefined}
                onClick={onNavigate}
                className={cn(
                  "relative flex items-center gap-3 rounded-sm px-3 text-body transition-colors duration-150",
                  touch ? "h-11" : "h-10",
                  collapsed && "justify-center px-0",
                  active
                    ? "bg-white/8 font-medium text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold-400"
                    : "text-sidebar-text hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {collapsed ? <span className="sr-only">{section.label}</span> : <span className="truncate">{section.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
