import type { Metadata } from "next";
import { StatusPage } from "@/components/brand/status-page";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Page not found"
      body="This page does not exist or has moved. Check the address, or go to one of these pages."
      actions={
        <>
          <ButtonLink href="/dashboard" variant="primary">
            Go to the dashboard
          </ButtonLink>
          <ButtonLink href="/enroll" variant="secondary">
            Enrollment form
          </ButtonLink>
        </>
      }
    />
  );
}
