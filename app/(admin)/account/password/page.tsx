import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password" };

export default function ChangePasswordPage() {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <PageHeader title="Change password" subtitle="Your password is only for you. Never share it." />
      <Card>
        <CardBody>
          <Suspense fallback={<div className="h-56" />}>
            <PasswordFormForUser />
          </Suspense>
        </CardBody>
      </Card>
    </div>
  );
}

async function PasswordFormForUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const forced = Boolean(
    (data?.claims?.app_metadata as { must_change_password?: boolean } | undefined)?.must_change_password,
  );
  return <PasswordForm forced={forced} />;
}
