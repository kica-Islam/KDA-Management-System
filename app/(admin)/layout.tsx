import { Bell } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { UserMenu } from "@/components/shell/user-menu";
import { ToastProvider } from "@/components/ui/toast";
import { getCurrentAdmin } from "@/lib/auth";

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <AppShell
        topBarEnd={
          <>
            <Link
              href="/notifications"
              aria-label="Notifications"
              className="inline-flex size-11 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            >
              <Bell aria-hidden="true" className="size-5" />
            </Link>
            <Suspense fallback={<div aria-hidden="true" className="h-11 w-11 md:w-40" />}>
              <CurrentUserMenu />
            </Suspense>
          </>
        }
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}

async function CurrentUserMenu() {
  const admin = await getCurrentAdmin();
  return (
    <UserMenu
      name={admin.fullName}
      email={admin.email}
      roleLabel={admin.isSuperAdmin ? "Super Admin" : "Admin"}
    />
  );
}
