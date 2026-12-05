import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { PhotoPanel } from "@/components/brand/photo-panel";
import { publicFonts } from "@/components/brand/public-fonts";
import { cn } from "@/lib/cn";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "School administration for Darul-Arqam Islamic School & Culture Center.",
  openGraph: {
    title: "Darul-Arqam Islamic School & Culture Center",
    description: "School administration sign in.",
  },
};

const NOTICES: Record<string, string> = {
  "no-access": "Your account does not have access. Ask a Super Admin.",
  "password-changed": "Password changed. Sign in with your new password.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className={cn(publicFonts, "grid min-h-dvh lg:grid-cols-2")}>
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <Logo size={88} preload />
            <div className="min-w-0">
              <p className="font-display text-display text-gray-900">Darul-Arqam</p>
              <p className="text-small text-gray-600">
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
      </div>
      <PhotoPanel className="hidden lg:flex" />
    </main>
  );
}

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  return <LoginForm next={next} notice={reason ? NOTICES[reason] : undefined} />;
}
