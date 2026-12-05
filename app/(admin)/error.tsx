"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button, ButtonLink } from "@/components/ui/button";

/** Errors inside admin pages: the sidebar and top bar stay, so the admin can move on. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex justify-center py-10">
      <div className="flex w-full max-w-[480px] flex-col items-center rounded-md border border-gray-200 bg-white p-6 text-center shadow-sm">
        <Logo size={56} />
        <p className="mt-4 flex items-center gap-2 text-h2 text-gray-900">
          <TriangleAlert aria-hidden="true" className="size-5 text-danger-text" />
          Something went wrong
        </p>
        <p className="mt-2 text-body text-gray-600">This page could not be loaded. Nothing was saved or changed. Try again in a moment.</p>
        {error.digest ? <p className="mt-2 text-small text-gray-500">Reference: {error.digest}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="primary" icon={<RotateCcw aria-hidden="true" className="size-4" />} onClick={reset}>
            Try again
          </Button>
          <ButtonLink href="/dashboard" variant="secondary">
            Dashboard
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
