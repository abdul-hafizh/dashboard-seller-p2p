export const SESSION_COOKIE = "session_token";

/** RoleId values from the live `Roles` table (see project plan for how this was confirmed). */
export const ROLE = {
  SUPER_ADMIN: 1,
  MERCHANT: 2,
  CUSTOMER: 3,
} as const;

/** How each role is called on screen: the Roles row is still named "Merchant", but we say Seller. */
export const ROLE_LABELS: Record<number, string> = {
  [ROLE.SUPER_ADMIN]: "Super Admin",
  [ROLE.MERCHANT]: "Seller",
  [ROLE.CUSTOMER]: "Customer",
};

/** A role's on-screen name, from its Id (falls back to its stored Name, "Merchant" → "Seller"). */
export function roleLabel(role: { Id?: number | string | null; Name?: string | null } | null | undefined): string {
  if (!role) return "-";
  const byId = ROLE_LABELS[Number(role.Id)];
  if (byId) return byId;
  return role.Name ? role.Name.replace(/merchant/gi, "Seller") : "-";
}

export const DASHBOARD_ROLE_IDS: number[] = [ROLE.SUPER_ADMIN, ROLE.MERCHANT];
