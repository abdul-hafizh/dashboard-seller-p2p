"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_SECTIONS } from "@/lib/nav-config";
import { useAuth } from "@/lib/auth-context";
import { siteConfig } from "@/lib/site-config";
import { ROLE } from "@/lib/constants";
import { sellerCanSee, useMenuAccess } from "@/lib/menu-access";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const roleId = user?.RoleId;
  const isMerchant = roleId === ROLE.MERCHANT;
  // Sellers: the menus the admin allows in Manajemen Menu (defaults until it loads).
  const { data: access } = useMenuAccess(isMerchant);
  const visible = (item: (typeof NAV_SECTIONS)[number]["items"][number]) =>
    isMerchant ? sellerCanSee(item, access) : !item.roles || (roleId != null && item.roles.includes(roleId));

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-ink/40 md:hidden" onClick={onCloseMobile} />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-border bg-surface transition-transform md:sticky md:top-0 md:z-auto md:h-dvh md:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm shadow-brand-purple/20">
              <Image src="/logo-petope.png" alt={siteConfig.appName} width={36} height={36} className="size-9 object-cover" />
            </div>
            <div>
              <p className="text-sm font-extrabold leading-tight text-ink">{siteConfig.appName} Seller</p>
              <p className="text-[11px] font-medium leading-tight text-ink-faint">Dashboard</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-ink-soft hover:bg-surface-muted md:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* Only the menu scrolls; overscroll-contain stops it dragging the page along at the ends. */}
        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          {NAV_SECTIONS.map((section) => {
            const items = section.items.filter(visible);
            if (items.length === 0) return null;
            return (
              <div key={section.title} className="mb-5">
                <p className="mb-1.5 px-2.5 text-[11px] font-bold uppercase tracking-wide text-ink-faint">
                  {section.title}
                </p>
                <div className="flex flex-col gap-0.5">
                  {items.map((item) => {
                    const matches = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
                    const active = matches(item.href) || (item.alsoActiveOn ?? []).some(matches);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors",
                          active
                            ? "brand-gradient text-white shadow-sm shadow-brand-purple/25"
                            : "text-ink-soft hover:bg-surface-muted hover:text-ink",
                        )}
                      >
                        <Icon className="size-4.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
