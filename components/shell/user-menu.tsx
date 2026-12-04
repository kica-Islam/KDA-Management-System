"use client";

import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { signOut } from "@/app/actions/auth";
import { closeMenu, Menu, menuItemClass } from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";

export function UserMenu({ name, email, roleLabel }: { name: string; email: string; roleLabel: string }) {
  const [pending, startTransition] = useTransition();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <Menu
      width={256}
      triggerClassName="flex h-11 items-center gap-2 rounded-sm px-1.5 text-gray-700 hover:bg-gray-100 sm:px-2"
      trigger={
        <>
          <span
            aria-hidden="true"
            className="inline-flex size-8 items-center justify-center rounded-full bg-primary-100 text-caption font-semibold text-primary-700"
          >
            {initials || "?"}
          </span>
          <span className="hidden max-w-40 truncate text-body font-medium md:block">{name}</span>
          <ChevronDown aria-hidden="true" className="size-4 text-gray-500" />
          <span className="sr-only md:hidden">Account menu for {name}</span>
        </>
      }
    >
      <>
          <div className="px-3 py-2">
            <p className="truncate text-body font-medium text-gray-900">{name}</p>
            <p className="truncate text-small text-gray-500">{email}</p>
            <p className="mt-1 text-small text-gray-600">{roleLabel}</p>
          </div>
          <div className="my-1 border-t border-gray-200" />
          <Link href="/account/password" role="menuitem" className={menuItemClass} onClick={closeMenu}>
            <KeyRound aria-hidden="true" className="size-4 text-gray-500" />
            Change password
          </Link>
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            disabled={pending}
            onClick={() => startTransition(() => signOut())}
          >
            {pending ? <Spinner className="text-gray-500" /> : <LogOut aria-hidden="true" className="size-4 text-gray-500" />}
            Sign out
          </button>
      </>
    </Menu>
  );
}
