"use client";

import { RotateCcw } from "lucide-react";
import { StatusPage } from "@/components/brand/status-page";
import { Button, ButtonLink } from "@/components/ui/button";

/** Errors outside the admin shell (login, /enroll). Admin pages use app/(admin)/error.tsx. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusPage
      title="Something went wrong"
      body={
        <>
          <p>The page could not be loaded. Please try again in a moment.</p>
          {error.digest ? <p className="mt-2 text-small text-gray-500">Reference: {error.digest}</p> : null}
        </>
      }
      actions={
        <>
          <Button variant="primary" icon={<RotateCcw aria-hidden="true" className="size-4" />} onClick={reset}>
            Try again
          </Button>
          <ButtonLink href="/" variant="secondary">
            Home
          </ButtonLink>
        </>
      }
    />
  );
}
