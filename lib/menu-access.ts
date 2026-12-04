"use client";

import useSWR from "swr";
import { apiFetch } from "@/lib/api-client";
import { ROLE } from "@/lib/constants";
import { NAV_SECTIONS, type NavItem } from "@/lib/nav-config";

/** Backend GET system/menu-access: the admin's choices, { "/dashboard/<menu>": visible }. */
export type MenuAccess = Record<string, boolean>;

export const MENU_ACCESS_KEY = "system/menu-access";

/** The admin's seller-menu choices (shared SWR cache). */
export function useMenuAccess(enabled = true) {
  return useSWR(enabled ? MENU_ACCESS_KEY : null, () => apiFetch<MenuAccess>(MENU_ACCESS_KEY).then((r) => r.data ?? {}), {
    revalidateOnFocus: false,
  });
}

const forMerchantByDefault = (item: NavItem) => !item.roles || item.roles.includes(ROLE.MERCHANT);

/** Menus listed in Manajemen Menu: the sellers' own menus and the admin menus that can be shared. */
export const isSellerConfigurable = (item: NavItem) => forMerchantByDefault(item) || !!item.sellerShareable;

/** Whether a seller sees this menu: locked ones always, else the admin's choice, else its default. */
export function sellerCanSee(item: NavItem, access: MenuAccess | undefined) {
  if (!isSellerConfigurable(item)) return false;
  if (item.sellerLocked) return true;
  const choice = access?.[item.href];
  return typeof choice === "boolean" ? choice : forMerchantByDefault(item);
}

const ALL_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

/** The menu a dashboard path belongs to (longest matching href, its sub-pages and alsoActiveOn), or null. */
export function navItemForPath(pathname: string): NavItem | null {
  let best: NavItem | null = null;
  let bestLength = -1;
  for (const item of ALL_ITEMS) {
    for (const href of [item.href, ...(item.alsoActiveOn ?? [])]) {
      // "/dashboard" itself only matches exactly — every page starts with it.
      const hit = href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
      if (hit && href.length > bestLength) {
        best = item;
        bestLength = href.length;
      }
    }
  }
  return best;
}
