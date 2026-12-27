"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { Footer } from "@/components/layout/Footer";
import { FullPageSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ROLE } from "@/lib/constants";
import { navItemForPath, sellerCanSee, useMenuAccess } from "@/lib/menu-access";
import { ChatProvider } from "@/lib/chat/chat-provider";

/**
 * Sellers may only open the pages of menus they can see (Manajemen Menu) —
 * typing the URL of a hidden menu shows "Menu tidak tersedia" instead.
 */
function MenuGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const isMerchant = user?.RoleId === ROLE.MERCHANT;
  const { data: access, error } = useMenuAccess(isMerchant);
  if (!isMerchant) return <>{children}</>;
  const item = navItemForPath(pathname);
  if (!item || item.sellerLocked) return <>{children}</>;
  if (access === undefined && !error) return <FullPageSpinner />;
  if (!sellerCanSee(item, access)) {
    return <EmptyState icon={Lock} title="Menu tidak tersedia" description="Menu ini tidak diaktifkan untuk seller. Hubungi admin Petope bila perlu." />;
  }
  return <>{children}</>;
}

function DashboardShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <FullPageSpinner />;
  }

  return (
    // Chat realtime for sellers: the bell and the Pesan page share one connection.
    <ChatProvider enabled={user.RoleId === ROLE.MERCHANT}>
    <div className="flex min-h-screen bg-bg">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 p-4 md:p-6">
          <MenuGuard>{children}</MenuGuard>
        </main>
        <Footer />
      </div>
    </div>
    </ChatProvider>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <DashboardShell>{children}</DashboardShell>
    </AuthProvider>
  );
}
