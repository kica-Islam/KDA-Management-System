import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { GlobalSearch } from "@/components/shell/global-search";
import { NotificationBell, PlainBell } from "@/components/shell/notification-bell";
import { UserMenu } from "@/components/shell/user-menu";
import { ToastProvider } from "@/components/ui/toast";
import { getCurrentAdmin } from "@/lib/auth";

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <AppShell
        topBarEnd={
          <>
            <GlobalSearch />
            <Suspense fallback={<PlainBell />}>
              <NotificationBell />
            </Suspense>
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
