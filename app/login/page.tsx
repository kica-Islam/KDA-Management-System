import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  "no-access": "Your account does not have access. Ask a Super Admin.",
  "password-changed": "Password changed. Sign in with your new password.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-900 text-body font-semibold text-white"
          >
            DA
          </span>
          <div className="min-w-0">
            <p className="text-h3 text-gray-900">Darul-Arqam</p>
            <p className="text-small text-gray-500">
              Islamic School &amp; Culture Center ·{" "}
              <span lang="ar" dir="rtl">
                دار الأرقم
              </span>
            </p>
          </div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-5 shadow-sm md:p-6">
          <h1 className="text-h2 text-gray-900">Admin sign in</h1>
          <p className="mt-1 mb-5 text-small text-gray-500">For school administrators only.</p>
          <Suspense fallback={<div className="h-[232px]" />}>
            <LoginFormWithParams searchParams={searchParams} />
          </Suspense>
        </div>
        <p className="mt-4 text-center text-small text-gray-500">Forgot your password? Ask a Super Admin to reset it.</p>
      </div>
    </main>
  );
}

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  return <LoginForm next={next} notice={reason ? NOTICES[reason] : undefined} />;
}
