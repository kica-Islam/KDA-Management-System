"use client";

import "./globals.css";
import { StatusPage } from "@/components/brand/status-page";
import { Button } from "@/components/ui/button";

/** Last resort when the root layout itself fails: it replaces <html> and <body>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-full font-sans antialiased">
        <title>Something went wrong · KDA</title>
        <StatusPage
          title="Something went wrong"
          body={
            <>
              <p>The app could not start. Please reload the page.</p>
              {error.digest ? <p className="mt-2 text-small text-gray-500">Reference: {error.digest}</p> : null}
            </>
          }
          actions={
            <Button variant="primary" onClick={reset}>
              Reload
            </Button>
          }
        />
      </body>
    </html>
  );
}
